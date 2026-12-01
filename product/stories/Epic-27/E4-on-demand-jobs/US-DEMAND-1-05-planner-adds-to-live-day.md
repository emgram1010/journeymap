# US-DEMAND-1-05 — A planner adds a job to someone's live day

**Epic:** DEMAND-1 · **Size:** M · **Model:** **Opus 5.5** (it writes to a live day), then an Opus review
**Status:** 📋 Not built · **Written:** 2026-11-30 (founder asked for it, same day)
**Depends on:** D-11 (built 2026-11-21): `planner_ops/add_job_to_live_day`, the one door onto a live day.

## Description

Publishing a day is like handing a person their printed run sheet. Once they start, the
sheet cannot be reprinted (republish is refused, E-LIVE-007). That is correct, but today the
only way to add work to a live day is through the order inbox (Catalog → Incoming orders),
and only when an admin has set "Same-day orders go to". A job a planner creates by hand has
no way onto a live day at all.

This story gives the planner that way: pick a job from the backlog, pick a person, and the
job is **stapled to the bottom** of that person's live day. Nothing already on the day moves.

**Example.** 8am: Monday is published; Jav's day has turnarounds A, B, C and he has started A.
10am: order D comes in. The planner picks "Jav" and D appears under C on his screen, marked
"added after live". 1pm: order E comes in; the planner picks another person and E goes to the
bottom of that person's day. Jav's day does not change.

## Found on the live test plan (146 "Blooming — item turnaround test", 2026-11-30)

- Jav has a live day for every date 27 Nov – 3 Dec, and work has begun on each, so every one
  of them refuses republish. There is no day left that a new job can reach by planning.
- Five jobs wait in the backlog with no day: 682, 683, 691, 692, 699.
- The add-only door itself works: day 289 is at version 2 with one job added after live.
- So the gap is the missing button and caller, not the add-only rule.

## User story

**As** a planner, **I want** to add a backlog job to the end of any person's live day,
myself included, **so that** work that comes in after publishing reaches the person at once
without re-planning anyone's day.

## Acceptance criteria

```gherkin
Scenario: add a job to a started live day
  Given plan P has job J in the backlog, with steps, not cancelled
  And person X has a live day on date D, and work on it has begun
  When the planner chooses "Add to live day" on J and picks X
  Then J's steps go after the last step on X's day, in J's own order
  And the day becomes version N+1
  And every step that was already on the day is unchanged: same order, times, statuses
  And J shows in X's Execution at once, marked "Added after live"
  And the plan change log records each new step as "added"

Scenario: the planner picks themself
  Given the planner is a member of plan P with a live day on D
  Then it works exactly as for anyone else

Scenario: the person picker only offers days that can take it
  When the planner opens "Add to live day"
  Then it lists each person with a live day on D (today by default), with how many minutes are planned
  And a person with no live day on D is shown greyed out with "No live day on D"

Scenario: the person has no live day on that date
  Then it is refused: "X has no live day on D. Plan the job on a day and press Publish to live."
  And no day is created and nothing is published

Scenario: the day is still a draft
  Then it is refused with the same message, because a draft day takes work the normal way

Scenario: the job is already on that day
  Then nothing is written and it says "Already on X's day"

Scenario: a second and third job on the same day
  When the planner adds K, then L, to X's day
  Then the day is version N+2, then N+3, each one longer, with nothing above changing

Scenario: two planners add to the same day at the same moment
  Then both jobs end up on the day, or the one that lost stays in the backlog with a plain message
  And no step is half-written and no version number is skipped or repeated

Scenario: the day is over its hours
  Then the job is still added (D-9: a warning, not a refusal)
  And the confirmation says "X's day is now over by N minutes"

Scenario: the person is switched off, not on this plan, or not allowed this work
  Then it is refused by the same shared check every other placement uses

Scenario: a past date, or more than 50 adds on one day
  Then it is refused (E-DEMAND-008, E-DEMAND-005) and the job stays in the backlog

Scenario: someone who may not plan
  Given a performer, a viewer, an AI login, or another account
  Then it is refused and nothing is written

Scenario: the planner's work is kept on refusal
  Given any refusal
  Then the job stays in the backlog exactly as it was, and the dialog stays open with the message
```

## How it is built (short)

- **One new caller, no new rule.** A thin endpoint (suggested `POST planner/live-day-add`,
  in the planner group) checks the caller may plan this plan, finds X's day for D, and calls
  `planner_ops/add_job_to_live_day` — the same door the order inbox uses. All add-only
  checks, the retry and the version stamp stay there.
