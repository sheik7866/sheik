# A. Repository architecture report

## A1. Shape of the system

Trolleybird is a **static, client-only web app with a data pipeline bolted on**. There is no
server, no database, no build step and no framework. GitHub Pages serves the files; GitHub
Actions rebuilds the price data and commits it back to `main`.

```
Foodstuffs + Grocer public endpoints
            │  scripts/pull-*.mjs  (Node 22, no build tool)
            ▼
     data/*.js  +  data/*/**.json      ← committed to git by CI
            │
            ▼  GitHub Pages (static)
 app.html + app.js + scanner.js + app.css + styles.css
            │
            ▼  localStorage
 shopper's list, recorded shelf prices, store picks
```

- **No bundler, no npm runtime dependencies.** `package.json` has only dev dependencies
  (`playwright`, `@duckdb/node-api`). `app.js` is a classic script, not a module.
- **All product data is committed.** 107 MB under `data/` is served straight from the repo.
- **All shopper data is local.** One `localStorage` key drives the app; nothing is uploaded.

## A2. Files that matter

| File | Size | Role |
|---|---|---|
| `app.html` | 426 lines | The whole UI shell: 3 panels, 4 dialogs, all controls. |
| `app.js` | 5,610 lines / 225 KB | All logic: data assembly, pricing, search, render, storage. |
| `scanner.js` | 399 lines | Camera, ZXing decode, torch, scan-to-list. IIFE, exposes `window.GrocerScan`. |
| `app.css` | 5,343 lines | The app's stylesheet. |
| `styles.css` | 2,043 lines | Old marketing stylesheet. **109 of its 133 class names are unused.** |
| `demo-sku-map.js` | 40 lines | Staple → catalogue pack map per chain. |
| `script.js` | 54 lines | Dead code from the marketing page. No HTML references it. |
| `data/catalogue.js` | 7.52 MB | 46,994 products × 4 island price lists + zones/deals. |
| `data/coverage.js` | 2.44 MB | One stock bitmap per branch over ~47,000 ids. |
| `data/gtins.js` | 1.43 MB | 43,286 barcodes keyed by product id. |
| `data/price-history.js` | 1.83 MB | Change points per island list. |
| `data/stores.js`, `foursquare.js`, `woolworths.js` | 109 KB | Branch directories. |
| `data/store-prices/` | 37 MB | 203 Foodstuffs branch price files + index. |
| `data/woolworths-prices/` | 14 MB | 57 Woolworths branch files + index. |
| `data/price-history-branches/` | 32 MB | Per-branch override history. |
| `data/price-history-woolworths/` | 24 MB | Per-branch Woolworths history. |
| `scripts/*.mjs` | 22 scripts | Pull, build, verify and smoke-test pipeline. |
| `test/*.test.mjs` | 4 files | 17 tests: saved state and history builders only. |
| `.github/workflows/pages.yml` | 569 lines | Gate → build/refresh → commit → deploy → smoke → alert. |
| `.github/workflows/keep-prices-fresh.yml` | 193 lines | The freshness clock and stale-price alert. |

## A3. `app.js` internal architecture

| Lines | Responsibility |
|---|---|
| 1–110 | Build marker, branch directory, `branchStore()` |
| 110–250 | Demo staples, category aliases, catalogue rows, `skuProductId()` |
| 250–560 | Lazy data loaders: GTINs, price history, coverage, branch history |
| 560–870 | Halal rules, icons, storage keys, endpoints, element cache |
| 871–1035 | `loadState()` / `saveState()` with quota fallback |
| 1038–1395 | Pricing primitives: `priceFor`, `basketLinePricing`, `basketPricingAtStore` |
| 1395–1570 | Branch overrides, `importedPrice`, `priceState`, `effectivePriceFor` |
| 1573–1840 | Unit price parsing and branch history series |
| 1843–1985 | GTIN check digit, EAN-8/13 SVG encoder, barcode card |
| 1988–2450 | Offers, search fields/scoring, `listTotals`, `splitPlan`, `shoppingPlan` |
| 2450–2900 | Store search/render, categories, `sortProducts` |
| 2900–3875 | Renderers: products, list, totals, plan, receipt, share, list URL |
| 3875–4300 | Actions, product dialog, bulk shelf-price entry |
| 4300–5480 | Event wiring, Grocer live search, Open Food Facts, scan handling |
| 5480–5610 | Boot, tabs, splash, idle prewarm, `escapeHtml` |

**State model.** One object: `{ stores, pro, clubCard, list, picked, live, prices, category,
sort, tab }`, persisted as JSON under `grocer-demo-v1`. Disposable caches use
`grocer-off-cache-v1` and `grocer-catalogue-cache-v1`. The scanner keeps
`grocer-scan-add-mode`.

**Render pipeline.** `renderAll()` → `renderStores()` (→ `renderTabs()` → `listTotals()`),
`renderCategories()`, `renderProducts()`, `renderList()` (prices every row via
`bestBasketOffer`), `renderTotals()` (→ `listTotals()`, `renderShoppingPlan()` → `splitPlan()`,
`renderTabs()` → `splitPlan()` again). Targeted re-renders skip `renderAll`.

