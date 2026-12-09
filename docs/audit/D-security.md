# D. Security report

## Verdict

**No Critical and no High vulnerability found in the client.** The app is disciplined: one
`escapeHtml()` helper (`app.js:5603`) with 121 call sites, no `eval`, no `document.write`, no
`postMessage`, no inline handlers, and every `target="_blank"` has `rel="noopener"`. No secret
that grants data access is exposed. The real issues are one unescaped attribute, missing browser
security headers, over-broad CI token scope, and undisclosed third-party requests.

## Threat model that matters here

The app is public, static and holds no accounts. The assets worth attacking are: the shopper's
saved list and recorded prices in `localStorage`, the integrity of the prices shown, and the
repository/Pages deployment. Phishing and fake-price injection are more realistic than server
compromise, because there is no server.

---

## SEC-01 — Grocer document ids are interpolated into HTML attributes unescaped

- **Where:** `app.js:5180` (`const id = \`grocer-${hit.id}\`;`), `app.js:5412`
  (`data-grocer-price-form="${row.id}"`), and the `data-picked` / `data-step` /
  `data-bulk-input` sinks (`app.js:3084–3090`).
- **Evidence:** every sibling string in those templates is `escapeHtml(...)`; the id is not.
  Meilisearch allows arbitrary string document ids.
