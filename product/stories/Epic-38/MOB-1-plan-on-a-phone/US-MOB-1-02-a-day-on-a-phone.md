# US-MOB-1-02 — A day on a phone: one person at a time

**Epic:** MOB-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 01. **Read with:** `epic.md` §4, `src/perform/ui/PerformTabBar.tsx`, `src/perform/dayNavigation.ts`.

## Description

On a phone the day board shows **one person's day at a time** (decision M-2). A row of person chips picks
who; a day stepper picks the day; bottom tabs switch between Day, Unscheduled and Jobs (the APP-2 tab-bar
pattern). The Jobs column leaves the side of the board and becomes a tab. Cards get readable text and 44px targets.

## User story

**As** someone planning on a phone, **I want** to see one person's day clearly, **so that** I can check and change their work without squinting or scrolling sideways.

## Acceptance criteria

```gherkin
Scenario: one person at a time
  Given a plan with three people
  Then the day view shows chips for the three people and the first is selected
  And the list shows only that person's tasks for the day, in order, with time and minutes

Scenario: switch person and day
  When the person taps another chip
  Then that person's day shows, and the chip stays in view
  When they tap "›" on the day stepper
  Then the next day shows for the same person

Scenario: everyone at a glance
  When they tap "All people"
  Then a list shows each person with their task count and total minutes for the day, and tapping one opens their day

Scenario: many people
  Given 12 people
  Then the chips scroll sideways in their own row and the page does not

Scenario: bottom tabs
  Then tabs Day, Unscheduled and Jobs are at the bottom, each at least 44 pixels high
  And the Jobs column is not shown beside the board

Scenario: toolbar
  Then Build Plan, the review count and "Publish day" are in the "⋯" menu, with the full labels
  And "Publish day" asks for the same confirm as the desktop (decision M-4)

Scenario: change when a person's day starts (added 2026-12-06, story 00 finding)
  Given Sam's day starts at 08:00
  When the person taps the start time in Sam's day header and picks 09:30
  Then Sam's day starts at 09:30 and the times of the tasks after it follow on, as on the desktop
  And a published day shows the same warning or refusal as the desktop

Scenario: an empty day
  Then the list says "Nothing planned for <name> on <day>" with a "+ Add task" button

Scenario: readable and tappable
  Then card text is at least 14px, labels at least 12px, every button at least 44 by 44
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The phone list and the desktop board show different tasks | Both read the same board model (`boardModel.ts`); a unit test feeds one plan to both and compares the per-person lists |
| The selected person resets after every save | Selected person and day are kept in state (and the URL query) across reloads of the board |
| A person with no timeline today has no "Add task" | The empty state uses the existing "Add task with no timeline" path |
| The phone start-time change differs from the desktop one | It calls the same start-time handler the desktop timeline header uses ("Start set by hand"); a unit test compares the request |
| Chips for archived/inactive people appear | The chips use the same people list the desktop columns use |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** none new for reads; the existing start-time change event gains `surface: "phone"`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-02-1 | Unit: phone day model gives the same tasks per person as the desktop board model |
| T-MOB-02-2 | Unit: "All people" counts and minutes |
| T-MOB-02-3 | Playwright 375x812: switch person, step day, empty state, tabs |
| T-MOB-02-4 | Playwright: every button on the phone day screen ≥ 44x44 |
| T-MOB-02-5 | Playwright: 12 people, no page sideways scroll |
| T-MOB-02-6 | Unit + Playwright: change a draft day's start time from the phone; same request as the desktop |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
