# Shopping journey report — mission 3

Date: 9 December 2026. One desktop Chromium context, two branches, fixed deals. 13 checks, 13 pass.
Not merged, pushed or deployed.

| Step | Result | Evidence |
|---|---|---|
| 1. Search for a product | pass | "Anchor Blue Milk" returns the card |
| 2. Open product details | pass | `#product-dialog` opens, shows barcode slot and price table |
| 3. Compare supermarket prices | pass | 2 rows: $5.00 (cheapest) and $5.50, difference +$0.50 |
| 4. Best qualifying promotion | pass | multi-buy 2 for $9.00 shown; club $4.20 shown as unavailable without the card |
| 5. Add products to basket | pass | list row appears, tab count and toast update |
| 6. Change quantities | pass | qty 1 → 2 re-prices $10.00 → $9.00 |
| 7. Total savings | pass | totals read "CHEAPEST SAVES $1.00" |
| 8. Save a shopping list | pass | saved to `grocer-demo-v1`; reload keeps it |
| 9. Share the list | pass | `#copy-list-link` puts `…#list=…` on the clipboard |
| 10. Receive and merge | pass | second tab opens the link; eggs added, milk 2 + 1 = 3 |
| 11. Undo the merge | pass | one click restores milk 2 and removes eggs |

## Notes

- The merge was tested the way a receiver really gets it: a **new tab** with a full page load. A
  hash-only change on the current page does not reboot the app, and the first version of the test
  wrongly assumed it did.
- The share link is generated locally and never sent to a server.

## Not tested

- `navigator.share` (native share sheet) — not available headless.
- Receipt printing, the barcode scanner and price recording.
- A merge that hits the 99-unit cap, and a merge while storage writes fail (covered by unit tests).
