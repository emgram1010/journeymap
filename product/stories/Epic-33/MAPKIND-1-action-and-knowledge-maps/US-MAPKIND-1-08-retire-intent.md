# US-MAPKIND-1-08 — Retire intent (sop / automation / hybrid)

**Epic:** MAPKIND-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ⏸ Deferred
**Depends on:** 01–06 live

## Description

`intent` overlaps the new kind and confuses people. Once the kind is live, stop showing intent and stop asking for it; keep the stored values.

## User story

**As** the founder, **I want** one way to say what a map is for, **so that** nobody has to choose between intent and kind.

## Acceptance criteria

```gherkin
Scenario: hidden, not deleted
  Then intent is no longer shown or asked for in the app or the tools
  And stored values stay in the database

Scenario: nothing depended on it
  Then a search shows no rule, filter or report still branches on intent, or each is moved to kind first
```

## Counter-measures

- Additive only: no column is dropped.
- Search every reader of intent before hiding it (leakage, search, copilot prompts).
