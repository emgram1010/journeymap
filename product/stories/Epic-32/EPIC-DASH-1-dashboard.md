# DASH-1 — Dashboard: task metrics, planned vs actual, and progress on our goals

**Epic ID:** DASH-1
**Status:** 🟡 Stories 00, 01 and 02 done (2026-11-26; a read-only check, a definitions table, and the totals maths in TypeScript with tests). Story 03 built and **live in Xano** (functions 559 and 147, endpoint 710), tested over real HTTP; open points listed in Test results. Stories 04 to 07 (the page, menu item and route) built **locally** and checked by hand in a preview; **not deployed**, and no Playwright specs written. Story 08 not done. Nothing in Xano or the app was changed. See Test results.
**Depends on:** LOG-1 (activity log), VAR-1 (per-task variance), LIVE-1 / REPUB-1 (published snapshot), RPT-1 (Reports → Plan vs Action), OBS-1 (events, Health page). All done.
**Raised by:** founder, 2026-11-26. "A dashboard on the left menu with the task metrics, a comparison of planned versus actual, and whatever else shows we are meeting our goals and making progress."
**Size:** M.
**Model:** Sonnet 5.5 for stories 00, 01, 05–08. **Opus 5.5 for stories 02–04** (the totals rule and its endpoint: one wrong rule makes every number on the page wrong and equally confident), then an Opus review. Haiku 5.5 for the fixtures.

---

## 1. Goal

One page, opened from the left menu, that answers three questions without opening a job:

1. **How much work is where?** Task counts by status.
2. **Did the work take what the plan said?** Planned versus actual, across all jobs.
3. **Are we getting better?** The two goals the PRD already names (§12), shown with their target.

Plus one list of what needs a person's attention today.

Every number is **derived** from data that already exists. Nobody types a metric, and nothing new is stored (PRD §8.5, D-07).

## 2. Decisions

D-1 to D-7 were accepted as recommended by the founder on 2026-11-26 ("Accept all seven"). Story 01 then found two conflicts with rules already in the code; the founder accepted both corrections the same day ("Accept both"): D-3 was replaced and D-8 added. Settled; do not re-litigate.

