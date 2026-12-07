# US-MOB-1-08 — Publish from a phone

**Epic:** MOB-1 · **Size:** M · **Model:** Opus 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 02. **Read with:** `PlannerApp.tsx` (`handleRequestPublishConfirm`, `handleOpenBulkPublishModal`, `handleRepublishTimeline`), `boardModel.ts` (`canRepublish`).

## Description

Added 2026-12-06 when the founder widened MOB-1 to the on-site scheduler's whole job. Publishing is how the
plan reaches the people doing the work, so a scheduler on site must be able to do it. Each person's day gets a
**Publish** button (or **Republish** when the day changed after publishing and is not sealed). The "⋯" menu
holds **Publish day** for everyone. All three call the existing desktop actions, so the same readiness
checks, refusals and confirms apply. ("Publish day" is the planner's action; never call it "Publish version".)

## User story

**As** a scheduler on site, **I want** to publish a person's day, or the whole day, from my phone, **so that** the crew gets their work without me going back to a computer.

## Acceptance criteria

```gherkin
Scenario: publish one person's day
  Given Sam's Tuesday is a draft with tasks and no blockers
  When the scheduler taps "Publish" on Sam's day
  Then the desktop's publish confirm shows (including "this person has no login" when it applies)
  And after confirming the day shows as published, with a lock on its cards

Scenario: a day that is not ready
  Given Sam's day has a task that needs information
  Then "Publish" shows why it cannot publish yet, exactly as the desktop does

Scenario: publish everyone's day
  When the scheduler taps "⋯" then "Publish day"
  Then the desktop's day-publish dialog lists each person as ready, blocked or already published, full screen and readable

Scenario: republish after a change
  Given Sam's day was published and has changed since, and nobody has started it
  Then the button reads "Republish" and republishes as on the desktop
  And a sealed day (work already recorded) shows no republish, as on the desktop

Scenario: the confirm fits a phone
  Then every publish dialog fits at 375 pixels with 44px buttons

Scenario: a refused publish
  When the server refuses
  Then nothing changes and the server's message is shown
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A phone copy of the publish rules drifts from the desktop | The phone buttons call `handleRequestPublishConfirm`, `handleOpenBulkPublishModal`, `handleRepublishTimeline`; republish shows only when `canRepublish` (the same function the desktop uses) |
| A mis-tap publishes | Publishing always goes through the existing confirm; the button sits away from the card actions |
| "Publish day" confused with "Publish version" (maps) | Full labels everywhere (house rule) |
| Publishing a day for a person with no login sends work nowhere | The desktop confirm already says so; the phone uses that same confirm |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** the existing publish events gain `surface: "phone"`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-08-1 | Unit: the phone's publish / republish / locked state for draft, published, changed-after-publish and sealed days matches `canRepublish` |
| T-MOB-08-2 | Playwright 375x812: publish confirm opens from a person's day; "Publish day" dialog fits |
| T-MOB-08-3 | Playwright 1280x800: existing publish specs green |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
