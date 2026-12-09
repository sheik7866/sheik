# Decision log

Record of agent contributions and decisions, under section 9 of the
[global protocol](GLOBAL-PROTOCOL.md). Append only. Do not edit history; correct it with a new
entry.

**Never write here:** secret values, tokens, cookies, request headers, personal shopping data, or
a working exploit payload before its fix. Record the finding id, `file:line`, one-sentence impact
and status instead.

## Prompt log

| Date | Prompt (short) | Mode | Roles and how they contributed | Decision | Findings | Files | Approval |
|---|---|---|---|---|---|---|---|
| 2026-12-09 | Full repository audit, first mission | A — six separate runs | Chief Architect (consolidation); Code, UI/UX, Price, QA, DevOps, Security each ran separately | Audit accepted; no code change | 60 findings, 15 High | `docs/audit/*`, `docs/ai-team/*` | Not required (no code changed) |
| 2026-12-09 | Adopt global multi-agent protocol | A — six separate runs | Chief Architect (plan, consolidation); Code, UI/UX, Price, QA, DevOps, Security each ran separately and returned an assessment | Protocol adopted; README loop replaced; charters updated | 9 protocol corrections (below) | `docs/ai-team/*`, `docs/audit/README.md` | Approved; committed in `6b00b62` |
| 2026-12-09 | Mission 3: real browser QA, mobile, journey, prices, accessibility, data reliability | C — six separate cross-review runs; implementation one pass | Chief Architect (suite, fixes, evidence, reports); Code, UI/UX, Price, QA, DevOps, Security reviewed the branch separately | 60 browser checks pass twice in a row at three phone widths; five reports and a defect list; three UI defects found and fixed; live pull blocked, offline verifier added | D-01 pill, D-02 input size, D-03 dialog focus, D-04 repeated copy; source 403 | `app.js`, `app.css`, browser suite, CI workflow, verifier, reports, screenshots | **Merge, push and deploy withheld; awaiting separate approval** |
| 2026-12-09 | Mission 2: R-1, R-2, R-3, PRICE-03, contract proof, refresh attempt | C — six separate cross-review runs; implementation one pass | Chief Architect (implementation, evidence, report); Code, UI/UX, Price, QA, DevOps, Security reviewed the diff separately and returned objections or no objection | Five fixes shipped on a branch, each with a test seen failing first; array contract proven through the builder; refresh blocked by a Cloudflare challenge; browser run blocked by missing system libraries | Code: pooled lines had no unit rate — fixed in `df255e9`. UI: repeated offer copy — shortened. Others: no objection | `77fccda`, `57e2b8d`, `df255e9`, `ab763a3`, report and browser suite | **Merge, push and deploy withheld; awaiting separate approval** |
| 2026-12-09 | Week 1: pricing and data-integrity fixes | A — six separate runs, twice | Chief Architect (plan, implementation, consolidation); Code, UI/UX, Price, QA, DevOps, Security each reviewed the plan, then the finished diff | 5 of 7 week-1 items shipped on a branch; PRICE-01 data contract changed with the smoke test in the same change | Blocking: smoke test still read flat tuples; fixed. Non-blocking copy and test gaps fixed | 12 files in `80670ed`; log in the follow-up commit | **Approved by the user; committed in `80670ed`. Merge, push and deploy withheld.** |

## Significant decisions

### D-001 — One process, not two (9 December 2026)

- **Decision:** the old ten-step loop in `docs/ai-team/README.md` is removed. The nine steps in
  `GLOBAL-PROTOCOL.md` replace it, and the README points to the protocol.
- **Alternatives:** keep both, with the loop as a summary. Rejected: two processes drift, and the
  QA and Security reviews both flagged the contradiction.
- **Reason:** the user's protocol is mandatory for every prompt; a second loop would compete.
- **Reversible?** Yes, revert the README commit; the protocol file is additive.
- **Reviewer:** QA, Code, Security.
- **Evidence:** `docs/ai-team/README.md` (previous "## The loop"), QA and Security assessments.

### D-002 — Ownership stays exclusive; cross-review is comment-only (9 December 2026)

- **Decision:** the owning role is the only editor of its files. Every role may review any diff,
  but review cannot patch. Price, QA, Security and DevOps keep vetoes over their areas, and a veto
  survives a majority.
