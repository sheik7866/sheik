#!/usr/bin/env node
/*
  Verify the committed price data without changing it.

  The live pull is blocked from some networks by a Cloudflare challenge. This
  script is the stable alternative: it checks what the nightly refresh actually
  published — dates, branch coverage and the deal shape — and fails on a
  malformed or missing file. It reads only; it never writes to data/.

  Usage:
    node scripts/verify-price-data.mjs
    node scripts/verify-price-data.mjs --strict   (also fail when data is stale)
*/

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const STRICT = process.argv.includes("--strict");
const STALE_DAYS = 2;

function loadWindow(relative, globalName) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, relative), "utf8"), sandbox, {
    filename: relative,
  });
  return sandbox.window[globalName];
}

const catalogue = loadWindow("data/catalogue.js", "GROCER_CATALOGUE");
const directory = loadWindow("data/stores.js", "GROCER_STORES");
if (!catalogue?.items || !Array.isArray(directory?.stores)) {
  throw new Error("could not load the catalogue or branch directory");
}

const problems = [];
const warnings = [];
const day = (value) => String(value || "").slice(0, 10);
const daysOld = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Pacific/Auckland" });
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86400000);
};

/* Deal shape: one tuple per product in older files, a list of tuples in newer
   ones. Each tuple must have seven fields and real numbers. */
let deals = 0;
let malformed = 0;
let multiOfferProducts = 0;
for (const [zoneName, zone] of Object.entries(catalogue.zones || {})) {
  for (const [sku, raw] of Object.entries(zone.deals || {})) {
    const list = Array.isArray(raw) && Array.isArray(raw[0]) ? raw : raw ? [raw] : [];
    if (list.length === 0) {
      malformed += 1;
      problems.push(`${zoneName}/${sku}: empty deal value`);
      continue;
    }
    if (list.length > 1) multiOfferProducts += 1;
    for (const tuple of list) {
      const ok =
        Array.isArray(tuple) &&
        tuple.length === 7 &&
        Number.isInteger(Number(tuple[0])) &&
        Number(tuple[0]) >= 1 &&
        Number(tuple[1]) > 0;
      if (!ok) {
        malformed += 1;
        problems.push(`${zoneName}/${sku}: malformed tuple ${JSON.stringify(tuple).slice(0, 60)}`);
        continue;
      }
      deals += 1;
    }
  }
}

/* Branch files: every non-base branch in the directory must have its own file,
   and each file must carry a date. */
const baseStoreIds = new Set(
  Object.values(catalogue.zones || {})
    .map((zone) => zone.storeId)
    .filter(Boolean)
);
const branches = directory.stores.filter((store) => !baseStoreIds.has(store.id));
const priceDir = path.join(ROOT, "data/store-prices");
const files = fs.existsSync(priceDir)
  ? fs.readdirSync(priceDir).filter((name) => name.endsWith(".json"))
  : [];
const fileIds = new Set(files.map((name) => name.replace(/\.json$/, "")));
const missing = branches.filter((store) => !fileIds.has(store.id));
if (missing.length) {
  problems.push(`${missing.length} branches have no price file`);
}

let oldest = "";
let newest = "";
let fileDeals = 0;
let fileMalformed = 0;
for (const name of files) {
  const file = JSON.parse(fs.readFileSync(path.join(priceDir, name), "utf8"));
  const date = day(file.checkedAt);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) problems.push(`${name}: no checkedAt date`);
  if (!oldest || date < oldest) oldest = date;
  if (!newest || date > newest) newest = date;
  for (const [sku, raw] of Object.entries(file.deals || {})) {
    const list = Array.isArray(raw) && Array.isArray(raw[0]) ? raw : raw ? [raw] : [];
    if (!list.length) {
      fileMalformed += 1;
      problems.push(`${name}/${sku}: empty deal value`);
      continue;
    }
    for (const tuple of list) {
      if (!Array.isArray(tuple) || tuple.length !== 7) {
        fileMalformed += 1;
        problems.push(`${name}/${sku}: malformed tuple`);
      } else {
        fileDeals += 1;
      }
    }
  }
}

const catalogueDay = day(catalogue.fetchedAt);
const age = daysOld(oldest || catalogueDay);
if (age !== null && age > STALE_DAYS) {
  const message = `oldest price data is ${age} days old (${oldest || catalogueDay})`;
  (STRICT ? problems : warnings).push(message);
}

console.log(
  JSON.stringify(
    {
      catalogue: { fetchedAt: catalogueDay, products: catalogue.items.length },
      branches: { directory: branches.length, files: files.length, missing: missing.length },
      deals: {
        catalogueTuples: deals,
        branchTuples: fileDeals,
        productsWithMoreThanOne: multiOfferProducts,
        malformed: malformed + fileMalformed,
      },
      dates: { oldest, newest, ageDays: age },
      warnings,
    },
    null,
    2
  )
);

if (problems.length) {
  console.error(`FAIL  ${problems.length} problem(s):`);
  for (const problem of problems.slice(0, 20)) console.error(`  - ${problem}`);
  process.exitCode = 1;
} else {
  console.log(`PASS  price data is well formed${warnings.length ? ` (${warnings.length} warning)` : ""}`);
}
