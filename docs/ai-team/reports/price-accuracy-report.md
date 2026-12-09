# Price accuracy report — mission 3

Date: 9 December 2026. Browser: fixed fixtures routed per branch. Unit: real `app.js` in the vm
harness. Not merged, pushed or deployed.

## Browser results (10 checks, 10 pass)

| Case | Setup | Total |
|---|---|---|
| Standard price | milk, qty 1, no deal | **$5.00** |
| Club price | club $4.20, card on, qty 2 | **$8.40** |
| Multi-buy | 2 for $9.00, qty 2 | **$9.00** |
| Overlapping offers | club $4.20 + 2 for $9.00, card off, qty 2 | **$9.00** (club skipped) |
| Quantity limit | 2 for $9.00 limit 3, qty 4 | **$19.00** (one group + 2 shelf units) |
| Pooled offer | milk 1 + eggs 2 on 3 for $12.00 | **$12.00** |
| Unit price | 2 for $9.00, qty 2 | **$2.25/1L** beside a $4.50 charge |
| Missing branch price | branch B returns 404 | **$5.00**, no invented price |
| Failed request | first request 503 | console error only, no page error |
| Recovery | reload | **$5.00** |

Stale data: branch files dated 8 Dec with a 9 Dec catalogue show the pill "8 Dec · 1 day old" and
the stale banner on every run.

## Unit results

`npm test` → **58 tests, 58 pass** (57 before this mission's copy test). They cover the 60 s
cooldown, hidden tab, ready branch, both deal shapes, malformed tuples, pooled selection and the
pooled unit rate.

## Committed data check

`npm run prices:verify`:

```
products 46,994 · branches 203 · files 204 · missing 0
catalogue tuples 7,665 · branch tuples 475,065 · malformed 0
products with more than one promotion: 0
dates 2026-12-08 → 2026-12-08 (1 day old)
```

So no committed product yet carries two promotions. PRICE-01 and the pooled-offer work are proven
by tests and fixtures, not by live data. That needs the next successful refresh.

## Not verified

- A live refresh producing list-shaped deals (source blocked; see the data reliability section).
- Split-shop totals above $1 saving, specials-only chains, Four Square prices in totals.
- Prices after a real catalogue change.
