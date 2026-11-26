# US-AIREQ-1-01 — One rule, one function: move the shared logic out of the endpoints

**Epic:** AIREQ-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live (2026-11-26)
**Depends on:** 00

## Description

A tool must do exactly what the screen does. Today adding a requirement, applying a need to a
row, and listing requirements are written inside their endpoints, so a tool would have to copy
them, and two copies drift. Move each into a `req/*` function; the endpoint becomes a thin caller.
Nothing a person sees changes.

## User story

**As** the support person, **I want** the screen and the AI to run the same code, **so that** they can never disagree.

## Acceptance criteria

```gherkin
Scenario: add a requirement
  Given the endpoint's name rules, near-match check, limit and insert live inside the endpoint
  When they move to req/add_requirement
  Then the endpoint calls it and answers exactly as before (created / exists / similar / refused, same codes)

Scenario: apply a need to a row
  When the loop moves to req/apply_row_need
  Then the endpoint answers exactly as before, including skipped locked steps and the counts re-read from the database

Scenario: the list
  When the list moves to req/list_requirements
  Then the screen's list is identical

Scenario: nothing else changes
  Then the existing live probes (req1_probe_a/b) pass unchanged
```

## Counter-measures

- **Ask before pushing** (existing live endpoints change). Diff live against git first; push endpoint and function together.
- Keep the all-or-nothing behaviour: any write inside a function stays in the caller's transaction.
- Re-run `req1_probe_a.py` (71) and `req1_probe_b.py` (32) after the push; all must pass.
- Source test: the endpoints no longer contain `db.add requirement`.
