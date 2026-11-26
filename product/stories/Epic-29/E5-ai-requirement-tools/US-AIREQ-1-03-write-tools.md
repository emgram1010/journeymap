# US-AIREQ-1-03 — The AI can add a requirement and put a need on a step

**Epic:** AIREQ-1 · **Size:** M · **Model:** Sonnet 5.5, then an **Opus 5.5 review** · **Status:** 📋 Not built
**Depends on:** 01, 02

## Description

Three write tools, each calling the function the screen calls:

- `requirement_add` → `req/add_requirement`
- `step_need_set` → `req/set_need` (set, switch hard/soft, or remove)
- `row_need_set` → `req/apply_row_need`

## User story

**As** an owner, **I want** to tell the AI "this step needs a forklift licence, must have", **so that** it is on the draft map without my clicking.

## Acceptance criteria

```gherkin
Scenario: add a requirement
  Given the caller is an admin
  When the AI calls requirement_add with a name
  Then it is created, or the answer is "exists" (same name, ignoring case and spaces), or "similar" listing near matches and creating nothing

Scenario: a non-admin caller
  Then requirement_add is refused with the screen's code

Scenario: set a need
  When the AI calls step_need_set with a step, a requirement and hard or soft
  Then the need is on the draft step, and the same call again changes nothing

Scenario: remove a need
  When the AI calls step_need_set with remove true
  Then the need is gone; removing again is not an error

Scenario: the screen's refusals apply
  Then a locked step, a row that is not planned work, an archived requirement and an 11th need are each refused with the screen's code and plain message

Scenario: a whole row
  When the AI calls row_need_set
  Then every unlocked step gets the need, the answer names the skipped steps and why, and the counts are re-read from the database

Scenario: nothing is guessed
  Then the AI must pass a step read from get_map and a requirement id from requirement_list, and the tool text says so

Scenario: caps and approval
  Then each step changed counts as one write, at the owner's level for "draft_map"

Scenario: it is only a draft
  Then no tool publishes, and the answer says a person presses Publish version to freeze the needs
```

## Counter-measures

- Class `draft_map`. Gate first, then the function. An omitted optional input means "no": `remove` is false unless the caller says true.
- One success or failure event per call (feature AIREQ-1), actor = the AI.
- Live smoke on a clone of a test-account map (never map 178), over real HTTP/MCP.
- The tool text for each says what is refused, and tells the AI to ask ONE question before a row-wide change.
