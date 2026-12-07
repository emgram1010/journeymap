# MOB-1 — Plan on a phone: open a plan, add and change tasks with one thumb

**Epic ID:** MOB-1
**Status:** 🟡 Approved 2026-12-05 (M-1 to M-4 as recommended). Story 00 done 2026-12-06 (findings F-1 to F-8). Scope widened by the founder 2026-12-06 to the on-site scheduler's whole job (assign, unassign, reassign, change jobs, add people, publish): stories 08 and 09 added, final review is now 10. **Stories 01–09 built together 2026-12-06 (Opus 5.5)**: unit-tested and checked in a browser at 375 / 1280; Playwright not run (no test token); frontend built as `emgram-2026-12-06-mobile.zip` (also carries the LINK-1 app fixes), handed to the founder to upload. Next: story 10 (review).
**Raised by:** founder, 2026-12-05: "I can't use the plan frontend on my mobile device."
**Written by:** Opus 5.5, from a read of the planner code (`webapp/protype-2/src/planner/`). Not yet looked at on a real phone; story 00 does that.
**Size:** L (ten MVP stories plus a final review; two deferred)
**Model:** Sonnet 5.5 by default · Haiku 5.5 for story 00's screenshots · **Opus 5.5** for story 08 (publish from a phone) and the final review (story 10).
**Depends on:** PLN-9 (planner wired to Xano), BOARD-1 (the day board), JOB-1 / EXC-1 (jobs panel), APP-2 (the phone top bar and menu in `AppLayout`, and the `perform/` phone patterns).
**Read first:** this file. Then `webapp/protype-2/src/planner/PlannerApp.tsx` and `components/DayBoard.tsx`.

---

## 1. Goal

**Pain:** on a phone the Plan screen is built for a wide desktop. The top bar is about 490px of buttons on a
375px screen, the Jobs column takes 288 of the 375 pixels, each person's column is 300px wide, and moving work
needs a mouse drag. Adding a task is technically possible but hidden inside a squeezed column.

**Win:** a person on a phone opens a plan, picks a day, sees one person's work at a time, and adds, edits,
moves or removes a task with large buttons. No sideways scrolling, no dragging, no hover. The desktop
looks and works exactly as it does today.

**Who this is for (in their shoes):** a **scheduler on site, working with operations**, phone in one hand.
The day is moving: a job comes in, someone calls in sick, a crew finishes early, a customer moves a time.
They are not there to redesign the week. They need the scheduler's core moves, fast, standing up:

| The scheduler needs to… | On the phone | Story |
|---|---|---|
| See who is doing what today, and who has room | one person's day at a time, load vs capacity, "All people" overview | 02 |
| **Assign** a waiting job to a person and a day | Unscheduled tab → "Assign…" (who + day) | 06 |
| **Unassign** a job (send it back to waiting) | card "⋯" → "Unassign" (same confirm as desktop) | 05 |
| **Reassign** work to someone else or another day, reorder a day | card "⋯" → "Move to…", "Move up / down" | 05 |
| Add a one-off task | "+ Add task" | 03 |
| **Change a job** (its time window, items, details) or a task (minutes, notes, start) | job panel full screen; task edit sheet | 07, 04 |
| Start a new job from a map | Jobs tab → "New job" | 07 |
| **Add a person** to the plan (or see who is in it) | "People" in the "⋯" menu → add / edit | 09 |
| Change when someone's day starts | tap the start time on their day | 02 |
| **Publish** a person's day, or the whole day, and republish after a change | "Publish" on the person's day; "Publish day" for everyone | 08 |

So the phone version is a focused **day-and-dispatch** tool, not a shrunken desktop.

*The examples above are illustrations. The design is generic: any plan, any number of people, timelines and jobs.*

## 2. What already exists (checked in the code 2026-12-05, reuse it)

