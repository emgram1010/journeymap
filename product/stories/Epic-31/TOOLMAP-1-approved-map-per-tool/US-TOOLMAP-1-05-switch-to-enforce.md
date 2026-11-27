# US-TOOLMAP-1-05 — Switch to enforce, one surface at a time

**Epic:** TOOLMAP-1 · **Size:** S · **Model:** Opus 5.5 · **Status:** 📋 Not built
**Depends on:** 02, 03, 04

## Description

After a clean report period (the founder's pick: 7 days), switch the in-app copilot to enforce, then outside assistants. A write without an approved map is then refused.

## User story

**As** the founder, **I want** the rule to really hold, **so that** no AI changes anything without an approved process.

## Acceptance criteria

```gherkin
Scenario: ready to switch
  Given the report period shows no would-refuse for a tool that should be allowed
  Then the founder is asked before each switch

Scenario: enforce
  When an AI calls a write tool whose map is not approved
  Then it is refused with E-TOOLMAP-001 and a toolmap.refused event is logged

Scenario: fail closed
  When the check itself fails in enforce mode
  Then the write is refused (E-TOOLMAP-002) and a failure is logged

Scenario: the tool maps themselves are out of reach (founder, 2026-11-26)
  When any AI calls a write tool on a map in architecture 59 ("Emgram: how to use the AI tools")
  Then it is refused in ANY mode, before enforce is switched on, and a toolmap.refused event is logged

Scenario: rollback
  When the switch goes back to report or off
  Then the AI works as before on its next call
```

## Counter-measures

- **Ask before each switch.**
- Live test on both surfaces, including an archived and a deleted map.