- Update that function's leading comment: callers become `orders/place_live` **and** this
  endpoint; still nothing an AI can reach.
- **A small read for the picker** (suggested `GET planner/live-day-targets?plan_id&date`):
  each member, whether they have a live day on D, its id, planned minutes, capacity.
- **App (Planning):** "Add to live day" on a backlog job's menu → dialog with date (today by
  default) and the person list → confirm → toast "Added to the end of X's day".
  Show "Added after live" on the job in Planning and Execution (closes the open gap noted in
  the epic's Test Results).
- **Not in scope:** an AI copilot tool for this (still deliberately not built), creating or
  publishing a day from the dialog, moving a job that is already on a live day.

## Counter-measures

| Risk | Prevention |
|---|---|
| The new endpoint grows its own copy of the add-only rule | It only checks the caller and finds the day; everything else is `add_job_to_live_day`. A test proves a forged request cannot skip any of its refusals |
| A planned step moves or changes | The door's byte-for-byte prefix check (E-DEMAND-006); test compares the day before and after |
| Two planners at once double a version or half-write | The existing unique (day, version) index and full rollback; real parallel HTTP test |
| A person gets work they may not hold | `schedule_card` → `planner_ops/assert_agent_assignable`, the one shared check (F-8). Note F-16's open gaps are on other paths, not this one |
| The picker offers a day that has closed since it loaded | The server re-reads the day; refuses with a clear message and the dialog stays open |
| "Today" is wrong late in the evening | Default the date from the browser's local date; the server accepts yesterday-UTC onward, as the door already does |
| The add is invisible, so nobody knows the day changed | Marked "Added after live" in Planning and Execution; event logged; `plan_live_days` already counts it |
| Silent failure | Every outcome is an event; the app shows the server's sentence, never a generic error |
| An omitted optional input leaks the caller's value into the function | Pass every input of `add_job_to_live_day` explicitly (`origin: "planner"`, `correlation_id`) |

## Governance

- **Who:** a plan admin or planner on plan P. Not performers, viewers, AI logins, or other accounts.
- **Errors (reuse):** E-DEMAND-001 not live · E-DEMAND-005 daily limit · E-DEMAND-006 work would move ·
  E-DEMAND-007 lost the race 3 times · E-DEMAND-008 past day · E-SCHED-008 cancelled job.
  **New (suggested):** E-DEMAND-011 "X has no live day on D" (no day at all, or a draft).
  All in the error catalog with friendly text.
- **Events:** `live_day_add.succeeded` / `.refused` (with code) / `.failed`, feature DEMAND-1,
  with plan, day, job, who, `origin = "planner"`.
- **Tables:** none new, none changed. Uses `live_day_addition` (append-only) and `plan_change_log`.
- **Delete behaviour:** unchanged; an added job is treated like started work (D-11).

## Tests (write first)

| ID | Test |
|---|---|
| T-DEMAND-05-1 | Add to a started live day: version +1, old steps byte-identical, new steps at the end |
| T-DEMAND-05-2 | Planner adds to their own day |
| T-DEMAND-05-3 | Three adds in a row on one day: versions +1, +2, +3, each longer |
| T-DEMAND-05-4 | No day / draft day refused with E-DEMAND-011; row counts unchanged |
| T-DEMAND-05-5 | Same job twice: "Already on X's day", nothing written |
| T-DEMAND-05-6 | Two planners at once (real HTTP, parallel): no gaps, nothing half-written |
| T-DEMAND-05-7 | Over hours: added, warning returned |
| T-DEMAND-05-8 | Performer, viewer, AI login, other account: refused |
| T-DEMAND-05-9 | Member switched off / not on plan: refused by the shared check |
| T-DEMAND-05-10 | Picker read: lists each member with live/no-day and minutes |
| T-DEMAND-05-11 (UI) | Dialog → confirm → job leaves backlog, shows on X's day marked "Added after live"; refusal keeps the dialog open with the message |
| T-DEMAND-05-12 (UI) | Execution for X shows the added job after a refresh, at the end |
| Regression | `liveAppend.test.ts`, `ordersModel.test.ts`, full app suite, the order-inbox D-11 path still places a job |

Test on plan 146 with the backlog jobs above, or a fresh clone. Never on map 178.

## Test Results

_Not run yet._