- **Alternatives:** "all agents contribute to implementation" read as open editing. Rejected: the
  Code Auditor named it as the way duplicate and conflicting edits happen in a 5,610-line file,
  and the user forbids duplicate or conflicting modifications.
- **Reason:** step 5 is satisfied by contribution to the plan, the review and the test, not by
  every role editing the same file.
- **Reversible?** Yes, but reopens the collision risk.
- **Reviewer:** Code, Price, DevOps, Security.
- **Evidence:** Code assessment risk 2; Price and DevOps conflict notes.

### D-003 — Proportionate depth, and "no impact" is a valid contribution (9 December 2026)

- **Decision:** each participation summary is two bullets or fewer; `No impact: <one clause>` is
  complete. Depth follows risk, not the number of roles.
- **Alternatives:** a full review from every role on every prompt. Rejected by all six reviewers as
  slow and prone to invented findings.
- **Reason:** the user forbids unnecessary changes and invented findings; the format must not
  reward volume.
- **Reviewer:** UI/UX, QA, Price.
- **Evidence:** UI/UX risk 2, QA risk 1, Price risk 3.

### D-004 — State the execution mode in every response (9 December 2026)

- **Decision:** every response names mode A (separate runs), B (single-pass panel) or C (mixed),
  and lists which roles ran separately. Seven roles map to the Chief Architect plus six subagents,
  which is the platform's per-call limit.
- **Alternatives:** imply seven independent agents regardless. Rejected: the user explicitly
  forbade claiming independent runs the platform does not perform.
- **Reason:** honest participation is the whole point; a single-pass summary must not be dressed
  as independent review.
- **Reviewer:** all six.
- **Evidence:** Security and QA conflict notes on the seven-role limit; user instruction.

### D-005 — Testing results are evidence, not a claim (9 December 2026)

- **Decision:** a result requires level, command, exit status, counts, who ran it and what was not
  run. `No executable test applies` is allowed, followed by the checks that were done. The
  baseline (`17 tests, 5 of 204 app.js functions`) is quoted beside any pass claim.
- **Alternatives:** a "Testing results" line saying tests pass. Rejected by QA as indistinguishable
  from a fabricated pass.
- **Reviewer:** QA.
- **Evidence:** QA assessment section 3; user rule "must not claim tests passed without running
  them".

### D-006 — Fast lane for live defects, with no skipped reviews on data or CI (9 December 2026)

- **Decision:** a live, revertible, data-or-verification fix may collapse steps 1–3 and run step 6
  in one pass. DevOps and Security review and human approval are never skipped; a workflow change
  never uses the lane.
- **Alternatives:** nine steps for everything. Rejected by Price and DevOps: it delays the fixes
  that cost money hourly, such as a branch price file that fails to load (`BUG-02`).
- **Reason:** protects both trust and speed without weakening the gates that matter. Note that
  `OPS-02` is *not* a fast-lane example: it changes the verify step in `pages.yml`, which section 6
  excludes from the lane.
- **Reviewer:** Price, DevOps, Security.
- **Evidence:** Price risk 1; DevOps risk 1; user rules 9 and 10.

### D-007 — Decision log with hard exclusions (9 December 2026)

- **Decision:** append-only log with a per-prompt row and per-decision entries; cite a SHA, run URL
  or `file:line`; never record secrets or a pre-fix exploit payload; risk acceptance is human-only.
- **Alternatives:** a free-text contributions log. Rejected by Security: public repository, durable
  history, usable payloads already in `D-security.md`.
- **Reviewer:** Security, DevOps.
- **Evidence:** Security risks 1 and 3; DevOps risk 2 (log rot).

### D-008 — Charters gain a Global duty section (9 December 2026)

- **Decision:** every charter gains the same short section: participate in every prompt, verdict
  first, comment-only cross-review, named veto area, record the contribution, never claim a run you
  did not see.
- **Alternatives:** leave the charters unchanged and rely on the protocol. Rejected: an agent
  reads its own charter, not always the README.
- **Reviewer:** Code, UI/UX.
- **Evidence:** Code assessment section 4; UI/UX conflict note.

### D-009 — Protocol documents are not published by the site (9 December 2026)

- **Decision:** `docs/` stays out of `_site`; the staging step already copies only the app and
  `data/`. The protocol records that, so no one adds `docs/` to staging.
- **Alternatives:** publish the team docs. Rejected: no user value, and it would expose internal
  security detail on the public site.
