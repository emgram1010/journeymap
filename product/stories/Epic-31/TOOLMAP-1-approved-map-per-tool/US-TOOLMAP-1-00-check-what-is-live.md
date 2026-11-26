# US-TOOLMAP-1-00 — Check what is live (read-only)

**Epic:** TOOLMAP-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Done (2026-11-26)
**Depends on:** nothing

## Description

The epic was written from the repo. Compare it with live Xano before building. Nothing changes.

## User story

**As** the builder, **I want** to know every live tool, its kind and how the gate reads it, **so that** the design rests on fact.

## Acceptance criteria

```gherkin
Scenario: every tool and its kind
  Then a list of every live tool says read or write, and matches the tool files (differences listed)

Scenario: the gate
  Then live journey/tool_gate and usr/tool_gate_mode match the repo, and the point where kind is known is identified

Scenario: published, archived and deleted
  Then how a map is published (journey_map_version), archived (status) and deleted (journey_map_deleted) is confirmed live

Scenario: the platform architecture
  Then it is confirmed whether a "how to use the AI tools" architecture already exists, and in which account
```

## Counter-measures

- Read-only (getTool, getFunction, getTable). No push.
- Record findings in the epic's Test Results; stop and ask if live differs.
