# US-MAPKIND-1-01 — The kind, and the one rule that reads it

**Epic:** MAPKIND-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** 00

## Description

Each map can be marked Action or Knowledge. No mark means Action, so every existing map is unchanged. One function answers the kind for everyone else.

## User story

**As** a map owner, **I want** to mark a map as Knowledge, **so that** it is treated as something to read and sign off, not work to schedule.

## Acceptance criteria

```gherkin
Scenario: no mark means action
  Given a map with no kind row
  Then map/kind_of answers "action" for it

Scenario: marking a draft
  Given a draft map that has never been published
  When the owner sets its kind to knowledge
  Then map/kind_of answers "knowledge"
  And a mapkind.set success event is logged with the map and the kind

Scenario: locked after publish
  Given a map with a published version
  When anyone sets its kind
  Then it is refused with E-MAPKIND-001 and nothing is written
  And a mapkind.set rejected event is logged

Scenario: a bad value
  When the kind sent is anything but action or knowledge
  Then it is refused with E-VAL-001 "Choose Action or Knowledge."

Scenario: another account's map
  Then setting its kind is refused as not found
```

## Counter-measures

- New table `journey_map_kind` (unique `journey_map_id`), not a column: `journey_map` has trim-filtered text columns and `updateTableSchema` drops validators (CLAUDE.md). **Ask before pushing.**
- `map/kind_of` takes a list and answers every id; seed the answer with "action" for each id before reading rows (a `|get` with a variable key ignores its default, CLAUDE.md).
- `journey/delete_map_cascade` removes the kind row on a hard delete.
- Tests first: UT-MAPKIND-01, 02, 03.
