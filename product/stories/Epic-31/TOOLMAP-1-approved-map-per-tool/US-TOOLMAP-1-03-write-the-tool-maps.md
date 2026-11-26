# US-TOOLMAP-1-03 — One "how to use" map per write tool

**Epic:** TOOLMAP-1 · **Size:** L · **Model:** Haiku 5.5 drafts; the founder publishes · **Status:** 🟡 Drafted and bound (2026-11-26); waiting for the founder to publish
**Depends on:** 01

## Description

Write one map per write tool in the platform architecture, from what the tool does today: when to call it, what to read first, the order of calls, what it refuses, when to stop and ask the owner. A person reviews and presses Publish version on each.

## User story

**As** the founder, **I want** to read and approve how the AI does each kind of work, **so that** the AI follows a process I signed off.

## Acceptance criteria

```gherkin
Scenario: every write tool has a map
  Then each of the 43 write tools is bound to one map in ai_tool_map

Scenario: what a map says
  Then each map has: when to use it, read first, the steps in order, refusals, stop-and-ask points, and done-when

Scenario: only an admin of the platform account writes the binding
  When anyone else, or any AI, tries to bind a tool to a map
  Then it is refused (moved here from story 01: the binding is written when the maps exist)

Scenario: approval is a person's click
  Then no map is published by an AI; the founder publishes each one

Scenario: tools used together share a map
  Then tools that always go together (for example the plan_* tools) may share one map, bound to each tool
```

## Counter-measures

- Drafts by the AI only; the founder publishes.
- Group by feature to keep the count manageable (maps, plans, tags, own work, requirements).
- Examples inside a map are illustrations, never a literal industry.
