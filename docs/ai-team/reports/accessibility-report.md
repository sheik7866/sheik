# Accessibility report — mission 3

Date: 9 December 2026. Headless Chromium. No screen reader was used. Not merged, pushed or deployed.

## Measured

| Check | Result | Evidence |
|---|---|---|
| Keyboard reaches controls | pass | `Trolleybird home → pro-toggle → About the data → store-search → Options for Pak'nSave Albany → Options for … Henderson` |
| Focus is visible | pass | search input: `outline: solid 2px`, plus inset highlight |
| Focus moves into the dialog | pass | dialog element receives focus (`tabindex="-1"`) |
| Escape closes and returns focus | pass | focus returns to the opening card (`data-product="milk-2l"`) |
| Every visible button has a name | pass | 0 unnamed visible buttons; the empty did-you-mean button is inside `hidden` and skipped |
| Dialog and totals expose labels | pass | `aria-labelledby="dialog-title"`, `#totals` has `aria-live="polite"` |
| Text contrast ≥ 4.5:1 | pass | body 16.02, tab label 18.26, totals 16.85, search 17.13 |

7 accessibility checks, 7 pass.

## Defects found and fixed

1. **Dialog focus.** A native `<dialog>` opening with `showModal()` did not reliably put focus
   inside. The first fix focused the close button, but the dialog body re-renders when barcode data
   arrives and focus was lost again (the check failed intermittently). The dialog element itself now
   gets `tabindex="-1"` and focus, so a re-render cannot drop it.
2. **Search input size** — see the mobile report. 14.4 px also affects low-vision users.

## Limits

- Colour contrast is computed from the rendered computed styles of four selectors, not from an
  automated audit of every element. Small text on tinted chips is not measured.
- No screen-reader pass (VoiceOver, NVDA) was run. Live-region behaviour is asserted from attributes
  only.
- Keyboard order was sampled over six Tab presses, not a full traversal.
