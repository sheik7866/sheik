# C. Critical bug report

No **Critical** bug was found. A Critical here means wrong money presented as fact, or silent
loss of the shopper's own data. Four High and four Medium findings below cause real harm; two Low
findings are maintainability. Price and provenance defects follow in their own section.

Each finding: location → evidence → severity → business impact → fix → test.

---

## BUG-01 — A shared list link silently deletes the recipient's own list

- **Where:** `app.js:3798–3810` (`applySharedListFromUrl`), run at boot from the hash.
- **Evidence:**

  ```js
  state.list = shared.list;
  state.picked = shared.picked;
  if (shared.stores.length) state.stores = shared.stores.slice(0, storeCap());
  saveState();
  history.replaceState(null, "", `${pathname}${search}`);   // hash removed
  ```

  No confirmation, no merge, no Undo.
- **Severity:** High.
- **Impact:** a shopper who opens a family member's link loses their own basket, tick marks and
  store picks immediately and permanently. This is the only path in the app that destroys user
  data, and it needs one tap in a chat app.
- **Fix:** never overwrite implicitly. Show a small dialog: "This link has 12 items. Replace your
  list (7 items) or add these items?" Merge by id and keep the larger quantity; only then call
  `saveState()`. Keep the hash until the shopper chooses.
- **Test:** vm boot with a saved list, set `location.hash` to a valid payload, call
  `applySharedListFromUrl()`, assert the old list is intact and `localStorage` is unchanged
  before a choice; then assert "add" merges quantities and "replace" swaps.

## BUG-02 — A failed branch price fetch is cached as "ready", so island prices pass as branch prices

- **Where:** `app.js:3926–3932` (catch sets `status: "error"`), `app.js:1395–1403`
  (`storePricesReady`), `app.js:1428–1460` (`importedPrice`).
- **Evidence:**

  ```js
  return entry?.status === "ready" || entry?.status === "error";
  ```

  With `error`, `storePriceOverrideFor()` finds nothing and `importedPrice()` falls through to
  `zonePriceFor()`, returning the banner's island price with `kind: "imported"`.
- **Severity:** High.
- **Impact:** on flaky mobile data the basket can be built from prices the branch may not charge,
  with no warning, while the About panel promises "every branch uses its own price list".
- **Fix:** do not treat `error` as ready. Retry once on `visibilitychange`/tab focus. If the
  branch file is still missing, label the rows "island list — branch list unavailable" and keep
  the store out of the "cheapest" claim.
- **Test:** stub `fetch` to reject, add the branch, assert `priceState()` for a product that only
  the branch overrides is `null` (not the zone price) and that a retry is attempted once.

## BUG-03 — Basket pricing is O(n² × stores) on every render

- **Where:** `renderList()` `app.js:3105–3110`, `listItemDetails()` `app.js:3016`, `bestBasketOffer()`
  `app.js:2013–2030`, `basketPricingAtStore()` `app.js:1181`; `renderAll()` `app.js:~3840`.
- **Evidence:** each list row calls `bestBasketOffer(row.id, row.qty)`, which calls
  `basketPricingAtStore(store)` for every selected store, which maps **every** list row again.
  `renderAll()` then calls `listTotals()` twice and `splitPlan()` twice.
- **Severity:** High (performance; grows with the shop).
- **Impact:** a 50-item list across 6 stores is roughly 18,000 line pricings per render, and every
  `+` tap triggers it. The app gets slow exactly when the basket is full.
- **Fix:** compute `listTotals()` once per state change, pass the per-line pricing into
  `listItemDetails` and `renderTabs`. Return `splitPlan()` from `shoppingPlan()` and reuse it.
- **Test:** vm test with 50 rows and 6 stub stores; wrap `priceFor` in a counter, assert one pass
  per `renderAll()` and fewer than N calls.

## BUG-04 — "Use a sample barcode" does nothing for 8 of the 28 demo staples

- **Where:** `app.js:5151` picks `DEMO_PRODUCTS[Math.random()]`; `scanner.js:383` returns early
  when `demoCode` is empty.
- **Evidence:** measured from committed data: 28 staples, 3 with no GTIN, 5 with conflicting
  GTINs, 20 usable. No usable code: `bananas-kg`, `pasta-500`, `rice-1kg`, `peas-1kg`,
  `laundry-1kg`, `chicken-1kg`, `eggs-12`, `avocado-each`.

  ```js
  demoBtn?.addEventListener("click", () => { if (!demoCode) return; ... });
  ```