| Thing | Where | State on a 375px phone |
|---|---|---|
| App shell | `src/AppLayout.tsx` | ✅ Already phone-ready (APP-2): sidebar hides below `md`, a 48px top bar with a menu button, full-screen menu with 44px links. The floating Copilot button (`fixed bottom-4 right-4`) can cover planner buttons |
| Planner header | `planner/components/Header.tsx` | ❌ Right side is ~490px of fixed-width buttons (`w-[229px]`, Agents, `w-[161px]`). Plan rename / delete appear on hover only |
| Day board (default view) | `components/DayBoard.tsx` | ❌ One 48px toolbar row with day stepper, view switch, Agents, Build Plan, review count, Publish day. Person columns are `min-w-[300px]` side by side. Many 9–10px labels and tiny icon buttons. "Move task" dialog is a fixed 384px |
| Jobs column | `components/JobsColumn.tsx` | ❌ Fixed 288px beside the board, leaving ~87px for the board |
| One-person view | `components/PlanCanvas.tsx` | ❌ Fixed 8-column grid (~600px). Reorder buttons on hover only |
| Week schedule | `components/ScheduleGrid.tsx` | ⚠️ A wide table with a sticky person column. Usable only with sideways scroll |
| Unscheduled (backlog) | `components/BacklogDrawer.tsx` | ❌ Resized by mouse drag only; table columns add to ~340px; Stages panel 320px; "Add to timeline" dialog fixed 384px |
| Edit task | `components/EditModal.tsx` | ⚠️ `w-full max-w-lg`, so it fits, but two-column rows and small targets |
| Job panel | `components/JobPanel.tsx` | ✅ Already full width on a phone (`w-full sm:w-[440px]`) |
| Other dialogs | CreateWorkspace, Repeat, Templates, Settings, Jobs | ✅ Mostly fit (`w-full max-w-*` inside padding). Not checked for tap size |
| Moving work | board, grid, canvas, backlog | ❌ HTML5 drag only — **does not work on touch.** Click alternatives already exist: the board's task menu (move up / down, move to another person or day), the backlog's "Place…" and "Add to timeline…" |
| Ways to add a task | board "Add task" (with or without a timeline), canvas add row, backlog quick-add, tap an empty schedule cell | All are plain taps, so they work on touch — they are just hard to reach |
| Phone patterns to reuse | `src/perform/` (APP-2): bottom tab bar (`PerformTabBar`), 44px targets, sticky bottom action bar (`SessionScreen`), `dayNavigation.ts` | Built and tested |
| Phone tests | `e2e/perform-sessions-mobile.spec.ts` (375×812 and 390×844, checks no sideways scroll, with a 1024px control) | The pattern to copy. **No planner spec sets a phone size** |
| Not used | `TimelineRail`, `Inspector`, `ScheduleView`, and `ComponentSheetModal` (mounted, never opened) | Out of scope. Do not fix or delete them here |

**Main finding:** nothing on the server is missing. Every action the phone needs already has a tap-only path
somewhere. The work is layout, a phone-first "add task" sheet, and putting the existing tap paths where a thumb can reach.

## 3. What is missing or wrong (the work)

| # | Gap | Story |
|---|---|---|
| G-1 | Nobody has looked at the planner on a phone; no phone test exists | 00 |
| G-2 | The planner header and toolbar overflow; the page scrolls sideways | 01 |
| G-3 | The day board shows 300px columns side by side and the Jobs column steals the screen | 02 |
| G-4 | Adding a task on a phone has no obvious, reachable button | 03 |
| G-5 | Editing a task is cramped (two columns, small targets, save at the bottom of a long form) | 04 |
| G-6 | Moving work needs a mouse drag; reorder needs hover | 05 |
| G-7 | Unscheduled work is in a mouse-resized drawer with a wide table | 06 |
| G-8 | Jobs are only reachable from the 288px column | 07 |
| G-9 | The week schedule needs sideways scrolling | deferred (09), fallback in 01 |

## 4. The shape

```
 One switch, decided once:   useIsPhone()  = width < 768px (Tailwind "md", same line AppLayout already uses)
 Below it                    the planner renders its PHONE layout
 At or above it              the planner renders EXACTLY today's layout (no class changes leak to desktop)

 PHONE LAYOUT
 ┌──────────────────────────────┐
 │ AppLayout top bar  (≡ menu)  │  existing
 │ Plan name ▾          ⋯ more  │  01  plan picker + one overflow menu (Agents, Build Plan, Settings, Publish day…)
 │ ‹  Tue 8 Dec  ›   ▢ Day ▾    │  02  day stepper + view switch
 │ [Sam] [Ana] [Lee] [+]        │  02  person chips, one person at a time
 │ ┌──────────────────────────┐ │
 │ │ task card (tap = edit)   │ │  04  edit sheet
 │ │ task card        ⋯       │ │  05  ⋯ = Move up / down · Move to… · Remove
 │ └──────────────────────────┘ │
 │          [ + Add task ]      │  03  sticky thumb button → add-task sheet
 │ Day | Unscheduled | Jobs     │  02/06/07 bottom tabs (perform/ pattern)
 └──────────────────────────────┘

 Every phone action calls the SAME handler the desktop already uses (no second copy of planner logic).
```

## 5. Stories

Build in this order. 00 first (it may change the stories); 01 and 02 are the frame everything else sits in;
03 is the founder's main ask, so it comes straight after.

