# Mission 2 — verify Week 1 in a real browser, finish PRICE-03, prove the deal contract

Prepared 9 December 2026 by the Chief Architect from six post-commit reviews of
`80670ed`. Branch: `freebuff/d300e2b694f966bfd3c44285`. **No merge, push or deploy without
explicit approval.** `main` stays at `c933ced`.

## Defects found after the Week 1 commit

| ID | Defect | Where | Severity | Owner |
|---|---|---|---|---|
| R-1 | The 60 s retry exists but nothing triggers it: `visibilitychange` only re-renders the freshness pill, so a branch that fails at boot stays unpriced for the session | `app.js:5665`, `:3986` | High | Code |
| R-2 | The live smoke test can count one SKU twice once a product has two promotions; `pairGroups` can pair a product with itself | `scripts/smoke-live.mjs:161`, `:261` | High (before the first array-shaped refresh) | DevOps |
| R-3 | Pooling groups by the display offer, so a cheaper club single can keep a line out of a shared multi-buy that would price better | `app.js:1216`, `:1199` | Medium | Price |
| R-4 | The product dialog and list rows still show the shelf-derived unit price beside a deal | `app.js:4506`, `:3063` | High for trust (PRICE-03) | UI + Price |
| R-5 | The retry cooldown and the 8 s Undo timer are untested because the harness's `setTimeout` is inert | `test/helpers/app-harness.mjs` | Low | QA |

## Priorities

### P1 — Complete PRICE-03 in the product dialog and list rows

- **Owner:** UI markup, Price arithmetic.
- **Files:** `app.js` offer table (`~4490–4512`), `listItemDetails` (`~3118`).
- **Change:** when a deal applies, derive the unit rate from the deal price per unit, not from the
  shelf price. Show the shelf rate and the deal rate as separate, labelled values. Reuse the
  existing `unitPriceFor(product, store, override)`; no new helper unless the second line needs one.
- **Test:** 500 g at $4.00 with "2 for $7.00" → dialog, list row and receipt all show $0.70/100g
  when the deal applies, and $0.80/100g at quantity 1. Fixed cents, one new suite or an addition
  to `test/pricing-basket.test.mjs`.
- **Accept:** the number beside a deal never contradicts the line total; table stays readable at
  390px; no `title`-only value.

### P2 — Run Playwright against a local server (not production)

- **Owner:** QA; DevOps confirms isolation.
- **Files:** new `scripts/browser-check.mjs`, `"browser:check"` in `package.json`.
- **Setup:** `npm ci`; `npx playwright install chromium`; `python3 -m http.server 4173 --bind
  127.0.0.1` from the repo root.
- **Fixture:** seed `grocer-demo-v1`, route `**/data/store-prices/*.json` to a fixed file with
  **array** deals, so the run does not depend on the refresh.
- **Assertions:** (1) own list + `#list=` payload → both items, merged quantity, toast, Undo
  restores; (2) `wow:8` selected → pill reads 7 Dec and the stale banner shows; (3) qty 2 with the
  club switch off → $9.00, on → $8.40; (4) 390×844 → no horizontal overflow, tab bar visible,
  toast does not cover it, add → My List works.
- **Hard rule:** fail if `BASE_URL` is unset, so it can never touch production. The deployed build
  predates `80670ed`, so `SMOKE_URL` must not be used for this.
- **Accept:** the four checks pass or fail for a named reason; console errors fail the run.
- **Not testable headlessly:** iOS input zoom, camera/torch, native share, screen-reader output.

### P3 — Verify the promotion data contract

- **Owner:** Price + QA; DevOps reviews the pipeline.
- **Change:** prove that a refreshed file holds a list of tuples and that the app reads it.
- **Test:** build a fixture store file `{ deals: { id: [[…],[…]] } }` through
  `build-store-price-data.mjs` into a temp dir, assert the array survives; boot `app.js` with it
  and assert `basketLinePricing` takes the non-club offer with the card off; assert a single tuple
  still works. Add a `dealCandidatesForProduct` unit test (currently the writer has no unit test).
- **Accept:** both shapes pass; a malformed tuple is dropped, not charged; the smoke test reads
  both shapes (already changed) and dedupes SKUs (R-2).
