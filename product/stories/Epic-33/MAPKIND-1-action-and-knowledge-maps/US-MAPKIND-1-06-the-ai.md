# US-MAPKIND-1-06 — The AI knows the kind and what a sign-off means

**Epic:** MAPKIND-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** 01, 02, 04

## Description

The map tools show and filter by kind, and take it on create. The copilot and MCP text explain the rule in plain words.

## User story

**As** the founder, **I want** the AI to treat a published knowledge map as my sign-off, **so that** it reads and follows what I approved and never schedules it.

## Acceptance criteria

```gherkin
Scenario: reading
  Then get_map, list_maps and check_publish_ready return kind
  And list_maps takes kind as a filter

Scenario: creating
  When the AI creates a map with kind knowledge
  Then the draft is marked knowledge

Scenario: never on a published map
  When the AI tries to change the kind of a published map
  Then it is refused with E-MAPKIND-002

Scenario: what the AI is told
  Then both copilot prompts and the MCP text say: action maps can go in a plan; knowledge maps cannot;
    a published knowledge map is a person's sign-off, so read it before acting and follow it
```

## Counter-measures

- New or changed write tools need their TOOLMAP-1 binding (story 06 of that epic fails the build otherwise).
- Regenerate the strong copilot twin after editing the standard one.
- Tests first: source tests on each tool's kind field and the prompt text.
