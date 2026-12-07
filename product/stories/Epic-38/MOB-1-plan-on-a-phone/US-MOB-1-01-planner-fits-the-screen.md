# US-MOB-1-01 — The planner fits the screen

**Epic:** MOB-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 00. **Read with:** `epic.md` §4.

## Description

Add one switch, `useIsPhone()` (width under 768px, the same line `AppLayout` already uses), and give the
planner a phone frame: the header becomes the plan name with a picker and one "⋯ more" menu; nothing on
the page scrolls sideways. The desktop layout is untouched.

## User story

**As** someone on a phone, **I want** the planner to fit my screen, **so that** I can see and reach everything without zooming or scrolling sideways.

## Acceptance criteria

```gherkin
Scenario: header on a phone
  Given a phone 375 pixels wide
  Then the header shows the plan name with "▾" and a "⋯" button, and nothing else
  And tapping the plan name lists every plan, with "New plan" at the bottom
  And "⋯" holds every header control from the desktop (Agents, settings, templates, repeat plan, rename, delete plan)

Scenario: rename and delete without hover
  Then rename and delete of a plan are items in "⋯", not hover icons
  And delete asks for the same confirm as the desktop

Scenario: no sideways scroll
  Then the page is never wider than the screen on any planner view

Scenario: the week schedule fallback
  When the person switches to the week schedule on a phone
  Then the grid scrolls sideways inside its own box, the person column stays pinned
  And a hint says "Week view works best on a wider screen" with a "Switch to Day" button

Scenario: the Copilot button stays out of the way
  Then on planner phone screens the Copilot button sits above the bottom tabs and covers no planner button

Scenario: rotate or resize
  When the width crosses 768 pixels while the planner is open
  Then the layout switches without a reload and nothing typed is lost

Scenario: desktop unchanged
  Given a screen 1280 pixels wide
  Then the header is exactly as before
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Phone classes leak to desktop | Phone header is a separate small component chosen by `useIsPhone()`; the desktop `Header` is not edited beyond that choice |
| `useIsPhone` disagrees with Tailwind's `md` | The hook reads `(max-width: 767px)` with `matchMedia`; a unit test pins the number |
| First paint shows the desktop on a phone, then jumps | The hook reads `matchMedia` synchronously on first render |
| A control is dropped from the phone header | Story 00's inventory is ticked off in this story's results |
| The Copilot move breaks other pages | The offset applies only when the route is `/planner` and the width is phone |

## Governance

- **Tables, endpoints:** none. **Errors:** `E-MOB-001` added to both catalogs, shown by an error boundary around the phone planner.
- **Events:** `planner.phone_render_failed` from the error boundary (screen name only).

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-01-1 | Unit: `useIsPhone` true at 767, false at 768, updates on change |
| T-MOB-01-2 | Unit: phone "⋯" menu lists every header action from the inventory |
| T-MOB-01-3 | Playwright 375x812 and 390x844: no sideways scroll on day, schedule and unscheduled views |
| T-MOB-01-4 | Playwright: plan picker switches plans; rename and delete reachable without hover |
| T-MOB-01-5 | Playwright 1280x800: existing planner specs green |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
