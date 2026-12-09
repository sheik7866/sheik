# Defect list — mission 3

Date: 9 December 2026. Every entry says how it was found and what proves the state.

| ID | Severity | Defect | Status | Evidence |
|---|---|---|---|---|
| D-01 | High | Freshness pill kept the catalogue date after branch files loaded, hiding a day-old branch price | **Fixed** — `renderAll()` now refreshes it | Browser probe: dates `[09, 08, 08]` but pill "9 Dec"; now "8 Dec"; test in `branch-retry.test.mjs` |
| D-02 | High | Search field 14.4 px on phones; iOS zooms on focus | **Fixed** — 1 rem in `app.css` | Browser measured 14.4 → 16 px at all three widths |
| D-03 | High | Dialog opened with focus outside its content; the first fix lost focus again when barcode data re-rendered | **Fixed** — focus the dialog element (`tabindex="-1"`) | A11y check failed, then passed; run twice to confirm |
| D-04 | Low | Deal line repeated the offer when the source description was the same as the label | **Fixed** — `dealDetail()` skips a restated description | Desktop dialog screenshot; unit test |
| D-05 | Medium | No committed product carries two promotions, so the multi-offer path is only fixture-proven | **Open** — needs a successful refresh | `prices:verify`: 0 products with more than one |
| D-06 | Medium | Live Foodstuffs pull returns `403` with a Cloudflare challenge from this network | **Blocked** — not bypassed | `pull-foodstuffs.mjs` exit 1 at guest token; `curl` 403 on both banners |
| D-07 | Low | Transient toast overlapped the saving line in the totals card at 390 px | **Fixed** — toast docks under the app bar at 520 px and narrower; suite measures the toast box against the totals and tab bar, 0 overlap at all three widths | `mobile-390x844-list.png` |
| D-08 | Low | CI workflow for the browser suite has not run | **Open** — needs a push, which is withheld | `.github/workflows/browser-check.yml` |

No security defect was found in this mission. No secret, token or personal list data appears in the
tests, fixtures or reports.
