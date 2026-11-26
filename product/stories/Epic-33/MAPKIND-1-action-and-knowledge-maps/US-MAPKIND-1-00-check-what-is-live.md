# US-MAPKIND-1-00 — Check what is live

**Epic:** MAPKIND-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** nothing

## Description

Read-only. Compare the repo to live Xano for every object this epic touches, before writing anything.

## User story

**As** the support person, **I want** the build to start from what is really live, **so that** nothing is pushed over a newer copy.

## Acceptance criteria

```gherkin
Scenario: the map table and the next table id
  Then the live journey_map columns are listed, and the next free table id is recorded

Scenario: the publish files
  Then live 201, pub/build_map_snapshot, pub/canonical_hash and pub/evaluate_gate are diffed against the repo
  And BRIEF-1's state on them (pushed or not) is written down

Scenario: every caller
  Then every live caller of pub/evaluate_gate and planner/assert_maps_publishable is listed
  And the list matches the epic's section 3, or the epic is corrected
```

## Counter-measures

- Read only: no push, no row edit.
- Use getFunction / getAPI with the live source; the repo can drift (CLAUDE.md).
- If BRIEF-1 is mid-flight on 201 or the snapshot, story 03 waits; stories 01, 02 (gate only), 04, 05, 06 do not touch those files' logic.
