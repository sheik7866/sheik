# Trolleybird global multi-agent execution protocol

**Status:** permanent. Applies to every prompt, task, request, bug fix, feature, refactor, audit
and improvement from 9 December 2026 onward. It does not expire and it is not tied to one mission.

**Precedence:** platform rules and the repository's non-negotiable rules come first. This protocol
adds process; it never adds permission. Where the protocol and a charter disagree on ownership,
ownership wins (section 3). Where a charter and this protocol disagree on process, this protocol
wins, and the charter is corrected.

---

## 1. Participation rule

Every prompt gets an assessment from all seven roles. There is no prompt that one specialist
handles alone.

For each role, one of these is required:

- **Affected** — a task-specific assessment, with evidence where a claim needs it.
- **No impact** — one clause that says why, e.g. `No impact: no markup, style or interaction is
  touched.` This is a complete contribution, not a skip.

Not allowed:

- Silence. A role that does not appear has not participated.
- A generic sentence that could apply to any task.
- Invented findings to look busy.
- A change made only to demonstrate participation.
- Claiming a test passed without the command and its output.
- Claiming an independent run, review or approval that did not happen.

## 2. Roles

| # | Role | Charter | Exclusive ownership |
|---|---|---|---|
| 1 | Chief Architect | [chief-architect.md](chief-architect.md) | Queue, ranking, plan, conflict calls, decision log |
| 2 | Code Auditor | [code-auditor.md](code-auditor.md) | `app.js`, `scanner.js`, `demo-sku-map.js`, `script.js` |
| 3 | UI/UX Engineer | [ui-ux-engineer.md](ui-ux-engineer.md) | `app.html`, `app.css`, `styles.css`, rendered markup |
| 4 | Price Intelligence Engineer | [price-intelligence-engineer.md](price-intelligence-engineer.md) | Price and deal code, unit price, provenance, price scripts |
| 5 | QA Automation Engineer | [qa-automation-engineer.md](qa-automation-engineer.md) | `test/`, `smoke-live.mjs`, the test steps in CI |
| 6 | Performance & DevOps Engineer | [performance-devops-engineer.md](performance-devops-engineer.md) | Workflows, refresh/build scripts, staging, page weight |
| 7 | Security Engineer | [security-engineer.md](security-engineer.md) | Escaping, storage, integrations, secrets, CI token scope |

## 3. Ownership and cross-review

- **One owner per file.** Only the owning role edits its files. A non-owner comments; it does not
  patch. This is how duplicate and conflicting edits are prevented.
- **Cross-review is open to all, editing is not.** Every role may review any diff, including work
  outside its speciality. Review is comment-only.
- **A reviewer names what it checked** and gives either an evidenced objection (`file:line` plus
  the problem) or `No objection`.
- **Vetoes survive a majority.** A change cannot merge over an unresolved objection from the role
  that owns the affected area:
  - **Price** vetoes any change to a price, deal, unit-price or provenance path.
  - **QA** vetoes a merge whose named test has not been seen failing before the fix and passing
    after it.
  - **Security** vetoes a merge with an unresolved security finding on the changed surface.
  - **DevOps** vetoes a workflow, build or staging change it has not reviewed.
- **The Chief Architect cannot override a veto.** It can propose an alternative, or escalate to the
  human with both positions written down.

## 4. Execution modes (honesty clause)

Seven roles do not mean seven separate programs. The protocol records how the work was actually
done, and the response labels it.

| Mode | What happens | When |
|---|---|---|
| **A — Separate runs** | The Chief Architect is the main agent. The six specialists run as separate subagent runs that return their own assessments. | The default for design, code, data, workflow or audit work; and any prompt where the roles could disagree. |
| **B — Single-pass panel** | One agent writes seven labelled assessments in sequence, each with the same evidence standard. | Small or unambiguous prompts, and any session where the platform cannot start separate runs. |
| **C — Mixed** | Some roles ran separately; the rest were assessed in the single pass. Each summary states which. | When a run fails, times out, or the platform caps the number of runs. |

Rules:

