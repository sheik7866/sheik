/*
  R-1: a branch whose price fetch failed at boot must try again when the tab
  comes back into view, without a request storm and without refetching a branch
  that already loaded.

  Levels: unit (the real app.js in the vm harness, with a stubbed fetch).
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

const tick = () => new Promise((resolve) => setImmediate(resolve));

function seed() {
  return baseState({ stores: [STORE_ID], list: [], prices: {} });
}

function priceFile() {
  return { prices: { "milk-2l": 450 }, deals: {}, checkedAt: "2026-12-08" };
}

test("a failed branch fetch retries on visibility, only after the cooldown", async () => {
  let calls = 0;
  let fail = true;
  const harness = boot(seed(), {
    stores: [BRANCH],
    fetchImpl: async () => {
      calls += 1;
      if (fail) throw new Error("network down");
      return { ok: true, json: async () => priceFile() };
    },
  });
  await tick();
  await tick();

  assert.equal(calls, 1, "the app asks once at boot");
  assert.equal(harness.run(`STORE_PRICE_CACHE.get("branch-1").status`), "error");
  assert.ok(harness.warnings.length > 0, "the failure is logged, not hidden");

  harness.fireDocument("visibilitychange");
  await tick();
  assert.equal(calls, 1, "the 60 s cooldown stops an immediate retry");

  harness.run(
    `STORE_PRICE_CACHE.get("branch-1").failedAt = Date.now() - STORE_PRICE_RETRY_MS - 1`
  );
  fail = false;
  harness.fireDocument("visibilitychange");
  await tick();
  await tick();

  assert.equal(calls, 2, "the next visible moment retries");
  const entry = JSON.parse(JSON.stringify(harness.run(`STORE_PRICE_CACHE.get("branch-1")`)));
  assert.equal(entry.status, "ready", "a good retry must replace the error");
  assert.equal(entry.prices["milk-2l"], 450);
  assert.equal(
    harness.elementFor("price-freshness-date").textContent,
    "8 Dec",
    "the pill must take the branch date once its file loads"
  );
});

test("a hidden tab does not retry", async () => {
  let calls = 0;
  const harness = boot(seed(), {
    stores: [BRANCH],
    fetchImpl: async () => {
      calls += 1;
      throw new Error("network down");
    },
  });
  await tick();
  harness.run(
    `STORE_PRICE_CACHE.get("branch-1").failedAt = Date.now() - STORE_PRICE_RETRY_MS - 1`
  );
  harness.document.visibilityState = "hidden";
  harness.fireDocument("visibilitychange");
  await tick();

  assert.equal(calls, 1, "no request while the page is in the background");
});

test("a loaded branch is not fetched again", async () => {
  let calls = 0;
  const harness = boot(seed(), {
    stores: [BRANCH],
    fetchImpl: async () => {
      calls += 1;
      return { ok: true, json: async () => priceFile() };
    },
  });
  await tick();
  await tick();
  harness.fireDocument("visibilitychange");
  await tick();

  assert.equal(calls, 1, "a ready branch must not be refetched on every tab switch");
});
