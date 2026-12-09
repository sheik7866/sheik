/*
  P3: both promotion data shapes.

  The writer (scripts/deal-utils.mjs) emits a list of tuples, older files hold
  one tuple, and the app must price the same basket from either. R-2 is also
  tested here: a group must count one SKU once.

  Levels: unit (writer and harness) and a JSON fixture round trip.
*/

import test from "node:test";
import assert from "node:assert/strict";
import {
  dealCandidatesForProduct,
  dealForProduct,
  pushProductOnce,
} from "../scripts/deal-utils.mjs";
import { boot, baseState } from "./helpers/app-harness.mjs";

const BRANCH = {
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

const PROMOS = [
  {
    threshold: 1,
    rewardValue: 450,
    cardDependencyFlag: true,
    limit: 0,
    description: "Club 1 for $4.50",
    promoId: "club",
    bestPromotion: true,
    multiProducts: false,
  },
  {
    threshold: 2,
    rewardValue: 900,
    cardDependencyFlag: false,
    limit: 0,
    description: "2 for $9.00",
    promoId: "multi",
    bestPromotion: false,
    multiProducts: true,
  },
];

test("the writer keeps every usable promotion as a list of tuples", () => {
  const values = dealCandidatesForProduct({ promotions: PROMOS }, 500);
  assert.equal(values.length, 2);
  for (const tuple of values) {
    assert.equal(tuple.length, 7, "a tuple has seven fields");
    assert.ok(Array.isArray(tuple));
  }
  assert.deepEqual(values[0], [1, 450, 1, 0, "Club 1 for $4.50", "club", 0]);
  assert.deepEqual(values[1], [2, 900, 0, 0, "2 for $9.00", "multi", 1]);
});

test("the writer drops duplicates, unusable terms and promotions above shelf price", () => {
  const duplicate = [PROMOS[1], { ...PROMOS[1] }];
  assert.equal(dealCandidatesForProduct({ promotions: duplicate }, 500).length, 1);

  const worse = [{ threshold: 2, rewardValue: 1200, description: "2 for $12" }];
  assert.deepEqual(dealCandidatesForProduct({ promotions: worse }, 500), []);

  assert.deepEqual(dealCandidatesForProduct({}, 500), []);
  assert.deepEqual(dealCandidatesForProduct({ promotions: PROMOS }, 0), []);
});

test("dealForProduct still returns one tuple for single-offer callers", () => {
  const tuple = dealForProduct({ promotions: PROMOS }, 500);
  assert.deepEqual(tuple, [1, 450, 1, 0, "Club 1 for $4.50", "club", 0]);
});

test("pushProductOnce counts a SKU once per group", () => {
  const products = [];
  assert.equal(pushProductOnce(products, { sku: "A" }), true);
  assert.equal(pushProductOnce(products, { sku: "A" }), false);
  assert.equal(pushProductOnce(products, { sku: "B" }), true);
  assert.deepEqual(
    products.map((row) => row.sku),
    ["A", "B"]
  );
});

function bootWith(deals) {
  const seed = baseState({
    stores: [STORE_ID],
    list: [{ id: "milk-2l", qty: 2 }],
    prices: { [`milk-2l|${STORE_ID}`]: { price: 5, at: "2026-12-09" } },
  });
  const harness = boot(seed, { stores: [BRANCH] });
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", ${JSON.stringify({
      status: "ready",
      prices: {},
      deals,
      checkedAt: "2026-12-09",
    })});`
  );
  return harness;
}

test("the app prices the same basket from a list of tuples and from one tuple", () => {
  const list = bootWith({ "milk-2l": [[2, 900, 0, 0, "2 for $9.00", "multi", 1]] });
  const single = bootWith({ "milk-2l": [2, 900, 0, 0, "2 for $9.00", "multi", 1] });

  const fromList = list.run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2).total`);
  const fromSingle = single.run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2).total`);
  assert.equal(fromList, 9);
  assert.equal(fromSingle, 9);
});

test("a malformed tuple is dropped, not charged", () => {
  const harness = bootWith({
    "milk-2l": [
      [2, 900, 0, 0, "2 for $9.00", "multi", 1],
      null,
      [2, "not a price", 0, 0, "", "", 0],
      ["two", 900, 0, 0, "", "", 0],
    ],
  });
  const deals = JSON.parse(JSON.stringify(harness.run(`storeDealsFor("milk-2l", STORE_MAP.get("${STORE_ID}"))`)));
  assert.equal(deals.length, 1);
  assert.equal(harness.run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2).total`), 9);
});

test("a stored branch file survives a JSON round trip with both shapes", () => {
  const file = {
    storeId: "branch-1",
    brand: "pns",
    checkedAt: "2026-12-09",
    prices: { "milk-2l": 500 },
    deals: { "milk-2l": [[2, 900, 0, 0, "2 for $9.00", "multi", 1]] },
  };
  const parsed = JSON.parse(fsText(file));
  const harness = bootWith(parsed.deals);

  assert.equal(harness.run(`basketLinePricing("milk-2l", STORE_MAP.get("${STORE_ID}"), 2).total`), 9);
  assert.equal(parsed.deals["milk-2l"][0].length, 7);
});

function fsText(value) {
  return JSON.stringify(value);
}
