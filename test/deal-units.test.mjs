/*
  PRICE-03: the unit rate beside a price must come from the price that applied.

  500 g is used in the audit example, but the demo staple milk-2l is a real
  product with a 2 L size, so the same defect is measured per 100 ml: $5.00
  shelf is $0.25/100ml, and "2 for $9.00" is $4.50 a unit, $0.22/100ml.

  Levels: unit (real app.js in the vm harness) and dialog markup.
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

function withBranch({ qty = 2 } = {}) {
  const seed = baseState({
    stores: [STORE_ID],
    clubCard: false,
    list: [{ id: "milk-2l", qty }],
    prices: { [`milk-2l|${STORE_ID}`]: { price: 5, at: "2026-12-09" } },
  });
  const harness = boot(seed, { stores: [BRANCH] });
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", ${JSON.stringify({
      status: "ready",
      prices: {},
      deals: { "milk-2l": [[2, 900, 0, 0, "2 for $9.00", "multi", 0]] },
      checkedAt: "2026-12-09",
    })});`
  );
  return harness;
}

test("a dealt list row shows the deal unit rate, not the shelf rate", () => {
  const { run } = withBranch({ qty: 2 });
  const item = JSON.parse(
    JSON.stringify(run(`listItemDetails({ id: "milk-2l", qty: 2 }, selectedStores(), false)`))
  );

  assert.equal(item.best.unit, 4.5);
  assert.equal(item.unit.display, "$0.22/100ml");
});

test("at quantity one the shelf rate stands", () => {
  const { run } = withBranch({ qty: 1 });
  const item = JSON.parse(
    JSON.stringify(run(`listItemDetails({ id: "milk-2l", qty: 1 }, selectedStores(), false)`))
  );

  assert.equal(item.best.total, 5);
  assert.equal(item.unit.display, "$0.25/100ml");
});

test("a description that repeats the label is printed once", () => {
  const { run } = withBranch();
  const detail = run(
    `dealDetail({ threshold: 2, price: 9, club: false, limit: 0, description: "2 for $9.00", multiProducts: false })`
  );
  assert.equal(detail.split("2 for $9.00").length - 1, 1, detail);
});

test("the product dialog separates the shelf rate from the deal rate", () => {
  const harness = withBranch({ qty: 2 });
  harness.run(`openProduct("milk-2l")`);
  const html = harness.elementFor("dialog-content").innerHTML;

  assert.match(html, /\$0\.25\/100ml at this price/, "the shelf rate is labelled");
  assert.match(html, /\$0\.22\/100ml when you buy 2/, "the deal rate names the quantity");
});
