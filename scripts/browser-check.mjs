#!/usr/bin/env node
/*
  Browser quality suite for Trolleybird.

  Runs against a local static server only (BASE_URL must be 127.0.0.1 or
  localhost), with a fixed price fixture routed for every branch, so results do
  not depend on a refresh.

  Coverage:
    startup      the catalogue loads, no console errors, freshness is honest
    journey      search, compare, add, quantity, savings, share, merge, undo
    prices       shelf, club, multi-buy, overlap, limit, pooled, unit, missing
    mobile       390x844, 375x812, 430x932: overflow, tabs, search, cards,
                 dialog fit, basket, list
    a11y         keyboard order, focus visibility, dialog focus, names, labels,
                 measured colour contrast

  Screenshots go to docs/ai-team/screenshots/. A failure also writes one.
  Console errors fail a check, except requests this suite blocks on purpose.

  Setup:
    npm ci
    npx playwright install --with-deps chromium
    python3 -m http.server 4173 --bind 127.0.0.1
    npm run browser:check
*/

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const BASE = process.env.BASE_URL || "http://127.0.0.1:4173/app.html";
const { hostname, port } = new URL(BASE);
if (hostname !== "127.0.0.1" && hostname !== "localhost") {
  throw new Error("BASE_URL must point at a local server; refusing to run against anything else");
}
if (Number(port) < 1024) throw new Error("BASE_URL must use a normal local port");

