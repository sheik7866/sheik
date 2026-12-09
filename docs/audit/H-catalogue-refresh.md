# H. Catalogue refresh reliability report

## H1. How the refresh works

```
keep-prices-fresh.yml  (GitHub cron; the clock)
  every 15 min  →  if committed dates ≠ today in Auckland  →  gh workflow run pages.yml
pages.yml
  gate     → should we run / refresh all / retry Woolworths only?
  build    → node --check, npm test, npm ci
             npm run prices:refresh          (Foodstuffs zones + branch overrides + history)
             npm run grocer:refresh          (Woolworths, if its source date is stale)
             verify: fetchedAt == today and ≥ 200 branches
             coverage:pull (Sundays)  ·  gtins:pull (Sundays)
             staples:check                   (no estimate may stand in for a price)
             commit data/ → push, rebuild on main if rejected (5 tries)
             stage _site → stamp ?v=<sha> → verify assets → upload
  deploy   → GitHub Pages
  smoke    → Playwright against the live URL, one retry after 60 s
  alert    → open/close an issue on failure
```

`scripts/refresh-prices.mjs` also runs `build-price-history`, `build-branch-history` and
`build-woolworths-history` (`:191`, `:213`, `:228`), so history is rebuilt in the same commit as
the prices. That is the right coupling: the label and the series cannot drift apart within a day.

**What is strong.** Idempotent gate on the data's own date; a real verification step with a
branch-count floor; a `staples:check` guard that refuses an estimated price; a rebuild-on-reject
push loop that survives `main` moving mid-refresh; a deploy that is skipped when nothing changed;
an alert that both raises and closes an issue. This is better than most small static pipelines.

## H2. Measured freshness

From the last 9 "Refresh all store prices for …" commits, hours between the **date the data
claims** and the commit (NZ):

| Date | Hours after NZ midnight |
|---|---|
| 2026-12-01 | 8 |
| 2026-12-02 | 10 |
| 2026-12-03 | 20 |
| 2026-12-04 | 2 |
| 2026-12-05 | 8 |
| 2026-12-06 | 7 |
| 2026-12-07 | 8 |
| 2026-12-08 | 9 |
| 2026-12-09 | 6 |

**Median 8 h, worst 20 h.** No day was missed. So the pipeline is *reliable but late*: for most of
the trading day the site shows the current date's label with prices pulled in the small hours or
the previous evening. A 20-hour gap means the "today" label described data published the previous
afternoon.

**Today's live inconsistency:** `data/store-prices/index.json` is `fetchedAt 2026-12-09`, but
`data/woolworths-prices/index.json` is `fetchedAt 2026-12-09` with **`sourceDate 2026-12-08`**,
and branch rows say `checkedAt 2026-12-07T16:43`. Woolworths is one to two days old while the
header says the 9th.

## H3. Failure modes still unhandled

### OPS-01 — The refresh lands long after the date it claims (High)
- **Where:** `pages.yml:37` (backstop cron `0 11-19 * * *`), `keep-prices-fresh.yml:36`
  (keeper cron), and the long comment at `pages.yml:1–36` documenting a dead external clock.
- **Evidence:** table above; the workflow's own comments record 11 runs delivered out of ~310
  requested between 28 Nov and 5 Dec.
- **Impact:** "Shelf prices 9 Dec" is true only in the small hours; a shopper at 6 pm may be
  comparing data pulled 14+ hours earlier. Trust in the badge is the product.
- **Fix:** treat the source publish time, not midnight, as the refresh target — the pattern
  already used for Woolworths. Add a second daytime refresh that only pulls if the Foodstuffs
  list has moved. Show the pull time (not just the date) in the pill.
- **Test:** a CI assertion that the committed `fetchedAt` is within N hours of `checkedAt`, and
  a smoke assertion that the header date equals the committed date.

### OPS-02 — Stale Woolworths data passes a green build (High)
- **Where:** `pages.yml:193–207` (verify reads only `store-prices/index.json`),
  `pages.yml:258–267` (`ALLOW_STALE_CHAINS=Woolworths` on a full refresh),
  `keep-prices-fresh.yml:162` (alerts only when older than yesterday).
- **Evidence:** the verify step never reads `.sourceDate` from `woolworths-prices/index.json`;
  today's committed data has `sourceDate` a day behind.
- **Impact:** a whole chain can be a day stale while the build is green and the header says
  today. This is the most likely way a shopper is misled by a price.
- **Fix:** make the verify step fail (or warn loudly) when `sourceDate` is not today and the
  branch rows' `checkedAt` is older than 24 h; keep the tolerance only for the documented
  morning window, and make the UI say "Woolworths prices from 8 Dec" when it applies.
- **Test:** a fixture index with yesterday's `sourceDate` must fail the verify step;
  `staples:check` equivalent for Woolworths date agreement.