- **Reviewer:** DevOps, Security.
- **Evidence:** `.github/workflows/pages.yml:351–360` staging list; `D-security.md` SEC-01 payload.

### D-010 — Week 1 change set: scope, and the deal contract (9 December 2026)

- **Decision:** ship five week-1 items now — basket/deal tests (1.1), shared-list merge (1.3),
  branch-fetch honesty (1.4), multi-promotion selection (1.5), freshness label (1.7) — plus the
  receipt half of unit price (1.6). Defer full unit-price/Gtin tests (1.2), the dialog half of
  1.6, and `PRICE-04` to the next change set.
- **Alternatives:** do all seven at once. Rejected: the remaining items touch the product dialog
  markup (UI review) and need a data fixture the refresh produces.
- **Deal contract:** `scripts/deal-utils.mjs` now emits a list of tuples; `build-catalogue.mjs`
  and `pull-store-price.mjs` store that list; `app.js` reads a tuple or a list. The smoke test
  was updated to read both shapes **in the same change**, because the Code and DevOps reviews
  showed it would otherwise skip every deal check silently after the next refresh.
- **Reversible?** Yes: revert the six source files; committed data keeps the old tuple shape and
  the app still reads it.
- **Reviewer:** Price (no veto), QA, DevOps, Code.
- **Evidence:** `docs/audit/C-bugs.md` BUG-01/02, PRICE-01/02/09; `test/pricing-basket.test.mjs`.

### D-011 — A shared link merges, it does not replace (9 December 2026)

- **Decision:** opening a shared list adds its items, quantities capped at 99, stores added up to
  the cap, with an 8-second Undo. No confirmation dialog was added.
- **Alternatives:** ask "replace or add?" with a new dialog. Rejected for this change: it needed
  new markup, CSS and focus handling, and the destructive path had to ship first.
- **Reason:** the defect was data loss. Adding is the only behaviour that cannot lose the
  shopper's list, and Undo covers the mis-tap.
- **Known limit:** if storage is already failing, the assertive warning owns the toast and the
  Undo action is not shown; the merge stays in memory and the warning is the higher priority.
- **Reviewer:** Security (no objection), UI/UX (no blocking objection).

### D-012 — Week 1 approved and committed on the feature branch (9 December 2026)

- **Decision:** the user approved committing the complete Week 1 result on the existing feature
  branch, with the message `fix: merge shared lists and keep branch prices honest`. The commit is
  `80670ede93e4d146aa7d13d07fcba59967e6eb5b`, 12 files, on
  `freebuff/d300e2b694f966bfd3c44285`.
- **What is in it:** `app.js`, `scripts/deal-utils.mjs`, `scripts/build-catalogue.mjs`,
  `scripts/pull-store-price.mjs`, `scripts/smoke-live.mjs`, `docs/audit/A-architecture.md`,
  `docs/audit/I-roadmap.md`, and the five test files (four suites plus the harness).
- **State at commit:** `npm test` 40/40 pass; `node --check` clean on every changed script.
- **Not done, by instruction:** no merge into `main`, no push, no deploy. `main` is untouched at
  `c933ced`.
- **Reversible?** Yes. Reverting `80670ed` restores the previous app, scripts and tests; the
  committed price data was never changed.
- **Reviewer:** the user (approval), Chief Architect (commit and verification).
- **Evidence:** `git log -1 --format=%H` = `80670ed…`; working tree clean after the follow-up log
  commit; `npm test` 40/40.

### D-013 — Mission 2 fixes: retry, dedupe, deal units, pooled selection (9 December 2026)

- **Decision:** fix the four confirmed defects on `mission-02/fixes`, each with a regression test
  that was watched failing on the old `app.js`.
- **Changes:** a visibility handler that retries a failed branch fetch after the 60 s cooldown
  (`app.js`); `pushProductOnce` so a group counts one SKU once (`scripts/deal-utils.mjs`, used by
  `scripts/smoke-live.mjs`); deal-derived unit rates in the dialog and list rows, labelled apart
  from the shelf rate; grouping on the cheapest shared offer with a guard that skips a pool that
  costs more than per-line pricing; a pooled line now carries its charged average.
- **Alternatives:** add a timer for the retry (rejected: a tab in the background would poll); add a
  dialog-level deal block instead of per-row values (rejected: hides the difference between stores).
