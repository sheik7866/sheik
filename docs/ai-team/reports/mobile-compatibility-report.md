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

27 mobile checks, 27 pass (9 per width; the toast-overlap check is new).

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

## Toast over the totals — fixed

On a phone the transient toast ("Anchor Blue Milk added to your list") sat over the saving line in
the totals card, because both used the bottom of the screen. The toast now docks under the app bar
at 520 px and narrower, so it never covers the totals or the tab bar. The mobile checks measure the
toast rectangle against `#totals` and `.app-tabs` while the toast is shown, and report no overlap at
390×844, 375×812 and 430×932. While the toast shows it covers the stale-price banner for about
2.4 s; the date and age stay visible in the app-bar pill, so no price warning is lost.

The same run found a 3 px horizontal overflow at 375×812. The brand, freshness pill and Pro switch
share one row, and the row was 3 px too wide. The app bar now uses a 0.35 rem gap and a smaller
freshness pill padding at 430 px and narrower. Overflow is 0 px at all three widths.

## Not tested

- Real iOS Safari and Android Chrome.
- Pinch zoom, safe-area insets, landscape, and the camera scanner.
- Touch targets were not measured for 44 px guidance.