| # | Story | Model | Why that model |
|---|---|---|---|
| 00 | **Look at it on a phone first** — screenshots of every planner screen at 375 and 390 wide, a list of what breaks, a planner phone Playwright spec that fails today | Haiku (screens) / Sonnet (spec) | Mechanical capture; the spec needs judgement |
| 01 | **The planner fits the screen** — `useIsPhone`, header collapses to plan picker + "more" menu, no sideways page scroll, Copilot button moves out of the way | Sonnet | Layout on existing parts |
| 02 | **A day on a phone** — one person at a time with chips, day stepper, bottom tabs (Day · Unscheduled · Jobs), bigger cards and 44px targets | Sonnet | Screen work, reuses `perform/` patterns |
| 03 | **Add a task in a few taps** — sticky "+ Add task" opens a sheet: name, who, day, minutes (optional), Save. Defaults to the person and day on screen | Sonnet | One new sheet over the existing create path |
| 04 | **Edit or remove a task on a phone** — the edit dialog becomes a full-screen sheet: one column, 44px fields, Save and Cancel always visible | Sonnet | Re-layout of `EditModal` below `md` only |
| 05 | **Move work without dragging** — a "⋯" on every card: Move up, Move down, Move to… (person + day picker), Unschedule. Uses the board's existing move actions | Sonnet | Reuses existing handlers; must not change desktop drag |
| 06 | **Unscheduled work on a phone** — the Unscheduled tab is a full-screen list with quick-add and "Place…" (who + day) per item | Sonnet | Re-layout of `BacklogDrawer` below `md` |
| 07 | **Jobs on a phone** — the Jobs tab lists jobs; "New job" and the job panel (change a job) work full screen | Sonnet | Mostly existing parts in a tab |
| 08 | **Publish from a phone** — "Publish" on a person's day, "Publish day" for everyone, republish after a change; same checks and confirms as the desktop | **Opus 5.5** | Publishing sends work to people; the gate must be the desktop's, not a copy |
| 09 | **People on a phone** — see who is in the plan, add a person (or AI agent), edit one, show / hide; reuses the existing agent dialog | Sonnet | Existing dialog behind a phone entry point |
| 10 | **Final review** — read-only report: desktop unchanged, every phone screen checked at 375 / 390, tap targets, no sideways scroll | **Opus 5.5** | Independent read |

**Mechanical parts Haiku can do more cheaply:** story 00's screenshots, the Playwright phone-size boilerplate, and the 44px / text-size sweep in story 02.

**Deferred:**
- 11 **Week schedule on a phone** — a per-person week list instead of the wide grid. Until then, story 01 keeps the grid scrolling sideways *inside its own box* (the page itself does not scroll sideways) with a hint "Week view works best on a wider screen — switch to Day".
- 12 **Plan-level setup on a phone** — templates, repeat plan, workspace settings, account-wide agent profiles. They open and fit today; story 10 checks they are usable, any polish waits.

**Out of scope:** an installable app or offline mode for the planner (the performer app in `perform/` already covers working on the move); changing any server endpoint; the unused components listed in §2.

## 6. Acceptance (the whole epic)

```gherkin
Scenario: the planner fits a phone
  Given a phone 375 pixels wide
  When the person opens a plan
  Then nothing on the page scrolls sideways
  And every button can be tapped (at least 44 by 44 pixels)

Scenario: add a task for someone on a given day
  Given a plan with three people
  When the person taps "+ Add task", types a name, picks a person and a day, and taps Save
  Then the task appears on that person's day
  And on a desktop the same task is in the same place

Scenario: a refused save keeps the typing
  When the server refuses the new task
  Then the sheet stays open with everything typed, and the server's message is shown next to the field

Scenario: change and move a task without dragging
  When the person opens a task's "⋯" and picks "Move to…", another person and another day
  Then the task moves there, exactly as a desktop drag would have done

Scenario: unscheduled work gets placed
  When the person opens Unscheduled and taps "Place…" on an item, picks a person and a day
  Then the item is on that day and no longer in Unscheduled

Scenario: jobs work on a phone
  When the person opens Jobs and starts a new job from a map
  Then the job is created and its panel opens full screen, where the job can be changed

Scenario: assign and unassign a job
  When the scheduler assigns a waiting job to Lee on Friday from Unscheduled
  Then Lee's Friday shows it
  When they open its "⋯" and tap "Unassign" and confirm
  Then it is back in Unscheduled

Scenario: add a person
  When the scheduler adds a person to the plan from "People"
  Then a chip for that person appears on the day view

Scenario: publish from the phone
  When the scheduler taps "Publish" on a person's day and confirms
  Then the day is published exactly as from the desktop, with the same refusals for a day that is not ready

Scenario: the desktop is unchanged
  Given a screen 1280 pixels wide
  Then the planner looks and behaves exactly as before MOB-1, and every existing planner spec passes
```

