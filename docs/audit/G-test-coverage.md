# G. Test coverage report

## G1. What the suite does today

`npm test` → `node --test test/*.test.mjs`, no install needed.

```
tests 17   pass 17   fail 0   cancelled 0   skipped 0   duration_ms 483.8
```

`node --check app.js` and `node --check scanner.js` both pass.

| File | Tests | Covers |
|---|---|---|
| `test/state-storage.test.mjs` | 14 | `loadState`, `saveState`, quota fallback, toast priority, list add/clear |
| `test/price-history.test.mjs` | 1 | island change points + delisting |
| `test/branch-history.test.mjs` | 1 | branch override + revert to island base |
| `test/woolworths-history.test.mjs` | 1 | Woolworths change points + delisting |

The storage suite is genuinely good: it boots the real `app.js` in a `vm` with a DOM and
`localStorage` stub, so it asserts shipped code, not a re-implementation.

## G2. Coverage map

`app.js` has 204 top-level functions. The suite calls **5** of them (`loadState`, `saveState`,
`addToList`, `clearList`, `toast`) — about 2.4%. `scanner.js` has **zero** tests.

| Area | Unit | Smoke | Verdict |
|---|---|---|---|
| Saved state load/migrate | ✅ | — | good; corrupt JSON and unknown store ids untested |
| Save + quota | ✅ | — | good |
| List add/step/remove/clear | ⚠️ add + clear only | clicks | quantity bounds, undo content untested |
| Basket totals / cheapest store | ❌ | text only | **risk** — pure functions never called directly |
| Multi-buy threshold and limit | ❌ | live-shaped | no fixed arithmetic |
| Club card | ❌ | toggle | off-path never asserted |
| Assorted group pooling | ❌ | if data exists | cent allocation untested |
| Split plan | ❌ | cheapest text | plan never asserted |
| Unit price | ❌ | one sort check | size formats untested |
| GTIN / barcode symbol | ❌ | live decode | check digit untested |
| Search / spelling | ❌ | "did you mean" | scoring untested |
| Recorded shelf price | ❌ | ❌ | provenance fallback untested |
| Bulk receipt entry | ❌ | ❌ | **zero coverage** |
| Receipt, share, copy link | ❌ | receipt text | clipboard/share and the overwrite untested |
| Scanner | ❌ | ❌ | **zero coverage** (399 lines) |
| Tabs / responsive | ❌ | 2 phone assertions | tablet and persistence untested |
| Providers (OFF, Grocer) | ❌ | ❌ | failure paths untested |
| Scripts | 3 of 22 | — | 19 pipeline scripts untested in `npm test` |

`scripts/smoke-live.mjs` is 2,402 lines, 41 staged steps, one Chromium at 1280×900 plus two
phone checks. It does **not** touch the scanner, bulk entry, share, copy-link or receipt copy.

## G3. Missing tests, ranked by risk

Each fits the existing `boot()` harness in `test/state-storage.test.mjs`; `context.state` is
reachable and `baseState()` seeds stores, list and prices.

1. **Basket total and cheapest-store ranking** — `listTotals()` `app.js:2351`. Catches a total
   that ignores `missing`, or a "cheapest" store that cannot price every line.
2. **Multi-buy threshold boundary** — `basketLinePricing()` `app.js:1133–1140`. Assert qty 1/2/3
   at "2 for $7": no discount at 1, discount at 2, one group plus one shelf unit at 3.
3. **Multi-buy limit overflow** — `app.js:1131`, `:1141`. Limit 4, qty 6 → `dealUnits === 4`,
   `dealRemainder === 2`.
4. **Club-card gating** — `app.js:1132`, `:1191`, `:2368`. Same seed, `state.clubCard` false/true:
   assert the club price never enters totals when off.
5. **Assorted allocation sums exactly** — `basketPricingAtStore()` `app.js:1220–1240`. Three
   products on one mix-and-match: `sum(line.total) === groupTotal` to the cent.
6. **Pooled shared limit** — `app.js:1200–1215`. Two products, one `promoId`, limit 4, six units:
   the over-limit units must pay shelf price.
7. **Unstocked vs unpriced exclusion** — `listTotals()` `:2357`, `knownUnavailable()` `:1508`.
   A branch missing one line must be `available: false`.
8. **Specials-only never totals** — `:2360`, `splitPlan()` `:2394`. Four Square must not enter a
   basket or the split plan.
9. **Unit price derivation** — `parseUnitReference()` `:1573`, `unitFromSize()` `:1593`. Assert
   `6 x 330ml @ $9.99` → $0.50/100ml, plus `1.5L`, `500g`, `each`, and `null` for junk sizes.
10. **Recorded price provenance** — `recordPrice()` `:4184`, `priceState()` `:1454`. Checked
    price overrides imported; removing it restores the imported price.
11. **Bulk price validation** — `saveBulkPrices()` `:4276`. Zero/negative entries stop the save,
    blank rows skip, valid rows persist. Needs `querySelectorAll` to return fake inputs.
12. **GTIN check digit and UPC-A padding** — `gtinCheckDigit()` `:1848`, `normalizeGtin()`
    `:1861`. Valid EAN-8/13, rejected bad digit, `050000426942` → `0050000426942`.
13. **Shared-link merge/replace** — `applySharedListFromUrl()` `:3798`, once `BUG-01` is fixed.
14. **Quantity bounds and removal** — `stepQuantity()` `:4017`: qty 0 removes, cap 99, ticks pruned.

## G4. Test hygiene problems

- **cwd-dependent paths:** `test/price-history.test.mjs:11`, `branch-history.test.mjs:11`,
  `woolworths-history.test.mjs:11` use `path.resolve("scripts/…")`. They pass only because
  `npm test` runs from the repo root.
- **Temp dirs leak:** all three script tests `mkdtempSync()` and never remove the directory.
- **The DOM stub hides drift:** `document.getElementById` auto-creates any id and
  `querySelectorAll` returns `[]`, so a renamed id in `app.html` never fails a test.
- **Smoke is production- and CDN-coupled:** fixed SKUs (`PAK_ONLY`, `NW_ONLY`,
  `CATALOGUE_GTIN`, `BACKFILLED_GTIN`) fail hard if a pack leaves a branch range; it loads
  images from `a.fsimg.co.nz`; CI retries once after 60 s, which can hide a real regression.
- **Narrow syntax check:** `pages.yml` runs `node --check` on `app.js` and `scanner.js` only, so
  a syntax error in `data/*.js` or a `scripts/*.mjs` appears only when the 300-minute refresh
  reaches it.
- **No coverage measurement, no lint, no `npm audit`.**
- **`check-barcode-margin.mjs` is not in CI**, so barcode print quality is checked only by hand.

## G5. Recommended gate

Before any merge: `npm test`, `node --check` on every `.js` and `.mjs` in the repo, and the new
pricing/unit tests. The pricing tests are the highest-value addition because they are the only
guard on the numbers the app exists to show.