- **Severity:** High (headline feature fails silently).
- **Impact:** about 29% of sample-barcode taps do nothing, with no message. A reviewer on a
  desktop without a camera concludes the scanner is broken.
- **Fix:** pick only from staples with `normalizeGtin(p.code)`; when none, show a status message
  instead of returning silently.
- **Test:** vm test that the chosen demo product always has a valid code; scanner test that an
  empty `demoCode` sets a status string.

## BUG-05 — One failed fetch disables price history and barcode data until reload

- **Where:** `app.js:515–518` (`BRANCH_HISTORY_CACHE.has(key)` returns early for `error`),
  `app.js:473–500` (`ensurePriceHistory` leaves `HISTORY_STATE === "error"`), `app.js:441–470`
  (`ensureGtins` re-arms only by resetting to idle).
- **Evidence:** the cache stores `{status: "error"}` and the guard treats any entry as done.
- **Severity:** Medium.
- **Impact:** a transient blip looks like "no history" or "no barcode recorded", which undermines
  the provenance the app is built on.
- **Fix:** retry when the dialog opens and the cached state is `error`, with a 60-second cooldown.
- **Test:** fail the first load, open the dialog, then succeed; assert a second attempt happens
  and the chart renders.

## BUG-06 — Barcode matching scans all 46,994 products per scan

- **Where:** `app.js:4925–4930`.
- **Evidence:**

  ```js
  return PRODUCTS.find((product) => normalizeGtin(product.code) === target) || null;
  ```
- **Severity:** Medium.
- **Impact:** `normalizeGtin` runs `replace`, length checks and a check-digit loop per product on
  every scan and every barcode search — a visible stall on a phone.
- **Fix:** build `Map<gtin, product>` in `applyGtins()` and when a live product registers.
- **Test:** assert two products with the same code resolve the same; assert the map is populated
  after `applyGtins()`.

## BUG-07 — `state.live` is capped on load but not in the session

- **Where:** `app.js:5002` (`state.live.push(row)`), `app.js:1004–1013` (`saveState` serialises it),
  `app.js:907` (load-side cap 200).
- **Evidence:** the load path keeps referenced rows and caps the rest; the in-session push has no
  such rule, and every save rewrites the whole array.
- **Severity:** Medium.
- **Impact:** a heavy search session grows storage until a quota failure, which then blocks normal
  toasts behind the assertive warning.
- **Fix:** apply the same referenced-then-capped rule on push, and debounce saves on quantity taps.
- **Test:** add 500 live products, save, assert stored rows are capped and referenced rows survive.

## BUG-08 — Removing a store has a 160 ms race with re-adding it

- **Where:** `app.js:3972–3998` (`removeStore` / `finishRemoveStore`).
- **Evidence:** `setTimeout(..., 160)` deletes the id later; `finishRemoveStore` re-checks
  membership, so a re-add inside the window is removed again after the toast said "added".
- **Severity:** Medium.
- **Impact:** store churn and basket totals that change for no visible reason.
- **Fix:** cancel the pending removal when the same store is added; store the timer by id.
- **Test:** `removeStore(id)` then `addStore(id)` before the timer; assert the store stays selected.

## BUG-09 — The scanner watchdog can warn on a working camera

- **Where:** `scanner.js:250–257`, cleared only in `stopStream()` (`scanner.js:150–155`).
- **Evidence:** the 12-second timer checks `video.videoWidth === 0`; it is not cleared when the
  first frames arrive.
- **Severity:** Low.
- **Impact:** a momentary stall (backgrounded tab, camera handoff) shows "This camera isn't
  sending a picture" while a picture is visible.
- **Fix:** clear the watchdog on the first decoded frame or non-zero `videoWidth`.
- **Test:** fake-camera Playwright: wait 12 s with a live stream, assert the status still reads
  "Camera on".

## BUG-10 — Dead `script.js` and a duplicated SKU rule

- **Where:** `script.js:1–54`; `demo-sku-map.js:14–38` vs `app.js:217–245`.
- **Evidence:** no HTML references `script.js`; `skuProductId` is byte-identical in two files.
- **Severity:** Low.
- **Impact:** a future editor can change the wrong copy; the shipped JS carries an unused file.
- **Fix:** delete `script.js` (needs approval) and move the rule into the shared helper from
  `ARCH-02`.
- **Test:** staging check that fails on unreferenced shipped files; `ARCH-02` table test.

---

# Price and provenance defects

These are the findings that decide whether the app tells the truth about money. The data contract
stores **one** deal tuple per product per zone (`ZONE_DEALS[zone][id]`), so every finding below
starts from that single-slot limit.

