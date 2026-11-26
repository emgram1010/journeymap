# US-MAPKIND-1-07 — Sort the existing maps

**Epic:** MAPKIND-1 · **Size:** S · **Model:** Haiku 5.5 drafts, founder confirms · **Status:** 📋 Not started
**Depends on:** 01, 05

## Description

Every existing map is Action by default. Suggest a kind for each, and let the founder confirm before anything is marked.

## User story

**As** the founder, **I want** a short list of which maps look like knowledge, **so that** I can mark them in one pass.

## Acceptance criteria

```gherkin
Scenario: the suggestion
  Then each map gets a suggested kind and a one-line reason (for example: tagged Ideas or Playbook, no durations → knowledge)

Scenario: nothing changes without a yes
  Then no kind is written until the founder confirms the list

Scenario: published maps
  Then a published map suggested as knowledge is flagged "clone to change", not changed
```

## Counter-measures

- Read-only until confirmed; then set kinds through `map/set_kind` (one rule), never a raw table write.
- Do not assume from a title alone; tags, durations and plan use are the evidence.