- **Severity:** Medium (needs hostile or compromised data in Grocer's public index).
- **Impact:** a crafted document id such as `x" autofocus onfocus="…` breaks out of the attribute
  and runs script on the Trolleybird origin, exposing the saved list and recorded prices.
- **Fix:** validate in `grocerRow()` (`/^[A-Za-z0-9._:-]{1,128}$/`, else reject the row) and
  escape the id at every sink. Both, not either.
- **Test:** vm test feeding `grocerRow({ id: 'a" onfocus="x' })` and `renderGrocerResults()` with
  it; assert no `onfocus=` and no attribute break in the output.

## SEC-02 — Grocer's live search key is committed in the public bundle (accepted, but undocumented)

- **Where:** `app.js:689` `GROCER_SEARCH_KEY`, sent as `Authorization: Bearer …` at `app.js:5300`
  to `https://meilisearch.grocer.nz`.
- **Evidence:** the key is in the shipped, public `app.js`.
- **Severity:** Medium (operational, not confidentiality).
- **Impact:** this is a search-only key that Grocer's own browser client uses, so publication is
  by design. The risks are shared quota abuse, no per-client rate limit, and a hard break if
  Grocer rotates it: a 401 is handled as a generic error (`app.js:5304–5320`), and the async
  search retries on typing.
- **Fix:** document it as public and search-only at the definition; treat it as rotatable config;
  surface 401/429 as "catalogue unavailable — try again later" with no retry storm. Do not add
  any key that can read or write data.
- **Test:** unit test that a 401 or 429 sets `grocerStatus = "error"` and does not retry until the
  next user input.

## SEC-03 — No Content-Security-Policy or other security headers

- **Where:** `app.html:1–24`, `app.html:423–424`. GitHub Pages cannot set response headers.
- **Evidence:** no `Content-Security-Policy` meta, no `integrity=` anywhere, no
  `Referrer-Policy`, no `Permissions-Policy`.
- **Severity:** Medium.
- **Impact:** SEC-01 or any future escaping slip becomes full script execution with
  `localStorage` in reach and camera/clipboard APIs unrestricted.
- **Fix:** add a meta CSP that matches the code (there are zero inline handlers and zero inline
  `style=` attributes): `default-src 'self'; script-src 'self'; style-src 'self'
  https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:
  https://a.fsimg.co.nz https://images.openfoodfacts.org; connect-src 'self'
  https://meilisearch.grocer.nz https://world.openfoodfacts.org; frame-ancestors 'none';
  base-uri 'none'; form-action 'none'` plus `<meta name="referrer"
  content="strict-origin-when-cross-origin">`.
- **Test:** run the existing Playwright smoke with a console listener and fail on any
  "Refused to" CSP violation.

## SEC-04 — A shared list link is an unlabelled bearer capability

- **Where:** `app.js:3798–3815` (import), `app.js:3762` (`decodeListPayload`), `app.js:3840`
  (the copy says anyone with the link can open the list).
- **Evidence:** the hash carries item ids, quantities, tick state and store ids. Item ids are
  validated against `PRODUCT_MAP` (`app.js:3775`), so the payload cannot inject products, but it
  does reveal shopping habits to anyone who sees the URL (chat previews, screenshots).
- **Severity:** Medium (privacy) — and see `BUG-01` for the data-loss side.
- **Impact:** a forwarded link exposes a household's shopping list and store; opening one
  destroys the recipient's list.
- **Fix:** state the exposure in the share sheet, keep the payload minimal (id + qty only, drop
  ticks and store ids unless needed), and add the confirm/merge flow from `BUG-01`.
- **Test:** assert the encoded payload contains no prices, no store names and no timestamps; a
  round-trip test that a payload with an unknown id is rejected.

## SEC-05 — `product.code` in an href and unrestricted image hosts

- **Where:** `app.js:4384` (`https://world.openfoodfacts.org/product/${product.code}`),
  `app.js:4390` (`product.image`), `app.js:4991` (`info.code` from Open Food Facts).
- **Evidence:** `code` comes from the API response, not from `normalizeGtin`; `image` is escaped
  but any scheme/host is accepted.
- **Severity:** Low.
- **Impact:** a hostile response could inject attributes through `code`; an arbitrary image host
  turns each product view into a tracking pixel. No script execution was found.
- **Fix:** pass `code` through `normalizeGtin` + `escapeHtml`; allow images only from
  `https://a.fsimg.co.nz` and `https://images.openfoodfacts.org`.
- **Test:** unit test with a code containing `"><` renders escaped; non-allow-listed image URLs
  are dropped.

## SEC-06 — The vendored decoder is not integrity-pinned

- **Where:** `scanner.js:50–62` injects `vendor/zxing.min.js`.
- **Evidence:** no `integrity` or `crossorigin`. File: `@zxing/library` 0.21.3, Apache-2.0,
  336,122 bytes, SHA-256 `df9da5cc9a5ebce6f748c2a540f605fec632b40a25abba0ead2df62cd5b6407f`.
- **Severity:** Low.
- **Impact:** a modified vendor file or an unreviewed upgrade ships silently. The camera path
  itself is sound: `getUserMedia` in page, frames decoded locally, no upload anywhere in
  `scanner.js`, so the on-screen claim is true.
- **Fix:** add `script.integrity` and a CI hash check; record version and hash in a comment.
- **Test:** CI step comparing `sha256sum vendor/zxing.min.js`.

## SEC-07 — Search terms and barcodes leave the device, and the UI does not say so

- **Where:** `app.js:5297–5301` (every debounced term ≥2 chars to Grocer),
  `app.js:5053` (barcodes to Open Food Facts), `app.html:12` (Google Fonts).
- **Evidence:** the "About the data" panel describes provenance but not outbound requests; there
  is no privacy statement.
- **Severity:** Low.
- **Impact:** product searches and scanned barcodes reveal shopping intent to two third parties
  plus Google. Images already use `referrerpolicy="no-referrer"`.
- **Fix:** one sentence in the About panel; optionally self-host the two fonts (`PERF-04`).
- **Test:** extend the copy assertion in `scripts/smoke-live.mjs`.

## SEC-08 — Saved data cannot be cleared in one action

- **Where:** `app.js:880`/`1013` (`grocer-demo-v1`), `app.js:677` (`grocer-off-cache-v1`),
  `app.js:692` (`grocer-catalogue-cache-v1`), `scanner.js:24` (`grocer-scan-add-mode`).
- **Evidence:** no delete-all control; the list must be cleared item by item.
- **Severity:** Low.
- **Impact:** shopping history persists on a shared device. Failure handling is otherwise good:
  quota errors evict caches and warn assertively (tested).
- **Fix:** a "Clear saved data" action in the About panel that removes all four keys and resets
  state.
- **Test:** vm test that the action empties storage and renders the empty state.

## SEC-09 — CI jobs that run third-party code can write to the repository

- **Where:** `.github/workflows/pages.yml:45–48` (workflow-level `contents: write`,
  `pages: write`, `id-token: write`), `:442–468` (`smoke` job runs `npm ci`), actions pinned to
  mutable tags (`checkout@v7`, `setup-node@v7`, `configure-pages@v6`, `deploy-pages@v5`,
  `upload-pages-artifact@v5`, `cache@v6`, `upload-artifact@v7`).
- **Evidence:** only the `alert` job overrides permissions; `smoke` inherits write access.
- **Severity:** Medium (supply chain).
- **Impact:** one compromised transitive dependency or retagged action can push to `main`, the
  branch that deploys the site.
- **Fix:** per-job least privilege (`build: contents: write`, `deploy: pages: write +
  id-token: write`, `smoke: contents: read`), `persist-credentials: false` on the smoke checkout,
  and SHA-pinned actions with Dependabot updating them.
- **Test:** a workflow lint in CI that fails on `uses: …@v[0-9]` and on `contents: write`
  outside `build`.

## Checked and found clean

- No secret other than the public search key. Workflows keep `GH_TOKEN` in the environment and
  `scripts/alert-issue.sh` prints only issue numbers.
- `decodeListPayload` validates every id against `PRODUCT_MAP`; `loadState` validates saved rows.
- No `eval`, `document.write`, `innerHTML` from a share link, or `javascript:` URL.
- Scanner never uploads frames.
- Dependencies: `playwright` 1.65.1 (lockfile) and `@duckdb/node-api` 2.0.1-r.1, both dev-only
  and not shipped. CVE status is **unverified** — `npm audit` was not run.

## Not verified

- Real scope and quota of Grocer's key (no request made).
- Actual document-id format in Grocer's index; if ids are always UUIDs, SEC-01 drops to Low.
- Dependency CVE status, and branch protection on `main`.
