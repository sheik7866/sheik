/*
  R-3: pooled promotion selection.

  A line can carry two offers. The display offer is the cheapest per unit (a
  club single, for example), but a shared multi-buy may still price two lines
  better together. Grouping used the display offer, so the line never joined.
  The fix groups on the cheapest shared offer, then applies the pool only when
  it beats what every line can get alone.

  Levels: unit (real app.js, real pricing functions).
*/

import test from "node:test";
import assert from "node:assert/strict";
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

function basket({ milkShelf, eggsShelf, milkClub, clubCard = true, multi = [2, 700] }) {
  const seed = baseState({
    stores: [STORE_ID],
    clubCard,
    list: [
      { id: "milk-2l", qty: 1 },
      { id: "eggs-12", qty: 1 },
    ],
    prices: {
      [`milk-2l|${STORE_ID}`]: { price: milkShelf, at: "2026-12-09" },
      [`eggs-12|${STORE_ID}`]: { price: eggsShelf, at: "2026-12-09" },
    },
  });
  const harness = boot(seed, { stores: [BRANCH] });
  const shared = [multi[0], multi[1], 0, 0, `${multi[0]} for $${(multi[1] / 100).toFixed(2)}`, "mix", 1];
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", ${JSON.stringify({
      status: "ready",
      prices: {},
      deals: {
        "milk-2l": milkClub ? [[1, milkClub, 1, 0, "Club", "club", 0], shared] : [shared],
        "eggs-12": [shared],
      },
      checkedAt: "2026-12-09",
    })});`
  );
  return harness;
}

const totalOf = (run) => {
  const lines = JSON.parse(JSON.stringify(run(`basketPricingAtStore(STORE_MAP.get("${STORE_ID}"))`)));
  return {
    total: Math.round(lines.reduce((sum, line) => sum + (line.total || 0), 0) * 100) / 100,
    grouped: lines.some((line) => line.grouped),
    groups: JSON.parse(JSON.stringify(run(`assortedGroups(basketPricingAtStore(STORE_MAP.get("${STORE_ID}")))`))),
  };
};

test("a cheaper club single does not stop the line joining a shared multi-buy", () => {
  // Club $3.20 alone, eggs $5.00 alone = $8.20. Pooled 2 for $7.00 is cheaper.
  const result = totalOf(basket({ milkShelf: 5, eggsShelf: 5, milkClub: 320 }).run);
  assert.equal(result.total, 7, "the shared offer must price both lines");
  assert.equal(result.grouped, true);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].promoUnits, 2);
});

test("a pool that would raise a line above its own club price is not applied", () => {
  // Club $2.50 + eggs $3.00 = $5.50, which beats 2 for $7.00.
  const harness = basket({ milkShelf: 5, eggsShelf: 3, milkClub: 250 });
  const result = totalOf(harness.run);
  assert.equal(result.total, 5.5, "the shopper keeps the cheaper club price");
  assert.equal(result.grouped, false);
  assert.equal(harness.run(`assortedGroups(basketPricingAtStore(STORE_MAP.get("${STORE_ID}"))).length`), 0);
});

test("a pooled line carries the unit rate it was charged", () => {
  const harness = basket({ milkShelf: 5, eggsShelf: 5, milkClub: 320 });
  const lines = JSON.parse(
    JSON.stringify(harness.run(`basketPricingAtStore(STORE_MAP.get("${STORE_ID}"))`))
  );
  const milk = lines.find((line) => line.productId === "milk-2l");
  assert.equal(milk.total, 3.5);
  assert.equal(milk.unit, 3.5, "a grouped line must carry its charged average");

  const receipt = JSON.parse(JSON.stringify(harness.run(`receiptGroups()`)));
  const row = receipt[0].lines.find((line) => line.product.id === "milk-2l");
  assert.equal(row.unit.display, "$0.18/100ml", "the receipt must not show the shelf rate");
  assert.equal(row.deal.multiProducts, true, "the line is labelled with the pooled offer");
});

test("with the card off the club single is ignored and the pool still applies", () => {
  const result = totalOf(basket({ milkShelf: 5, eggsShelf: 5, milkClub: 320, clubCard: false }).run);
  assert.equal(result.total, 7);
  assert.equal(result.grouped, true);
});
