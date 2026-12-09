# E. UI/UX improvement report

## Screens and breakpoints

One page, three panels plus dialogs: **Stores**, **Shop**, **My List**, then product, scanner,
receipt and bulk-price dialogs and a toast. `index.html` is a redirect.

Breakpoints: `app.css` switches to single-panel + fixed bottom tabs at **1140px**, then 760, 520,
430, 380, 360, plus a short-landscape rule. `styles.css` adds 1000/900/760/560/420. The JS tab
logic (`app.js:2672–2697`) matches the 1140px CSS switch.

**What already works well:** skip link with focusable `main`; native `<dialog>` + `showModal()`
gives a real focus trap and focus return; product cards are `<button>`s with price-bearing
`aria-label`s; 11 `aria-live` regions; `th scope` on dialog tables; reduced motion honoured;
safe-area insets on the tab bar; 44px close buttons.

## Findings

### UI-01 — iOS zooms the page on every text input (High)
- **Where:** `app.css:1083` (search `0.94rem`), `:615` (branch search), `:1701` (list filter
  `0.76rem`), `:2350` (bulk store/date `0.8rem`), `:2519` (receipt row `0.82rem`).
- **Evidence:** every input's font-size is below 16px.
- **Impact:** Safari auto-zooms on focus, the layout jumps and the fixed tab bar leaves the
  screen. The core "search a product" step feels broken on iPhone.
- **Fix:** `@media (max-width:760px){ input, select, textarea { font-size: 16px } }`.
- **Test:** Playwright at 390px asserts `getComputedStyle(input).fontSize >= 16px` for search,
  list filter and bulk inputs; manual iPhone check that tapping does not zoom.

### UI-02 — 109 of `styles.css`'s 133 class names are dead (Medium)
- **Where:** `styles.css:1–2043`, loaded at `app.html:13`; dead blocks from `.site-header`,
  `.hero__grid`, `.phone`, `.plans`, `.faq`, `.spec-table`.
- **Evidence:** measured: 109 class names never appear in `app.html`, `app.js` or `scanner.js`;
  about 1,150 lines are unreachable.
- **Impact:** 7.1 KB gzip and a parse on every load, plus two typography sources that force
  4 `!important` rules in `app.css` (`:449–454`).
- **Fix:** keep tokens, reset, `.skip-link`, `.btn*`, `.brand*`; move any live class into
  `app.css`; remove the `<link>`.
- **Test:** staged-site verification and smoke stay green; byte count falls; visual check of all
  three tabs at 375/768/1280.

### UI-03 — Screen readers announce the result count on every keystroke (Medium)
- **Where:** `app.html:218` (`#results-line`, `aria-live="polite"`), rewritten in
  `renderProducts` (`app.js:2980–2990`).
- **Evidence:** the region text changes on each `input` event.
- **Impact:** typing "milk" produces four announcements and buries the result.
- **Fix:** debounce the live-region text (~600 ms), or announce only on settle.
- **Test:** manual VoiceOver/NVDA pass while typing; one announcement per pause.

### UI-04 — Focus is destroyed when a list row is removed (Medium)
- **Where:** `app.js:4017–4034` (`stepQuantity`, `removeFromList`), rows replaced by `innerHTML`
  at `app.js:3066`.
- **Evidence:** the focused `−`/`×` button is discarded; focus falls to `<body>`.
- **Impact:** keyboard and switch users lose their place after every quantity change.
- **Fix:** after `renderList()`, focus the next row's remove button, or `#list-heading` when the
  list empties.
- **Test:** keyboard-only Playwright: Tab to `−`, press Enter; focus stays inside the list.

### UI-05 — Switching tabs on mobile leaves focus on the tab bar (Medium)
- **Where:** `app.js:2688–2693` (`setTab` toggles panels and scrolls to top; no focus move).
- **Evidence:** only `#list-heading` has `tabindex="-1"` and is focused, on a different path
  (`app.js:4893`).
- **Impact:** a screen-reader user hears "Shop section shown" but the new content is not read.
- **Fix:** focus the active panel's `h2` (add `tabindex="-1"` to all three headings).
- **Test:** Playwright: activate "Shop", assert `document.activeElement` is the Shop heading.

### UI-06 — Provenance and unit-price text is about 10px on a phone (Medium)
- **Where:** `app.css:1276` (product meta `0.65rem`), `:2405` (unit qualifier `0.6rem`),
  `:1164` (import banner `0.67rem`), `:540` (counters `0.66rem`).