**Trust model.** `priceState()` resolves, in order: a shopper-recorded price (`checked`), the
dated staple import, the branch override file, the island list price. No estimate is read by any
price path — but an estimate *is* written to `product.base` (`PRICE-07`).

## A4. Data contracts

`data/catalogue.js` sets `window.GROCER_CATALOGUE`:

```
{ fetchedAt, zones: { "pns-ni": { storeId, fetchedAt, deals }, ... },
  items: [[id, name, brand, size, department, subcategory,
           pnsNiCents, nwNiCents, pnsSiCents, nwSiCents,
           pnsNiUnit, nwNiUnit, pnsSiUnit, nwSiUnit], ...] }
```

`data/store-prices/<branchId>.json` holds only **differences** from the island list:
`{ storeId, checkedAt, prices: {id: cents}, deals: {id: tuple or [tuple, …]}, units: {} }`.

A deal tuple is `[threshold, rewardCents, clubFlag, limit, description, promoId, multiProducts]`
(`scripts/deal-utils.mjs`). Since the Week 1 fix, a product can hold a **list** of tuples, one per
usable promotion, and the app chooses after the club-card filter. Older committed data holds a
single tuple; the app reads both shapes (`PRICE-01`).

Woolworths files use the same shape but hold the branch's whole price list; `index.json`
carries `fetchedAt` and `sourceDate` (the day Grocer published), which are not always equal.

## A5. Delivery and reliability architecture

`pages.yml` runs on push, a backstop cron, and dispatch from `keep-prices-fresh.yml`:

1. **gate** — decide `run`, `refresh`, `wow` from the committed dates. One checkout + `jq`.
2. **build** — `node --check`, `npm test`, `npm ci`, refresh prices, verify ≥200 branches,
   weekly coverage and barcode pulls, `staples:check`, commit `data/`, push with rebuild retry,
   stage `_site`, stamp `?v=<sha>`, verify assets, upload.
3. **deploy** (Pages), **smoke** (Playwright against the live URL), **alert** (issue on failure).

Freshness is therefore a property of git commits, not of a server. That is a sound design; its
weakness is that the only clock is a GitHub cron that GitHub itself admits it starves
(`OPS-04`), and the app's own freshness label can disagree with the data beside it (`PRICE-02`).

## A6. Architectural findings

### ARCH-01 — `app.js` is a 5,610-line single file with no module seams
- **Where:** `app.js:1–5610`.
- **Evidence:** 204 top-level functions in one script; data assembly, pricing, rendering,
  networking, storage and UI wiring share one scope and one mutable `state`.
- **Severity:** Medium.
- **Impact:** every change risks an unrelated workflow; tests cannot import a pricing function
  without booting a fake DOM, which is why 199 of 204 functions are untested.
- **Fix:** no rewrite. Extract in place, lowest risk first: `pricing.js` (1038–1570),
  `units.js` (1573–1727), `format.js` (`money`, `escapeHtml`, dates). Keep classic scripts and
  globals so `app.html` and `scanner.js` do not change.
- **Test:** after each extraction `npm test` plus a new vm test that calls the extracted
  function through `window`.

### ARCH-02 — the same rules are implemented up to four times
- **Where:** `app.js:217` vs `demo-sku-map.js:14` (`skuProductId`); `app.js:1848/1861` vs
  `scripts/pull-gtins.mjs:69/79` vs `scripts/pull-grocer-gtins.mjs:81/91` vs
  `scripts/backfill-gtins-audit.mjs:40/50` (GTIN normalise + check digit).
- **Evidence:** identical regexes and check-digit loops in four files.
- **Severity:** Medium.
- **Impact:** the nightly `staples:check` guard and the browser can disagree about which pack a
  staple maps to, and a fix applied in one copy silently misses the others.
- **Fix:** one `data/gtin-utils.js` that works as a classic script and can be imported by the
  scripts; delete the copies. Do this with tests from `QA` first.
- **Test:** a table test over the shared helper: EAN-8, EAN-13, leading-zero UPC-A, bad check
  digit, and the 28 staple SKUs.

### ARCH-03 — dead and duplicated front-end assets ship to every visitor
- **Where:** `styles.css:1–2043` (109/133 classes unused, 7.1 KB gzip);
  `script.js:1–54` (no HTML reference); `app.html:13` loads the old stylesheet.
- **Evidence:** measured class usage across `app.html`, `app.js`, `scanner.js`; no `<script
  src="script.js">` anywhere.
- **Severity:** Low.
- **Impact:** extra bytes and parse time on mobile, and two sources of truth for typography.
  `app.css` needs 4 `!important` rules to beat `styles.css` (`app.css:449–454`).
- **Fix:** keep only tokens, reset, `.skip-link`, `.btn*`, `.brand*`; delete `script.js`
  (needs owner approval under rule 11).
- **Test:** staged-site check still passes; smoke green; byte count drops; no `!important` left.

## A7. Not verified

- No browser run: real render, focus, scroll and contrast behaviour.
- Branch protection settings and Actions run history.
- Actual CDN gzip/brótil ratios (these numbers use gzip -9 locally; Pages serves gzip).
