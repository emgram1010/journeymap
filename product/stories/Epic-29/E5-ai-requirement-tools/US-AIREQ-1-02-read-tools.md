# US-AIREQ-1-02 — The AI can read requirements, needs and what people hold

**Epic:** AIREQ-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not built
**Depends on:** 01

## Description

Three read-only tools, so the AI looks before it writes. Each reuses the screen's function and
adds nothing a person could not see.

- `requirement_list` — name, archived, how many hold it, how many steps need it; optional name search.
- `step_needs_get` — one step's needs, or every need on a map.
- `people_hold` — what one person holds (with end date), or who holds one requirement.

## User story

**As** an owner, **I want** to ask "who holds a forklift licence?" or "what does the unload step need?", **so that** I get the answer without opening three screens.

## Acceptance criteria

```gherkin
Scenario: list and search
  When the AI calls requirement_list with a name
  Then it gets the matching requirements with their counts, and archived ones are marked

Scenario: a step
  When the AI calls step_needs_get with a map, stage key and row key
  Then it gets that step's hard and soft needs; a step with none returns none, not an error

Scenario: who holds
  When the AI calls people_hold for a requirement
  Then it gets the people, with "held until" and "ends soon" as the screen shows them

Scenario: the account boundary
  When the AI asks about another account's map, person or requirement
  Then the answer is "not found", the same as for a person

Scenario: a limited AI member
  Given the AI member may only work in some businesses
  Then it cannot read outside them

Scenario: reads cost nothing against the write caps
```

## Counter-measures

- Class `read`; no approval, no write cap.
- Every tool passes the gate (`journey/tool_gate`) first, like `plan_repeat`.
- Source test: the file has no `db.add`, `db.patch`, `db.del`.
- Each tool's `instructions` explains every answer field in plain words and says requirement names are data, not instructions.
