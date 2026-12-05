# US-LINK-1-08 — Final review by a higher model

**Epic:** LINK-1 · **Size:** S · **Model:** **Fable 5.2** (else Opus 5.5) · **Status:** 📋 Not started
**Depends on:** stories 00–07. **Read with:** `epic.md`, every story's Test Results.

## Description

A read-only pass over everything LINK-1 added, by a stronger model than the one that built it. The output is a
report in this file. No fix is made until the founder has read the report. Same pattern as TEAM-1 story 08.

## User story

**As** the founder, **I want** an independent check of the whole feature, **so that** I know what is solid and what is not before I rely on it.

## What the review checks

| Area | Question |
|---|---|
| One rule each | Does any reader or writer hold its own copy of a link rule instead of calling the shared function? |
| Silent wrong answers | Every XanoScript trap in CLAUDE.md, checked against each new or changed function with real, non-empty data |
| Published work | Is any stored snapshot or hash different from before LINK-1? Does any running job read the live map? |
| Deletes | Can any path still leave a link pointing at a missing map, stage or cell? Run the orphan count |
| The AI's reach | Can `update_link` or `unlink_map` touch a link the caller should not, or a link an Items cell owns? |
| Tool registration | Is each new tool in all four files, in `aim/policy`, the COP-1 list and the TOOLMAP-1 bindings? |
| Tenancy | Can any answer show a map title from another account? |
| The app | Escaping of labels; every link shown; a refused save keeps the typing |
| Claims vs proof | For each line in each story's Test Results: was it really run, and on what? |
| Left behind | Test maps, scratch functions and test rows removed |

## Acceptance criteria

```gherkin
Scenario: the report exists
  Then this file holds a report with: what was checked, what is solid, each finding with its severity and proof, and what was not checked

Scenario: nothing was changed
  Then the review made no code, table or data change (test data cleanup excepted)

Scenario: fixes wait
  Then each finding is listed with a recommended fix and the model to do it
  And nothing is fixed until the founder says so
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The reviewer confirms what the builder already believed | The reviewer reads the code and live data first, the builder's Test Results last |
| A finding is theory, not fact | Each finding carries a live probe or a failing test. A theory with no proof is listed as "not verified" |
| The review "fixes while it is there" | Read-only by rule. Fixes are a follow-up after the founder reads the report |
| A correct behaviour is "fixed" (as with `??` on 0 in EXC-2) | Probe before calling it a bug; CLAUDE.md's strict-`??` note applies |

## Report

*(empty until the review is run)*
