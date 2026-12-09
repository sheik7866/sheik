# I. Prioritised 30-day improvement roadmap

Rules this roadmap obeys: small, independently testable changes; a separate branch per change;
tests before merge; human approval before `main`; no feature removed without approval; no
invented prices; no secret in the repo.

Order is by **risk to money and trust first**, then reliability, then speed, then polish. Each
item names its finding, owner, the test that proves it, and the gate.

## Week 1 — Guard rails and trust in the numbers

| # | Change | Findings | Owner | Test | Branch |
|---|---|---|---|---|---|
| 1.1 | Add pricing unit tests: basket total, multi-buy threshold, limit overflow, club gating, assorted allocation, unstocked exclusion, specials-only exclusion | G3 #1–#8 | QA | `npm test` grows from 17 to ~25, all green | `test/pricing-basket` |
| 1.2 | Add unit-price and GTIN table tests before touching either | G3 #9, #12 | QA | fixed fixtures for 6×330 ml, 1.5 L, 500 g, each; EAN-8/13 and UPC-A padding | `test/unit-price-gtin` |
| 1.3 | Shared-link import asks "replace or add?"; never overwrites silently | `BUG-01`, `SEC-04` | Code Auditor | old list survives a shared link; add merges quantities | `fix/shared-list-merge` |
| 1.4 | Failed branch fetch is no longer "ready"; one retry, and island prices labelled when the branch file is missing | `BUG-02` | Price + Code | fetch rejects → branch-only price is `null`; retry counted once | `fix/branch-fetch-fallback` |
| 1.5 | Keep every usable promotion per product and choose after the club filter | `PRICE-01` | Price | club off uses the multi-buy; club on uses the better of the two | `fix/deal-selection` |
| 1.6 | Unit price follows the applied deal (multi-buy and club) | `PRICE-03` | Price | 2-for-$7 at qty 2 shows $3.50-derived unit rate | `fix/unit-price-deal` |
| 1.7 | Freshness label = oldest selected dataset; Woolworths rows labelled with their own date | `PRICE-02`, `OPS-06` | Price + DevOps | two datasets with different dates → header names the older | `fix/freshness-label` |

**Week 1 gate:** all new tests pass; no price path reads an estimate; a human reviews the diff to
`priceState()`/`basketPricingAtStore()` line by line.

## Week 2 — Pipeline reliability and data integrity

| # | Change | Findings | Owner | Test | Branch |
|---|---|---|---|---|---|
| 2.1 | Fail the build when any chain's source date is more than a day old (documented morning grace) | `OPS-02` | DevOps + Price | fixture with yesterday's `sourceDate` fails | `ci/chain-freshness` |
| 2.2 | Cross-dataset date consistency check in the staging verify step | `OPS-06` | DevOps | mismatched fixture fails | `ci/data-consistency` |
| 2.3 | 30 s request timeouts in every puller | `OPS-03` | DevOps | mock that never responds rejects within bound | `fix/fetch-timeouts` |
| 2.4 | Per-job permissions, SHA-pinned actions, `persist-credentials: false` on smoke | `SEC-09`, `OPS-05` | Security | workflow lint rejects tags and write scope | `ci/least-privilege` |
| 2.5 | External freshness monitor on `data/status.json` | `OPS-04` | DevOps | stop keeper 24 h in a fork → alert fires | `ops/external-monitor` |
| 2.6 | Record and alert on coverage/barcode age | `OPS-08` | DevOps | 9-day-old coverage raises an issue | `ops/asset-staleness` |
| 2.7 | Prove the staple → GTIN rules with one shared helper | `ARCH-02`, `BUG-10` | Code | table test over 28 staples | `refactor/gtin-utils` |

**Week 2 gate:** two consecutive refresh days with a green build and all four datasets dated the
same day by 09:00 NZ; the stale-price issue mechanism proven by a forced failure.

## Week 3 — Speed on a phone

| # | Change | Findings | Owner | Test | Branch |
|---|---|---|---|---|---|
| 3.1 | One pricing pass per render; remove the duplicate `listTotals`/`splitPlan` calls | `BUG-03`, `PERF-07` | Code | call counter: one pass per `renderAll()` on a 50-row list | `perf/single-pricing-pass` |
| 3.2 | Sort only the visible page | `PERF-03` | Code | at most `visibleLimit` products priced per sort | `perf/lazy-sort` |
| 3.3 | Per-branch coverage files; fetch only selected stores | `PERF-02` | DevOps + Code | one branch bitmap reports stock; CI checks every branch has a file | `perf/coverage-per-branch` |
| 3.4 | Catalogue off the critical path: shell first, then hydrate | `PERF-01` | DevOps + Code | first product card renders before the catalogue request ends | `perf/catalogue-async` |
| 3.5 | Version every `data/` fetch | `PERF-04` | DevOps | CI grep fails on an unversioned fetch | `fix/cache-busting` |
| 3.6 | O(1) barcode map | `BUG-06` | Code | map populated after `applyGtins`; duplicate codes resolve identically | `perf/barcode-map` |

**Week 3 gate:** measured transfer on a cold load (report before/after bytes); no regression in
the smoke test; a 50-row basket stays responsive on a mid-range device — measured, not assumed.

## Week 4 — Usability, accessibility, cleanup