- **Rollback:** delete the temp dir; `git diff data/` must be empty.

### P4 — Run a real catalogue refresh in a safe test environment

- **Owner:** DevOps; Security checks what is logged.
- **Isolation:** the full `scripts/refresh-prices.mjs` is **not** safe: it rewrites
  `data/paknsave-import.js`, `data/newworld-import.js` and the whole `data/` tree. Use the
  individual scripts with every output in `/tmp`:
  1. `T=/tmp/tb-refresh-$(date +%s)`; four `scripts/pull-foodstuffs.mjs` runs with `BRAND`,
     `STORE_NAME`, `OUT=$T/raw/*.json`, each under `timeout 300`.
  2. `RAW_DIR=$T/raw OUT=$T/catalogue.js FETCHED_AT=<today NZ> CHECKED_AT=<UTC now>
     node scripts/build-catalogue.mjs`.
  3. Inspect: per zone, count deals, assert every value is a list, every tuple has 7 fields,
     per-unit price beats shelf, and report products with more than one promotion.
  4. Optional branch layer: `OUT_DIR=$T/store-pull`, then `build-store-price-data.mjs` with
     `CATALOGUE=$T/catalogue.js` (it rewrites the catalogue it loads) and
     `SOURCE_DIR`/`OUT_DIR` pointed at `/tmp`.
- **Security:** never print tokens, cookies or `Authorization` headers; no credentials are
  committed; `git status` before and after; delete `$T`.
- **Accept:** either a verified array-shaped catalogue in `/tmp` plus a shape report, or a named
  network/source failure. No change under `data/` either way.

### P5 — Mobile shopping and shared-list workflows

- **Owner:** UI + QA, inside the P2 run at 390×844.
- **Checks:** no horizontal overflow; tab bar present and reachable; search input at least 16px
  (expected to fail: `UI-01`); add and step an item, totals change by the right cents; open a
  shared link over an existing list, confirm merge and Undo; toast does not intersect the tab bar
  (`UI-08`); freshness pill readable.
- **Accept:** each check recorded as pass, fail or not-run. Pre-existing failures are baselines,
  not regressions.

## Order and gates

1. P3 (contract proof, no network) and R-2 (smoke dedupe) first: they protect the first refresh.
2. P1 (PRICE-03) next: money on screen, tested with fixed cents.
3. P2 + P5 together: one local browser run proves both.
4. P4 last: network-dependent, needs a clean tree and a temp dir.
5. R-1 (retry trigger) rides with P1: one visibility handler, one test.

Every change: separate small diff, named test seen failing first, `npm test` + `node --check`,
comment-only cross-review, then human approval. Nothing merges to `main` without it.

## Environment finding (9 December 2026)

The local browser run was attempted. It is blocked in this VM, with evidence:

| Step | Result |
|---|---|
| `npm ci --no-audit --no-fund` | ok — 6 packages in 967 ms |
| `npx playwright --version` | 1.65.1 |
| `npx playwright install chromium` | ok — 199.3 MiB downloaded |
| `chromium.launch()` | fails: `error while loading shared libraries: libglib-2.0.so.0` |
| `npx playwright install-deps chromium` | fails: `sudo: The "no new privileges" flag is set`; uid is not root |
| `/usr/lib/x86_64-linux-gnu/libglib-2.0.so.0` | absent |
| `python3 -m http.server 4173 --bind 127.0.0.1` | HTTP 200, `app.html` served |

So P2 and P5 cannot execute here until the image carries Chromium's system libraries. The CI
runner already runs `npx playwright install --with-deps chromium` (`pages.yml:486`), so the suite
belongs there, or on a machine where the libraries exist. The attempted check lives at
`node_modules/.tb-browser-check.mjs` (gitignored, not part of the repository); mission 2 should
commit it as `scripts/browser-check.mjs`. No production URL was contacted.

## Open risks

- No committed data holds two promotions yet, so PRICE-01's gain appears only after a refresh.
- The smoke test change (67 lines) has never been executed; P2 does not run it either.
- The freshness pill will read 7–8 Dec until Woolworths publishes today's data.
