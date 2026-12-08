import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve("scripts/build-woolworths-history.mjs");

function writeDay(storeDir, date, stores, fetchedAt = date) {
  fs.writeFileSync(
    path.join(storeDir, "index.json"),
    JSON.stringify({ fetchedAt, sourceDate: date })
  );
  for (const [id, prices] of Object.entries(stores)) {
    fs.writeFileSync(
      path.join(storeDir, `${id}.json`),
      JSON.stringify({ storeId: Number(id), prices })
    );
  }
}

test("records a Woolworths branch's own price changes and delistings", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "woolworths-history-"));
  const storeDir = path.join(dir, "stores");
  const outDir = path.join(dir, "history");
  fs.mkdirSync(storeDir);

  const run = () =>
    execFileSync(process.execPath, [SCRIPT], {
      env: { ...process.env, STORE_DIR: storeDir, OUT_DIR: outDir },
      stdio: "pipe",
    });

  writeDay(storeDir, "2026-12-01", { 10: { P1: 100, P2: 200 } });
  run();
  // The pull ran the next morning, but the snapshot is the 2nd's.
  writeDay(storeDir, "2026-12-02", { 10: { P1: 120, P2: 200 } }, "2026-12-03");
  run();
  // P2 leaves the branch's range, so its history becomes a gap.
  writeDay(storeDir, "2026-12-03", { 10: { P1: 120 } });
  run();

  const history = JSON.parse(fs.readFileSync(path.join(outDir, "10.json"), "utf8"));
  assert.equal(history.storeId, 10);
  assert.deepEqual(history.dates, ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(history.series.P1, [[0, 100], [1, 120]]);
  assert.deepEqual(history.series.P2, [[0, 200], [2, 0]]);
});
