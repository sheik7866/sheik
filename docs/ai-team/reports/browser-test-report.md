# Browser test report — mission 3

Date: 9 December 2026. Branch: `mission-03/browser-qa`. Not merged, pushed or deployed.

## What ran

`npm run browser:check` against `python3 -m http.server 4173 --bind 127.0.0.1`, with a seeded
`grocer-demo-v1` state and every branch price file served from a fixed fixture.

- **Result: 63 checks, 63 pass, 0 fail, 45 s** (latest run, after the toast fix and the 375 px overflow fix).
- Browser: Chromium 159.0.8154.6 (Playwright 1.65.1), headless.
- Console: zero page errors and zero console errors on the startup path. Failed branch requests are
  counted as a finding, not a crash (see the price report).

## Coverage

| Group | Checks | What it proves |
|---|---|---|
| Startup | 6 | 46,994-item catalogue renders; splash removed; two branch files load; oldest date wins; stale banner shows; console clean |
| Journey | 13 | search → dialog → two-branch compare → add → quantity → savings → share → receive → merge → undo |
| Prices | 10 | shelf, multi-buy, club, overlap, limit, pooled, unit rate, missing branch, failed request, reload recovery |
| Mobile | 24 | three viewports × 8 checks |
| Accessibility | 7 | keyboard, focus, names, labels, contrast |

## Fixtures

- Two real non-base PAK'nSAVE branches from `data/stores.js`; the app builds them itself.
- Shelf: milk 2 L $5.00 at branch A, $5.50 at branch B; eggs 12 $4.00 / $4.40.
- Deals: club 1 for $4.20; multi-buy 2 for $9.00; assorted 3 for $12.00.
- Branch date 8 Dec, catalogue date 9 Dec, so the staleness path is exercised every run.

## Screenshots

`docs/ai-team/screenshots/`: desktop start, desktop product dialog, accessibility state, and
dialog + list at 390×844, 375×812 and 430×932. A failing run also writes a screenshot.

## CI

`.github/workflows/browser-check.yml` runs unit tests, `npm run prices:verify`, the local server and
this suite, and uploads the screenshots. It starts on demand, on relevant pull requests, and nightly
at 07:15 NZST.

**Not executed in CI.** The branch has not been pushed, by instruction. The workflow is committed
and YAML-checked only by eye; PyYAML is not installed in the sandbox, so the file has not been
machine-parsed.

## Limitations

- Headless desktop Chromium only. No Safari, Firefox, iOS or Android device was used.
- The image CDN is stubbed with a 1×1 image, so product thumbnails show a broken-image mark in the
  mobile screenshot. That is a fixture artefact, not an app defect.
- The 60 s retry cooldown is covered by a unit test, not a browser wait.
