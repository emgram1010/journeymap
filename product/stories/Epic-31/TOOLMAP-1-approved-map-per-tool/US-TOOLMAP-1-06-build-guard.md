# US-TOOLMAP-1-06 — No write tool ships without its map

**Epic:** TOOLMAP-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not built
**Depends on:** 01

## Description

A build test fails if a tool declares kind write and has no entry in the binding list, so a new tool (for example AIREQ-1's) cannot go live without an approved map.

## User story

**As** the support person, **I want** the rule to hold for every future tool, **so that** nobody has to remember it.

## Acceptance criteria

```gherkin
Scenario: a new write tool without a map
  Then npm test fails and names the tool

Scenario: AIREQ-1's tools
  Then requirement_add, step_need_set and row_need_set each come with their map before they are pushed

Scenario: a read tool
  Then it needs no map
```

## Counter-measures

- Read the kind from each tool's `journey/tool_gate` call (it may span several lines); a kind held in a variable counts as write (as in `plan_repeat`).
- A checked-in list (tool name to map title) is what the test reads; story 01 seeds it from the live binding.
