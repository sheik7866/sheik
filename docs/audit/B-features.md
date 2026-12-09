# B. Existing features inventory

Everything below works today and must be preserved (operating rule 11). "Evidence" names where
the feature lives. "Risk" names the finding most likely to break it.

## B1. Stores and branches

| Feature | Evidence | Risk |
|---|---|---|
| 268-branch directory across PAK'nSAVE, New World, Four Square, Woolworths | `data/stores.js`, `foursquare.js`, `woolworths.js`; `app.js:110–160` | branch list refresh |
| Branch search with banner aliases ("countdown" → Woolworths) | `app.js:30`, store search block | `UI-07` combobox |
| Pick up to 6 stores free, 30 with Pro | `app.js:648`, `MAX_FREE_STORES` | — |
| Per-branch stock coverage and "stocked lines" count | `app.js:300–360`, `data/coverage.js` | `PRICE-05` coverage timing |
| Four Square specials-only mode, excluded from totals | `branchStore()` `specialsOnly`; `app.js:2360`, `2394` | — |
| Anchor branch ids kept stable for old saved lists | `app.js:22` `ANCHOR_BRANCHES` | migration |

## B2. Catalogue and search

| Feature | Evidence | Risk |
|---|---|---|
| 46,994-product catalogue in 4 island price lists | `data/catalogue.js`, `app.js:250–300` | `PERF-01` |
| 34 curated staples merged without duplicates | `app.js:110–180`, `CURATED_SKUS` | mapping drift |
| Department categories, 5 picture tiles, "See all" chips | `app.js:590–640` | `UI-06` small text |
| Halal view with certifier badges and a pack-check note | `app.js:520–590` | — |
| Local scored search, multi-word, spelling suggestion | `app.js:2032–2327` | `QA` untested |
| Price / unit-price sorting | `app.js:2864–2898` | `PERF-03`, `PRICE-04` |
| Live Grocer Meilisearch panel (12 results, no prices) | `app.js:5170–5350` | `SEC-01` escaping |
| Open Food Facts lookup for unknown barcodes | `app.js:4980–5150` | `SEC-05` |
| Pagination ("Show more", 60 per page) | `app.js:642` `PAGE_SIZE` | — |

## B3. Barcode

| Feature | Evidence | Risk |
|---|---|---|
| Camera scan via ZXing, local decode only | `scanner.js`, `vendor/zxing.min.js` | `SEC-06` no SRI |
| Torch and camera switch | `scanner.js:300–370` | — |
| Scan-to-list mode | `scanner.js:24`, `374` | — |
| Sample barcode button | `scanner.js:383`; `app.js:5151` | `BUG-04` 8 of 28 staples |
| GTIN check digit, EAN-8/EAN-13 SVG rendering | `app.js:1848–1985` | `QA` untested |
| Barcode search in the search box | `app.js:4925` | `BUG-06` linear scan |

## B4. Prices, deals and provenance

| Feature | Evidence | Risk |
|---|---|---|
| Island list price per branch, overridden by branch file | `app.js:1428–1460` | `BUG-02` on fetch error |
| Recorded shelf price wins, with date and store | `app.js:1443`, `checkedPrice` | untested (`QA`) |
| Bulk receipt entry: pick store + date, type each line | `app.js:4276–4312`; `bulk-dialog` | `QA` zero coverage |
| Multi-buy in whole groups, capped by limit | `app.js:1133–1152` | `PRICE-06` limits in split |
| Assorted mix-and-match pooling across products | `app.js:1181–1240` | `PRICE-06`, cent drift |
| Club-card toggle applied to basket only | `app.html:262`; `app.js:1132`, `1191` | `PRICE-01` |
| Unit price per 100 g / 100 ml / each | `app.js:1573–1727` | `PRICE-03`, `PRICE-04` |
| "checked" vs "imported" tooltips, updated dates per row | `app.js:3564` | `PRICE-02`, `PRICE-07` |
| Header freshness pill + stale banner | `app.js:5465–5545` | `PRICE-02` |
| Price history charts (island, branch, Woolworths), Pro-gated detail | `app.js:473–560`, `data/price-history*` | `BUG-05` cached errors |

## B5. Shopping list and basket

| Feature | Evidence | Risk |
|---|---|---|
| Add, quantity stepper (1–99), remove, clear with Undo | `app.js:4002–4045` | `UI-04` focus loss |
| Tick-off progress ("X of Y picked") with reset | `app.html:270`; `app.js` progress block | — |
| Filter by name, category and status (special / not stocked / no price) | `app.html:273–300`; `listFilters` | — |
| Per-store basket total, cheapest/dearest, savings | `app.js:2351` | `BUG-03` O(n²) |
| Unavailable store flagged when a line has no price | `app.js:2361` | `PRICE-05` |
| Split-shop plan "Where should I shop today?" (≥ $1 saving) | `app.js:2393–2449` | `PRICE-06` |
| Receipt view, copy summary, share, copy list link | `app.js:3392–3860` | `BUG-01` overwrite |
| Shared list link (URL hash, validated item ids) | `app.js:3762–3815` | `BUG-01`, `SEC-04` |

## B6. Platform

| Feature | Evidence | Risk |
|---|---|---|
| Mobile/tablet tab layout with bottom bar | `app.css:3989–4210`; `app.js:2672` | `UI-05`, `UI-08` |
| Skip link, native dialogs, 11 live regions, reduced-motion support | `app.html:31`, `app.js:4547` | regressions |
| Saved state with quota fallback and assertive warning | `app.js:871–1035` | well tested |
| Static deploy with cache-busting stamp | `pages.yml:351–380` | `PERF-02` gaps |
| Nightly price refresh, coverage and barcode pulls, deploy, smoke, alert | `pages.yml`, `keep-prices-fresh.yml` | `OPS-*` |

## B7. Features that exist but are not reachable

| Item | Evidence | Note |
|---|---|---|
| Marketing page behaviour | `script.js` | No HTML loads it. Dead. |
| 109 CSS class names | `styles.css` | No markup or JS emits them. |
| Price estimate | `app.js:4943–4962` | Computed and stored, never rendered. |
