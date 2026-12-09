# Trolleybird — full repository audit

First mission of the Trolleybird autonomous engineering team. **No application code was changed.**

- Audit date: 9 December 2026
- Repository: `sheik7866/sheik`, branch `main` at `c933ced`
- Production: <https://sheik7866.github.io/sheik/>
- Method: read the shipped source, scripts and workflows; measured the committed data with Node;
  ran `npm test` and `node --check`; six specialist reviews in parallel, then consolidated here.

## Reports

| # | Report | File |
|---|---|---|
| A | Repository architecture | [A-architecture.md](A-architecture.md) |
| B | Existing features inventory | [B-features.md](B-features.md) |
| C | Critical bug report | [C-bugs.md](C-bugs.md) |
| D | Security report | [D-security.md](D-security.md) |
| E | UI/UX improvement report | [E-ui-ux.md](E-ui-ux.md) |
| F | Performance report | [F-performance.md](F-performance.md) |
| G | Test coverage report | [G-test-coverage.md](G-test-coverage.md) |
| H | Catalogue refresh reliability | [H-catalogue-refresh.md](H-catalogue-refresh.md) |
| I | Prioritised 30-day roadmap | [I-roadmap.md](I-roadmap.md) |

Team charters are in [`../ai-team/`](../ai-team/README.md). Every task runs under the permanent
[global multi-agent protocol](../ai-team/GLOBAL-PROTOCOL.md), and contributions are recorded in
the [decision log](../ai-team/DECISION-LOG.md).

## Severity scale

| Severity | Meaning |
|---|---|
| **Critical** | Wrong money shown as fact, or the shopper's own data is lost, with no warning. |
| **High** | A core workflow is broken or misleading, or stale prices can be published as current. |
| **Medium** | Clear degradation of speed, usability, accessibility or reliability; a workaround exists. |
| **Low** | Polish, maintainability and defence in depth. |

## Headline results

**No Critical finding. 15 High findings: 6 affect money or trust, 4 affect speed, 4 affect
pipeline reliability and 1 affects mobile usability. The five most urgent are:**

1. Opening a shared list link silently replaces the recipient's own list and stores. (`BUG-01`)
2. A failed branch price fetch is cached as "ready" for the session, so the branch shows its
   banner's island price as if it were the branch's own. (`BUG-02`)
3. Only one promotion is kept per product, so a club-only offer hides a multi-buy the shopper
   can use without a card. (`PRICE-01`)
4. The "Shelf prices" date comes from the catalogue only, so Woolworths rows are a day old
   under a today's date. It is true in the live data right now. (`PRICE-02`)
5. Unit price is computed from the shelf price and ignores the multi-buy printed next to it. (`PRICE-03`)

Two more are one tap away every day: the sample barcode does nothing for 8 of 28 staples
(`BUG-04`), and every session downloads stock coverage for all 268 branches (`PERF-02`).

**Measured facts used throughout**

| Fact | Value |
|---|---|
| Catalogue products | 46,994 in 4 island price lists |
| Branches in the directory | 268 (207 Foodstuffs, 57 Woolworths, 4 Four Square) |
| Branches with a price file | 203 Foodstuffs + 57 Woolworths |
| Products with a GTIN | 43,286 |
| Demo staples | 28, of which **8 have no single usable barcode** |
| `app.js` | 5,610 lines, 225 KB (60.3 KB gzip) |
| First-load data | `catalogue.js` 1.06 MB gzip + `coverage.js` 1.02 MB gzip |
| Committed data on disk | ~107 MB of price and history JSON |
| Tests | 17 pass, 0 fail, 0.45 s; 5 of 204 `app.js` functions called |
| Recent full refresh lateness | median 8 h, worst 20 h after the date it claims |
| Woolworths today | site date `2026-12-09`, source `2026-12-08` |

## Scope and limits

- The app was not run in a browser. Rendering, focus behaviour and contrast need a device pass;
  each report lists what was not verified.
- Playwright smoke (`scripts/smoke-live.mjs`) was read, not run — it needs `npm ci`, a Chromium
  download and the live site.
- GitHub branch protection and the Actions run history need repository settings that this audit
  did not have. Freshness figures come from the committed git history, not run logs.
- No third-party API was called. Grocer key scope and dependency CVE status are unverified.
