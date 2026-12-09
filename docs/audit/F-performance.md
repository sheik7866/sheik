# F. Performance report

All byte figures are measured from this checkout with `gzip -9`. GitHub Pages serves gzip or
brótil, so these are close to what a shopper downloads.

## F1. Page weight and load order

| Asset | Raw | Gzip | When |
|---|---|---|---|
| `app.html` | 23.9 KB | 5.7 KB | document |
| `app.css` | 96.6 KB | 15.8 KB | **render-blocking** (`app.html:16`) |
| `styles.css` | 36.8 KB | 7.1 KB | **render-blocking** (`app.html:13`) |
| Google Fonts CSS | — | ~1.7 KB | **render-blocking**, 3rd party (`app.html:12`) |
| `app.js` | 225 KB | 60.3 KB | `defer` (`app.html:423`) |
| `scanner.js` | 12.9 KB | 4.0 KB | `defer` (`app.html:424`) |
| `data/catalogue.js` | 7.52 MB | **1.06 MB** | `defer`, **before** `app.js` (`app.html:19`) |
| `data/stores.js` + directories + imports | 109 KB | 20.6 KB | `defer` (`app.html:17–23`) |
| `data/coverage.js` | 2.44 MB | **1.02 MB** | on `load`, or at once if a store is saved (`app.js:5595–5599`) |
| `data/gtins.js` | 1.43 MB | 329 KB | only on barcode use (`app.js:441`) |
| `data/price-history.js` | 1.83 MB | 336 KB | only in the product dialog (`app.js:473`) |
| `vendor/zxing.min.js` | 336 KB | 99.6 KB | only when the scanner opens |
| one Foodstuffs branch file | 132–178 KB | ~26 KB | on branch select (`app.js:3915`) |
| one Woolworths branch file | ~228 KB | ~45 KB | on branch select |

`defer` scripts run in order, and `app.js` builds `PRODUCTS` from `GROCER_CATALOGUE` at top
level, so **no product can render until 1.06 MB of catalogue has arrived**. A cold first load
with one saved store is about **2.1 MB gzip** (93 KB shell + 1.06 MB catalogue + 1.02 MB
coverage + fonts).

## F2. Findings

### PERF-01 — The 1.06 MB catalogue is on the critical path (High)
- **Where:** `app.html:19`; `app.js:250–300` (`CATALOGUE_ROWS`, `ZONE_PRICES`, `PRODUCTS`).
- **Evidence:** 46,994 rows × 14 columns; index-only columns measure 743 KB gzip, the four unit
  strings cost 186 KB, one zone's price pairs 178 KB.
- **Impact:** several seconds of blank shell on mobile data; the "Good shopping." heading shows
  before any product exists.
- **Fix:** render the shell first, then fetch the catalogue as JSON (or split index from
  per-zone price/unit files) and hydrate. Keep the current file as the fallback.
- **Test:** Playwright on a throttled profile: assert the first product card appears while the
  catalogue request is still pending; record transfer size.

### PERF-02 — Every session downloads stock coverage for all 268 branches (High)
- **Where:** `app.js:346`, `5595–5599`, `data/coverage.js`.
- **Evidence:** 1.02 MB gzip for ~47,000 ids × 207 Foodstuffs branches. One branch's bitmap is
  about 5.9 KB raw / 4.7 KB gzip.
- **Impact:** the single biggest avoidable download; a shopper with 6 stores needs 0.03% of it.
- **Fix:** publish `data/coverage/<storeId>.bin` per branch and fetch only selected stores, with
  `coverage.js` kept as a fallback. This is the **largest single win: about 1.01 MB gzip
  saved**.
- **Test:** a vm test that one branch bitmap reports stock correctly; a CI check that every
  branch in the index has a file.

### PERF-03 — Price sorting prices all 46,994 products on every keystroke (High)
- **Where:** `app.js:2864–2898` (`sortProducts`), `bestOffer`/`unitPriceFor` per product.
- **Evidence:**

  ```js
  if (state.sort === "price") { const best = bestOffer(product.id); key = best ? best.price : null; }
  ```

  `findMatchingProducts` already returns every product for an empty query.