## PRICE-01 — A club-only offer hides the multi-buy the shopper can actually use (High)

- **Where:** `scripts/deal-utils.mjs:55–63` (one `best` kept), `app.js:1132–1152`
  (`basketLinePricing` applies nothing when `deal.club` and the card is off).
- **Evidence:** the keeper picks the promotion with `bestPromotion`, else the lowest unit price:

  ```js
  if (!best || (candidate.best && !best.best) ||
      (candidate.best === best.best && candidate.unit < best.unit)) best = candidate;
  ```

  With shelf $5.00, club 1-for-$4.50 and multi-buy 2-for-$9.00, only `[1,450,1,…]` survives. Club
  off → no deal applies → the shopper pays $5.00 for a pack they could have had at $4.50.
- **Severity:** High.
- **Impact:** the basket is too expensive and the "deals save" figure is understated; the
  cheapest-store ranking can be wrong. This is money, not cosmetics.
- **Fix:** store every usable promotion (or one per class: club and non-club) and choose at
  pricing time, after the club filter. The tuple contract can become a list without changing the
  render code.
- **Test:** crafted deal map with both promotions; club off → non-club multi-buy applies; club on
  → the cheaper of the two applies at qty 1 and qty 2.

## PRICE-02 — The header date ignores every chain but Foodstuffs (High)

- **Where:** `app.js:5473–5477` (`priceRefreshDate`), `app.js:5489–5505` (`renderStaleBanner`),
  `app.js:1481–1499` (`priceCheckLabel`).
- **Evidence:** the date is `CATALOGUE.fetchedAt` only, and the banner warns only when that date
  is a day old. The live data today: `store-prices` `fetchedAt 2026-12-09`,
  `woolworths-prices` **`sourceDate 2026-12-08`**, branch `checkedAt 2026-12-07T16:43`.
- **Severity:** High.
- **Impact:** the top bar says "Shelf prices 9 Dec" while a Woolworths row is two days old. The
  one claim the product cannot afford to get wrong is freshness.
- **Fix:** the label describes the **oldest** selected dataset (catalogue, each selected branch's
  `checkedAt`/`sourceDate`); name the outlier chain when they differ.
- **Test:** two branches with different dates → header names the older; no path can show a label
  newer than the data behind it.

## PRICE-03 — Unit price contradicts the deal printed beside it (High)

- **Where:** `app.js:1678–1693` (`unitPriceFor` → `effectivePriceFor`),
  `app.js:1546–1552` (`effectivePriceFor` applies only a threshold-1, non-club deal).
- **Evidence:**

  ```js
  function effectivePriceFor(productId, store) {
    const shelf = priceFor(productId, store.id);
    ...
    if (deal && deal.threshold === 1 && !deal.club && deal.price < shelf) return deal.price;
    return shelf;
  }
  ```

  The product dialog and receipt print the multi-buy next to this number, so a $4.00 item at
  "2 for $7.00" still reads its shelf-derived unit rate, and a receipt line charged $7.00 shows
  the undiscounted rate.
- **Severity:** High.
- **Impact:** unit price is the reason to use this app over a shelf label; when it disagrees with
  the line total the shopper cannot trust either.
- **Fix:** derive the unit rate from the price actually applied per unit (deal price ÷ threshold
  when a group applies, club rate when on), not from the shelf price.
- **Test:** 2-for-$7 at qty 2 → unit rate equals $3.50 converted to $/100g; qty 1 → shelf rate.

## PRICE-04 — "Unit price: low to high" compares $/100g with $/each (Medium)

- **Where:** `app.js:2864–2898` (`sortProducts`), `app.js:1619–1660` (`unitFromSize` returns a
  `dimension`), `app.js:1664–1676` (`unitPriceFromReference`).
- **Evidence:** every unit carries `dimension: "mass" | "volume" | "count"`, but the sort uses
  only `sortValue`, so 3 cents per 100 g ranks below 40 cents each.
- **Severity:** Medium.
- **Impact:** the ranking is arbitrary across aisles; a shopper sorting for value gets nonsense.
- **Fix:** sort within a dimension, or group the list by dimension when a unit sort is active.
- **Test:** fixture with mass, volume and count products; assert no cross-dimension interleaving.

## PRICE-05 — Before coverage loads, an unstocked item gets an island price (Medium)

- **Where:** `app.js:1428–1460` (`importedPrice`), `app.js:320–360` (`branchStocks` returns
  `null` when coverage is absent), `app.js:5595–5599` (coverage loads after paint).
