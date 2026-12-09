# Mobile compatibility report — mission 3

Date: 9 December 2026. Chromium 159 headless, device pixel ratio 1, touch not emulated. Not merged,
pushed or deployed.

## Results

| Check | 390×844 | 375×812 | 430×932 |
|---|---|---|---|
| Horizontal overflow | 0 px | 0 px | 0 px |
| Tab bar visible | pass | pass | pass |
| Tab switching (list, stores, shop) | pass | pass | pass |
| Search returns cards | 60 | 60 | 60 |
| Product card width | 157 px | 149 px | 177 px |
| Dialog fits | 390×832 | 375×800 | 430×858 |
| Basket + list after add | 1 row, total shown | 1 row, total shown | 1 row, total shown |
| Search input font size | 16 px | 16 px | 16 px |

24 mobile checks, 24 pass.

## Defect found and fixed

The search field measured **14.4 px** on all three widths (`.shop-search input` at
`max-width: 430px` set `0.9rem` over a `0.94rem` base). iOS zooms the page when a field under 16 px
gets focus. `app.css` now sets 1 rem in both places, and the suite measures 16 px.

## Screenshots

- `mobile-390x844-dialog.png`, `mobile-390x844-list.png`
- `mobile-375x812-dialog.png`, `mobile-375x812-list.png`
- `mobile-430x932-dialog.png`, `mobile-430x932-list.png`

The screenshots show the 8 Dec "1 day old" pill, the stale banner, the product dialog fitted to the
width, and the list with totals. Product thumbnails show a broken-image mark because the test
serves a 1×1 placeholder for the image CDN; this is a fixture artefact.

## Observation, not fixed

The transient toast ("Anchor Blue Milk added to your list") sits over the saving line in the totals
card at 390 px. It does not cover the tab bar and it disappears on its own, so it is recorded as a
minor overlap, not a blocking defect.

## Not tested

- Real iOS Safari and Android Chrome.
- Pinch zoom, safe-area insets, landscape, and the camera scanner.
- Touch targets were not measured for 44 px guidance.
