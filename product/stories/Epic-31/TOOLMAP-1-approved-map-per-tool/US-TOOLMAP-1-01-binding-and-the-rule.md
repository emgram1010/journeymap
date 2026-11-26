# US-TOOLMAP-1-01 — The binding table and the one rule

**Epic:** TOOLMAP-1 · **Size:** M · **Model:** Opus 5.5 · **Status:** 📋 Not built
**Depends on:** 00

## Description

One row per write tool says which map explains it. One function answers "may this tool write now?" for the gate, Health and the build test.

## User story

**As** the support person, **I want** one place that says which map approves which tool, **so that** the gate and Health can never disagree.

## Acceptance criteria

```gherkin
Scenario: a tool with an approved map
  Given the tool's map has a published version and is not archived or deleted
  Then ai/tool_map_check answers ok, with the map and the version

Scenario: the reasons
  Then no row answers no_map; no version answers not_published; an archived map answers archived; a deleted map answers deleted

Scenario: later draft edits
  Given the map was published, then edited as a draft
  Then the check still answers ok on the published version

Scenario: one row per tool
  When a second row for the same tool is added
  Then the database refuses it (unique tool name)

Scenario: only an admin of the platform account writes the binding
```

## Counter-measures

- New table ai_tool_map (GOV-1). **Ask before pushing.**
- Tests first: unit tests on every reason; a source test that the gate, Health and the build test all call ai/tool_map_check.
- A bare $obj.missing_key throws; read optional keys through ?? (CLAUDE.md).
