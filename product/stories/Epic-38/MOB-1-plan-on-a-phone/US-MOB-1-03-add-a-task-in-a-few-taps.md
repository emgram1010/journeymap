# US-MOB-1-03 — Add a task in a few taps

**Epic:** MOB-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 02. **Read with:** `DayBoard.tsx` (the existing "Add task" paths), `plannerApi.ts`.

## Description

The founder's main ask. A "+ Add task" button sits at the bottom of the day screen, above the tabs, where a
thumb reaches. It opens a sheet with: **name** (required), **who** (defaults to the person on screen),
**day** (defaults to the day on screen), **minutes** (optional), **job** (optional), Save. It saves through
the same handler the desktop uses, including creating the person's timeline for that day when there is none.

## User story

**As** someone on a phone, **I want** to add a task for a person on a day in a few taps, **so that** work gets into the plan the moment I think of it.

## Acceptance criteria

```gherkin
Scenario: the quickest add
  Given Sam's day for Tuesday is on screen
  When the person taps "+ Add task", types "Call supplier" and taps Save
  Then the task is added to Sam's Tuesday, at the end of the day
  And the sheet closes and the new task is briefly highlighted

Scenario: for someone else, another day
  When they change "who" to Ana and "day" to Thursday before saving
  Then the task is on Ana's Thursday, and the screen switches to it

Scenario: a person with no timeline that day
  Given Lee has nothing on Friday
  When a task is added for Lee on Friday
  Then Lee's Friday timeline is created and the task is in it, as on the desktop

Scenario: add several in a row
  When they tap "Save and add another"
  Then the task is saved, the name clears, who and day stay, and the keyboard stays up

Scenario: required name
  When Save is tapped with an empty name
  Then "Give the task a name" shows under the field and nothing is sent

Scenario: a refused save keeps the typing
  When the server refuses the task
  Then the sheet stays open with every field as typed and the server's friendly message next to the right field

Scenario: slow network
  Then Save shows "Saving…" and cannot be tapped twice

Scenario: the keyboard does not hide Save
  Given a short phone, 375x667
  Then Save stays visible above the keyboard while the name is typed

Scenario: same result as the desktop
  Then the task created on the phone is identical (fields, order, timeline) to one created from the desktop column
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A second copy of "create task" drifts from the desktop | The sheet calls the existing create handler; a unit test checks the phone and desktop build the same request |
| Day picker allows a day the plan does not cover | The picker offers only the plan's days (same source as the day stepper) |
| Duplicate task from a double tap | Save disabled while in flight |
| The typed text is lost when the sheet closes by accident (swipe, back button) | A non-empty sheet asks "Discard this task?" before closing |
| Minutes typed as text or negative | Number keypad (`inputmode="numeric"`); same validation and messages as the desktop; server checks again |

## Governance

- **Tables, endpoints:** none. **Validation:** the existing rules, the same friendly messages.
- **Events:** the existing task-created event gets `surface: "phone"`; a refused save logs the existing failure event with the error code.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-03-1 | Unit: phone add request == desktop add request for the same inputs |
| T-MOB-03-2 | Unit: defaults from the screen; empty name blocked; minutes validation |
| T-MOB-03-3 | Playwright 375x812: add for the person on screen; add for another person and day |
| T-MOB-03-4 | Playwright: add for a person with no timeline creates the timeline |
| T-MOB-03-5 | Playwright: refused save keeps every field (server error mocked) |
| T-MOB-03-6 | Playwright 375x667: Save visible with keyboard focus in the name |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