- **Impact:** typing with "Price: low to high" selected locks the UI on a mid-range phone.
- **Fix:** sort by name/relevance first, then price only the 60-row page; or precompute per-store
  price keys once per refresh.
- **Test:** timing test on the committed catalogue: assert `sortProducts` prices at most
  `visibleLimit` products.

### PERF-04 — Catalogue, stores and branch prices are not cache-busted (Medium)
- **Where:** `app.html:19–20` (no `?v=`), `app.js:346` (`data/coverage.js`), `app.js:3915`
  (`${priceDir}/${storeId}.json`; no `?v=`).
- **Evidence:** gtins, price history and branch history do carry `?v=`; the staging step only
  rewrites stamps that already exist (`pages.yml:368–370`).
- **Impact:** after a deploy a returning shopper can compare yesterday's branch prices from
  cache — the exact failure the stamp exists to prevent.
- **Fix:** append `?v=${window.TROLLEYBIRD_BUILD}` to every `data/` fetch.
- **Test:** a CI grep that fails when a `data/` fetch has no version parameter.

### PERF-05 — The old stylesheet and third-party fonts are render-blocking (Medium)
- **Where:** `app.html:13` (`styles.css`), `app.html:10–12` (Fraunces 500/700/900 + Inter
  400/500/600/700, no preload, no local fallback).
- **Evidence:** 7.1 KB gzip of mostly dead CSS (UI-02); two extra DNS/TLS handshakes before
  first paint; estimated 120–250 KB of woff2 on a cold cache.
- **Impact:** slower first paint and a layout shift on slow connections.
- **Fix:** drop `styles.css` (UI-02); self-host two font files or self-host subsets.
- **Test:** DevTools shows no `fonts.googleapis.com` request; CLS stays under 0.05.

### PERF-06 — Every deploy uploads ~107 MB of data, and the gate re-checks out ~70 MB (Medium)
- **Where:** `pages.yml:351–360` (`cp -R app.html … data vendor _site/`), `:63` (gate checkout).
- **Evidence:** `data/store-prices` 37 MB, `price-history-branches` 32 MB,
  `price-history-woolworths` 24 MB, `woolworths-prices` 14 MB; `.git` pack is 69.6 MiB. The gate
  runs `actions/checkout` on every hourly tick.
- **Impact:** long Pages uploads and wasted runner minutes; the gate needs two JSON files.
- **Fix:** sparse checkout of `data/*/index.json` in `gate`; upload only changed data
  directories, or split history into a separate deploy.
- **Test:** log `du -sh _site` and gate duration before and after.

### PERF-07 — `app.js` does work twice per render (Medium)
- **Where:** `renderAll()` calls `listTotals()` twice and `splitPlan()` twice (see `BUG-03`).
- **Evidence:** `renderStores()`→`renderTabs()`→`basketTotalFor()` and `renderTotals()`→
  `renderShoppingPlan()` each recompute.
- **Impact:** double the CPU on every state change; worst with a full basket.
- **Fix:** one pricing pass per state change, passed down.
- **Test:** call counter around `priceFor` during one `renderAll()`.

### PERF-08 — The smoke test does not assert freshness (Low)
- **Where:** `scripts/smoke-live.mjs`; `pages.yml:498–503`.
- **Evidence:** it checks availability, search, basket text and two phone assertions; it never
  compares the freshness label with the committed `fetchedAt`.
- **Impact:** a green deploy can serve stale prices.
- **Fix:** assert the header date equals the committed date.
- **Test:** run against a fixture page dated yesterday; it must fail.

## F3. Biggest wins, in order

1. **Per-branch coverage files** — 1.02 MB → ~5 KB per store (measured).
2. **Catalogue off the critical path** — shell paints without 1.06 MB; index/zone split saves
   about 186 KB gzip even before lazy loading.
3. **Sort only the visible page** — removes multi-second freezes.
4. **Drop `styles.css`** — 7.1 KB gzip, no `!important` hacks.
5. **Self-host fonts** — removes two third-party round trips.

## F4. What was not measured

Real-user timings, Lighthouse scores, brótil sizes on Pages, and frame times on a physical
phone. The sort/pricing call counts are static reads, not profiles.
