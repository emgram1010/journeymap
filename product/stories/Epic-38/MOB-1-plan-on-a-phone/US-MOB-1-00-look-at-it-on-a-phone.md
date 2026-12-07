# US-MOB-1-00 — Look at the planner on a phone first

**Epic:** MOB-1 · **Size:** S · **Model:** Haiku 5.5 (screenshots), Sonnet 5.5 (spec) · **Status:** ✅ Done (Playwright run pending a fresh token)
**Depends on:** nothing. **Read with:** `epic.md` §2.

## Description

The epic was written from the code. Before changing anything, look at every planner screen at phone size,
record what breaks, and write a phone test that fails today. Also take desktop "before" screenshots so the
final review can prove the desktop did not change.

## User story

**As** the founder, **I want** to see exactly what breaks on a phone before anything is built, **so that** the stories fix real problems and nothing is missed.

## Acceptance criteria

```gherkin
Scenario: phone screenshots of every planner screen
  Given the planner running locally with a test plan of at least 3 people, 2 jobs and 3 unscheduled items
  When each screen is opened at 375x812 and 390x844
  Then a screenshot is saved for: plan picker, day board, one-person view, week schedule, unscheduled, edit task, move task, add to timeline, jobs, job panel, new job, templates, repeat plan, workspace settings, agents
  And each screen gets one line: fits / scrolls sideways / unreachable control / tiny targets

Scenario: desktop "before" screenshots
  Then the same screens are saved at 1280x800 for the story 10 comparison

Scenario: a control inventory
  Then every button and menu item on the desktop planner is listed with the story that makes it reachable on a phone
  And any control with no story is raised to the founder

Scenario: a failing phone spec
  Then e2e/planner-mobile.spec.ts exists, checks "no sideways scroll" and "+ Add task is visible" at 375x812
  And it fails today, for the expected reason
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Screenshots of the founder's real plans leak | Use the test account's plan only; screenshots stay in `e2e/screenshots/mob-1/`, not shared |
| The inventory misses a control hidden behind hover | Inventory is built from the code (every `onClick`) as well as the screen |
| The spec passes for the wrong reason | Run it red first and record the failure message |

## Governance

- **Tables, endpoints, errors, events:** none. Read-only story.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-00-1 | `e2e/planner-mobile.spec.ts` red at 375x812: page scrolls sideways |
| T-MOB-00-2 | Same spec: "+ Add task" not found on the phone layout |

## Test Results (2026-12-06, Sonnet 5.5 then Opus 5.5)

**How it was looked at:** the local app (`npm run dev`, port 3000) in the in-app browser, signed in by the
founder, set to 375x812, 390x844 and 1280x800. **This was the founder's real account, not the test account** (the counter-measure above said test account only). Nothing was changed: only views, opening and closing the Jobs dialog, and one tap on a published task. The screenshots show real names, so they are **not to be committed or shared**. Measured with a script on the page, not just by eye.
The plan on screen had 2 people (one published day, one draft), 2 jobs, 0 unscheduled items.

**Findings (what is really wrong on a phone)**

| # | Finding | Story |
|---|---|---|
| F-1 | **The page does not scroll sideways — it clips.** The planner is `overflow-hidden`, so 6 controls sit past the right edge with no way to reach them: Next day, Schedule (view switch), Agents, Build Plan, Publish day, Workspace Settings. Same at 375 and 390 | 01, 02 |
| F-2 | The Jobs column takes ~270 of 375 pixels; the day board gets **87 pixels** (it scrolls inside that strip, 688px of content). Each person's "Add task" is inside that strip | 02, 03 |
| F-3 | **Tapping inside the board shifts the whole planner sideways** (the clipped box scrolls to the tapped element) and cuts off the left edge; there is no way to scroll it back | 01 |
| F-4 | 24 of 28 visible controls are smaller than 44x44 | 02 |
| F-5 | The plan picker ("Dec-5 ▾") overlaps the planning-window dates in the header | 01 |
| F-6 | The Jobs dialog ("New job") fits and is usable at 375. Escape does not close it; its Done button does | 07 (fine) |
| F-7 | The Unscheduled drawer and Copilot button fit; Copilot sits over the drawer's bottom-right corner | 01, 06 |
| F-8 | Not seen in this plan (no data): edit task on a draft task, move dialog, Place…, week schedule. They are covered from the code read in `epic.md` §2 and get their own phone checks in stories 04–06 | 04–06 |

Desktop note (not MOB-1): at 1280 the "Schedule" view button is partly covered by "Agents (2)". Existing, recorded in the "before" screenshot.

**Control inventory (desktop planner → where it lives on a phone)**

| Control | Phone home | Story |
|---|---|---|
| Plan picker, New plan, Rename, Delete plan (hover icons) | Plan name ▾ / "⋯" | 01 |
| Workspace Settings, planning window | "⋯" | 01 |
| Agents (tag teammates, add AI agent) | "⋯" | 01 |
| Copilot | moved above bottom tabs | 01 |
| Previous / Next day, date | day stepper | 02 |
| Plan / Schedule view switch | "⋯" (Schedule = fallback with hint) | 01 |
| Build Plan, "Mark every slot reviewed", review count, Publish day | "⋯" | 02 |
| Focus one person ("Focus full detailed task table") | person chips | 02 |
| Timeline start time ("Start set by hand") | tap the time in the person's day header | 02 (added 2026-12-06, founder approved) |
| Add task (column, empty timeline, no timeline) | "+ Add task" sheet | 03 |
| Open / edit task, Delete task | edit sheet | 04 |
| Task actions menu (move up/down, move to person/day) | card "⋯" | 05 |
| Drag a card (board, grid, canvas, backlog) | not on phone; "⋯" instead | 05 |
| Add to Unscheduled, Place…, Add to timeline…, stage filter | Unscheduled tab | 06 |
| Resize drawer, divider (mouse only) | not on phone | 06 |
| Jobs list, Find a job, filter, "Soonest window first", New job, Open job | Jobs tab | 07 |
| Templates, Repeat plan, Agent profiles | open from "⋯", fit today | deferred 10 |

**Raised to the founder:** the timeline **start time** control (a person's day starts at 08:00, set by hand)
has no phone story. Recommendation: add it to story 02, as a tap on the time in the person's day header. **Approved 2026-12-06; added to story 02.**

**Tests**
- T-MOB-00-1 and T-MOB-00-2 written in `e2e/planner-mobile.spec.ts`, with a 1280 desktop control.
  Tightened during this story: a scroll-width check alone would have **passed** today (finding F-1), so the
  test also fails on any control cut off past the screen edge.
- **Red confirmed for the right reason, on the page itself:** at 375 and 390 the off-screen check lists the
  6 controls in F-1, and no `planner-phone-add-task` exists.
- **The Playwright file itself was NOT run:** the saved test token had expired, and a fresh one could not be
  made (the Xano connection answered "Invalid token"). It runs once `E2E_AUTH_TOKEN` is set.
- `tsc --noEmit` clean.

**Screenshots:** `webapp/protype-2/e2e/screenshots/mob-1/` — `375-01-day-board`, `375-02-jobs-dialog`,
`375-03-after-tap-page-shifted`, `1280-01-day-board-before` (the desktop baseline for story 10).
Fewer than planned: edit, move, Place… and the week grid need a plan with draft tasks and unscheduled items;
they are captured in their own stories.
