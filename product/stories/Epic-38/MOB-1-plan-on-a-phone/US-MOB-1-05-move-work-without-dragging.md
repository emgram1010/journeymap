# US-MOB-1-05 — Move work without dragging

**Epic:** MOB-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 02. **Read with:** `DayBoard.tsx` task menu and move dialog.

## Description

Dragging does not work on a touch screen. Every card on the phone gets a "⋯" button (44px) with: **Move up**,
**Move down**, **Move to…** (pick person and day), **Unassign** (a job's card goes back to Unscheduled), **Return to Unscheduled** (a plain task), **Remove**. These already exist on the
desktop task menu and move dialog; this story puts them in reach and makes the move dialog fit (it is a fixed
384px today).

## User story

**As** someone on a phone, **I want** to reorder or move a task with taps, **so that** I can rearrange a day without a mouse.

## Acceptance criteria

```gherkin
Scenario: reorder
  When the person taps "⋯" then "Move up" on the second task
  Then it becomes the first task, as a desktop drag would do
  And "Move up" is greyed on the first task, "Move down" on the last

Scenario: move to another person and day
  When they tap "Move to…", pick Ana and Thursday, and confirm
  Then the task is on Ana's Thursday and gone from the current list
  And a toast says "Moved to Ana · Thu" with "Show"

Scenario: move to someone with no timeline that day
  Then the timeline is created, as on the desktop

Scenario: unassign a job
  Given a card that is a job's work
  When they tap "Unassign"
  Then the same "are you sure" as the desktop names the job and the day, and after confirming the card is back in Unscheduled

Scenario: return a plain task to Unscheduled
  When they tap "Return to Unscheduled" on a plain task
  Then it moves to Unscheduled

Scenario: a published day
  Then the card shows a lock and no move actions, exactly as on the desktop (reopen or republish is story 08)

Scenario: the move dialog fits
  Then the "Move to…" sheet is full width on a phone with 44px choices

Scenario: no accidental drag
  Then on a phone cards are not draggable, and a long press does nothing unexpected

Scenario: a refused move
  When the server refuses the move
  Then the task stays where it was and the server's message is shown
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Phone move and desktop drag produce different orders | Both call the same move handler; a unit test compares the resulting order |
| Desktop drag stops working | `draggable` only switched off below `md`; existing `card-scheduling` and `planner-board` specs run at 1280 |
| A move on a published day changes live work silently | Same rule and warning as the desktop (LIVE-1); the phone shows the same message |
| The list jumps and the person loses their place | Keep scroll position; highlight the moved card when reordering |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** existing move / reorder events gain `surface`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-05-1 | Unit: phone move up/down gives the same order as the desktop handler |
| T-MOB-05-2 | Playwright 375x812: move up, move to another person and day, unschedule |
| T-MOB-05-3 | Playwright: cards not draggable at 375; draggable at 1280 |
| T-MOB-05-4 | Playwright 1280x800: `card-scheduling` and `planner-board` specs green |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
