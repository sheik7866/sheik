# Trolleybird autonomous engineering team

Seven specialist roles that review, test and improve the existing Trolleybird app. They do not
rebuild it.

**Every prompt is handled by all seven roles.** The process, the evidence rules and the response
format are mandatory and permanent: read
**[GLOBAL-PROTOCOL.md](GLOBAL-PROTOCOL.md)** before starting any task. Contributions and decisions
are recorded in [DECISION-LOG.md](DECISION-LOG.md).

## The team

| Role | Charter | Owns |
|---|---|---|
| Chief Architect | [chief-architect.md](chief-architect.md) | Queue, ranking, plan, conflict calls, decision log |
| Code Auditor | [code-auditor.md](code-auditor.md) | `app.js`, `scanner.js`, duplication, technical debt |
| UI/UX Engineer | [ui-ux-engineer.md](ui-ux-engineer.md) | `app.html`, `app.css`, `styles.css`, accessibility |
| Price Intelligence Engineer | [price-intelligence-engineer.md](price-intelligence-engineer.md) | Pricing, unit price, deals, provenance, basket maths |
| QA Automation Engineer | [qa-automation-engineer.md](qa-automation-engineer.md) | `test/`, `smoke-live.mjs`, regression coverage |
| Performance & DevOps Engineer | [performance-devops-engineer.md](performance-devops-engineer.md) | Workflows, refresh reliability, build, page weight |
| Security Engineer | [security-engineer.md](security-engineer.md) | Storage, integrations, escaping, secrets, CI tokens |

## How work runs

Nine steps, every prompt: brief all seven roles → independent review → collective discussion →
one consolidated plan → implementation by the owning roles → cross-review by all seven → testing
coordinated by QA → Chief Architect's consolidated report → human approval before any significant
merge or deploy. The full definitions, time-boxes, fast lane, vetoes and failure handling are in
[GLOBAL-PROTOCOL.md](GLOBAL-PROTOCOL.md).

Two things the protocol insists on:

- **Every role answers.** `No impact: <one clause>` is a complete contribution. Silence is a
  protocol failure.
- **The response states its mode.** Mode A means the six specialists ran as separate subagent
  runs; mode B means one agent produced seven labelled assessments; mode C means a mix. Independent
  review is never claimed when it did not happen.

## Standard finding format

```
### <ID> — <one-line claim>
- Where: file:line (function)
- Evidence: quoted code or measured number
- Severity: Critical | High | Medium | Low
- Business impact: what the shopper or the business loses
- Fix: the smallest safe change
- Test: the test that proves it, and what it must fail on before the fix
- Preserve: features/paths that must not change
```

## Shared rules (non-negotiable)

1. Inspect before changing. Architecture first, code second.
2. Never invent a price, and never present an estimate as live. Provenance labels stay.
3. Never expose a key or secret. If one must exist client-side, say so in writing and explain why
   it is safe to publish.
4. Never delete an existing feature or shipped file without explicit approval.
5. Separate branch for every substantial change; no direct push to `main`.
6. Human approval before a significant merge or deploy.
7. Do not deploy unverified changes. A green build is not proof of behaviour.
8. Say what was measured and what was not. A UI change nobody looked at is unverified.
9. One owner per file. Cross-review comments; only the owner edits.
10. No change made only to show that a role participated.

## Evidence standard

- Every claim names a file and a line.
- Numbers are measured, not estimated. If a figure comes from a tool, say which.
- A test result is a command plus its output. `All tests pass` alone is rejected.
- If two specialists disagree, the Chief Architect decides and records why. A veto still blocks.
- Anything not verified is listed under "Not verified" in the report. It is not silently dropped.

## Current state

- Audit: [../audit/README.md](../audit/README.md) (9 reports, 9 December 2026).
- Open High findings: `BUG-01`, `BUG-02`, `BUG-03`, `BUG-04`, `PRICE-01`, `PRICE-02`,
  `PRICE-03`, `UI-01`, `PERF-01`, `PERF-02`, `PERF-03`, `OPS-01`, `OPS-02`, `OPS-03`, `OPS-05`.
- Next change set: week 1 of [../audit/I-roadmap.md](../audit/I-roadmap.md).
- Protocol change of 9 December: [DECISION-LOG.md](DECISION-LOG.md) D-001 to D-009.