| # | Decision | Answer | Status |
|---|---|---|---|
| D-1 | **Menu label and address.** `/dashboard` is already taken by the journey-map list inside Intelligent Layer. | Label **Dashboard**, first item in the left menu, address **`/overview`**. Leave the old `/dashboard` alone. Why: moving an address people have bookmarked breaks it for no gain. | ✅ Founder, 2026-11-26 |
| D-2 | **Who can see it.** | Anyone with the **planning** module, same as Reports. Why: every figure comes from the same data the Plan vs Action report already shows them. | ✅ Founder, 2026-11-26 |
| D-3 | **Which "planned" number.** *(Replaced by correction C-1 the same day.)* | **Two comparisons, never blended:** the **process gap** (a step's actual against the map's expected) and the **plan gap** (a card's actual against the minutes committed at Publish to live). The process gap leads the page and drives the per-stage table. Why: one card can hold several steps, and a tweak belongs to the card (BLK-1). Definitions in part 12.3. | ✅ Founder, 2026-11-26 ("Accept both") |
| D-4 | **Goal targets.** | Fixed, from PRD §12: start-and-end captured **≥ 95%**; plan gap **shrinks** from one map version to the next. Editable targets wait for a later epic. Why: an editable target needs a new table and nobody has asked to change one yet. | ✅ Founder, 2026-11-26 |
| D-5 | **Small samples.** | A total needs **at least 5 completed tasks**; below that the tile says "Not enough data yet". Same rule as VAR-1 story 03. | ✅ Founder, 2026-11-26 |
| D-6 | **Default date range and limit.** | Default **last 30 days**, choices 7 / 30 / 90 days, hard limit 366 days (`E-DASH-001`). Why: the totals are computed on every open; an open-ended range gets slower every week. | ✅ Founder, 2026-11-26 |
| D-8 | **What counts as "over".** *(Correction C-2.)* | The band Plan vs Action already uses: **on track within 10%, or under 2 minutes either way**; otherwise over or under. VAR-1's +5% is not used. Why: the same step must read the same in both reports. | ✅ Founder, 2026-11-26 ("Accept both") |
| D-7 | **Fold in VAR-1's deferred stories.** | Yes: this epic **builds** VAR-1 stories 03 (stage totals), 04 (planner-tweak signal) and 05 (the panel). VAR-1 keeps its file; its deferred rows point here. | ✅ Founder, 2026-11-26 |

## 3. What exists today

Read from the repo files on 2026-11-26. **Live Xano was not compared; story 00 does that.**

| Fact | Where |
|---|---|
| Left menu today: Intelligent Layer, Planner, Execution, Reports, Manage users, Approvals, Catalog. No Dashboard item | `webapp/protype-2/src/AppLayout.tsx` (`NAV_ITEMS`) |
| `/dashboard` is the journey-map list, gated on the `intelligence` module | `webapp/protype-2/src/main.tsx` line 149 |
| Reports → Plan vs Action exists: pick a plan, pick a job, see that job's tasks | `webapp/protype-2/src/reports/PlanVsActionPage.tsx` |
| One job's variance endpoint. Read-only, account-checked, logs `compute_report` | `apis/planner/568_variance_work_item_work_item_id_GET.xs` |
| The per-job report runs **one `activity_log` query per task** and one estimate per job. Its own comment: "not something to put behind a high-traffic path" | `functions/variance/task_report.xs` |
| The per-task maths (actual, gaps, lateness, outlier, warnings) is one shared function with a TypeScript twin | `functions/variance/compute_task_variance.xs`, `webapp/protype-2/src/variance.ts` |
| **Stage totals, the planner-tweak signal and the variance panel were deferred and never built** | `product/stories/phase-4/EPIC-VAR-1-variance-and-outliers.md` (MVP scope, Test Results) |
| Task status is one of five fixed values, with `started_at` and `completed_at` on the row | `static/tables/123_work_task.xs` |
| Blocked events carry one of four reasons: waiting on someone, missing information, something went wrong, other | `static/tables/127_activity_log.xs` |
| Exceptions (child jobs) are recorded with a reason and a stage | `static/tables/140_work_item_exception.xs` |
| Changes after Publish to live are logged with before and after | `static/tables/126_plan_change_log.xs` |
| A job belongs to an account and a plan, and pins a map version | `static/tables/122_work_item.xs` |
| `E-VAR-001…003` and `W-VAR-001…004` are named in VAR-1 but **a search of the error catalog found none of them** | `functions/ops/error_catalog.xs` |
| Health page exists, admin only. It is about the system, not the work | `webapp/protype-2/src/health/HealthPage.tsx` |

## 4. Rule

**The Dashboard and the per-job report must compute a task's numbers through the same function.
The Dashboard only adds them up.** If the two ever disagree for the same task, that is a bug, and
story 03 has a test that fails when it happens.

## 5. What the page shows

| Section | What it answers | Source |
|---|---|---|
| **Filters** | Plan (all or one), work type (map), date range | — |
| **Task metrics** | Count in each of the five statuses · completed in the range · completed today · open jobs | `work_task`, `work_item` |
| **Planned vs actual** | Two comparisons side by side (D-3). **Process:** expected and actual minutes, gap in minutes and percent, share of steps over, and the same per stage, worst first. **Plan:** committed and actual minutes per published card, and the total | pinned version, published snapshot, activity log |
| **Goals** | Start-and-end captured: percent against the 95% target · plan gap per map version, oldest to newest, with an arrow for better or worse | activity log, `journey_map_version` |
| **Needs attention** | Blocked now, grouped by reason · tasks that ran unusually long · stages the planner keeps re-timing | activity log, outlier flag, scheduled vs expected |

Every row in "Planned vs actual" and "Needs attention" opens the job in Reports → Plan vs Action.

## 6. Do not break

- `GET variance/work_item/{id}` and the Plan vs Action page: same numbers before and after.
- `/dashboard` (the journey-map list) keeps working at its address.
- Nothing is written by opening the Dashboard except its own events in `event_log`.
- No new columns on `work_task`, `work_item` or `activity_log`.
- Tenancy: a person sees only their own account's work. The endpoint checks; the menu does not count as a check.
- `product/validation-publish-execution/` is not edited.

## 7. Non-goals

- Targets a person can edit, alerts, emails or a weekly digest.
- Money: cost or revenue per job.
- Per-person rankings. The page is about the process, not a league table of people.
- Window adherence (on time against a time window). It stays deferred with VAR-1.
- Charts drawn from stored daily totals. Nothing is stored in this epic.
- AI suggestions about what to change (PRD §7.6, future phase).

---

## 8. Stories

### US-DASH-1-00 — Know what is really live (read-only)

**As** the builder **I want** the live source of everything this epic reads **so that** I extend what exists and push nothing blind.

```gherkin
Scenario: inventory before any change
  Given local files and the live workspace may differ
  When I fetch live: variance/task_report, variance/compute_task_variance, endpoint 568,
       live/latest_publications, estimate/estimate_job, and tables 122, 123, 126, 127, 140
  Then I record for each whether local matches live
  And I record how many jobs, tasks and log events the largest account has in 30 and 90 days
  And I record whether the E-VAR and W-VAR codes exist in the live error catalog
  And I change nothing
  And I tell the founder what I found before story 01
```

Counter-measure: no push in this story. If local and live differ, stop and ask which is right.

### US-DASH-1-01 — One definition of each number

**As** the founder **I want** each number defined once, in plain words **so that** nobody argues later about what "ran over" means.

```gherkin
Scenario: the definitions are written before any code
  Given the five sections in part 5
  When the builder writes the definitions table
  Then every figure has: its plain-language meaning, its formula, what counts, what is left out
  And planned-vs-actual is two comparisons, process and plan, per D-3
  And a task marked Done without Start counts as "not captured", never as zero minutes
  And a skipped task is left out of planned-vs-actual and counted under status only
```

Counter-measure: the table lives in this file (part 12) and the page's "How is this counted?" help text is generated from the same wording, so the screen and the document cannot drift.

### US-DASH-1-02 — The totals maths as a pure function (TypeScript first)

**As** the builder **I want** the adding-up as a pure function with fixed test data **so that** the backend has something exact to match.

```gherkin
Scenario: totals from a known list of task rows
  Given 12 task rows with known planned and actual minutes
  When I ask for the totals
  Then expected, actual, process gap minutes and percent match the hand-worked values
  And the share over counts only steps the existing gapTone rule calls "over" (D-8)

Scenario: plan gap on a card with several steps
  Given a published card committed at 90 minutes holding 3 done steps of 40, 30 and 35 minutes
  When I ask for the plan gap
  Then it is +15 minutes for the card
  And no step is compared against 90 minutes

Scenario: a card with an unfinished step
  Given a published card where 2 of 3 steps are done
  Then the card has no plan gap and is left out of the plan total

Scenario: not enough data
  Given a stage with 4 completed tasks
  When I ask for that stage's totals
  Then it returns insufficient_data and no percentages

Scenario: missing numbers
  Given a done step with no expected minutes
  When totals are computed
  Then it is left out of the process gap and counted under "no planned time"
  And nothing is divided by zero
```

Files: `webapp/protype-2/src/dashboard/dashboardModel.ts`, `dashboardModel.test.ts`.
Counter-measure: test timestamps use a realistic epoch base, never `0` (CLAUDE.md, the loose-null rule).

### US-DASH-1-03 — One read-only endpoint for the whole page

**As** a planner **I want** the page to load in one request **so that** it opens fast and every section agrees with the others.

```gherkin
Scenario: a planner opens the Dashboard
  Given jobs with completed, blocked and not-started tasks in the last 30 days
  When I call the dashboard endpoint with no filters
  Then I get the status counts, the planned-vs-actual totals, the per-stage rows,
       the two goal figures and the needs-attention lists in one response
  And each figure equals the TypeScript function's result for the same rows

Scenario: the Dashboard agrees with the per-job report
  Given one job in the range
  When I read it from the dashboard endpoint and from GET variance/work_item/{id}
  Then every step's actual, expected and process gap are identical

Scenario: another account's work
  Given a plan id that belongs to a different account
  When I filter by it
  Then I get "We couldn't find that filter option." and no numbers

Scenario: a bad date range
  Given a range of 400 days, or a start after the end
  When I call the endpoint
  Then I get the friendly message and nothing is computed
```

Notes for the builder:
- New function `variance/range_report` loads the range in **bulk** (one `activity_log` query with `work_task_id in $ids`, grouped in a loop), then calls `variance/compute_task_variance` per task. It does **not** call `variance/task_report` once per job.
- The part of `task_report` that works out a step's expected minutes and planned start moves into one shared function used by both reports (the house rule: a shared rule lives in one function).
- The plan gap is worked out **per card** from the published item's `scheduled_minutes` and `work_task_ids`, using the same rule as `cardVariance` in `planner/varianceDisplay.ts`. A card's minutes are never copied onto its steps.
- Part 12.7 describes a possible fault in how the per-job report handles multi-step cards. Reproduce it first with real data; **ask the founder before changing any number endpoint 568 returns.**
- Static path in the planner group: check `listAPIs` for a dynamic path that would shadow it first (CLAUDE.md, routing).
- Date filters are declared as `text`, not `date`.

Counter-measure: the "agrees with the per-job report" scenario is a permanent test. If story 00 shows the range is too large to compute on open, stop and bring the founder a choice (shorter limit, or a stored nightly total) before building.

### US-DASH-1-04 — Planner-tweak signal (VAR-1 story 04)

**As** the process owner **I want** to see stages the planner keeps re-timing **so that** I know where the map is probably wrong.

```gherkin
Scenario: a stage is re-timed again and again
  Given 6 published tasks at one stage, 5 of them scheduled longer than the map expects
  When the Dashboard loads
  Then that stage appears under "Needs attention" with the share re-timed and the average change

Scenario: too few jobs
  Given 3 published tasks at a stage
  Then the stage is not listed
```

Counter-measure: uses scheduled against expected from the published snapshot only. A task never published has no scheduled value and is never counted as "not tweaked".

### US-DASH-1-05 — The page: task metrics and planned vs actual

**As** a planner **I want** the counts and the planned-vs-actual comparison on one screen **so that** I see where the work stands without opening a job.

```gherkin
Scenario: the page with data
  Given work in the selected range
  When I open the Dashboard
  Then I see five status counts, completed today, and open jobs
  And the process comparison: expected, actual and the gap, with over in amber, under in blue and on track in green
  And the plan comparison beside it: committed, actual and the gap, for published cards
  And a per-stage table of the process gap, sorted worst first

Scenario: not enough data
  Given fewer than 5 completed tasks
  Then the planned-vs-actual tile says "Not enough data yet (needs at least 5 completed tasks)"
  And the status counts still show

Scenario: nothing at all
  Given an account with no jobs
  Then the page explains what will appear here and links to the Planner

Scenario: the read fails
  When the endpoint returns an error
  Then I see a plain message and "Try again"
  And a failure event is logged
```

Files: `webapp/protype-2/src/dashboard/DashboardPage.tsx`. Reuses `formatMinutes`, `formatGap`, `gapTone` from `planner/varianceDisplay.ts`.
Counter-measure: colour is never the only signal; each gap also carries the words "over", "under" or "on track".

### US-DASH-1-06 — Goals and needs attention

**As** the founder **I want** our two goals and today's problems on the same page **so that** I know if we are improving and what to chase.

```gherkin
Scenario: data-quality goal
  Given 40 completed tasks, 37 with both a start and an end
  Then the tile shows 92.5%, the 95% target, and "below target"

Scenario: plan accuracy across versions
  Given a map with versions 3, 4 and 5, each with at least 5 completed tasks
  Then I see the typical gap for each version in order and whether the newest is better

Scenario: needs attention
  Given 2 tasks blocked now and 1 task flagged as unusually long
  Then both lists show them, grouped by reason, each opening its job in Plan vs Action
```

Counter-measure: a version with fewer than 5 completed tasks is shown as "not enough data", never as a point on the trend.

### US-DASH-1-07 — Menu item and route

**As** anyone with the planning module **I want** "Dashboard" in the left menu **so that** I reach it in one click.

```gherkin
Scenario: the menu
  Given I have the planning module
  Then "Dashboard" is the first item in the left menu and opens the page

Scenario: no access
  Given I do not have the planning module
  Then the item is hidden, the address turns me away, and the endpoint refuses
```

Counter-measure: label and address follow D-1. The existing `/dashboard` route and the Intelligent Layer highlight are untouched; a test opens both.

### US-DASH-1-08 — Tidy what this change makes untrue

**As** the founder **I want** the documents to match what was built **so that** the next session is not misled.

```gherkin
Scenario: documents after the build
  When the epic's gate passes
  Then VAR-1's deferred rows for stories 03, 04 and 05 point to DASH-1
  And PRD §11 "Stage aggregates, tweak signal, variance panel" is marked built, window adherence still deferred
```

Counter-measure: these are edits to documents outside this folder. **Ask the founder before making them.**

---

## 9. Governance (data integrity, validation, observability)

Follows GOV-1 standards, VAL-1 rules and OBS-1 events.

**Data integrity:** read-only. No new table, no new column, nothing deleted. Row counts on tables 122, 123, 126 and 127 are identical before and after a read.

**Validation and friendly messages**

| Situation | Friendly message | Code |
|---|---|---|
| Range longer than 366 days | "Choose a range of up to one year." | `E-DASH-001` |
| Start after end | "The start date must be before the end date." | `E-DASH-002` |
| A plan that does not exist or belongs to another account | "We couldn't find that filter option." | `E-DASH-003` |
| A date not written as year-month-day | "That date doesn't look right. Pick it again." | `E-DASH-004` |
| The load failed | "We couldn't load the dashboard. Try again." | `E-DASH-005` |
| Not enough data | "Not enough data yet (needs at least 5 completed tasks)." Not an error | — |

Story 00 found none of these in any catalog. Story 03 added them to `webapp/protype-2/src/ops/errorCatalog.json` (the authoritative one). They were first written here as `E-VAR-001` to `003`; see story 03's results for why they were renamed.

**Events logged** (`feature = DASH-1`): `compute_dashboard` (`success` with duration, job count and task count; `failure`), `rejected_filter` (code only), and the page's own `dashboard_load` failure from the browser. Data-quality warnings are logged once per load as counts by code, never one event per task.

**Health page:** a `compute_dashboard` that fails, or takes longer than the limit set after story 00, shows as an issue with the owner "product manager".

## 10. Test plan

| ID | Level | Case | Expected |
|---|---|---|---|
| UT-DASH-1-01 | Unit | Totals over 12 fixed rows | Match hand-worked values |
| UT-DASH-1-02 | Unit | "Over" band: gap of exactly 10%, of 10.1%, and of 1.9 minutes on a short step | On track; over; on track (same answers as `gapTone`) |
| UT-DASH-1-10 | Unit | Plan gap: 90-minute card with 3 done steps (40, 30, 35) | +15 for the card; no step compared against 90 |
| UT-DASH-1-11 | Unit | Plan gap: card with one unfinished step | No plan gap; left out of the total |
| UT-DASH-1-03 | Unit | 4 samples and 5 samples | `insufficient_data`; values |
| UT-DASH-1-04 | Unit | Task with no planned minutes | Left out of the gap; counted separately |
| UT-DASH-1-05 | Unit | Done without Start | "Not captured"; never zero minutes |
| UT-DASH-1-06 | Unit | Data-quality percent: 37 of 40 | 92.5%, below target |
| UT-DASH-1-07 | Unit | Version trend with one thin version | Thin version shown as not enough data |
| UT-DASH-1-08 | Unit | Tweak signal: 5 of 6 re-timed; 3 tasks only | Listed; not listed |
| UT-DASH-1-09 | Unit | Same input twice, frozen | Same output, no mutation |
| FT-DASH-1-01 | Functional | Endpoint against seeded jobs | Equals the TypeScript result |
| FT-DASH-1-02 | Functional | Same job via dashboard and via endpoint 568 | Actual, expected and process gap identical per step |
| FT-DASH-1-09 | Functional | A published multi-step card on real data | Plan gap equals the hand-worked value |
| FT-DASH-1-03 | Functional | Filters: plan, work type, range | Only matching rows |
| FT-DASH-1-04 | Functional | Another account's plan id | Refused, friendly message |
| FT-DASH-1-05 | Functional | Bad range (400 days; start after end) | Friendly message; nothing computed |
| FT-DASH-1-06 | Functional | Row counts before and after a read | Unchanged |
| FT-DASH-1-07 | Functional | Largest real range found in story 00 | Completes; `success` event has duration |
| FT-DASH-1-08 | Functional | Endpoint 568 before and after the shared-function move | Same response |
| E2E-DASH-1-01 | UI | Menu item, page with data | All sections render |
| E2E-DASH-1-02 | UI | Not enough data; empty account | Both states render, no blank tiles |
| E2E-DASH-1-03 | UI | Click a stage row and an attention row | Opens that job in Plan vs Action |
| E2E-DASH-1-04 | UI | No planning module | Item hidden; address turns away |
| E2E-DASH-1-05 | UI | Old `/dashboard` | Journey-map list still opens |

Functional tests are driven through `runWorkspaceFunction` and real HTTP; a `workflow_test` file cannot be run from a session (CLAUDE.md).

**Completion gate:** all of the above pass, and the existing suites stay green (`npm test` in `webapp/protype-2`, `workflow_tests/1–12`, existing Playwright specs).

## 11. Build order and safety

00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08.

- Ask before every Xano push (CLAUDE.md). Story 03 changes `variance/task_report`, which is live: fetch live first, push the shared function, then prove endpoint 568 is unchanged (FT-DASH-1-08) before anything else.
- Rollback for story 03: re-push the saved live source of `variance/task_report`; the new endpoint and function are additive and can simply be left unused.
- The frontend is hosted on Xano: the menu item reaches people only after a rebuild and push. Ask first.

## 12. Definitions

Written by story 01 on 2026-11-26, from the rules already in the code
(`webapp/protype-2/src/variance.ts`, `planner/varianceDisplay.ts`, `functions/live/build_publication.xs`).
No code was written. Two definitions disagreed with what the epic said before; the founder accepted
both corrections on 2026-11-26 (part 12.6) and the stories and tests now match.

### 12.1 Words used on the page

| Word | Meaning | Where the number comes from |
|---|---|---|
| **Step** | One task of a job: one stage, done by one row of the map | `work_task` |
| **Card** | What the planner placed on a day. One card can hold **several steps** | a published item, with its `work_task_ids` |
| **Expected** | Minutes the map says a step should take | the job's pinned map version (or the item estimate, on a map with an Items row) |
| **Committed** | Minutes the planner gave a **card** when it was published to live, tweak included | the published snapshot, `scheduled_minutes` |
| **Actual** | Minutes from start to done, by the clock. Time spent blocked is **included** | activity log |
| **In range** | A step counts in the chosen dates by **when it was finished** | the "completed" event's time |

### 12.2 Task metrics

| Figure | Meaning | Counts | Left out |
|---|---|---|---|
| Not started / In progress / Blocked / Done / Skipped | Steps in each status **right now** | Steps of jobs created or finished in the range, in the chosen plan and work type | Steps of cancelled jobs; archived plans |
| Completed in range | Steps finished in the chosen dates | Status done, finish time in the range | Skipped steps |
| Completed today | Steps finished since midnight | Same rule, today's date | — |
| Open jobs | Jobs not finished and not cancelled | `work_item.status` open | — |

"Today" and the date range use one fixed clock for everyone (UTC), the same one the per-job report
uses for planned starts. A per-account time zone is not in this epic.

### 12.3 Planned vs actual

There are **two** comparisons, and they are never blended into one number. This is an existing house
rule (BLK-1, written in `varianceDisplay.ts`): a planner's tweak belongs to a **card**, and nobody
knows which step inside the card it was meant for.

| Figure | Question it answers | Formula | Counts | Left out |
|---|---|---|---|---|
| **Process gap** (per step, per stage, and the total) | "Is the map's estimate right?" | actual − expected. Percent = gap ÷ expected | Done steps that have both an actual and an expected | Skipped steps; steps done without a start; steps with no expected time |
| **Plan gap** (per card, and the total) | "Did we do what we committed to on the day?" | sum of the card's step actuals − committed | Published cards where **every** step is done with a recorded actual | Cards with any unfinished or unrecorded step; work never published to live |
| Over / under / on track | The word and colour next to a gap | On track when the gap is within **10%**, or under **2 minutes** either way. Otherwise over or under | — | A gap with no number shows "Not recorded" |
| Share over | How much of the work ran over | steps marked "over" ÷ steps with a gap | Same steps as the process gap | — |
| Per-stage row | The process gap for one stage of one work type | Sum of actual − sum of expected, over that stage's counted steps | At least 5 counted steps | Fewer than 5: "Not enough data yet" |
| No planned time | Finished steps the map gave no time for | Count only | Done steps with no expected time | — |

A half-finished job never looks "under plan": only finished, recorded steps are added on **both** sides.

### 12.4 Goals

| Figure | Meaning | Formula | Target |
|---|---|---|---|
| Start and end captured | How often the app recorded both a start and a finish | done steps with both times ÷ all done steps, in range | **95% or more** (PRD §12) |
| Plan accuracy by version | Whether plans get closer to reality as the map improves | For each map version: the **middle value** of the plan gap, sign ignored, over its counted cards | **Smaller than the version before** (PRD §12). A version needs 5 counted cards to appear |

### 12.5 Needs attention

| Figure | Meaning | Counts |
|---|---|---|
| Blocked now | Steps blocked at this moment, grouped by the reason on their latest "blocked" event | Status blocked. Not limited by the date range |
| Ran unusually long | Finished steps flagged by the existing outlier rule | Actual more than **twice** the planned time **and** more than **10 minutes** over it. Planned = committed if published, else expected. In range |
| Probably forgotten | Finished steps whose actual is longer than 24 hours | Warning `W-VAR-003`. In range |
| Stages the planner keeps re-timing | Where the map is probably wrong | Per stage: published cards whose committed minutes differ from the sum of their steps' expected minutes ÷ all published cards touching that stage. Needs 5 cards. Shows the share and the typical change |

### 12.6 Two corrections (accepted by the founder, 2026-11-26, and applied)

| # | What the epic said | What the code already does | My pick |
|---|---|---|---|
| C-1 | **D-3:** one "planned" number: committed when published, else expected | Two separate numbers on purpose (process and plan), because one card can hold several steps. Blending them is the thing BLK-1 forbids | **Replace D-3 with two comparisons** as in 12.3. Process gap leads the page and drives the per-stage table; plan gap sits beside it. Why: one blended number would be wrong for every multi-step card |
| C-2 | "Ran over" means more than **+5%** (taken from VAR-1) | Plan vs Action already calls a step "On track" within **10%** or 2 minutes | **Use the existing 10% / 2-minute band everywhere.** Why: otherwise the same step reads "On track" in one report and counts as "over" in the other |

Applied: D-3 replaced, D-8 added, part 5 and stories 01, 02, 03 and 05 reworded, UT-DASH-1-02 and FT-DASH-1-02 changed, UT-DASH-1-10, UT-DASH-1-11 and FT-DASH-1-09 added.

### 12.7 Found while reading (outside this epic; nothing was changed)

- **The per-job report gives every step of a multi-step card the whole card's committed minutes.**
  `variance/task_report` matches a step to its card and copies the card's `scheduled_minutes` onto
  the step, so three steps on a 90-minute card are each compared against 90. Their "scheduled gap"
  and their outlier check are then wrong. Seen in the source, **not yet reproduced with real data**.
- **`cardVariance` (the correct two-number rule) exists and is tested, but no screen calls it.**
- Both belong to VAR-1 / BLK-1. Story 03 would fix the first for both reports through the shared
  function. Ask the founder before changing the per-job report's numbers.

**Reproduced on live data, 2026-11-26 (read-only: `variance/task_report` run on two jobs; nothing written).**

| Job | Card | Committed for the whole card | What each step was compared against | Steps' own expected |
|---|---|---|---|---|
| 251 | 210 (3 steps) | 85 min | **85 min each** | 45, 30, 10 (sum 85) |
| 135 | 114 (6 steps) | 165 min | **165 min each** | 10, 20, 60, 30, 30, 15 (sum 165) |

What is wrong because of it, for any step on a card that holds more than one step:

| Field the per-job report returns | Effect | Shown on a screen today? |
|---|---|---|
| `scheduled_minutes`, `scheduled_gap_minutes`, `scheduled_gap_pct` | Wrong. Job 135's first step: 13.8 actual against 165, "−91.6%"; against its own 10 minutes it ran **38.5% over** | No. Plan vs Action shows the expected gap, which is correct |
| `is_outlier` ("ran unusually long") | **Under-flags.** The check uses the card's minutes, so job 135's first step would need over 330 minutes to be flagged; against its own 10 it needs over 20 | **Yes**: the badge on Plan vs Action, and the AI tools `get_job_variance` and `get_map_learnings` |
| `start_lateness_minutes` | Every step is measured from the **card's** start, so later steps on a card look late | No |
| `expected_*`, `actual_minutes`, warnings | Correct | Yes |

How common: 43 of the 99 scheduled cards hold more than one step. Five of them are published and fully done (cards 207, 208, 210, 211, 114); two more are published and partly done (111, 112).

Also seen: most recorded actuals are a few seconds long (test taps), so real pages will show "under" almost everywhere until real work is recorded.

### 12.8 Help text

Story 05 puts the "Meaning" wording of 12.2–12.5 in one file
(`webapp/protype-2/src/dashboard/dashboardDefinitions.ts`) that both the page's "How is this
counted?" panel and a unit test read, so the screen cannot drift from this table.

## 13. Test results

### Story 00 — what is really live (done 2026-11-26, read-only)

Nothing was created, changed or pushed, in Xano or locally. **Every comparison was by reading the
live source next to the local file, not an exact byte diff** (the tool hands back text, not a file).
Workspace 1, branch v1.

**Live against local**

| Piece | Live id | Result |
|---|---|---|
| `variance/task_report` | fn 147 | Same logic. Xano re-saved two conditions without `== true` (`has_items_row`, `$var_incomplete`) and split two object literals over lines |
| `variance/compute_task_variance` | fn 144 | Same logic. The outlier factor reads `2` live and `2.0` locally; same number, not proven by a run |
| `live/latest_publications` | fn 273 | Match |
| `estimate/estimate_job` | fn 237 | Same code. Live description is a one-line summary; local has a 14-line comment |
| `GET variance/work_item/{id}` | api 568, planner group 24 | Same logic. Live shows `\|set:$w:$existing + 1`; local has `($existing + 1)`. It only feeds the warning tally in a log event |
| `work_item`, `work_task`, `plan_change_log`, `activity_log` | tables 122, 123, 126, 127 | Match (columns, types, enums, defaults) |
| `work_item_exception` | table 140 | One default differs: `parent_blocked?=false` locally, no default live. Reads as false either way |
| `ops/error_catalog` | fn 69 | Live matches the **last commit**, not the working file. The working file has one unpushed entry, `E-BRIEF-001` (BRIEF-1 work in progress) |

**Error codes:** live has **no** `E-VAR`, `W-VAR`, `E-RPT` or `E-DASH` code. Neither does either local catalog. So `E-VAR-001…003` must be added in story 03, and the four `W-VAR` warnings that fn 144 already returns have never been in the catalog (a gap left by VAR-1, not caused here).

**Routes:** the planner group has 83 endpoints. The only one under `variance/`, `dashboard`, `overview` or `report` is 568. A new static path such as `dashboard/summary` has no dynamic sibling to shadow it. Draft-only endpoints were not listed.

**How much data there is (every account, all time)**

| What | Count |
|---|---|
| Jobs (`work_item`) | 143 |
| Tasks (`work_task`) | 484 |
| Tasks done | 46 |
| Tasks in progress / blocked | 2 / 0 |
| Activity-log events | 119 (50 are "completed") |

Per-account 30- and 90-day figures were not counted separately; the totals above are the ceiling for any account and any range.

**What this means for the build**

1. **Speed is not a risk today.** Computing on open is safe at this size. Story 03 still loads in bulk, because the per-task query shape gets slower with every job added.
2. **Most tiles will say "Not enough data yet" at first.** With 46 finished tasks across all accounts, few stages reach 5 samples and no map has a version trend. The page must look right in that state (E2E-DASH-1-02 matters more than expected).
3. **Any push of `ops/error_catalog` must start from live plus the unpushed `E-BRIEF-001` question**, or it will either drop BRIEF-1's entry or publish it early. Ask the founder at that point.
4. Story 03's "568 unchanged" test (FT-DASH-1-08) should compare responses, since live and local already differ in formatting.

### Story 01 — one definition of each number (written 2026-11-26)

Definitions are in part 12. A document only; nothing to run. **Done.** The founder accepted
corrections C-1 and C-2 (part 12.6) and they are applied to the decisions, stories and tests.
Still open, and carried into story 03: one possible fault in the existing per-job report
(part 12.7), seen in the source but not reproduced.

### Story 02 — the totals maths, TypeScript (done 2026-11-26)

Tests were written first, then the code. Local only: nothing pushed to Xano, no screen uses it yet.

| File | What |
|---|---|
| `webapp/protype-2/src/dashboard/dashboardModel.ts` | Pure functions: status counts, process totals, per-stage rows, plan gap per card and total, capture rate, version trend, tweak signal |
| `webapp/protype-2/src/dashboard/dashboardModel.test.ts` | 24 tests |
| `webapp/protype-2/package.json` | The new test file added to the `test` list |

| Test | Result |
|---|---|
| UT-DASH-1-01 to UT-DASH-1-11 (24 test cases in all) | ✅ 24 of 24 pass |
| Whole unit suite, `npm test` in `webapp/protype-2` | ✅ 1,215 of 1,215 pass |
| Type check, `tsc --noEmit` | ✅ clean |
| `workflow_tests/1–12` | Not run: they cannot be run from a session (CLAUDE.md), and nothing in Xano changed |
| Playwright specs | Not run: no screen or route changed in this story |

**Differs from the epic, and why**

- "Over / under / on track" is not re-implemented: `stepTone` calls the existing `gapTone`, so the Dashboard and Plan vs Action cannot disagree (D-8).
- "Meets the 95% target" is judged on the exact ratio, not the rounded percent, so 94.96% does not pass as "95.0".
- A card whose steps span two versions or two work types is left out of the version trend. The epic did not say; guessing a version would be worse.
- The tweak signal lists a stage only when at least one card was re-timed. A stage nobody re-timed is not a problem to chase.
- "Completed today" and the date range are **not** in this file. They need the clock, so the endpoint (story 03) applies them and this file adds up what it is given. No timestamps appear in these tests.
- `package.json` already had unpushed edits from other work; one test path was appended and nothing else touched.

### Story 03 — one read-only endpoint (🟡 built and live 2026-11-26; open points listed below)

The founder chose "Yes, fix both" on 2026-11-26: the per-job report's multi-step fault (part 12.7)
is fixed through the same shared rule the Dashboard uses.

| File | What | State |
|---|---|---|
| `functions/variance/steps_for_jobs.xs` | **New.** The one rule for a step's numbers, for one job or many. Loads in bulk; returns steps and published cards | Local only |
| `functions/variance/task_report.xs` | **Rewritten** to ask the shared rule for one job. Adds a `cards` list. Live function 147 is unchanged | Local only |
| `apis/planner/dash_dashboard_summary_GET.xs` | **New.** `GET dashboard/summary`: tenancy, filters, date range, events | Local only |
| `webapp/protype-2/src/ops/errorCatalog.json` | Five new codes, `E-DASH-001` to `E-DASH-005` | Local only |

**Nothing above has run in Xano.** XanoScript that parses can still be wrong (CLAUDE.md), so every
functional test below is still owed.

| Test | Result |
|---|---|
| Unit suite, `npm test` | ⚠️ 1,214 of 1,215. The one failure, `GUARD-REG-01`, names `E-PLAN-017`, `E-MAPKIND-001` and `E-MAPKIND-002` in files another session was editing at the same time (`apis/planner/550`, `552`, `functions/map/set_kind.xs`, `functions/planner_ops/accept_maps.xs`). None is a DASH-1 file; the five `E-DASH` codes pass the same guard. The suite was 1,215 of 1,215 before those files changed |
| Type check, `tsc --noEmit` | ✅ clean |
| FT-DASH-1-01 to FT-DASH-1-09 | Not run: need the push |

**Push step 1 — done 2026-11-26 (founder: "Push step 1")**

`variance/steps_for_jobs` is live as **function 559**. Nothing else in Xano changed: function 147
(the per-job report) and endpoint 568 are still the old code, and no endpoint calls 559 yet.

| Check, run live through `runWorkspaceFunction` | Result |
|---|---|
| Job 143 (each step alone on its card), new rule against the old report | ✅ Identical on every field the old report returns: expected, scheduled, actual, both gaps, start lateness, the outlier flag, the `W-VAR-003` warning, and both counts |
| Jobs 251 and 135 (multi-step cards), new rule against the old report | ✅ Expected, actual and expected gap identical. Scheduled, scheduled gap and start lateness are now empty for those steps, as intended |
| Cards returned | ✅ Card 210: 85 minutes, steps 1099, 1100, 1102. Card 114: 165 minutes, six steps. Cards 127 and 128: 30 minutes, one step each |
| Date-range mode, range covering only job 251's finish | ✅ after one fix (below). Job 251's three finished steps come back with actuals and "in range"; job 143's steps are marked out of range with nothing loaded |
| An id that is not a job (999999) | ✅ Ignored, no error |
| Time taken | 1.3 to 2.6 seconds for one to four jobs |

**One fault found by the live test and fixed.** In date-range mode the first version loaded no
events for finished steps. Cause, proven with a scratch function: inside a loop,
`value = (A) || (B)` gave the right answer on the first pass and a wrong one on later passes;
wrapping the whole expression, `value = ((A) || (B))`, is correct every time. Two expressions in
function 559 and two in the endpoint file were wrapped. The scratch function (560) was deleted.
This engine rule is not in CLAUDE.md yet; adding it needs the founder's OK.

**Not yet proven:** a job on a map with an Items row (the estimate branch), a blocked step's
reason, a skipped step, a job whose estimate fails, and speed across a whole account.

**Push step 2 — done 2026-11-26 (founder: "Push step 2")**

Live function 147 (`variance/task_report`) now reads through function 559. This is the first change
to something people use: Plan vs Action (endpoint 568) and the AI tools `get_job_variance` and
`get_map_learnings` all read this function. The first push attempt timed out and did **not** apply
(checked: the live date was unchanged); the retry applied.

| Check, run live on function 147 after the switch | Result |
|---|---|
| FT-DASH-1-08, job 143 (steps alone on their cards), against the output saved before the switch | ✅ Identical on every old field, including the outlier flag and the `W-VAR-003` warning |
| Job 248 (eight steps on one 710-minute card), against the output saved before the switch | ✅ Expected, actual and expected gap identical for all eight steps. Scheduled, scheduled gap and start lateness are now empty. The new `cards` list shows card 207 at 710 minutes |
| Shape | Every old field is still there. New fields were added to each step, plus `cards` |
| Time taken | 6.0 and 6.7 seconds for these two runs; the old code took 6.8 seconds for job 248 just before. No slower, no faster |

**Not checked:** endpoint 568 over real HTTP with a login token (only the function behind it was
run), and the Plan vs Action screen in a browser. No job in these checks changed its outlier flag,
so the corrected "ran unusually long" rule has been proven in the unit tests and by the inputs it
now receives, not by a live job flipping.

**Rollback if needed:** re-push `functions/variance/task_report.xs` from the last commit (`git show HEAD:functions/variance/task_report.xs`).

**Push step 3 — done 2026-11-26 (founder: "Push step 3")**

`GET dashboard/summary` is live as **endpoint 710** in the planner group. No screen calls it yet.
The local file is `apis/planner/710_dashboard_summary_GET.xs`. The test script is kept at
`product/stories/Epic-32/tests/dash_probe.py`; it prints no token.

Tested over real HTTP as test member `usr2-q` (user 22, account 13), signed in by the one-time
magic-link route (three one-time tokens were made for that test user; no email is sent).

| Test | Result |
|---|---|
| No login | ✅ 401 |
| FT-DASH-1-01 default range (last 30 days) | ✅ 200. 109 jobs counted; 6 finished steps in range, all with actuals and expected times; 2 cards; 1 outlier |
| FT-DASH-1-02 the same job through the Dashboard and through endpoint 568 | ✅ Jobs 143, 144 and 145: every step identical on expected, actual, expected gap, scheduled, outlier flag, warnings and status |
| FT-DASH-1-03 filters | ✅ One plan: only that plan's jobs. One work type: only its steps. An unknown work type: empty, no error |
| FT-DASH-1-04 another account's plan (211), and a plan that does not exist | ✅ Both refused: "We couldn't find that filter option. (E-DASH-003)" |
| FT-DASH-1-05 bad ranges | ✅ Start after end: `E-DASH-002`. 400 days: `E-DASH-001`. A date typed as 11/26/2026: `E-DASH-004` |
| FT-DASH-1-07 the largest range allowed (365 days) on the largest account tested | ✅ 3.8 seconds, after the change below |
| Events | ✅ Read back from `event_log`: `compute_dashboard` success rows carry the time taken, the job, step and card counts and warnings by code; every refusal wrote a `rejected_filter` row with its code |
| Unit suite, `npm test` | ✅ 1,236 of 1,236 (the other session's codes are now in the catalog) |

**One speed fault found by the live test and fixed.** The first version took 9 to 12 seconds on
account 13 (109 jobs, 218 steps). Measured: about 2.5 seconds is fixed cost (the existing plan-list
endpoint takes the same), and each step row cost roughly 20 to 40 ms to resolve, even untouched
ones. Now steps nobody has touched are only **counted**, in the database (`status_now`), and the
per-step rule runs just for jobs with at least one touched step. Same request: **3.5 seconds**.
The endpoint was updated once; the scratch function used earlier is deleted.

**What that changes for the page (story 05):** `status_now` gives the five status counts for every
step; `steps` and `cards` cover only jobs where work has started.

**Not proven, said plainly**

- A job on a map with an Items row; a blocked step and its reason; a skipped step; a job whose estimate fails. No such data was in the jobs tested.
- The failure path (`E-DASH-005` and its failure event): nothing made the computation fail.
- The founder's own account (account 2) was not read through the endpoint; only test account 13.
- FT-DASH-1-06 (row counts before and after) was not compared table by table. The endpoint has no write statement except its own `event_log` rows.
- FT-DASH-1-09 (a multi-step card through the endpoint): account 13 has no finished multi-step card. The same rule was proven on such cards through function 559 (jobs 135, 248, 251).
- The Plan vs Action screen was not opened in a browser after step 2.
- `workflow_tests/1–12` and the Playwright specs were not run: workflow tests cannot be run from a session, and no screen changed.

**Story 03 is built and live. It is not closed** until the founder accepts the "not proven" list or asks for more.

**Push plan (as it was written before the pushes)**

1. Create `variance/steps_for_jobs`. Run it for jobs 251 and 135 and compare with the old report's saved output: expected, actual and expected gap must be identical; scheduled must now be empty on those multi-step cards.
2. Save the old report's output for one job whose steps sit alone on their cards, then update function 147 (`variance/task_report`) and prove that job's output is unchanged (FT-DASH-1-08).
3. Create `GET dashboard/summary`. Test with a real login token (magic-link route, CLAUDE.md), including another account's plan id and the bad date ranges.
4. Rollback: re-push the last committed `functions/variance/task_report.xs`. The new function and endpoint are additive and can be left unused.

**Differs from the epic, and why**

- **The endpoint returns rows; the adding-up happens in the tested TypeScript.** The epic had the server return finished totals with a matching copy of the maths. A second copy in XanoScript is a twin that can drift, in an engine where sorting, medians and array indexing are unreliable. Now there is one copy. The server does what only it can: tenancy, filters, the range and each step's own numbers.
- **Codes are `E-DASH-001` to `E-DASH-005`,** not `E-VAR-001` to `003`: the catalog pairs a code's prefix with its feature. `E-DASH-004` (a date that is not year-month-day) and `E-DASH-005` (the load failed) are new.
- **The backend copy of the catalog (`functions/ops/error_catalog.xs`) is not touched.** It holds an unpushed `E-BRIEF-001` from other work, and most features' codes already live only in the JSON catalog.
- **A work-type filter is not looked up on its own.** It only narrows this account's jobs, so a foreign or unknown id matches nothing instead of raising `E-DASH-003`. A foreign **plan** id is refused.
- **A step's expected time is loaded only for jobs with a step finished in the range.** Each estimate costs about a third of a second per job; loading it for every job would make the page slow. Other steps come back marked "expected not loaded". Effect: the tweak signal (story 04) covers cards of jobs with finished work in the range. Story 04 decides whether that is enough.
- **A step on a multi-step card has no scheduled minutes and no start lateness of its own.** Those belong to the card.
- **Jobs outside a plan, and jobs in an archived plan, are left out.**
- **The per-job report no longer fails outright when one job's estimate cannot be worked out;** that job's steps come back with no expected time.
- Endpoint 568's own file is unchanged. It passes the report's steps through, so it gains the new step fields without an edit.

### Stories 04 to 07 — tweak signal, the page, goals and attention, menu and route (🟡 built locally 2026-11-26, **not deployed**)

The founder chose "Build the page". Tests were written first. **Local only:** the live app on Xano
hosting does not have this page until the frontend is rebuilt and pushed, which needs the founder's OK.

| File | What |
|---|---|
| `webapp/protype-2/src/dashboard/dashboardView.ts` + `.test.ts` | Decides which rows each figure may see, and puts names next to keys. 12 tests |
| `webapp/protype-2/src/dashboard/dashboardDefinitions.ts` | The "How is this counted?" wording, one place (epic part 12.8) |
| `webapp/protype-2/src/dashboard/dashboardApi.ts` | The one call to `GET dashboard/summary` |
| `webapp/protype-2/src/dashboard/DashboardPage.tsx` | The page |
| `webapp/protype-2/src/AppLayout.tsx` | "Dashboard", first in the left menu, `planning` module |
| `webapp/protype-2/src/main.tsx` | Route `/overview` |
| `webapp/protype-2/src/reports/PlanVsActionPage.tsx` | Opens a given job from a link (`?plan=…&job=…`) |
| `webapp/protype-2/package.json` | New test file added to the list |

**Story 04 (tweak signal)** needed no backend of its own: the maths was built and tested in story 02
(UT-DASH-1-08) and the endpoint already returns the cards it reads. It shows under "Needs attention".

| Test | Result |
|---|---|
| New unit tests (`dashboardView.test.ts`) | ✅ 12 of 12 |
| Whole unit suite, `npm test` | ✅ 1,254 of 1,254 |
| Type check, `tsc --noEmit` | ✅ clean |
| E2E-DASH-1-01 menu item and page with data | ✅ **By hand** in a local preview, signed in as test member `usr2-q` (account 13): "Dashboard" is first in the menu and highlighted; all four sections render with real numbers. Screenshot: `screenshots/dashboard-test-account.jpg` |
| E2E-DASH-1-02 not enough data | ✅ By hand, partly: the Plan panel, both stage rows and the version trend showed "not enough data" with their counts. The "empty account" state was **not** seen (the test account has jobs); it is covered by a unit test only |
| E2E-DASH-1-03 a row opens its job | ✅ By hand: the "Ran unusually long" row opened `/reports/plan-vs-action?plan=44&job=143`, with plan 44 and job 143 selected and both steps listed |
| E2E-DASH-1-05 the old `/dashboard` | ✅ By hand: still the journey-map list ("Your Journey Maps") |
| Browser console | ✅ No errors on any of the three pages |
| E2E-DASH-1-04 a person without the planning module | ❌ **Not run.** The route uses the same `ModuleRoute` guard as Reports and the menu item the same `module` flag; neither was exercised with a restricted login |
| Playwright spec files for the above | ❌ **Not written.** The checks above were done by hand, once. Nothing re-runs them |
| Phone-width layout, and the error state with "Try again" | ❌ Not looked at |
| `workflow_tests/1–12`, existing Playwright specs | ❌ Not run |

**Seen on real data, and acted on:** with 6 finished steps the Process total read "+925%", all of
it one step left running for 30 hours. The page now says so beside the number ("includes 1 that ran
unusually long (listed below)") instead of leaving the total to mislead.

**Differs from the epic, and why**

- The five status tiles are counted by the server for every step; the comparisons use only jobs where work has started (story 03's speed fix).
- "Done" in the status tiles is every done step, not limited by the dates. "Finished, last N days" is the dated one. Both are defined in the help panel.
- The Dates control is three presets (7, 30, 90 days). There is no custom date picker yet; the endpoint already accepts any range up to a year.
- A stage row opens **one** job at that stage (the lowest-numbered with a finished step), since Plan vs Action shows one job at a time.
- First load took about 10 seconds in the preview (the endpoint's fixed cost plus the app's own start-up); later loads a few seconds.

### Frontend zip (built 2026-11-27, **not pushed**)

`webapp/protype-2/emgram-2026-11-27-dashboard.zip` (615 KB; `index.html` plus one script and one
stylesheet, the same shape as earlier zips). Built with `vite build --mode repeatui`, because the
last three zips (`repeat`, `repeat2`, `req1`) were all built with the "Repeat this plan" screen
switched on; checked by reading each zip. Before the build: type check clean, unit suite 1,263 of
1,263. Checked inside the zip: the Dashboard page, the `/overview` route, the call to
`dashboard/summary`, the repeat screen switched on, the live planner address, no localhost address.

It is a build of the **whole working folder**, so it also carries everything committed since the
`req1` zip, from other sessions: BRIEF-1 story 03, AIREQ-1, TOOLMAP-1's Health panel and MAPKIND-1's
Action / Knowledge choice. One of those is ahead of its backend: the app reads a map's kind with
`GET journey_map/{id}/kind`, and only the `PATCH` is live (endpoint 709). The app falls back to
"Action, not locked" when the read fails, so nothing breaks, but a knowledge map would show as
Action until that endpoint is pushed. Pushing the zip to Xano hosting is the founder's call.

### Story 08 — tidy other documents

*Not done. It edits VAR-1 and the PRD, which needs the founder's OK.*
