/*
  Week 1: BUG-01 regression.

  Opening a shared list link used to replace the shopper's own list, ticks and
  stores with no confirmation and no undo. The list must merge instead, and the
  toast's Undo must restore exactly what was there before the link was opened.
*/

import test from "node:test";
import assert from "node:assert/strict";
import { boot, baseState, sharedPayload } from "./helpers/app-harness.mjs";

const OWN_LIST = [
  { id: "milk-2l", qty: 2 },
  { id: "eggs-12", qty: 1 },
];

function openSharedLink(payload) {
  const harness = boot(baseState({ list: OWN_LIST.map((row) => ({ ...row })), stores: ["paknsave"] }));
  harness.run(`window.location.hash = "#list=${payload}"`);
  const opened = harness.run(`applySharedListFromUrl()`);
  return { ...harness, opened };
}

test("a shared link adds its items instead of deleting the shopper's list", () => {
  const payload = sharedPayload({
    list: [["milk-2l", 1], ["butter-500", 2]],
    stores: ["newworld"],
  });
  const { opened, run, storage } = openSharedLink(payload);

  assert.equal(opened, true);
  const list = run(`state.list`);
  const milk = list.find((row) => row.id === "milk-2l");
  const eggs = list.find((row) => row.id === "eggs-12");
  const butter = list.find((row) => row.id === "butter-500");

  assert.ok(eggs, "an item only in the shopper's own list must survive");
  assert.equal(milk.qty, 3, "the same product adds its quantities");
  assert.equal(butter.qty, 2, "a new product is added");
  // Values cross the vm realm boundary, so compare plain copies.
  assert.deepEqual(JSON.parse(JSON.stringify(run(`state.stores`))).sort(), [
    "newworld",
    "paknsave",
  ]);

  const saved = JSON.parse(storage.getItem("grocer-demo-v1"));
  assert.ok(saved.list.some((row) => row.id === "eggs-12"), "the merged list is what is saved");
});

test("Undo restores the shopper's list exactly as it was", () => {
  const payload = sharedPayload({ list: [["butter-500", 2]], stores: [] });
  const { run } = openSharedLink(payload);

  assert.ok(run(`state.list`).some((row) => row.id === "butter-500"));

  run(`toastActionHandler()`);

  const restored = JSON.parse(JSON.stringify(run(`state.list`)));
  assert.deepEqual(
    restored.map((row) => ({ id: row.id, qty: row.qty })),
    OWN_LIST
  );
  assert.deepEqual(JSON.parse(JSON.stringify(run(`state.stores`))), ["paknsave"]);
});

test("a link with no valid items is ignored and the list is untouched", () => {
  const harness = boot(baseState({ list: OWN_LIST.map((row) => ({ ...row })) }));
  harness.run(`window.location.hash = "#list=not-a-payload"`);

  assert.equal(harness.run(`applySharedListFromUrl()`), false);
  assert.equal(harness.run(`state.list`).length, 2);
});

test("merged quantities are capped at the list maximum", () => {
  const harness = boot(baseState({ list: [{ id: "milk-2l", qty: 98 }] }));
  harness.run(`window.location.hash = "#list=${sharedPayload({ list: [["milk-2l", 5]] })}"`);

  harness.run(`applySharedListFromUrl()`);

  assert.equal(harness.run(`state.list[0].qty`), 99);
});

/* The encoder and decoder must agree, so use the app's own share URL rather
   than a test-built payload. */
test("a list encoded by the app round-trips into another session", () => {
  const sender = boot(baseState({ list: [{ id: "milk-2l", qty: 2 }], stores: ["paknsave"] }));
  const url = sender.run(`listShareUrl()`);
  const payload = /list=([A-Za-z0-9_-]+)/.exec(url)[1];

  const receiver = boot(baseState({ list: [{ id: "butter-500", qty: 1 }] }));
  receiver.run(`window.location.hash = "#list=${payload}"`);

  assert.equal(receiver.run(`applySharedListFromUrl()`), true);
  const ids = JSON.parse(JSON.stringify(receiver.run(`state.list`))).map((row) => row.id);
  assert.deepEqual(ids.sort(), ["butter-500", "milk-2l"]);
});

test("a shared link cannot push the store count past the cap", () => {
  const payload = sharedPayload({
    list: [["butter-500", 1]],
    stores: ["paknsave", "newworld"],
  });
  const { run } = openSharedLink(payload);

  const stores = run(`state.stores`);
  assert.ok(stores.length <= run(`storeCap()`));
  assert.equal(new Set(stores).size, stores.length, "no duplicate stores");
});
