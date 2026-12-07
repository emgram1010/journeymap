# US-MOB-1-07 — Jobs on a phone

**Epic:** MOB-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 02. **Read with:** `JobsColumn.tsx`, `JobsModal.tsx`, `JobPanel.tsx`.

## Description

The Jobs tab shows the same list as the desktop Jobs column, full width, with readable text. "New job"
opens the existing job dialog (it already fits); tapping a job opens the existing job panel (already full
width on a phone). From the job panel, "jump to placement" switches to the Day tab on the right person and day.

## User story

**As** someone on a phone, **I want** to see and start jobs, **so that** I can kick off a piece of work from wherever I am.

## Acceptance criteria

```gherkin
Scenario: list
  When the person opens the Jobs tab
  Then every job shows with its name, map and progress, readable at 375 pixels

Scenario: new job
  When they tap "New job", pick a map and confirm
  Then the job is created and its panel opens full screen

Scenario: jump to a step
  When they tap a step's placement in the job panel
  Then the Day tab opens on that person and day with the task highlighted

Scenario: change a job
  When the scheduler opens a job and changes its time window, its items or an exception
  Then the change saves exactly as on the desktop's job panel (same editors, full screen)

Scenario: close
  Then the job panel has a 44px close button (Escape is not needed)
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Jobs list and column drift | The tab renders the existing `JobsColumn` content in a full-width wrapper, not a copy |
| "Exceptions" panel text overflows | Checked at 375; long names wrap |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** existing job events gain `surface`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-07-1 | Playwright 375x812: list, new job, open panel, jump to placement, close |
| T-MOB-07-2 | Playwright 1280x800: `jobs-and-day-navigation` spec green |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
