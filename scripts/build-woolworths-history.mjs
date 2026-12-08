#!/usr/bin/env node
/* Record each Woolworths branch's price history from the dated Grocer pulls.
 *
 * Woolworths branch files are a branch's whole priced range, not an override
 * on an island list, so this history is the branch's own series. The output
 * keeps only change points: a product's price is carried forward until its
 * next point, and 0 means the branch stopped listing the product. A store that
 * is missing from one day's pull keeps its last prices rather than gaining a
 * gap, so a partial snapshot cannot invent a day of missing stock.
 *
 * The files live apart from data/price-history-branches because they use the
 * Woolworths snapshots' own dates (the Foodstuffs branch files share the
 * catalogue's island dates). A pull records the snapshot's sourceDate, not
 * the run date: the midnight run reaches the previous day's Grocer scrape,
 * and the morning retry records that day. The dialog loads one branch file at
 * a time.
 *
 * Usage:
 *   node scripts/build-woolworths-history.mjs              # append today's files
 *   node scripts/build-woolworths-history.mjs --backfill   # rebuild from git (once)
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const STORE_DIR = path.resolve(ROOT, process.env.STORE_DIR || "data/woolworths-prices");
const OUT_DIR = path.resolve(ROOT, process.env.OUT_DIR || "data/price-history-woolworths");

function readStores(dir) {
  const stores = new Map();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".json") || file === "index.json") continue;
    const data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    if (data.storeId == null || !data.prices || typeof data.prices !== "object") continue;
    const prices = new Map();
    for (const [id, cents] of Object.entries(data.prices)) {
      if (Number.isFinite(cents) && cents > 0) prices.set(id, cents);
    }
    stores.set(String(data.storeId), { storeId: data.storeId, prices });
  }
  return stores;
}

/* Add one day of branch prices. A product is written when its price changes;
   a product the branch no longer lists gets a 0 so the chart shows the gap. */
function appendDay(histories, day, stores) {
  for (const [key, { storeId, prices }] of stores) {
    const history = histories.get(key) || { storeId, series: {} };
    const series = history.series;
    const last = new Map();
    for (const [id, points] of Object.entries(series)) {
      last.set(id, points[points.length - 1][1]);
    }

    for (const [id, cents] of prices) {
      if (last.get(id) !== cents) {
        (series[id] ||= []).push([day, cents]);
      }
      last.delete(id);
    }

    for (const [id, cents] of last) {
      if (cents > 0) series[id].push([day, 0]);
    }
    histories.set(key, history);
  }
}

function writeHistories(histories, dates) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let files = 0;
  let points = 0;
  let bytes = 0;
  for (const [storeId, history] of [...histories].sort(([a], [b]) => a.localeCompare(b))) {
    const series = Object.fromEntries(
      Object.entries(history.series)
        .filter(([, points]) => points.length)
        .sort(([a], [b]) => a.localeCompare(b))
    );
    if (!Object.keys(series).length) continue;
    const text = JSON.stringify({ storeId: history.storeId, dates, series });
    fs.writeFileSync(path.join(OUT_DIR, `${storeId}.json`), text);
    files += 1;
    points += Object.values(series).reduce((sum, list) => sum + list.length, 0);
    bytes += Buffer.byteLength(text);
  }
  console.log(
    `[woolworths-history] ${dates.length} days, ${files} branches, ${points} change points, ` +
      `${(bytes / 1024 / 1024).toFixed(1)} MiB`
  );
}

function backfill() {
  const commits = execFileSync(
    "git",
    ["log", "--reverse", "--format=%H", "--", "data/woolworths-prices/index.json"],
    { cwd: ROOT, encoding: "utf8" }
  )
    .trim()
    .split("\n")
    .filter(Boolean);

  // Several commits can share a fetchedAt (a retry); the last is published.
  const byDate = new Map();
  for (const commit of commits) {
    const index = JSON.parse(
      execFileSync("git", ["show", `${commit}:data/woolworths-prices/index.json`], {
        cwd: ROOT,
        encoding: "utf8",
      })
    );
    const date = index.sourceDate || index.fetchedAt;
    if (date) byDate.set(date, commit);
  }

  const histories = new Map();
  const dates = [];
  for (const date of [...byDate.keys()].sort()) {
    const commit = byDate.get(date);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "woolworths-history-"));
    try {
      execFileSync(
        "bash",
        ["-c", `git archive ${commit} data/woolworths-prices | tar -x -C ${tmp}`],
        { cwd: ROOT, stdio: "pipe" }
      );
      const stores = readStores(path.join(tmp, "data/woolworths-prices"));
      const day = dates.length;
      appendDay(histories, day, stores);
      dates.push(date);
      console.log(`[woolworths-history] ${date}: ${stores.size} branches`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  for (const file of fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR) : []) {
    if (file.endsWith(".json")) fs.rmSync(path.join(OUT_DIR, file));
  }
  writeHistories(histories, dates);
}

function appendCurrent() {
  const index = JSON.parse(fs.readFileSync(path.join(STORE_DIR, "index.json"), "utf8"));
  // A snapshot belongs to the day Grocer scraped it, not the day the pull ran.
  const date = index.sourceDate || index.fetchedAt;
  if (!date) throw new Error("data/woolworths-prices/index.json has no sourceDate");

  const histories = new Map();
  let dates = null;
  for (const file of fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR) : []) {
    if (!file.endsWith(".json")) continue;
    const history = JSON.parse(fs.readFileSync(path.join(OUT_DIR, file), "utf8"));
    if (!Array.isArray(history.dates) || !history.series) continue;
    if (!dates) dates = history.dates;
    if (dates.length !== history.dates.length || dates.at(-1) !== history.dates.at(-1)) {
      throw new Error("Woolworths history files disagree on their dates; run --backfill");
    }
    histories.set(String(history.storeId), history);
  }
  if (!dates) {
    dates = [];
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }
  if (dates.includes(date)) {
    console.log(`[woolworths-history] ${date} is already recorded; nothing to do.`);
    return;
  }
  if (dates.length && date < dates.at(-1)) {
    throw new Error(`Refusing to add ${date} before the recorded ${dates.at(-1)}`);
  }

  const stores = readStores(STORE_DIR);
  const day = dates.length;
  appendDay(histories, day, stores);
  dates.push(date);
  for (const file of fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR) : []) {
    if (file.endsWith(".json")) fs.rmSync(path.join(OUT_DIR, file));
  }
  writeHistories(histories, dates);
  console.log(`[woolworths-history] recorded ${date}: ${stores.size} branch files`);
}

try {
  if (process.argv.includes("--backfill")) backfill();
  else appendCurrent();
} catch (error) {
  console.error(`[woolworths-history] FAILED ${error.message}`);
  process.exitCode = 1;
}