- **Evidence:** 119 declarations are below `0.75rem`.
- **Impact:** the trust signals — "checked", "imported", "weekly special", unit price — are the
  smallest text on the page, for an audience that skews 45+.
- **Fix:** raise the floor for meta and badges to `0.8rem` (13px); keep only decorative eyebrows
  smaller.
- **Test:** 390px screenshot at 100% and 200% zoom; DevTools font-size audit.

### UI-07 — Branch search is not an accessible combobox (Medium)
- **Where:** `app.html:156` (`aria-label`, `aria-controls` only); `app.js:4588–4595` (Enter adds
  the first match).
- **Evidence:** no `role="combobox"`, `aria-expanded`, `aria-activedescendant`; ↑/↓ do nothing.
- **Impact:** it is unclear that a list opened, and the expected store-locator keys fail.
- **Fix:** add `aria-expanded` toggling and arrow-key/Enter navigation.
- **Test:** keyboard + NVDA pass of "Find a branch…".

### UI-08 — The toast covers the mobile tab bar (Medium)
- **Where:** `app.css:3889–3890` (`bottom: 1.35rem`, `z-index: 80`) vs tab bar `z-index: 45`
  (`:4039`).
- **Evidence:** toast sits above the ~54px tab bar.
- **Impact:** "added to your list" hides Stores/Shop/My List for the toast duration.
- **Fix:** in the ≤1140px block set `bottom: calc(5.5rem + env(safe-area-inset-bottom))`.
- **Test:** 390px viewport, add an item, assert tab labels are visible.

### UI-09 — Several list controls are 24px tall (Low)
- **Where:** `app.css:1625` `.link-btn { min-height: 24px }`; only `#clear-list` gets 44px
  (`:1634–1639`).
- **Evidence:** "See all", "Did you mean", "Reset ticks" inherit 24px.
- **Impact:** mistaps on dense controls.
- **Fix:** `min-height: 44px` at ≤760px with a negative margin to keep alignment.
- **Test:** DevTools measurement at 390px.

### UI-10 — Breakpoint sprawl and `!important` (Low)
- **Where:** 25 media queries in `app.css`, 9 in `styles.css`; duplicated `@media
  (max-width:1140px)` blocks at `:3956` and `:3989`; 4 + 3 `!important` declarations.
- **Evidence:** measured counts above; two identical-width blocks back to back.
- **Impact:** future layout fixes land in the wrong block.
- **Fix:** consolidate to 1140 / 760 / 480 and document them; resolved by UI-02.
- **Test:** visual diff at 1440/1024/768/390/320.

### UI-11 — The scanner video is exposed to assistive tech (Low)
- **Where:** `app.html:329` `<video id="scan-video" playsinline muted autoplay>`.
- **Evidence:** no `aria-hidden`; `#scan-status` already carries the state.
- **Impact:** a nameless "video" in the reading order.
- **Fix:** `aria-hidden="true"`.
- **Test:** accessibility-tree inspection.

### UI-12 — `index.html` is an unstyled redirect flash (Low)
- **Where:** `index.html:8` (`meta refresh`).
- **Evidence:** no styling, no heading.
- **Impact:** a blank flash on every visit to the published root.
- **Fix:** give it the splash background, or publish `app.html` as `index.html` in staging.
- **Test:** hard reload of the production root.

## Recommended workflow changes (not defects)

1. **One primary action per list row.** The row shows price, unit price, deal, store badges and
   three controls. Put "record price" into the product dialog and keep `+ / − / ×` in the row.
2. **Show "why this price" inline.** The provenance is in a `title` tooltip, which touch users
   cannot read. A visible 11px "checked 8 Dec" label beside the price is worth more than the
   tooltip.
3. **Move the freshness pill into the Shop panel on mobile.** In the top bar it competes with the
   Pro switch and is 10px.

## Not verified

No browser or device was used. Rendering, contrast on tinted badges, real iOS keyboard behaviour,
VoiceOver/NVDA focus behaviour and the feel of the 1140px tablet layout all need a manual pass.
Computed contrast for the main text pairs passes AA (`--ink-mute` 5.59:1, white on `--leaf`
5.43:1); `--citrus` (1.51:1) is defined but not used as text.