- **Evidence:** the island price is suppressed only when `branchStocks(...) === false`; a missing
  coverage file yields `null`, so `zonePriceFor()` supplies a price for a pack the branch may not
  sell.
- **Severity:** Medium.
- **Impact:** lines can appear in the basket and then vanish when coverage arrives, or stay if
  the fetch fails; totals change with no shopper action.
- **Fix:** mark totals incomplete until the selected branches' coverage is known, or label the
  island-price rows as "island list" until the branch range confirms them.
- **Test:** boot with no coverage → the store is not "available"; totals are unchanged after
  coverage loads.

## PRICE-06 — The split-shop plan grants a shared limit at every store (Medium)

- **Where:** `app.js:2393–2433` (`splitPlan` prices each line with `basketLinePricing`),
  `app.js:1181–1240` (pooled limits exist only in `basketPricingAtStore`).
- **Evidence:** `splitPlan` calls `basketLinePricing(row.id, store, row.qty)` per line, so a
  "limit 4 per customer" offer is available in full to every line.
- **Severity:** Medium.
- **Impact:** the plan can promise a saving that the promotion limit does not allow; the plan
  note only warns that pooling "may need the whole shop at one store".
- **Fix:** when a limit is shared, price the split with the pooled limit, or exclude limited
  groups from the split total and say so.
- **Test:** two products on one limit-4 promotion, six units: the split total must not beat the
  true pooled total.

## PRICE-07 — An invented price is stored and required, though never shown (Medium)

- **Where:** `app.js:4943–4962` (`estimatePrice`), `app.js:5174–5190` (`grocerRow` sets `base`),
  `app.js:886–905` (`loadState` drops rows whose `base` is not a positive number).
- **Evidence:**

  ```js
  return { base: roundPrice(4.99 * factor), category: "Pantry" };
  ...
  !Number.isFinite(row.base) || row.base <= 0 ||   // row rejected
  ```

  No price path reads `base`. But rule 12 ("never invent prices") holds only by accident: a
  future render that reads `product.base` would publish a fabricated figure.
- **Severity:** Medium.
- **Impact:** latent trust risk, plus storage weight and a validation rule that protects a value
  nothing needs.
- **Fix:** stop computing a price in `estimatePrice` (keep only the category), drop the `base`
  validation, and migrate saved rows that carry one.
- **Test:** `priceState()` is null for a product that has only `base`; no render path reads it.

## PRICE-08 — Woolworths "advertised" prices are labelled shelf prices (Medium)

- **Where:** `app.js:1449` (`kind: "imported"`), `app.js:3564` (tooltip "Shelf price imported
  from the store"), versus `app.html:92–96` (Woolworths rows "show the price advertised that day —
  the sale price when there is one").
- **Evidence:** the row label and the About copy describe different things; the puller takes
  `coalesce(sale_price_cent, original_price_cent)` (`scripts/pull-grocer-prices.mjs:208–216`, read
  but not executed).
- **Severity:** Medium.
- **Impact:** a sale price presented as the shelf price understates the regular price, and a
  shopper who returns after the sale finds a different number with no explanation.
- **Fix:** carry a sale flag per row and label it "advertised · sale" or "advertised"; keep the
  About copy and the row label identical in meaning.
- **Test:** a row produced from a sale price renders the sale label; a non-sale row does not.

## PRICE-09 — "Last successful price check" reports the newest branch, not the worst (Low)

- **Where:** `app.js:1481–1499`.
- **Evidence:** `[...dates].filter(Boolean).sort().at(-1)` takes the maximum, so one fresh branch
  hides stale ones.
- **Severity:** Low.
- **Impact:** the check label can imply a freshness the selected basket does not have.
- **Fix:** report the oldest date and the count of branches behind it.
- **Test:** two caches with different dates → the label names the older.

## What holds (verified, keep it)

`priceFor()` returns only a recorded or published price; a missing line contributes 0 and makes
that store unavailable (`app.js:2361–2367`); specials-only stores are excluded from totals and
from the split plan (`app.js:2360`, `:2394`). No estimate reaches a total today — that is why
PRICE-07 matters as prevention, not as a live defect.

---

## Existing bugs that the current tests already guard (do not regress)

- Saved-list rows past the cache cap are kept (`test/state-storage.test.mjs`).
- All recorded shelf prices are kept, not the first 500.
- A failed save keeps the previous state, warns assertively, and is not overwritten by a
  confirmation toast or an Undo action.
- Price history records change points and delistings for islands, branches and Woolworths.