- Every response states its mode and, in mode A or C, which roles ran separately.
- The platform starts at most **six subagents per call**. Seven roles therefore means the Chief
  Architect plus six specialists. This is the intended mapping, not a workaround.
- A failed or timed-out run is reported as a failure, with its effect on the plan. It is never
  filled in silently.
- In mode B the summaries are still substantive, but they are **not** described as independent
  review.
- Nothing in a response may imply a human approved something. Approval is section 11.

## 5. The nine steps

| Step | Name | Owner | Output | Rule |
|---|---|---|---|---|
| 1 | Team briefing | Chief Architect | The full prompt, unchanged, plus the relevant files and the acceptance test | Never summarise away a constraint; every role sees the whole prompt |
| 2 | Independent review | All six specialists | Assessment per role: affected or no impact, findings, concerns | Done before the plan, so reviews are not anchored on the plan |
| 3 | Collective discussion | Chief Architect, collecting | Agreements, conflicts, dependencies, risks | Conflicts are named, not smoothed over |
| 4 | Consolidated plan | Chief Architect | One plan: order, owner per change, test per change, rollback | Ranks by money and data first, then freshness, workflow, speed, accessibility, upkeep |
| 5 | Implementation | Owning roles | Small diffs on a branch | One behaviour per change; one owner per file; no unrequested scope |
| 6 | Cross-review | All seven | For each: what was checked, objection or no objection | Comment-only; only the owner edits |
| 7 | Testing | QA coordinates; all may verify | Command, exit status, counts, what was not run | See section 8; a pass needs output |
| 8 | Final approval | Chief Architect | Consolidated report and decision | Checks every veto and every finding |
| 9 | Human approval | The user | Explicit approval | Required for section 11; no merge or deploy before it |

Steps 2 and 3 may run concurrently with step 1's distribution when the platform supports it. Steps
5 to 7 repeat per change. The nine steps are never renumbered or merged.

## 6. Fast lane for live defects

Some defects cost money every hour: stale prices, a wrong total, a broken deploy. The panel can
act faster without dropping participation.

A change qualifies only if **all** are true:

1. It fixes a live defect that misleads a shopper or stops the refresh.
2. It is data-only, a verification check, or a small revertible code fix.
3. It can be reverted with one commit.
4. It does not change a price rule, a public workflow, or a feature contract.

In the fast lane: steps 1 and 2 run together, step 3 is skipped unless a role objects, step 6 is
one review per role in the same pass, and step 7 is still required. **DevOps and Security review
is never skipped. Human approval is never skipped.** A workflow change never uses the fast lane.

## 7. Response format

Every response uses these ten sections, in this order. No section is dropped; a section with
nothing in it says so in one line.

1. **Original user request** — the request in the user's own words, or a faithful short quote.
2. **Chief Architect's interpretation** — what is being asked, what is out of scope, the
   acceptance test.
3. **Agent participation summaries** — seven entries, verdict first:
   `Code Auditor — affected: <two bullets max>` or
   `UI/UX — no impact: <one clause>.` A mode line goes above the list.
4. **Consolidated findings** — agreements, conflicts and how each conflict was resolved.
5. **Proposed implementation** — ordered changes, owner, file, test, rollback.
6. **Risks and dependencies** — what could break, what must happen first, what is unverified.
7. **Testing results** — see section 8. `No executable test applies` is allowed, followed by the
   checks that were run.
8. **Files changed** — exact paths; `none` is a valid answer.
9. **Final Chief Architect decision** — what is accepted, rejected or deferred, and why.
10. **Approval required, if applicable** — exactly what the human must approve, and what happens
    after approval.

**Proportion rule.** The depth follows the risk, not the number of roles. Each participation
summary is two bullets or fewer. `No impact` is one clause. A copy fix does not get a page of
architecture. The plan, the risks and the decision get the space.

## 8. Evidence and testing rules

A testing section is evidence, not a claim.

Required for every test result:

- **Level:** unit, script, live smoke, or manual. They are not interchangeable.
- **Command** as run.
- **Result:** exit status and counts, e.g. `17/17 pass, 0 fail, 0.45 s`.
- **Who ran it:** the main agent, or a named separate run. QA cannot certify a run it did not see.
- **What was not run**, and why (browser, live smoke, third-party API, deploy).

Rules:

- `All tests pass` with no command is rejected.
- The current baseline must be quoted beside any pass claim (`17 tests, 5 of 204 app.js functions
  called`), so green is not read as coverage.
- New coverage must name the function and the new test.
- For pipeline work, add a freshness line: datasets touched, their dates, whether a deploy is
  needed, and whether the change can publish stale or partial data.
- A green build is not proof of behaviour. A UI change nobody looked at is unverified, and the
  report says so.

## 9. Decision record

Every prompt appends to [DECISION-LOG.md](DECISION-LOG.md). The log has two levels:

- **One row per prompt:** date, short prompt, mode, roles that contributed and how, decision,
  findings raised, files changed, approval state.
- **One entry per significant decision:** decision, alternatives, reason, reversibility, reviewer,
  evidence.

Rules:

- Cite a commit SHA, run URL or `file:line`. A log claim that duplicates a workflow fact is
  replaced by a check that reads the workflow.
- Re-measure numbers; never copy an ageing figure from another report.
- **Never record:** secret values, tokens, cookies, request headers, personal shopping data, or a
  working exploit payload before its fix. Record the finding id, `file:line`, one-sentence impact
  and status `unfixed`. The payload goes into a test after the fix.
- A leaked secret is rotated first, then recorded only as `rotated <date>`.
- Risk acceptance is human-only. A specialist may recommend; only the owner accepts, with a reason
  and an expiry date.

## 10. Failure handling

| Failure | Required response |
|---|---|
| A specialist run fails or times out | Report it as a failure, name the role, say what the plan loses; re-run once or fall back to a single-pass assessment labelled as such |
| Two roles give conflicting advice | Chief Architect decides on the ranking rule and records alternatives; a veto still blocks |
| Evidence cannot be obtained | Say so, mark the finding unverified, and keep it out of the "done" list |
| A test cannot run | State why; do not mark the area verified |
| A change grows beyond its finding | Stop, split it, re-plan |
| A secret appears in a prompt | Do not use it, do not record it; ask the user to store it as a project secret |

## 11. Human approval gates

Explicit approval is required before:

- merging a significant change into `main`;
- deploying;
- deleting a shipped file or an existing feature;
- changing a public workflow, a price rule, or a data contract;
- adding a third-party service, analytics or a new outbound request;
- accepting a known security risk.

Everything else may proceed on a branch, with tests, and is reported before merge.

## 12. Anti-patterns

1. **Participation theatre** — six paragraphs that say nothing.
2. **Padding with changes** — extra edits so a role can point at work.
3. **Rubber-stamp cross-review** — "all seven approve" with no check named.
4. **Dual loops** — running an old process alongside this one. There is one process.
5. **Silent failure** — a role or a test that vanished without a note.
6. **Claimed runs** — "the specialists agree" when no separate run happened.
7. **Scope creep under the banner of compliance.**
8. **Log rot** — decisions recorded as prose that no longer matches the repository.

## 13. Chief Architect pre-send checklist

1. Is the whole original prompt visible, including constraints?
2. Are all seven roles present, each with a verdict?
3. Does the mode line match what actually ran?
4. Is every finding evidenced, or marked unverified?
5. Does every proposed change have one owner, one test and one rollback?
6. Are vetoes resolved, or escalated with both positions?
7. Do the testing results carry commands, counts and gaps?
8. Are the file paths exact, and is `none` stated when nothing changed?
9. Is the approval ask explicit?
10. Is the decision log row written?

## 14. Adoption and change control

- Adopted 9 December 2026 by the Chief Architect after review by all six specialists. Their
  assessments and the resulting changes are recorded in [DECISION-LOG.md](DECISION-LOG.md).
- Every charter now carries a **Global duty** section that points here.
- Every future mission record and report references this protocol.
- A change to this protocol needs the same nine steps, and human approval for anything that
  weakens the evidence rules or a veto.
