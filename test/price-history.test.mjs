import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

const SCRIPT = path.resolve("scripts/build-price-history.mjs");

function catalogue(day, pnsNi, nwNi) {
  return `window.GROCER_CATALOGUE = ${JSON.stringify({
    fetchedAt: day,
    items: [["A-EA-000", "Item", "Brand", "1ea", "Dept", "Sub", pnsNi, nwNi, 0, 0]],
  })};`;
}

function run(cataloguePath, historyPath) {
  execFileSync(process.execPath, [SCRIPT], {
    env: { ...process.env, CATALOGUE: cataloguePath, HISTORY: historyPath },
    stdio: "pipe",
  });
}

test("records daily change points and a delisting", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "price-history-"));
  const cataloguePath = path.join(dir, "catalogue.js");
  const historyPath = path.join(dir, "price-history.js");

  fs.writeFileSync(cataloguePath, catalogue("2026-12-01", 100, 200));
  run(cataloguePath, historyPath);

  fs.writeFileSync(cataloguePath, catalogue("2026-12-02", 100, 250));
  run(cataloguePath, historyPath);

  fs.writeFileSync(cataloguePath, catalogue("2026-12-03", 90, 0));
  run(cataloguePath, historyPath);

  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(historyPath, "utf8"), sandbox);
  const history = sandbox.window.GROCER_PRICE_HISTORY;
  // The sandbox has its own Array prototype, so compare plain copies.
  const plain = (value) => JSON.parse(JSON.stringify(value));

  assert.deepEqual(plain(history.dates), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  // Unchanged on day 1, changed on day 2.
  assert.deepEqual(plain(history.zones["pns-ni"]["A-EA-000"]), [[0, 100], [2, 90]]);
  // Changed on day 1, then left the list on day 2.
  assert.deepEqual(plain(history.zones["nw-ni"]["A-EA-000"]), [[0, 200], [1, 250], [2, 0]]);
});