const SHOTS = path.join(ROOT, "docs/ai-team/screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

/* ---------- real branch ids, so app.js builds them from data/stores.js ---------- */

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
const branches = directory
  .filter((store) => store.brand === "pns" && store.region && !baseStoreIds.has(store.id))
  .slice(0, 2);
if (branches.length < 2) throw new Error("need two non-base PAK'nSAVE branches in data/stores.js");
const [BRANCH_A, BRANCH_B] = branches;
const A = `${BRANCH_A.brand}:${BRANCH_A.id}`;
const B = `${BRANCH_B.brand}:${BRANCH_B.id}`;
const A_ID = BRANCH_A.id;
const B_ID = BRANCH_B.id;

/* ---------- fixtures ---------- */

const SHELF = { "milk-2l": 500, "eggs-12": 400 };

const CLUB = [1, 420, 1, 0, "Club 1 for $4.20", "club", 0];
const MULTI = [2, 900, 0, 0, "2 for $9.00", "multi", 0];
const MIX = [3, 1200, 0, 0, "3 for $12.00", "mix", 1];

function priceFile(storeId, { deals = {}, checkedAt = "2026-12-08", prices = {} } = {}) {
  return {
    storeId,
    brand: "pns",
    checkedAt,
    productCount: 10,
    prices,
    deals,
  };
}

function stateFor(list = [{ id: "milk-2l", qty: 2 }], extra = {}) {
  return {
    stores: [A, B],
    pro: false,
    clubCard: false,
    list,
    picked: [],
    live: [],
    prices: {
      [`milk-2l|${A}`]: { price: 5, at: "2026-12-09" },
      [`milk-2l|${B}`]: { price: 5.5, at: "2026-12-09" },
      [`eggs-12|${A}`]: { price: 4, at: "2026-12-09" },
      [`eggs-12|${B}`]: { price: 4.4, at: "2026-12-09" },
    },
    category: "All",
    sort: "relevance",
    tab: "catalog",
    ...extra,
  };
}

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function text(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

/* ---------- browser helpers ---------- */

async function newPage(browser, { width = 1280, height = 900, list, extra, files, route } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  // Seed once per context. A second tab (the shared-link receiver) must see
  // the list the first tab saved, so an existing value is left alone.
  await context.addInitScript((seed) => {
    if (!localStorage.getItem("grocer-demo-v1")) localStorage.setItem("grocer-demo-v1", seed);
  }, JSON.stringify(stateFor(list, extra)));
  await context.route("**/data/store-prices/*.json", (request) => {
    const name = decodeURIComponent(new URL(request.request().url()).pathname.split("/").pop());
    const storeId = name.replace(/\.json$/, "");
    const payload = files?.[storeId] ?? priceFile(storeId);
    if (route) return route(request, storeId, payload);
    return request.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
  });
  // No third-party requests: an empty stylesheet and a transparent image keep
  // the console clean, so a real app error is not hidden by network noise.
  await context.route("https://fonts.googleapis.com/**", (request) =>
    request.fulfill({ status: 200, contentType: "text/css", body: "" })
  );
  await context.route("https://fonts.gstatic.com/**", (request) => request.abort());
  await context.route("https://a.fsimg.co.nz/**", (request) =>
    request.fulfill({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAAAAACw=", "base64") })
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${String(error).split("\n")[0]}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text().slice(0, 160)}`);
  });
  return { context, page, errors };
}

async function boot(page, hash = "") {
  await page.goto(`${BASE}${hash}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 25000 });
  await page.waitForSelector("#product-grid li.product, #list-items .list-item", { timeout: 25000 });
}

async function totals(page) {
  return text(await page.locator("#totals").innerText());
}

async function shot(page, name) {
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function showList(page) {
  const tab = page.locator('[data-tab="list"]');
  // The bottom tab bar is hidden on a wide screen, where the list panel is
  // already on the page.
  if (await tab.isVisible()) await tab.click();
  await page.waitForSelector("#list-items, #empty-list", { timeout: 10000 });
}

async function openMilk(page) {
  await page.fill("#search", "Anchor Blue Milk");
  await page.waitForSelector('#product-grid [data-product="milk-2l"]', { timeout: 15000 });
  await page.locator('#product-grid [data-product="milk-2l"]').click();
  await page.waitForSelector("#product-dialog[open]", { timeout: 8000 });
}

const sharedPayload = (list) =>
  Buffer.from(JSON.stringify({ v: 1, l: list, p: [], s: [] }), "utf8").toString("base64url");

/* ---------- run ---------- */

const browser = await chromium.launch();
const runStart = Date.now();

try {
  /* ================= Phase 1: startup ================= */
  {
    const { page, errors } = await newPage(browser, {
      files: {
        [A_ID]: priceFile(A_ID, { deals: { "milk-2l": [CLUB, MULTI] } }),
        [B_ID]: priceFile(B_ID, { deals: { "milk-2l": [CLUB, MULTI] } }),
      },
    });
    await boot(page);
    record("startup: catalogue renders", (await page.locator("#product-grid li.product").count()) >= 50);
    record("startup: splash removed", (await page.locator("#splash").count()) === 0);
    const storeText = text(await page.locator("#store-list").innerText());
    record(
      "startup: two branches priced",
      storeText.includes(BRANCH_A.branch) && storeText.includes(BRANCH_B.branch),
      storeText.slice(0, 70)
    );
    const pill = text(await page.locator("#price-freshness-date").innerText());
    record("startup: pill shows the oldest branch date", /8 Dec/.test(pill), pill);
    record("startup: stale banner is visible", await page.locator("#stale-banner").isVisible());
    record("startup: no console errors", errors.length === 0, errors.slice(0, 2).join(" | "));
    await shot(page, "desktop-startup");
    await page.context().close();
  }

  /* ================= Phase 3: journey ================= */
  {
    const { page, context, errors } = await newPage(browser, {
      list: [],
      files: {
        [A_ID]: priceFile(A_ID, { deals: { "milk-2l": [CLUB, MULTI] } }),
        [B_ID]: priceFile(B_ID, { deals: { "milk-2l": [CLUB, MULTI] } }),
      },
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await boot(page);

    await page.fill("#search", "Anchor Blue Milk");
    await page.waitForSelector('#product-grid [data-product="milk-2l"]', { timeout: 15000 });
    record("journey: search finds the product", true);

    await page.locator('#product-grid [data-product="milk-2l"]').click();
    await page.waitForSelector("#product-dialog[open]", { timeout: 8000 });
    const dialog = text(await page.locator("#dialog-content").innerText());
    const rows = await page.locator("#dialog-content table tbody tr").count();
    record("journey: dialog compares two branches", rows === 2, `${rows} rows`);
    record("journey: dialog states the multi-buy", /2 for \$9\.00/.test(dialog));
    record("journey: dialog rates are labelled", /at this price/.test(dialog) && /when you buy 2/.test(dialog));
    await shot(page, "desktop-dialog");

    await page.locator('#dialog-content [data-add="milk-2l"]').click();
    await page.waitForFunction(() => document.querySelectorAll("#list-items .list-item").length === 1);
    record("journey: add to list works", true);

    await showList(page);
    await page.waitForSelector("#list-items .list-item", { timeout: 8000 });
    const before = await totals(page);
    await page.locator('#list-items [data-step="1"]').first().click();
    await page.waitForFunction(() => /\$9\.00/.test(document.getElementById("totals")?.innerText || ""), null, { timeout: 8000 });
    const after = await totals(page);
    record("journey: quantity change re-prices the line", after.includes("$9.00"), `${before.slice(0, 34)} → ${after.slice(0, 34)}`);
    record("journey: total savings shown", /save|saving/i.test(after), after.slice(0, 80));
    record("journey: unit rate follows the deal", /2\.25\/1L/.test(text(await page.locator("#list-items").innerText())));

    await page.locator("#copy-list-link").click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    record("journey: share link is produced", /#list=/.test(link), link.slice(0, 40));

    // A shared link opens as a full page load in a new tab, as a real receiver
    // would see it. Changing only the hash on the current page does not boot
    // the app again.
    const receiver = sharedPayload([["milk-2l", 1], ["eggs-12", 2]]);
    const receiverPage = await context.newPage();
    receiverPage.on("pageerror", (error) => errors.push(`pageerror: ${String(error).split("\n")[0]}`));
    receiverPage.on("console", (message) => {
      if (message.type() === "error") errors.push(`console: ${message.text().slice(0, 160)}`);
    });
    await receiverPage.goto(`${BASE}#list=${receiver}`, { waitUntil: "domcontentloaded" });
    await receiverPage.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 20000 });
    await receiverPage.waitForFunction(
      () => /Shared list added/.test(document.getElementById("toast-message")?.textContent || ""),
      null,
      { timeout: 10000 }
    );
    const merged = await receiverPage.evaluate(() => {
      const current = JSON.parse(localStorage.getItem("grocer-demo-v1"));
      return {
        milk: current.list.find((row) => row.id === "milk-2l")?.qty,
        eggs: current.list.some((row) => row.id === "eggs-12"),
      };
    });
    record("journey: shared list merges into the saved list", merged.eggs === true, JSON.stringify(merged));
    record("journey: quantity merges instead of replacing", merged.milk === 3, `qty ${merged.milk}`);

    await receiverPage.locator("#toast-action").click();
    await receiverPage.waitForTimeout(400);
    const undone = await receiverPage.evaluate(() => {
      const current = JSON.parse(localStorage.getItem("grocer-demo-v1"));
      return {
        milk: current.list.find((row) => row.id === "milk-2l")?.qty,
        eggs: current.list.some((row) => row.id === "eggs-12"),
      };
    });
    record("journey: Undo restores the saved list", undone.milk === 2 && undone.eggs === false, JSON.stringify(undone));
    record("journey: no console errors", errors.length === 0, errors.slice(0, 2).join(" | "));
    await page.context().close();
  }

  /* ================= Phase 4: price accuracy ================= */

  async function basket(list, deals, extra = {}, filesOverride, options = {}) {
    const { page } = await newPage(browser, {
      width: options.width || 1280,
      list,
      extra,
      files:
        filesOverride ||
        {
          [A_ID]: priceFile(A_ID, { deals }),
          [B_ID]: priceFile(B_ID, { deals }),
        },
    });
    await boot(page);
    await showList(page);
    await page.waitForTimeout(500);
    const total = await totals(page);
    const rows = text(await page.locator("#list-items").innerText());
    await page.context().close();
    return { total, rows };
  }

  {
    const standard = await basket([{ id: "milk-2l", qty: 1 }], {});
    record("price: shelf price at one unit", standard.total.includes("$5.00"), standard.total.slice(0, 60));
  }
  {
    const multi = await basket([{ id: "milk-2l", qty: 2 }], { "milk-2l": [MULTI] });
    record("price: multi-buy applies at its quantity", multi.total.includes("$9.00"), multi.total.slice(0, 60));
  }
  {
    const club = await basket([{ id: "milk-2l", qty: 2 }], { "milk-2l": [CLUB] }, { clubCard: true });
    record("price: club price needs and uses the card", club.total.includes("$8.40"), club.total.slice(0, 60));
  }
  {
    const overlap = await basket([{ id: "milk-2l", qty: 2 }], { "milk-2l": [CLUB, MULTI] });
    record("price: overlapping offers pick the usable one", overlap.total.includes("$9.00"), overlap.total.slice(0, 60));
  }
  {
    const limited = await basket([{ id: "milk-2l", qty: 4 }], { "milk-2l": [[2, 900, 0, 3, "2 for $9.00, limit 3", "limit", 0]] });
    record("price: quantity limit caps the discount", limited.total.includes("$19.00"), limited.total.slice(0, 60));
  }
  {
    const pooled = await basket(
      [{ id: "milk-2l", qty: 1 }, { id: "eggs-12", qty: 2 }],
      { "milk-2l": [MIX], "eggs-12": [MIX] }
    );
    record("price: pooled offer prices both products", pooled.total.includes("$12.00"), pooled.total.slice(0, 60));
  }
  {
    const unit = await basket([{ id: "milk-2l", qty: 2 }], { "milk-2l": [MULTI] });
    record("price: unit price follows the deal", /2\.25\/1L/.test(unit.rows), unit.rows.slice(0, 80));
  }
  {
    const missing = await newPage(browser, {
      list: [{ id: "milk-2l", qty: 1 }],
      files: { [A_ID]: priceFile(A_ID) },
      route: (request, storeId) =>
        storeId === B_ID
          ? request.fulfill({ status: 404, body: "not found" })
          : request.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(priceFile(storeId)) }),
    });
    await boot(missing.page);
    await showList(missing.page);
    await missing.page.waitForTimeout(600);
    const total = await totals(missing.page);
    record("price: a missing branch price is not invented", total.includes("$5.00") && !total.includes("$11"), total.slice(0, 70));
    record("price: no page errors for a failed branch", !missing.errors.some((line) => line.startsWith("pageerror")), missing.errors.slice(0, 1).join(""));
    await missing.page.context().close();
  }
  {
    let first = true;
    const retry = await newPage(browser, {
      list: [{ id: "milk-2l", qty: 1 }],
      files: { [A_ID]: priceFile(A_ID) },
      route: (request, storeId, payload) => {
        if (first) {
          first = false;
          return request.fulfill({ status: 503, body: "unavailable" });
        }
        return request.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
      },
    });
    await boot(retry.page);
    await retry.page.reload({ waitUntil: "domcontentloaded" });
    await retry.page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 20000 });
    await showList(retry.page);
    await retry.page.waitForTimeout(800);
    record("price: a reload recovers from a failed price request", (await totals(retry.page)).includes("$5.00"));
    await retry.page.context().close();
  }

  /* ================= Phase 2: mobile ================= */
  for (const viewport of [
    { width: 390, height: 844, label: "390x844" },
    { width: 375, height: 812, label: "375x812" },
    { width: 430, height: 932, label: "430x932" },
  ]) {
    const phone = await newPage(browser, {
      width: viewport.width,
      height: viewport.height,
      list: [],
      files: { [A_ID]: priceFile(A_ID, { deals: { "milk-2l": [MULTI] } }), [B_ID]: priceFile(B_ID) },
    });
    await boot(phone.page);
    const overflow = await phone.page.evaluate(() => {
      const width = window.innerWidth;
      const wide = [...document.querySelectorAll("*")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.right > width + 1 || r.left < -1;
        })
        .slice(0, 3)
        .map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.className || "").trim().split(/\s+/).join(".")}`);
      return { amount: document.documentElement.scrollWidth - width, wide };
    });
    record(
      `mobile ${viewport.label}: no horizontal overflow`,
      overflow.amount <= 1,
      `${overflow.amount}px${overflow.wide.length ? ` — ${overflow.wide.join(", ")}` : ""}`
    );
    record(`mobile ${viewport.label}: tab bar visible`, await phone.page.locator(".app-tabs").isVisible());

    for (const tab of ["list", "stores", "catalog"]) {
      await phone.page.locator(`[data-tab="${tab}"]`).click();
      await phone.page.waitForTimeout(200);
    }
    record(`mobile ${viewport.label}: navigation switches panels`, await phone.page.locator('[data-tab="catalog"][aria-pressed="true"]').isVisible());

    await phone.page.fill("#search", "milk");
    await phone.page.waitForTimeout(500);
    const cards = await phone.page.locator("#product-grid li.product").count();
    record(`mobile ${viewport.label}: search returns cards`, cards > 0, `${cards} cards`);
    const cardBox = await phone.page.locator("#product-grid li.product").first().boundingBox();
    record(`mobile ${viewport.label}: product card fits`, !!cardBox && cardBox.width <= viewport.width, `${Math.round(cardBox?.width || 0)}px`);

    await phone.page.locator('#product-grid [data-product="milk-2l"]').first().click();
    await phone.page.waitForSelector("#product-dialog[open]", { timeout: 8000 });
    const dialogBox = await phone.page.locator("#product-dialog").boundingBox();
    record(
      `mobile ${viewport.label}: dialog fits the screen`,
      !!dialogBox && dialogBox.width <= viewport.width + 1 && dialogBox.x >= -1,
      `${Math.round(dialogBox?.width || 0)}x${Math.round(dialogBox?.height || 0)}`
    );
    await shot(phone.page, `mobile-${viewport.label}-dialog`);
    await phone.page.keyboard.press("Escape");

    await phone.page.locator('[data-tab="catalog"]').click();
    await phone.page.locator('#product-grid [data-add="milk-2l"]').first().click();
    await phone.page.waitForTimeout(500);
    await showList(phone.page);
    await phone.page.waitForTimeout(500);
    const rows = await phone.page.locator("#list-items .list-item").count();
    const basketTotal = await totals(phone.page);
    record(`mobile ${viewport.label}: basket and list work`, rows >= 1 && basketTotal.includes("$"), `${rows} rows, ${basketTotal.slice(0, 40)}`);
    const toastFit = await phone.page.evaluate(() => {
      const toast = document.getElementById("toast");
      if (!toast.classList.contains("is-on")) return { on: false };
      const t = toast.getBoundingClientRect();
      const overlaps = (r) => !(t.right <= r.left || t.left >= r.right || t.bottom <= r.top || t.top >= r.bottom);
      return {
        on: true,
        totals: overlaps(document.getElementById("totals").getBoundingClientRect()),
        tabs: overlaps(document.querySelector(".app-tabs").getBoundingClientRect()),
      };
    });
    record(
      `mobile ${viewport.label}: toast keeps totals readable`,
      toastFit.on && !toastFit.totals && !toastFit.tabs,
      !toastFit.on ? "toast not showing" : toastFit.totals ? "toast overlaps totals" : toastFit.tabs ? "toast overlaps tabs" : "no overlap"
    );
    const searchFont = await phone.page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("search")).fontSize));
    record(`mobile ${viewport.label}: search input is at least 16px`, searchFont >= 16, `${searchFont}px`);
    await shot(phone.page, `mobile-${viewport.label}-list`);
    await phone.page.context().close();
  }

  /* ================= Phase 5: accessibility ================= */
  {
    const a11y = await newPage(browser, {
      files: { [A_ID]: priceFile(A_ID, { deals: { "milk-2l": [MULTI] } }), [B_ID]: priceFile(B_ID) },
    });
    const { page } = a11y;
    await boot(page);

    await page.locator("body").click({ position: { x: 5, y: 5 } });
    const order = [];
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("Tab");
      order.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          if (!el) return "";
          return el.id || el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 24) || el.tagName;
        })
      );
    }
    record("a11y: keyboard reaches controls", order.filter(Boolean).length >= 5, order.join(" > "));

    await page.focus("#search");
    const focusStyle = await page.evaluate(() => {
      const el = document.getElementById("search");
      const style = getComputedStyle(el);
      return { outline: style.outlineStyle, width: style.outlineWidth, shadow: style.boxShadow };
    });
    record(
      "a11y: focus is visible on the search input",
      focusStyle.outline !== "none" || focusStyle.shadow !== "none",
      JSON.stringify(focusStyle)
    );

    await openMilk(page);
    let inside = false;
    try {
      await page.waitForFunction(
        () => {
          const active = document.activeElement;
          return active && (active.id === "product-dialog" || !!active.closest("#product-dialog"));
        },
        null,
        { timeout: 2000 }
      );
      inside = true;
    } catch {}
    record(
      "a11y: focus moves into the dialog",
      inside,
      await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName || "none")
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#product-dialog")?.open);
    const returned = await page.evaluate(() => document.activeElement?.getAttribute("data-product") || document.activeElement?.id);
    record("a11y: Escape closes the dialog and returns focus", returned === "milk-2l" || returned === "search", String(returned));

    const names = await page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll("button")) {
        // A hidden control (the empty did-you-mean button, for example) is not
        // announced, so it does not need a name.
        if (el.offsetParent === null) continue;
        const name = (el.getAttribute("aria-label") || el.textContent || "").trim();
        if (!name) bad.push(el.outerHTML.slice(0, 60));
      }
      return bad;
    });
    record("a11y: every button has an accessible name", names.length === 0, names.slice(0, 2).join(" | "));
    record(
      "a11y: dialog and totals expose labels",
      await page.evaluate(() => {
        const dialog = document.getElementById("product-dialog");
        const totals = document.getElementById("totals");
        return Boolean(dialog.getAttribute("aria-labelledby")) && totals.getAttribute("aria-live") === "polite";
      })
    );

    const contrast = await page.evaluate(() => {
      const parse = (color) => (color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = ([r, g, b]) => {
        const channel = (value) => {
          const v = value / 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const background = (el) => {
        let node = el;
        while (node) {
          const color = getComputedStyle(node).backgroundColor;
          if (color && !/rgba?\(0, 0, 0, 0\)/.test(color)) return parse(color);
          node = node.parentElement;
        }
        return [255, 255, 255];
      };
      const out = [];
      for (const selector of ["body", ".app-tab__label", "#totals", "#search"]) {
        const el = document.querySelector(selector);
        if (!el) continue;
        const fg = parse(getComputedStyle(el).color);
        const bg = background(el);
        const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
        out.push({ selector, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100 });
      }
      return out;
    });
    const low = contrast.filter((entry) => entry.ratio < 4.5);
    record("a11y: measured text contrast meets 4.5:1", low.length === 0, JSON.stringify(contrast));
    await shot(page, "desktop-a11y");
    await page.context().close();
  }
} catch (error) {
  console.error("SUITE_ERROR", error?.stack || error);
  try {
    const pages = browser.contexts().flatMap((context) => context.pages());
    if (pages[0]) await pages[0].screenshot({ path: path.join(SHOTS, "failure.png") });
  } catch {}
  process.exitCode = 1;
} finally {
  await browser.close();
}

const failures = results.filter((result) => !result.ok);
const seconds = ((Date.now() - runStart) / 1000).toFixed(1);
console.log(`\n${results.length - failures.length}/${results.length} checks passed in ${seconds}s`);
if (failures.length) {
  console.log("Failures:");
  for (const failure of failures) console.log(`  - ${failure.name}${failure.detail ? `: ${failure.detail}` : ""}`);
  process.exitCode = 1;
}
