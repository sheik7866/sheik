/*
  Week 1: PRICE-02 and PRICE-09 regressions.

  The header date came from the Foodstuffs catalogue only, so a stale chain
  could sit under a today's date. The label must describe the oldest dataset it
  summarises, and "last successful price check" must not report the newest
  branch while another one is older.

  It must also use the Auckland calendar day and the real check time. A UTC
  check at 2026-12-07T17:27:14Z happened on 8 December at 6:27 am in Auckland;
  slicing the UTC date printed 7 December, and turning that date into midnight
  UTC printed a fake 1:00 pm.
*/

import test from "node:test";
import assert from "node:assert/strict";
import { boot, baseState } from "./helpers/app-harness.mjs";

const FOODSTUFFS = {
  id: "branch-1",
  brand: "pns",
  branch: "Test",
  region: "NI",
  url: "",
  priceCount: 10,
};
const WOOLWORTHS = {
  id: "5001",
  brand: "wow",
  branch: "Test Woolworths",
  region: "NI",
  url: "",
  priceCount: 10,
  checkedAt: "2026-12-07T16:43:00Z",
};

function withBranchDates() {
  const harness = boot(baseState({ stores: ["pns:branch-1", "wow:5001"] }), {
    stores: [FOODSTUFFS, WOOLWORTHS],
  });
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", { status: "ready", prices: {}, deals: {}, checkedAt: "2026-12-08T17:24:00Z" });`
  );
  return harness;
}

test("the header date is the oldest selected dataset, not the newest", () => {
  const { run } = withBranchDates();

  const dates = JSON.parse(JSON.stringify(run(`priceDataDates()`)));
  // Both checks are after midnight UTC, so each lands on the next Auckland day.
  assert.deepEqual(dates.sort(), ["2026-12-08", "2026-12-09"]);
  assert.equal(run(`priceRefreshDate()`), "2026-12-08");
});

test("a branch whose price file has not loaded does not date the header", () => {
  const harness = boot(baseState({ stores: ["pns:branch-1"] }), { stores: [FOODSTUFFS] });
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", { status: "loading", prices: {}, deals: {}, checkedAt: "2026-12-01T00:00:00Z" });`
  );

  assert.deepEqual(
    JSON.parse(JSON.stringify(harness.run(`priceDataDates()`))),
    [],
    "an unloaded branch file must not claim a freshness date"
  );
});

test("the check label reports the oldest branch check, not the newest", () => {
  const { run } = withBranchDates();

  const label = run(`priceCheckLabel()`);
  assert.match(label, /8 Dec 2026/, `expected the older Auckland check date, got "${label}"`);
  assert.match(label, /5:43\s*am/i, `expected the real check time, got "${label}"`);
  assert.doesNotMatch(label, /1:00\s*pm/i, `the label must not invent a time, got "${label}"`);
});

test("a stale Foodstuffs catalogue still reads as shelf prices", () => {
  const harness = boot(baseState({ stores: ["pns:branch-1"] }), { stores: [FOODSTUFFS] });
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", { status: "ready", prices: {}, deals: {}, checkedAt: "2026-12-07T17:24:00Z" });`
  );
  harness.run(`todayIso = () => "2026-12-10"`);

  harness.run(`renderPriceFreshness()`);
  assert.equal(harness.elementFor("price-freshness-label").textContent, "Shelf prices");
  assert.match(harness.elementFor("stale-banner").textContent, /Shelf prices are from 8 Dec 2026/);
  assert.doesNotMatch(harness.elementFor("stale-banner").textContent, /Woolworths/);
  assert.match(
    harness.elementFor("price-freshness").title,
    /every night after midnight/,
    "a shelf-price tooltip keeps the catalogue's clock"
  );
  assert.doesNotMatch(harness.elementFor("price-freshness").title, /Grocer/);
});

test("the pill and info line show the Auckland date and real check time", () => {
  const liveCheck = "2026-12-07T17:27:14.000Z";
  const harness = boot(baseState({ stores: ["wow:5001"] }), {
    stores: [{ ...WOOLWORTHS, checkedAt: liveCheck }],
  });
  harness.run(`todayIso = () => "2026-12-10"`);

  const label = harness.run(`priceCheckLabel()`);
  assert.match(label, /8 Dec 2026/, `expected the Auckland date, got "${label}"`);
  assert.match(label, /6:27\s*am/i, `expected the real check time, got "${label}"`);
  assert.doesNotMatch(label, /1:00\s*pm/i, `the label must not invent a time, got "${label}"`);

  harness.run(`renderPriceFreshness()`);
  assert.equal(harness.elementFor("price-freshness-date").textContent, "8 Dec");
  assert.equal(harness.elementFor("price-freshness-age").textContent, "· 2 days old");
  assert.equal(
    harness.elementFor("price-freshness-label").textContent,
    "Woolworths prices",
    "the pill must name the stale chain"
  );
  assert.match(
    harness.elementFor("stale-banner").textContent,
    /Woolworths prices are from 8 Dec 2026 — 2 days old/,
    "the stale banner must name the chain and agree with the pill"
  );
  assert.doesNotMatch(
    harness.elementFor("stale-banner").textContent,
    /A price source/,
    "a single stale chain must be named"
  );
  const title = harness.elementFor("price-freshness").title;
  assert.match(
    title,
    /Woolworths prices come from Grocer's daily snapshot, which updates around 5 am NZ time/,
    `the tooltip must say when Woolworths data really updates, got "${title}"`
  );
  assert.doesNotMatch(
    title,
    /every night after midnight/,
    `a Woolworths tooltip must not claim the after-midnight clock, got "${title}"`
  );
});

test("a fresh Woolworths tooltip still says when Grocer updates its snapshot", () => {
  const harness = boot(baseState({ stores: ["wow:5001"] }), {
    stores: [{ ...WOOLWORTHS, checkedAt: "2026-12-07T17:27:14.000Z" }],
  });
  harness.run(`todayIso = () => "2026-12-08"`);
  harness.run(`renderPriceFreshness()`);

  const title = harness.elementFor("price-freshness").title;
  assert.match(title, /Grocer's daily snapshot/, `expected the Grocer clock, got "${title}"`);
  assert.doesNotMatch(title, /every night after midnight/);
  assert.equal(harness.elementFor("stale-banner").hidden, true);
});