| # | Change | Findings | Owner | Test | Branch |
|---|---|---|---|---|---|
| 4.1 | 16px inputs on mobile; toast above the tab bar; 44px link buttons | `UI-01`, `UI-08`, `UI-09` | UI | Playwright at 390px asserts font-size and tab visibility | `fix/mobile-inputs` |
| 4.2 | Focus management: list rows and tab switch | `UI-04`, `UI-05` | UI | keyboard-only Playwright focus assertions | `fix/focus-management` |
| 4.3 | Debounce the results live region; raise the meta text floor | `UI-03`, `UI-06` | UI | one announcement per pause; font-size audit at 390px | `fix/a11y-announcements` |
| 4.4 | Branch search as a combobox | `UI-07` | UI | arrow keys + Enter; `aria-expanded` toggles | `fix/store-combobox` |
| 4.5 | Drop the dead stylesheet and `script.js`; consolidate breakpoints | `UI-02`, `UI-10`, `ARCH-03`, `PERF-05` | UI + Code | staged-site check; visual diff 375/768/1280 | `chore/css-cleanup` |
| 4.6 | Meta CSP and referrer policy | `SEC-03` | Security | smoke fails on any CSP violation | `security/csp` |
| 4.7 | Validate and escape Grocer ids; image host allow-list | `SEC-01`, `SEC-05` | Security | crafted id renders escaped | `security/escape-grocer-ids` |
| 4.8 | Scanner: sample-barcode filter, watchdog clear, `aria-hidden` video | `BUG-04`, `BUG-09`, `UI-11` | QA + UI | demo product always has a code; 12 s live stream keeps "Camera on" | `fix/scanner-polish` |
| 4.9 | "Clear saved data" action; disclose outbound requests in About | `SEC-08`, `SEC-07` | Security + UI | storage emptied; copy assertion passes | `feat/privacy-controls` |

**Week 4 gate:** accessibility pass with keyboard + one screen reader; smoke green; a human
sign-off on the visual diff.

## Week 1 status (9 December 2026)

| # | Item | Status |
|---|---|---|
| 1.1 | Pricing unit tests | **Done** — `test/pricing-basket.test.mjs`, 8 tests. All 40 tests pass; baseline was 17. |
| 1.2 | Unit-price and GTIN table tests | Deferred to week 2; no unit-price code changed in this set. |
| 1.3 | Shared link merges, with Undo | **Done** — `test/shared-list.test.mjs`, 5 tests. |
| 1.4 | Branch fetch not "ready" on error, 60 s retry | **Done** — `test/store-price-fetch.test.mjs`, 5 tests. |
| 1.5 | Every usable promotion kept and chosen at pricing time | **Done in code**; needs the next refresh to supply multi-promotion data. Writer and smoke test changed together. |
| 1.6 | Unit price follows the deal | **Done** — receipt, product dialog and list rows show the deal rate; `test/deal-units.test.mjs` plus browser checks. Sort still uses the shelf rate (`PRICE-04`). |
| 1.7 | Freshness label = oldest dataset | **Done** — `test/price-freshness.test.mjs`, 3 tests; banner copy now says "a price source". |

Not merged or deployed: awaiting human approval (protocol section 11).

## Mission 3 status — browser quality (9 December 2026)

| Item | Status |
|---|---|
| Playwright suite runnable locally and in CI | **Done locally** — 60/60 checks, twice in a row; CI workflow added, not yet executed (no push). |
| Phone widths 390, 375, 430 | **Done** — no overflow, cards and dialogs fit, tabs/search/basket/list pass. |
| Full shopping journey | **Done** — 13/13, including receive + merge + Undo in a second tab. |
| Price accuracy | **Done** — 10/10 browser cases; 58 unit tests. |
| Accessibility | **Partly done** — keyboard, focus, names, labels, measured contrast pass; no screen reader. |
| Data reliability | **Blocked live, verified offline** — source returns 403 to this network; `npm run prices:verify` checks shape, coverage and dates. |
| Defects | D-01 to D-04 fixed; D-05 to D-08 open or blocked (`docs/ai-team/reports/defects.md`). |

Still true: no committed product carries two promotions, so the multi-offer path is proven by
fixtures and tests, not by live data. The next successful refresh is the gate for that.

## Deliberately deferred (needs approval or more evidence)

| Item | Why |
|---|---|
| Split `app.js` into modules | High churn; do the pricing/unit extraction only after week 1 tests exist. |
| Move the catalogue to JSON + per-zone files | Big win but changes the deploy contract; after `PERF-02`. |
| Delete `script.js` / 109 CSS classes | Rule 11: removing shipped files needs explicit approval. |
| Remove the estimate machinery entirely | `PRICE-07`; needs a data migration for any saved `base` value. |
| Add a backend for live prices | Out of scope and against "do not rebuild". |

## Measures of success at day 30

1. Prices for all four datasets dated today by 09:00 NZ on 95% of days; never green while a chain
   is > 1 day behind.
2. Every promotion the source publishes is available to the shopper when they can use it.
3. Unit price never contradicts the deal printed beside it.
4. First load under 1.1 MB gzip (from ~2.1 MB) and a 50-item basket renders in one pricing pass.
5. 25+ tests including the pricing arithmetic; no function in the money path is untested.
6. Zero High findings from this audit open.
