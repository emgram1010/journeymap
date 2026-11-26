# US-TOOLMAP-1-02 — The gate checks every write, in report mode first

**Epic:** TOOLMAP-1 · **Size:** M · **Model:** Opus 5.5 · **Status:** ✅ Built and live in report mode (2026-11-26)
**Depends on:** 01

## Description

Add the check to journey/tool_gate for writes only, behind a new switch that starts on "report": nothing is refused, every would-refuse is logged and shown in Health.

## User story

**As** the founder, **I want** to see which AI actions would be stopped before anything is stopped, **so that** switching it on breaks nothing by surprise.

## Acceptance criteria

```gherkin
Scenario: report mode
  Given the switch is report
  When an AI calls a write tool that has no approved map
  Then the call goes ahead and a toolmap.would_refuse event names the tool, the caller and the reason

Scenario: read tools are never checked
  Then a read tool never calls the check

Scenario: off
  Given the switch is off
  Then the gate behaves exactly as today

Scenario: Health
  Then a Tool maps panel lists every write tool, its map, approved or not, and the would-refuse count

Scenario: the check fails
  Then a toolmap.check_failed event is logged; in report mode the call goes ahead
```

## Counter-measures

- **Ask before pushing** (the gate is on every AI path). Drift-check live first.
- Two switches: outside_toolmap and inapp_toolmap, starting on report.
- Live test with the outside assistant and the in-app copilot on test account 13.
