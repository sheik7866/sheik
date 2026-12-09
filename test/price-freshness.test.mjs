/*
  Week 1: PRICE-02 and PRICE-09 regressions.

  The header date came from the Foodstuffs catalogue only, so a stale chain
  could sit under a today's date. The label must describe the oldest dataset it
  summarises, and "last successful price check" must not report the newest
  branch while another one is older.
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
  assert.deepEqual(dates.sort(), ["2026-12-07", "2026-12-08"]);
  assert.equal(run(`priceRefreshDate()`), "2026-12-07");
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
  assert.match(label, /7 Dec 2026/, `expected the older check date, got "${label}"`);
});
