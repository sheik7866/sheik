/*
  Week 1 money-path regression tests (roadmap 1.1).

  Each test prices a fixed basket with recorded shelf prices, so no network,
  catalogue or random data is involved. They cover the arithmetic the product
  exists for: multi-buy thresholds, limits, club gating, assorted pooling,
  specials-only stores and the deal-selection defect in PRICE-01.
*/

import test from "node:test";
import assert from "node:assert/strict";
import { boot, baseState } from "./helpers/app-harness.mjs";

/* A real directory entry, so app.js builds it through branchStore() exactly as
   it builds a production branch. It is not one of the four base stores, so its
   own price file and deals are the source. */
const TEST_BRANCH = {
  id: "branch-1",
  brand: "pns",
  branch: "Test",
  region: "NI",
  address: "",
  city: "",
  url: "",
  priceCount: 10,
  checkedAt: "2026-12-09",
};
const STORE_ID = "pns:branch-1";

function withBranch({ prices = {}, deals = {}, clubCard = false, list } = {}) {
  const seed = baseState({
    stores: [STORE_ID],
    clubCard,
    list: list || [],
    prices,
  });
  const harness = boot(seed, { stores: [TEST_BRANCH] });
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", ${JSON.stringify({
      status: "ready",
      prices: {},
      deals,
      checkedAt: "2026-12-09",
      units: {},
    })});`
  );
  return harness;
}

const at = (price) => ({ price, at: "2026-12-09" });

test("a multi-buy applies in whole groups and leaves the remainder at shelf price", () => {
  const { run } = withBranch({
    prices: { [`milk-2l|${STORE_ID}`]: at(5) },
    deals: { "milk-2l": [2, 900, 0, 0, "2 for $9", "promo-1", 0] },
  });

  const one = run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 1)`);
  const two = run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2)`);
  const three = run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 3)`);

  assert.equal(one.total, 5, "one unit must not get the multi-buy");
  assert.equal(one.dealApplied, false);
  assert.equal(two.total, 9, "two units make one group");
  assert.equal(two.dealUnits, 2);
  assert.equal(three.total, 14, "three units are one group plus one shelf unit");
  assert.equal(three.dealRemainder, 1);
});

test("a multi-buy limit caps the discounted units", () => {
  const { run } = withBranch({
    prices: { [`milk-2l|${STORE_ID}`]: at(5) },
    deals: { "milk-2l": [2, 900, 0, 3, "2 for $9, limit 3", "promo-1", 0] },
  });

  const six = run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 6)`);

  assert.equal(six.dealUnits, 2, "only one whole group fits inside a limit of 3");
  assert.equal(six.total, 29, "one $9 group plus 4 units at the $5 shelf price");
});

test("a club price never enters the basket with the card switched off", () => {
  const deal = { "milk-2l": [1, 420, 1, 0, "Club $4.20", "promo-club", 0] };
  const prices = { [`milk-2l|${STORE_ID}`]: at(5) };
  const off = withBranch({ prices, deals: deal, clubCard: false });
  const on = withBranch({ prices, deals: deal, clubCard: true });

  assert.equal(
    off.run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2)`).total,
    10
  );
  assert.equal(
    on.run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2)`).total,
    8.4
  );
});

/* PRICE-01: the branch lists a club single and a multi-buy. With the card off
   the multi-buy is the offer the shopper can use, so the basket must take it. */
test("a usable multi-buy is not hidden by a club-only offer", () => {
  const { run } = withBranch({
    prices: { [`milk-2l|${STORE_ID}`]: at(5) },
    deals: {
      "milk-2l": [
        [1, 450, 1, 0, "Club 1 for $4.50", "promo-club", 0],
        [2, 900, 0, 0, "2 for $9", "promo-multi", 0],
      ],
    },
    clubCard: false,
  });

  const basket = run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2)`);

  assert.equal(basket.total, 9, "club card off must still apply the multi-buy");
  assert.equal(basket.dealApplied, true);
  assert.equal(basket.deal.club, false);
  assert.equal(basket.clubDealAvailable, true, "the club offer is still advertised");
});

/* A club-only offer must stay visible on the card even when the switch is off,
   so a shopper can see what the card would save before turning it on. */
test("a club-only offer is still shown when the card is off", () => {
  const { run } = withBranch({
    prices: { [`milk-2l|${STORE_ID}`]: at(5) },
    deals: { "milk-2l": [1, 420, 1, 0, "Club $4.20", "promo-club", 0] },
    clubCard: false,
  });

  const shown = run(`storeDealFor("milk-2l", STORE_MAP.get("${STORE_ID}"))`);
  assert.equal(shown.club, true);
  assert.equal(
    run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2)`).total,
    10,
    "showing the offer must not charge it"
  );
});

test("with the card on, the cheaper of the two offers applies", () => {
  const { run } = withBranch({
    prices: { [`milk-2l|${STORE_ID}`]: at(5) },
    deals: {
      "milk-2l": [
        [1, 420, 1, 0, "Club $4.20", "promo-club", 0],
        [2, 900, 0, 0, "2 for $9", "promo-multi", 0],
      ],
    },
    clubCard: true,
  });

  assert.equal(
    run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2)`).total,
    8.4
  );
});

test("an assorted multi-buy pools units across products and the parts sum exactly", () => {
  const { run } = withBranch({
    prices: {
      [`milk-2l|${STORE_ID}`]: at(5),
      [`eggs-12|${STORE_ID}`]: at(5),
    },
    deals: {
      "milk-2l": [3, 1200, 0, 0, "3 for $12", "promo-mix", 1],
      "eggs-12": [3, 1200, 0, 0, "3 for $12", "promo-mix", 1],
    },
    list: [
      { id: "milk-2l", qty: 2 },
      { id: "eggs-12", qty: 1 },
    ],
  });

  const lines = run(`basketPricingAtStore(STORE_MAP.get("${STORE_ID}"))`);
  const total = lines.reduce((sum, line) => sum + (line.total || 0), 0);
  const groups = run(`assortedGroups(basketPricingAtStore(STORE_MAP.get("${STORE_ID}")))`);

  assert.equal(Math.round(total * 100) / 100, 12, "three units make one shared group");
  assert.equal(groups.length, 1);
  assert.equal(groups[0].promoUnits, 3);
  assert.equal(groups[0].savings, 3);
});

test("a store with one unpriced line is not available for the whole shop", () => {
  const { run } = withBranch({
    prices: { [`milk-2l|${STORE_ID}`]: at(5) },
    list: [
      { id: "milk-2l", qty: 1 },
      { id: "eggs-12", qty: 1 },
    ],
  });

  const totals = run(`listTotals()`);

  assert.equal(totals.rows[0].missing, 1);
  assert.equal(totals.rows[0].available, false);
  assert.equal(totals.hasAvailable, false);
});

test("a specials-only store never enters basket totals", () => {
  const seed = baseState({
    stores: ["paknsave"],
    list: [{ id: "milk-2l", qty: 2 }],
    prices: { "milk-2l|paknsave": at(5) },
  });
  const { run } = boot(seed);
  run(`STORE_MAP.get("paknsave").specialsOnly = true;`);

  const totals = run(`listTotals()`);

  assert.equal(totals.rows[0].specialsOnly, true);
  assert.equal(totals.rows[0].available, false);
  assert.equal(run(`splitPlan()`), null, "the split plan must ignore specials-only stores");
});
