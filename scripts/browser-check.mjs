#!/usr/bin/env node
/*
  Local browser checks for the Week 1 and mission 2 behaviour.

  It runs against a local static server only: BASE_URL must be 127.0.0.1, so it
  can never touch the deployed site. It uses a fixed store-price file with a
  list of deal tuples, so the run does not depend on a refresh.

  Setup:
    npm ci
    npx playwright install --with-deps chromium
    python3 -m http.server 4173 --bind 127.0.0.1   # in the repo root
    npm run browser:check

  Status: committed but NOT executed in the sandbox that wrote it. Chromium
  could not start there (missing libglib-2.0, no privilege to install it). Run
  it in CI, which already installs the browser with --with-deps, or on a
  machine with the system libraries. Do not report it as passing until a run
  has been seen.
*/

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const BASE = process.env.BASE_URL || "http://127.0.0.1:4173/app.html";
const PORT = Number(new URL(BASE).port || 4173);
const HOST = new URL(BASE).hostname;
if (HOST !== "127.0.0.1" && HOST !== "localhost") {
  throw new Error("BASE_URL must point at a local server; refusing to run against anything else");
}
if (PORT < 1024) throw new Error("BASE_URL must use a normal local port");

/* Pick a real, non-base Foodstuffs branch so its own price file is fetched. */
function loadWindow(relative, globalName) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, relative), "utf8"), sandbox, {
    filename: relative,
  });
  return sandbox.window[globalName];
}

const directory = loadWindow("data/stores.js", "GROCER_STORES").stores;
const catalogue = loadWindow("data/catalogue.js", "GROCER_CATALOGUE");
const baseStoreIds = new Set(
  Object.values(catalogue.zones || {})
    .map((zone) => zone.storeId)
    .filter(Boolean)
);
const branch = directory.find(
  (store) => store.brand === "pns" && store.region && !baseStoreIds.has(store.id)
);
if (!branch) throw new Error("no non-base PAK'nSAVE branch found in data/stores.js");
const STORE_ID = `${branch.brand}:${branch.id}`;

const DEAL_FILE = {
  storeId: branch.id,
  checkedAt: "2026-12-08T12:00:00Z",
  prices: {},
  deals: {
    "milk-2l": [
      [1, 450, 1, 0, "Club 1 for $4.50", "promo-club", 0],
      [2, 900, 0, 0, "2 for $9.00", "promo-multi", 0],
    ],
  },
};

const state = {
  stores: [STORE_ID],
  pro: false,
  clubCard: false,
  list: [{ id: "milk-2l", qty: 2 }],
  picked: [],
  live: [],
  prices: { [`milk-2l|${STORE_ID}`]: { price: 5, at: "2026-12-09" } },
  category: "All",
  sort: "relevance",
  tab: "list",
};

const sharedPayload = Buffer.from(
  JSON.stringify({ v: 1, l: [["milk-2l", 1], ["eggs-12", 2]], p: [], s: [] }),
  "utf8"
).toString("base64url");

const results = [];
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

async function newPage(browser, { width = 1280, height = 900 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((seed) => {
    localStorage.setItem("grocer-demo-v1", seed);
  }, JSON.stringify(state));
  await context.route("**/data/store-prices/*.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(DEAL_FILE) })
  );
  await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await context.route("https://fonts.gstatic.com/**", (route) => route.abort());
  await context.route("https://a.fsimg.co.nz/**", (route) => route.abort());
  return { context, page: await context.newPage() };
}

async function boot(page, hash = "") {
  await page.goto(`${BASE}${hash}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("totals"), null, { timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 15000 });
}

const totalsText = async (page) =>
  (await page.locator("#totals").innerText()).replace(/\s+/g, " ");

const browser = await chromium.launch();
try {
  /* 1. Deal selection: a club-only offer must not hide the usable multi-buy. */
  const { page } = await newPage(browser);
  const consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  await boot(page);
  await page.waitForFunction(
    () => /9\.00|8\.40/.test(document.getElementById("totals")?.innerText || ""),
    null,
    { timeout: 20000 }
  );
  record("multi-buy applies with the club card off", (await totalsText(page)).includes("$9.00"));

  await page.locator("#club-toggle").check();
  await page.waitForFunction(
    () => /8\.40/.test(document.getElementById("totals")?.innerText || ""),
    null,
    { timeout: 10000 }
  );
  record("club price applies when the card is on", (await totalsText(page)).includes("$8.40"));
  record("no page errors on boot", consoleErrors.length === 0, consoleErrors.join(" | "));

  /* 2. Freshness: the pill reports the oldest dataset, 8 Dec, not today. */
  const pill = (await page.locator("#price-freshness-date").innerText()).trim();
  record("freshness pill shows the older branch date", /8 Dec/.test(pill), pill);

  /* 3. Shared link merges into the existing list, and Undo restores it. */
  await page.goto(`${BASE}#list=${sharedPayload}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 15000 });
  await page.waitForFunction(
    () => /Shared list added/.test(document.getElementById("toast-message")?.textContent || ""),
    null,
    { timeout: 15000 }
  );
  const merged = await page.evaluate(() => {
    const current = JSON.parse(localStorage.getItem("grocer-demo-v1"));
    return {
      milkQty: current.list.find((row) => row.id === "milk-2l")?.qty,
      hasEggs: current.list.some((row) => row.id === "eggs-12"),
    };
  });
  record("shared link adds a new item", merged.hasEggs);
  record("shared link merges the quantity instead of replacing", merged.milkQty === 3, `qty ${merged.milkQty}`);

  await page.locator("#toast-action").click();
  await page.waitForTimeout(300);
  const afterUndo = await page.evaluate(() => {
    const current = JSON.parse(localStorage.getItem("grocer-demo-v1"));
    return {
      milkQty: current.list.find((row) => row.id === "milk-2l")?.qty,
      hasEggs: current.list.some((row) => row.id === "eggs-12"),
    };
  });
  record(
    "Undo restores the shopper's own list",
    afterUndo.milkQty === 2 && !afterUndo.hasEggs,
    JSON.stringify(afterUndo)
  );

  /* 4. Phone: layout, tab bar and input size. */
  const phone = await newPage(browser, { width: 390, height: 844 });
  await boot(phone.page);
  const overflow = await phone.page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  record("no horizontal overflow at 390px", overflow <= 1, `${overflow}px`);
  record("tab bar visible at 390px", await phone.page.locator('[data-tab="stores"]').isVisible());

  const searchFont = await phone.page.evaluate(() =>
    parseFloat(getComputedStyle(document.getElementById("search")).fontSize)
  );
  record("search input is at least 16px (iOS zoom)", searchFont >= 16, `${searchFont}px`);
  console.log(`NOTE  UI-01 baseline: search input is ${searchFont}px on a phone`);
} finally {
  await browser.close();
}

const failures = results.filter((result) => !result.ok);
console.log(`\n${results.length - failures.length}/${results.length} checks passed`);
if (failures.length) {
  console.log("Failures:", failures.map((failure) => failure.name).join(", "));
  process.exitCode = 1;
}
