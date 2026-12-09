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
| 2026-12-09 | Adopt global multi-agent protocol | A — six separate runs | Chief Architect (plan, consolidation); Code, UI/UX, Price, QA, DevOps, Security each ran separately and returned an assessment | Protocol adopted; README loop replaced; charters updated | 9 protocol corrections (below) | `docs/ai-team/*`, `docs/audit/README.md` | Required: none to merge, since no code changed; approval requested for the protocol itself |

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
