# US-MAPKIND-1-05 — The app: choose the kind, see the right checklist

**Epic:** MAPKIND-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** 01, 02, 04

## Description

The owner picks Action or Knowledge in map settings. The readiness panel shows the matching checklist. The planner never offers a knowledge map.

## User story

**As** a map owner, **I want** to see which kind a map is and what it needs before I publish, **so that** I never guess.

## Acceptance criteria

```gherkin
Scenario: choosing the kind
  Given a draft map
  Then map settings show Action ("steps someone does; can go in a plan") and Knowledge ("something to read; publishing is your sign-off")

Scenario: locked after publish
  Given a published map
  Then the choice is shown but disabled, with "Clone this map to change its kind."

Scenario: the checklist
  Given a knowledge map
  Then the readiness panel lists only name, stages, stage names and stage text
  And the button still reads "Publish version"

Scenario: the planner
  Then knowledge maps do not appear in any "add a map" list

Scenario: a refused save
  Then the user's choice stays on screen with the friendly message
```

## Counter-measures

- Use the full label "Publish version" (PRD D-24); for knowledge add the line "Publishing signs this off for the AI."
- The app hides; the server refuses (CLAUDE.md: the UI helps, the server validates again).
- Frontend lives on Xano static hosting: needs a build and a push (ask first).
- Tests first: model tests for the kind choice and the planner filter; a Playwright check of the settings and panel.
