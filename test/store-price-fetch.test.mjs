/*
  Week 1: BUG-02 regression.

  A failed branch price fetch used to be cached as "ready", so importedPrice()
  fell through to the banner's island list and presented it as the branch's own
  price. A branch list that did not load must produce no branch price, and a
  later attempt must be allowed to retry.
*/

import test from "node:test";
import assert from "node:assert/strict";
import { boot, baseState } from "./helpers/app-harness.mjs";

const TEST_BRANCH = {
  id: "branch-1",
  brand: "pns",
  branch: "Test",
  region: "NI",
  url: "",
  priceCount: 10,
};
const STORE_ID = "pns:branch-1";

function failedBranch(failedAt) {
  const harness = boot(baseState({ stores: [STORE_ID], list: [] }), { stores: [TEST_BRANCH] });
  harness.run(`ZONE_PRICES["pns-ni"]["milk-2l"] = 4.99;`);
  harness.run(
    `STORE_PRICE_CACHE.set("branch-1", { status: "error", prices: {}, deals: {}, checkedAt: "", failedAt: ${failedAt} });`
  );
  return harness;
}

test("a failed branch fetch is not treated as a ready price list", () => {
  const { run } = failedBranch(Date.now());

  assert.equal(run(`storePricesReady(STORE_MAP.get("${STORE_ID}"))`), false);
});

test("a failed branch fetch cannot pass the island price off as the branch price", () => {
  const { run } = failedBranch(Date.now());

  assert.equal(run(`importedPrice("milk-2l", "${STORE_ID}")`), null);
  assert.equal(run(`priceState("milk-2l", "${STORE_ID}")`), null);
  assert.equal(run(`priceFor("milk-2l", "${STORE_ID}")`), null);
});

test("a recent failure is not retried on every call", async () => {
  const { run, setFetch } = failedBranch(Date.now());
  let calls = 0;
  setFetch(() => {
    calls += 1;
    return Promise.resolve({ ok: true, json: async () => ({ prices: {} }) });
  });

  await run(`ensureStorePrices("${STORE_ID}")`);

  assert.equal(calls, 0, "a failure inside the cooldown must not refetch");
});

test("a non-OK response is treated as a failure, not an empty price list", async () => {
  const { run, setFetch } = failedBranch(Date.now() - 5 * 60 * 1000);
  setFetch(() => Promise.resolve({ ok: false, status: 503, json: async () => ({}) }));

  await run(`ensureStorePrices("${STORE_ID}")`);

  assert.equal(run(`STORE_PRICE_CACHE.get("branch-1").status`), "error");
  assert.equal(run(`priceFor("milk-2l", "${STORE_ID}")`), null);
});

test("an older failure is retried and then supplies a real branch price", async () => {
  const { run, setFetch } = failedBranch(Date.now() - 5 * 60 * 1000);
  let calls = 0;
  setFetch(() => {
    calls += 1;
    return Promise.resolve({
      ok: true,
      json: async () => ({ prices: { "milk-2l": 777 }, deals: {}, checkedAt: "2026-12-09" }),
    });
  });

  await run(`ensureStorePrices("${STORE_ID}")`);

  assert.equal(calls, 1, "the retry must happen once");
  assert.equal(run(`STORE_PRICE_CACHE.get("branch-1").status`), "ready");
  assert.equal(run(`priceState("milk-2l", "${STORE_ID}").price`), 7.77);
  assert.equal(run(`priceState("milk-2l", "${STORE_ID}").at`), "2026-12-09");
});
