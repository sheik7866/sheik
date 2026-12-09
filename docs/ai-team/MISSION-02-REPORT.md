# Mission 2 report — fixes, contract proof, refresh attempt

Date: 9 December 2026. Branch: `mission-02/fixes`, from `043701d`.
Commits: `77fccda` (duplicate SKU), `57e2b8d` (retry, deal units, pooling), `df255e9` (pooled
unit rate), `ab763a3` (browser suite), plus this documentation commit. Mode: C — the six
specialist reviews ran separately before the mission and again as six cross-review runs after
it; implementation and testing were one pass by the Chief Architect.

**Not merged, not pushed, not deployed.**

## Status

| Item | Result | Evidence |
|---|---|---|
| R-1 retry on visibility | Fixed | `app.js` visibility handler; 3 tests, 1 failed on the old app |
| R-2 duplicate SKU in smoke groups | Fixed | `pushProductOnce` in `scripts/deal-utils.mjs`; smoke uses it twice; 1 test |
| PRICE-03 dialog and list unit rate | Fixed | `app.js` list row and dialog; 3 tests, 2 failed on the old app |
| P3 both promotion shapes | Verified | `test/deal-contract.test.mjs`; builder fixture: 203 branch files, 406 tuples, 0 malformed |
| R-3 pooled selection | Confirmed and fixed | Group on the cheapest shared offer; skip a pool that costs more than per-line pricing; 4 tests, 1 failed on the old app |
| Pooled line unit rate | Found in cross-review, fixed | `df255e9`; grouped lines now carry `total / qty`; 1 test failed before the fix |
| P2 Playwright | **Not executed** | Chromium cannot start: `libglib-2.0.so.0` missing, no privilege to install; suite committed for CI |
| P5 mobile and shared list | **Not executed** | Same blocker; the checks are in `scripts/browser-check.mjs` |
| P4 isolated refresh | **Blocked at source** | `Error: Guest token 403` (Cloudflare challenge); no file written; `data/` untouched |

## Test evidence

- Level: unit, real `app.js` inside the vm harness, plus direct import of the writer.
- Command: `npm test` → **57 tests, 57 pass, 0 fail** (baseline before this mission: 40).
- Before-fix check: with `app.js` stashed, the same suites gave **16 tests, 12 pass, 4 fail** on the
  retry, the list unit rate, the dialog unit rate and the club-hides-pool case. A second run with
  the pooled-unit test added gave **7 tests, 5 pass, 2 fail**. The five red cases are the fixes,
  not tautologies.
- `node --check` clean on `app.js`, `scripts/smoke-live.mjs`, `scripts/deal-utils.mjs`,
  `scripts/browser-check.mjs`, `test/helpers/app-harness.mjs`.
- Not run: browser, 390px layout, keyboard, screen reader. The browser binary cannot start here.

## P3 builder proof

`scripts/build-store-price-data.mjs` run with `SOURCE_DIR`, `OUT_DIR` and `CATALOGUE` all under
`/tmp`, with a stub for every non-base branch:

```
[build-store-prices] 46994 products (0 branch-only), 203 branch files, 203 overrides, 203 deals
{"files":204,"deal_arrays":406,"missing":1,"bad":0}
```

The one "missing" file is `manifest.json`, which carries no deals. Every branch file kept both
tuples, each seven fields. `git status --short data/` stayed empty.

## P4 refresh attempt

`BRAND=pns STORE_NAME="Mt Albert" OUT=/tmp/.../paknsave.json node scripts/pull-foodstuffs.mjs`
exited 1. The message was `Error: Guest token 403` with an HTML "Just a moment..." challenge, so
the source refused the guest token. No token, header or cookie was printed or recorded. The output
file was not created and `data/` did not change. A safe rerun needs a network path the source
accepts; the isolation setup itself worked.

## Cross-review (six separate runs)

| Role | Result |
|---|---|
| Code | **Objection:** grouped lines had no `unit`, so the receipt showed a shelf rate. Fixed in `df255e9`; now no objection. |
| UI/UX | No layout or accessibility objection. Minor copy: the offer name repeated beside `dealDetail`. Shortened to `when you buy 2`. |
| Price | No objection. Overpay sweep of 192 baskets: worst overpay $0.00; 2 for $9 at qty 3 still $14.00. |
| QA | No objection. 16 new tests counted, 4 observed red on the old app; browser and keyboard named as unrun. |
| DevOps | No objection. Dedupe cannot skip a real pair; the 403 is a source challenge, not a code fault. |
| Security | No objection. No secret or personal data in the diff; `data/` untouched; the retry stays same-origin and cooldown-bounded. |

## Browser limitation

`npx playwright install chromium` downloaded 199.3 MiB, then launch failed with
`error while loading shared libraries: libglib-2.0.so.0`. `npx playwright install-deps chromium`
failed because `sudo` cannot run (`no new privileges`), and no system browser exists.
`scripts/browser-check.mjs` is committed so the CI runner — which already installs Chromium with
`--with-deps` — can run it. It has **not** been executed anywhere and must not be reported as
passing.

## Accessibility and keyboard

Not executed. No browser could start, so focus order, the tab bar, dialog focus return and a
screen-reader pass were not observed. What can be stated from the code: both unit values are real
text in the price cell, the table keeps `th scope`, and no value is exposed only through `title`.
The browser script records the 390px overflow and search-input size; it does not yet test the
keyboard path.

## What this mission did not prove

- That the browser suite passes, or that the layout is right at 390px.
- That a real refresh produces list-shaped deals from the live source; only the builder path is proven.
- That the smoke test passes against a deployed build; it needs a deploy, and deploys are withheld.