## 7. Counter-measures (the whole feature)

| Risk | Prevention |
|---|---|
| Phone changes leak into the desktop | Every phone layout sits behind `useIsPhone()` or `md:` classes. Each story runs the existing planner specs at 1280px **and** a phone spec. Story 00 takes desktop "before" screenshots; story 10 compares |
| Two copies of planner logic drift (phone add vs desktop add) | Phone sheets call the existing handlers in `PlannerApp` / `plannerApi.ts`. No new API calls. A unit test checks the phone add builds the same request as the desktop add |
| The server's rules are skipped on the phone | Same endpoints, so the server validates again. The UI only helps (house rule) |
| The phone hides the one control someone needs | Nothing is removed: everything not on the main phone screen is in the "more" menu or a tab. Story 00 lists every desktop control; story 10 ticks each one off as reachable on a phone |
| Tiny text and targets (9–10px labels, `p-0.5` icon buttons) | Phone minimums: 44px targets, 14px body text, 12px labels. A Playwright check measures every button on the phone screens |
| Phone keyboard covers the Save button or the field being typed | Sheets are full height with Save in a sticky footer; the focused field scrolls into view. Checked at 375×667 (short phone) as well |
| Double-tap creates two tasks on a slow network | Save is disabled while the request is in flight (same as desktop); the sheet shows "Saving…" |
| Drag code fires by accident on touch | Below `md`, cards are not `draggable`. Desktop drag is untouched |
| Width changes mid-session (phone rotated, window resized) | `useIsPhone` listens to `matchMedia` changes; open sheets stay open; tested by resizing in Playwright |
| The Copilot button covers "+ Add task" | On phone planner screens the Copilot button moves above the bottom tabs; checked in story 01 |
| A plan with many people makes the chips unusable | Chips scroll sideways in their own row (the page does not), the current person is kept in view, and a "All people" list is one tap away. Tested with 12 people |
| Mixing up "Publish day" (planner) with "Publish version" (map) | Phone menus use the full label, as everywhere else (house rule) |
| The change never reaches users | The app is on Xano static hosting: rebuild and upload the zip — **ask the founder first** |

## 8. Governance

- **Tables:** none. **Endpoints:** none new, none changed.
- **Validation:** unchanged on the server. The phone sheets show the same friendly messages as the desktop, keep the typing on a refused save, and mark the field.
- **Errors:** no new codes. One client-only code if a phone screen fails to render: `E-MOB-001` "This screen didn't load on your phone. Pull down to retry, or open it on a computer." Catalogued in `ops/errorCatalog.json` and the server catalog (`functions/ops/error_catalog.xs`) so both stay in step.
- **Events:** the existing task-create / move / edit events gain `surface: "phone" | "desktop"` in their metadata so the Health page can show phone use and phone failures. Client events `planner.phone_render_failed` (with the screen name) on an error boundary. No personal data in events.
- **Delete behaviour:** unchanged. Removing a task from the phone uses the same remove path and the same confirm wording as the desktop.

## 9. Decisions for the founder (before story 01)

**Answered 2026-12-05: founder approved all four as recommended.**

| # | Question | Recommendation |
|---|---|---|
| M-1 | What must a phone do? | **Day view, add / edit / move / remove tasks, place unscheduled work, start and view jobs.** The week schedule and plan setup stay desktop-first (deferred 11, 12). **Widened 2026-12-06 by the founder:** the on-site scheduler's whole job, including assign / unassign / change jobs, add people and publish (stories 08, 09) |
| M-2 | A day on a phone: one person at a time, or everyone stacked in one long list? | **One person at a time with chips**, plus an "All people" list one tap away. Stacked gets very long with five or more people |
| M-3 | May the desktop change at all? | **No.** Everything new sits below the phone width. Lowest risk, and the desktop specs prove it |
| M-4 | Allow "Publish day" from a phone? | **Yes, in the "more" menu, with the same confirm as the desktop.** Blocking it would strand someone who planned the day on the phone |

## 10. Notes found during the read (not changed)

- `CLAUDE.md` → **Key places** says the planner app is `webapp/planningFrontendv2/`. The live planner is `webapp/protype-2/src/planner/` (route `/planner`); `planningFrontendv2` is the old mock with no server calls. Ask before fixing that line.
- `TimelineRail`, `Inspector`, `ScheduleView` are never rendered and `ComponentSheetModal` is never opened. Candidates for a later clean-up, not this epic.

