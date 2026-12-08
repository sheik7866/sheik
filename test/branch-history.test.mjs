import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve("scripts/build-branch-history.mjs");

function writeDay(storeDir, date, prices) {
  fs.writeFileSync(path.join(storeDir, "index.json"), JSON.stringify({ fetchedAt: date }));
  fs.writeFileSync(
    path.join(storeDir, "S.json"),
    JSON.stringify({ storeId: "S", prices })
  );
}

test("records branch overrides and a revert to the island base", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "branch-history-"));
  const storeDir = path.join(dir, "stores");
  const outDir = path.join(dir, "history");
  fs.mkdirSync(storeDir);

  const run = () =>
    execFileSync(process.execPath, [SCRIPT], {
      env: { ...process.env, STORE_DIR: storeDir, OUT_DIR: outDir },
      stdio: "pipe",
    });

  writeDay(storeDir, "2026-12-01", { A: 100 });
  run();
  writeDay(storeDir, "2026-12-02", { A: 120, B: 50 });
  run();
  // A drops out of the override list, so it reverts to the base list.
  writeDay(storeDir, "2026-12-03", { B: 50 });
  run();

  const history = JSON.parse(fs.readFileSync(path.join(outDir, "S.json"), "utf8"));
  assert.deepEqual(history.dates, ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(history.series.A, [[0, 100], [1, 120], [2, 0]]);
  assert.deepEqual(history.series.B, [[1, 50]]);
});