- **Reversible?** Yes, revert `77fccda`, `57e2b8d` and `df255e9`; no data file changed.
- **Reviewer:** six separate cross-reviews; Code raised the pooled-unit objection, fixed before
  this entry.
- **Evidence:** `npm test` 57/57; before-fix runs gave 4/16 and 2/7 red; builder fixture kept 406
  tuples in 203 branch files with 0 malformed.

### D-014 — The real refresh is blocked at the source, not in the pipeline (9 December 2026)

- **Decision:** record the attempt as blocked and do not alter the pull script to work around it.
- **What happened:** `scripts/pull-foodstuffs.mjs` with `OUT` under `/tmp` exited 1 with
  `Error: Guest token 403` and an HTML "Just a moment..." challenge from Cloudflare.
- **Why no workaround:** bypassing a bot challenge is out of scope and would be a security and
  terms-of-service risk. A rerun needs a network path the source accepts, or CI.
- **Reversible?** Nothing changed; `data/` is untouched and the temp directory was deleted.
- **Reviewer:** DevOps and Security cross-review.
- **Evidence:** exit 1, no output file, `git status --short data/` empty, message redacted of any
  long value.

### D-015 — Three user-visible defects found by the browser suite (9 December 2026)

- **Decision:** fix all three on the branch, each with a check that failed before the change.
- **D-01:** the freshness pill was rendered at boot and again on `renderAll()`; branch files that
  arrived later did not update it, so a day-old branch price showed today's catalogue date. Fixed by
  calling `renderPriceFreshness()` from `renderAll()`.
- **D-02:** `.shop-search input` was 14.4 px at 430 px and below. iOS zooms on focus below 16 px.
  Fixed to 1 rem.
- **D-03:** `showModal()` left focus outside the content in headless Chromium. Focusing the close
  button fixed it once, then the barcode re-render dropped focus again. The dialog element itself
  now gets `tabindex="-1"` and focus.
- **Alternatives:** treat D-01 as cosmetic (rejected: it misstates price age); leave D-03 to the
  browser's default (rejected: measured failure).
- **Reversible?** Yes, three small reverts; no data or contract change.
- **Reviewer:** UI/UX and QA cross-review; evidence in `reports/accessibility-report.md`.
- **Evidence:** browser suite failed on each check first, then 60/60 twice; `npm test` 58/58.

### D-016 — Verify refreshes from the published data, not by defeating the challenge (9 December 2026)

- **Decision:** do not attempt to bypass the Cloudflare 403. Add `scripts/verify-price-data.mjs` as
  the stable check of what the refresh published, and run it in CI beside the browser suite.
- **What it checks:** catalogue date and count, branch file coverage, tuple shape in both the
  catalogue and branch files, products with more than one promotion, oldest date and age.
- **Alternatives:** rotate IPs or spoof a browser fingerprint (rejected: bypassing access controls);
  change the pull's User-Agent (already sends an identifying one with Origin and Referer).
- **Reversible?** Yes; the verifier only reads.
- **Reviewer:** DevOps and Security.
- **Evidence:** `curl` 403 on both banners; verifier output 46,994 products, 203 branches, 0 missing,
  482,730 tuples, 0 malformed, 1 day old.

## Cross-review record (step 6)

Review of the finished documents, not of the plan. Mode A: six separate runs, each read-only.

| Role | Result |
|---|---|
| Code Auditor | No objection — steps, sections, ownership, log exclusions and links checked |
| UI/UX Engineer | No objection — ten sections usable, two-bullet cap and `No impact` consistent |
| Price Intelligence | No objection — veto intact, fast lane excludes price rules, freshness evidence kept |
| QA Automation | No objection — docs-only path honest, evidence format blocks a fabricated pass |
| Performance & DevOps | No objection; one non-blocking nit (fast-lane example), corrected in D-006 |
| Security | No objection — no secret, personal data or pre-fix payload in this log |

No blocking objection. Chief Architect's consolidated decision: accepted.

## Open items from this prompt

| Item | Owner | Note |
|---|---|---|
| Apply the protocol to the next task end to end | Chief Architect | First real use will be the week-1 change set |
| Review whether two-bullet summaries stay useful in practice | Chief Architect | Adjust after three prompts, with an entry here |
| Confirm the decision log does not rot | DevOps | A future check that reads the workflow rather than trusting the log |
