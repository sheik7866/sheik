#!/usr/bin/env node
/* Record each branch's own price history.
 *
 * A branch price is its override when the branch file publishes one, and the
 * banner's island list otherwise. The zone history (data/price-history.js)
 * already records the island lists, so this file only needs the overrides:
 * a 0 point means the branch stopped overriding and reverted to the base
 * list. That keeps 200+ branch histories small enough to load one at a time.
 *
 * Usage:
 *   node scripts/build-branch-history.mjs              # append today's branch files
 *   node scripts/build-branch-history.mjs --backfill   # rebuild from git (once)
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const STORE_DIR = path.resolve(ROOT, process.env.STORE_DIR || "data/store-prices");
const OUT_DIR = path.resolve(ROOT, process.env.OUT_DIR || "data/price-history-branches");

function readStores(dir) {
  const stores = new Map();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".json") || file === "index.json") continue;
    const data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    if (!data.storeId || !data.prices || typeof data.prices !== "object") continue;
    stores.set(data.storeId, data.prices);
  }
  return stores;
}

/* Add one day of branch overrides. A product is written when its override
   changes; a disappearance writes 0 so the app falls back to the base list. */
function appendDay(histories, day, stores) {
  for (const [storeId, prices] of stores) {
    const history = histories.get(storeId) || { storeId, series: {} };
    const series = history.series;
    const last = new Map();
    for (const [id, points] of Object.entries(series)) {
      last.set(id, points[points.length - 1][1]);
    }

    for (const [id, cents] of Object.entries(prices)) {
      if (last.get(id) !== cents) {
        (series[id] ||= []).push([day, cents]);
      }
      last.delete(id);
    }

    for (const [id, cents] of last) {
      if (cents > 0) series[id].push([day, 0]);
    }
    histories.set(storeId, history);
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
    const text = JSON.stringify({ storeId, dates, series });
    fs.writeFileSync(path.join(OUT_DIR, `${storeId}.json`), text);
    files += 1;
    points += Object.values(series).reduce((sum, list) => sum + list.length, 0);
    bytes += Buffer.byteLength(text);
  }
  console.log(
    `[branch-history] ${dates.length} days, ${files} branches, ${points} change points, ` +
      `${(bytes / 1024 / 1024).toFixed(1)} MiB`
  );
}

function backfill() {
  const commits = execFileSync(
    "git",
    ["log", "--format=%H", "--", "data/store-prices/index.json"],
    { cwd: ROOT, encoding: "utf8" }
  )
    .trim()
    .split("\n")
    .filter(Boolean);

  // Several commits can share a fetchedAt; the newest is the published one.
  const byDate = new Map();
  for (const commit of commits) {
    const text = execFileSync("git", ["show", `${commit}:data/store-prices/index.json`], {
      cwd: ROOT,
      encoding: "utf8",
    });
    const index = JSON.parse(text);
    if (index.fetchedAt && !byDate.has(index.fetchedAt)) {
      byDate.set(index.fetchedAt, commit);
    }
  }

  const histories = new Map();
  const dates = [];
  for (const date of [...byDate.keys()].sort()) {
    const commit = byDate.get(date);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "branch-history-"));
    try {
      execFileSync(
        "bash",
        ["-c", `git archive ${commit} data/store-prices | tar -x -C ${tmp}`],
        { cwd: ROOT, stdio: "pipe" }
      );
      const stores = readStores(path.join(tmp, "data/store-prices"));
      const day = dates.length;
      appendDay(histories, day, stores);
      dates.push(date);
      console.log(`[branch-history] ${date}: ${stores.size} branches`);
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
  const date = index.fetchedAt;
  if (!date) throw new Error("data/store-prices/index.json has no fetchedAt");

  const histories = new Map();
  let dates = null;
  for (const file of fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR) : []) {
    if (!file.endsWith(".json")) continue;
    const history = JSON.parse(fs.readFileSync(path.join(OUT_DIR, file), "utf8"));
    if (!Array.isArray(history.dates) || !history.series) continue;
    if (!dates) dates = history.dates;
    if (dates.length !== history.dates.length || dates.at(-1) !== history.dates.at(-1)) {
      throw new Error("Branch history files disagree on their dates; run --backfill");
    }
    histories.set(history.storeId, history);
  }
  if (!dates) {
    dates = [];
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }
  if (dates.includes(date)) {
    console.log(`[branch-history] ${date} is already recorded; nothing to do.`);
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
  console.log(`[branch-history] recorded ${date}: ${stores.size} branch files`);
}

try {
  if (process.argv.includes("--backfill")) backfill();
  else appendCurrent();
} catch (error) {
  console.error(`[branch-history] FAILED ${error.message}`);
  process.exitCode = 1;
}
