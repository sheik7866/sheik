/*
  Shared harness for the Week 1 regression tests.

  It boots the real app.js inside a vm with a small DOM and localStorage stub,
  the same way test/state-storage.test.mjs does, and adds three things those
  tests need:

    - optional real branch and catalogue data, loaded before app.js runs;
    - a run() helper, because top-level `const` bindings in a vm are lexical
      and not visible as properties of the context;
    - a fetch stub that tests can replace at runtime.

  Nothing is re-implemented here; every assertion is made against shipped code.
*/

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

export const ROOT = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const APP_SOURCE = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const STORAGE_KEY = "grocer-demo-v1";

export function makeElement(id = "") {
  const attributes = new Map();
  const classes = new Set();
  return {
    id,
    textContent: "",
    innerHTML: "",
    value: "",
    hidden: false,
    checked: false,
    disabled: false,
    open: false,
    dataset: {},
    style: {},
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !classes.has(name) : Boolean(force);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
    removeAttribute: (name) => attributes.delete(name),
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    appendChild() {},
    focus() {},
    remove() {},
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  };
}

export function makeStorage() {
  const store = new Map();
  const state = { failWrites: false, writes: 0, removed: [] };
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      if (state.failWrites) throw new Error("QuotaExceededError");
      state.writes += 1;
      store.set(key, String(value));
    },
    removeItem: (key) => {
      state.removed.push(key);
      store.delete(key);
    },
    clear: () => store.clear(),
    key: () => null,
    get length() {
      return store.size;
    },
    _store: store,
    _state: state,
  };
}

function loadDataFile(sandbox, relative) {
  const source = fs.readFileSync(path.join(ROOT, relative), "utf8");
  vm.runInContext(source, sandbox, { filename: relative });
}

export function boot(seed, { storage = makeStorage(), branches = false, stores = null, fetchImpl } = {}) {
  const seedJson = seed ? JSON.stringify(seed) : null;
  if (seedJson) storage._store.set(STORAGE_KEY, seedJson);

  const elements = new Map();
  const elementFor = (id) => {
    if (!elements.has(id)) elements.set(id, makeElement(id));
    return elements.get(id);
  };

  const listeners = new Map();
  const document = {
    readyState: "complete",
    visibilityState: "visible",
    body: makeElement("body"),
    head: makeElement("head"),
    getElementById: (id) => elementFor(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeElement(tag),
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      const list = listeners.get(type) || [];
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    },
  };

  const warnings = [];
  const sandbox = {
    console: {
      log() {},
      info() {},
      warn: (...args) => warnings.push(args.map(String).join(" ")),
      error: (...args) => warnings.push(args.map(String).join(" ")),
    },
    localStorage: storage,
    document,
    navigator: {},
    location: { href: "http://localhost/app.html", pathname: "/app.html", search: "", hash: "" },
    history: { replaceState() {} },
    performance: { now: () => 0 },
    addEventListener() {},
    removeEventListener() {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    atob: (value) => Buffer.from(String(value), "base64").toString("binary"),
    btoa: (value) => Buffer.from(String(value), "binary").toString("base64"),
    TextEncoder,
    TextDecoder,
    getComputedStyle: () => ({ paddingLeft: "0px", paddingRight: "0px" }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    fetch:
      fetchImpl || (() => Promise.reject(new Error("network is disabled in these tests"))),
    AbortController,
    URL,
    Intl,
    FormData: class FormData {},
    Date,
  };
  sandbox.window = sandbox;

  const context = vm.createContext(sandbox);
  if (branches) loadDataFile(sandbox, "data/stores.js");
  // A test branch must exist before app.js builds STORE_MAP, or loadState()
  // drops saved prices that point at it. Feeding the real directory shape also
  // exercises branchStore() and the zone derivation.
  if (stores) sandbox.GROCER_STORES = { stores };
  vm.runInContext(APP_SOURCE, context, { filename: "app.js" });

  return {
    context,
    storage,
    elements,
    elementFor,
    document,
    warnings,
    run: (code) => vm.runInContext(code, context),
    /** Deliver a document event, so listeners registered by app.js can be tested. */
    fireDocument: (type) => {
      for (const handler of listeners.get(type) || []) handler({ type });
    },
    /** Replace the sandbox fetch; returns nothing. */
    setFetch: (impl) => {
      sandbox.fetch = impl;
    },
  };
}

export function baseState(overrides = {}) {
  return {
    stores: [],
    pro: false,
    clubCard: false,
    list: [],
    picked: [],
    live: [],
    prices: {},
    category: "All",
    sort: "relevance",
    tab: "",
    ...overrides,
  };
}

/** Encode a shared-list payload exactly as app.js does. */
export function sharedPayload({ list, picked = [], stores = [] }) {
  const body = JSON.stringify({ v: 1, l: list, p: picked, s: stores });
  return Buffer.from(body, "utf8").toString("base64url");
}