## 11. Completion gate

- Stories 00–09 green: new unit tests, the new planner phone spec at 375×812, 390×844 and 375×667, the existing planner specs at desktop width, `npm test` in `webapp/protype-2`, `tsc --noEmit`.
- Story 10's report read by the founder.
- Frontend rebuilt and uploaded **only after the founder says so**.
- Test Results recorded in each story.

## 12. Test Results (2026-12-06, Opus 5.5 — stories 01–09 built in one pass)

**Why one pass, not one story at a time:** the founder asked to "build it out" as a whole for an on-site
scheduler. The stories share one phone screen, so they were built together and are recorded here; each
story file points back to this section.

**What was built (frontend only, no server change)**
- `planner/phone/phoneModel.ts` — the phone's rules. Reuses the desktop's own functions (`calculateAgentDayLoad`, `getTimelineReadiness`, `canRepublish`, `classifyUnscheduleTarget`).
  Two rules moved here so both layouts share ONE copy: `reorderBySwap` (DayBoard's Move up / down now calls it) and `taskCreateBody` (the column's inline add and the phone add both build their request with it).
- `planner/phone/PhonePlanner.tsx` — plan picker, "⋯" menu, day stepper + day list, person chips + "All", person header (start time, load bar, Publish / Republish / reasons), task cards, card "⋯" sheet, "+ Add task" sheet, Move / Assign sheet, Unscheduled tab (quick add, Assign… for job cards and plain tasks), Jobs tab (the desktop Jobs column, full width), People sheet, rename, week-view fallback.
- `PhoneSheet.tsx`, `useIsPhone.ts`, `PhoneErrorBoundary.tsx` (E-MOB-001 + `planner.phone_render_failed` event).
- `PlannerApp.tsx` — renders the phone layout below 768px; adds `handlePhoneAddTask` (same create request, returns the message so the sheet keeps the typing); the week grid became one shared element; toasts fit a phone.
- `EditModal.tsx` full screen below `md`, one column; `JobPanel.tsx` 44px close; `JobsColumn.tsx` `fullWidth`; `AppLayout.tsx` lifts the Copilot button above the tabs on the phone planner; `index.css` 16px inputs (no iOS zoom) and 44px targets in planner dialogs on phones.

**Tests**
- Unit: `planner/phone/phoneModel.test.ts`, 14 of 14 (T-MOB-01-1, 02-1/2, 03-1/2/4, 05-1, 05, 08-1, 09-2 and helpers). Added to `npm test`.
- `npm test`: **1764 of 1764** pass. `tsc --noEmit`: clean.
- Browser (in-app, founder's real account, **read-only — nothing saved**), 375x812:
  - nothing cut off past the screen edge (0, was 6), page width 375, every planner button ≥ 44px;
  - day view, person switch, empty day with Publish disabled and the reason, published day locked, card "⋯" on a published day (Edit / Open job / locked note), Add task sheet with the empty-name check (nothing sent), More menu, People sheet, Add person dialog (fits; cancelled), Unscheduled tab, Jobs tab, job panel full screen, week fallback;
  - 1280x800: desktop board matches the story 00 "before" screenshot, and switched layouts live without a reload.
- **Not run:** `e2e/planner-mobile.spec.ts` and the other Playwright specs (no `E2E_AUTH_TOKEN`; the Xano connection rejected the token needed to mint one); `workflow_tests/1–12` (no backend change). **No write was exercised end to end** (add, move, assign, publish), because the only signed-in account was the founder's real one. Each calls the same handler the desktop uses; story 10 or a test-account session must exercise them.
- The unit tests were written in the same pass as the model, not run red first.

**Differences from the stories**
- "Remove" on a plain task calls the existing desktop handler, which says deleting a task is not available yet (held backend). Same message on both.
- "Build Plan" is not on the phone: the desktop button has no action wired.
- Events: the existing server-side events cannot carry `surface: "phone"` without an endpoint change, so the phone logs its own client events (`MOB-1` / `phone.task_added`, `phone.task_moved`, `phone.job_assigned`… with `surface: phone`) instead.
- E-MOB-001 is in the client catalog only. The server catalog (`functions/ops/error_catalog.xs`) needs a Xano push — ask first.
- The week grid's own "Plan" button does not leave the phone week box; "Switch to Day" does.
- Desktop note from story 00 (Schedule button partly under Agents at 1280) is unchanged.