### OPS-03 — No request timeouts, so one hung socket can block every deploy for 5 hours (High)
- **Where:** `scripts/pull-foodstuffs.mjs:93`, `scripts/pull-coverage.mjs:109` (retry on status,
  no timeout); `pages.yml:151` (`timeout-minutes: 300`), `:50–52` (`concurrency: pages`,
  `cancel-in-progress: false`).
- **Evidence:** no `AbortSignal`/`AbortController` timeout on any fetch in the pullers.
- **Impact:** a stalled request holds the Pages concurrency group, so an unrelated code fix cannot
  deploy until the 300-minute timeout kills it.
- **Fix:** `AbortSignal.timeout(30000)` per request with the existing retry count.
- **Test:** a mock server that never responds; assert the puller rejects within its bound.

### OPS-04 — The only clock can be starved, and nothing outside watches it (Medium)
- **Where:** `keep-prices-fresh.yml:36`; comments at `:1–15`.
- **Evidence:** the workflow itself documents GitHub delivering about 1.5 scheduled runs a day.
  The keeper is also the thing that would alert on staleness.
- **Impact:** silence looks like health. If the keeper stops, no issue opens and prices freeze.
- **Fix:** an external uptime monitor on a small `data/status.json` (date, branch count, last
  refresh) that does not depend on GitHub Actions.
- **Test:** stop the keeper for 24 h in a fork and confirm the external alert fires.

### OPS-05 — Tag-pinned actions with repository write access on jobs that run `npm ci` (High)
- **Where:** `pages.yml:45–48`, `:442–468`, `:63`, `:159`, `:419`, `:424`, `:440`, `:476`, `:518`.
- **Evidence:** workflow-level `contents: write`; actions pinned to `@v7`, `@v6`, `@v5`.
- **Impact:** see `SEC-09`. A compromised dependency can push to the branch that deploys.
- **Fix:** per-job permissions, SHA pins, Dependabot for Actions.
- **Test:** workflow lint that rejects mutable tags and write scope outside `build`.

### OPS-06 — Deployment does not check that the datasets agree (Medium)
- **Where:** `pages.yml:372–417` (staging verify checks files, unwanted files and the stamp).
- **Evidence:** no assertion that `catalogue.fetchedAt`, `price-history` last date,
  `woolworths-prices.sourceDate` and `store-prices.fetchedAt` agree.
- **Impact:** the UI's single freshness label can describe one dataset while another is older.
- **Fix:** one JSON consistency check in the verify step (with the documented Woolworths grace).
- **Test:** a fixture with mismatched dates must fail.

### OPS-07 — `git reset --hard` can discard a concurrent data fix (Low)
- **Where:** `pages.yml:316–326`.
- **Evidence:** the rebuild loop resets to `FETCH_HEAD` and then takes `data/` from the refresh
  commit, so a human data commit pushed mid-refresh is overwritten.
- **Impact:** rare, but a hand-fixed GTIN or price can silently revert.
- **Fix:** restore only the paths this run wrote, not all of `data/`.
- **Test:** simulate a concurrent data push in a scratch clone.

### OPS-08 — Coverage and barcode pulls run weekly with no staleness alert (Medium)
- **Where:** `pages.yml:210–224`, `:226–246` (both exit 0 unless Sunday or `force`).
- **Evidence:** the Sunday gate is time-based; a missed Sunday is not detected anywhere, and
  `packages`/`gtins` have no age check in the keeper.
- **Impact:** stock coverage can be eight days old while the app presents `stocked` badges as
  current; new products stay barcode-less.
- **Fix:** record `coverage.fetchedAt` and `gtins.checkedAt` and alert on age > 8 days.
- **Test:** keeper fixture with 9-day-old coverage must raise an issue.

### OPS-09 — Build and smoke have no dependency cache or audit (Low)
- **Where:** `pages.yml:166–180` (build), `:449–456` (smoke), `package.json`.
- **Evidence:** `npm ci` runs twice; the build job has no `setup-node` cache; no `npm audit`; no
  Dependabot config in the repo.
- **Impact:** slower CI and unpatched dev dependencies.
- **Fix:** cache npm in build; `npm audit --audit-level=high`; Dependabot for npm and Actions.
- **Test:** CI shows a cache hit and the audit step.

## H4. Recommended target

| Target | Today | 30-day goal |
|---|---|---|
| Prices dated today by 09:00 NZ | median 08:00, worst next morning | 95% of days by 09:00 |
| Chain agreement | Woolworths often 1 day behind, green | never green while a chain is > 1 day behind |
| Alert latency for a dead clock | none until a human notices | 2 h via external monitor |
| Coverage age | weekly, unaudited | ≤ 8 days, alerted |
| Deploy blocked by a hung pull | up to 5 h | ≤ 5 min (request timeout) |

## H5. Not verified

Actions run history and real queue times (no API access); whether Foodstuffs publishes earlier
than the current 02:00–06:00 pull window; whether Grocer's `sourceDate` lags by design on
weekends.
