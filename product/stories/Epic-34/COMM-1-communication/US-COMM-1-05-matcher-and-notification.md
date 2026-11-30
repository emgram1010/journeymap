# US-COMM-1-05 — The matcher and the notification record

**Epic:** COMM-1 · **Size:** L · **Model:** **Opus 5.5**, then an Opus review · **Status:** ✅ Built, pushed to Xano workspace 1 and proven live on 2026-11-29 (founder's yes). Opus review pass: done 2026-11-29; fixes pushed and re-tested live the same day
**Depends on:** stories 03, 04. Re-run story 00 items 4, 5, 6 first.
**Risky:** it hangs off the status engine and must never double or slow it.

## Description

This is the centre of the epic. When a step event is recorded, one function asks: does the version
this job is pinned to have a rule for this event at this stage? If yes, who is that on this job?
Then it writes **one notification** per recipient. It sends nothing; pipes do that (stories 06, 07).

It also writes a **trace line every time it decides anything, including when it decides to do nothing.**
That line is what makes "why didn't I get a message?" answerable (story 09).

## User story

**As** a team member, **I want** to be told once when something on a job needs me, **so that** I act on it without watching a screen.
**As** support, **I want** a recorded reason for every decision, **so that** I can explain any missing message.

## Acceptance criteria

```gherkin
Scenario: an event matches a rule
  Given a job pinned to a version with the rule "blocked at this stage → plan admins → resolve (now)"
  When the step is marked blocked
  Then one open notification exists for each plan admin
  And each holds the job, the step, the rule key, the triggering event, the expected action and a deadline from the policy
  And a trace line says "matched" with the rule key

Scenario: the event is stored first, always
  When the matcher fails for any reason
  Then the step event is still recorded and the performer sees success
  And a failure event with a Reference is written and the event is queued to be matched again

Scenario: the same event many times
  When the same step event is matched 10 times at once
  Then exactly one notification exists per recipient, and the other attempts leave a trace line with reason R-08

Scenario: nothing matches
  Then no notification is made and one trace line gives the reason (R-01, R-02, R-03 or R-04)

Scenario: nobody is on the step (principle P-3)
  Given a rule for "step performer" and a step with no person
  Then the notification is opened for the fallback person, marked "no owner", with reason R-05

Scenario: the person who caused the event is not told about it
  Given the performer blocks their own step and the rule's audience is "step performer"
  Then no notification is made for them, with a trace line saying so

Scenario: FYI rules
  Then an FYI rule writes a trace line and a report row, and never opens a notification

Scenario: timer triggers
  Given a rule "not started by due" or "running long"
  When the worker finds a step past its planned start, or past twice its expected time
  Then one notification is opened, once per step per rule

Scenario: an exception
  Given a rule on "exception raised" with a reason filter
  When an exception with that reason is raised from that stage
  Then it matches; with a different reason it does not

Scenario: jobs not on a live day
  Then nothing is matched for a job that was never published to live

Scenario: communication is off
  Then the matcher returns at once and writes nothing but one R-01 trace line per event
```

## Design

- `comm/match_event(event)` is the only matcher. Inputs are ids only; it reads the pinned version through `comm/rules_for_version`.
- `comm/resolve_audience(audience, job step)` is the only place a role becomes people. It returns lasting person identities (story 00 item 6).
- It is called **after** `log/record_task_event` has committed, outside its transaction. A small queue table row is written inside the event's transaction (`comm_match_queue`, one row per event), so a crash between the two loses nothing; the worker (story 08) drains it.
- **Unique index on `notification` (job step, rule_key, trigger event id, recipient)** is the only guard against doubles.
- Timer triggers use a synthetic trigger id (`due:<step>` / `long:<step>`), so the same unique index stops repeats.
- Tables `notification`, `notification_trace`, `comm_match_queue`. All new.

## Counter-measures

| Risk | Prevention |
|---|---|
| Two overlapping requests both make a notification (a transaction does not stop this) | The unique index decides. The loser's insert fails, is caught with `try_catch`, and writes an R-08 trace line. Parallel test with real HTTP |
| The matcher slows or breaks marking a step done | It runs after commit; the only work inside the event's transaction is one queue insert. Measure endpoint 563 before and after |
| `function.run` inside a transaction rolls back with it, taking the queue row | That is wanted for the queue insert (event and queue row succeed or fail together). The matcher itself is outside |
| A queue insert that fails rolls back the step event | The queue write is one plain `db.add` with no unique index that could collide; a test forces a matcher failure and checks the event survives. If this cannot be made safe live, fall back to draining `activity_log` by id watermark instead of a queue |
| A `conditional` in a `foreach` reading a var updated in the same pass silently drops writes | Branch only on the loop item. Rules are filtered by the query or pre-grouped into a map keyed by `"t:" ~ trigger` (never an empty key) |
| `\|get` with a variable key ignores its default | Pre-seed every key, or check null explicitly |
| A `where` clause calling a filter | Compute every value into a `var` first |
| An omitted optional input inherits the caller's `$input` of the same name | Every `function.run` passes every input explicitly |
| Step events written by a path that skips the engine (Epic-27 noted one) | Story 00 item 4 lists every writer to `activity_log`; each either calls the queue insert or is listed as a known gap in Test Results |
| The actor is told about their own action | `resolve_audience` drops the event's performer; tested |
| A performer learns about someone else's step | `resolve_audience` only returns people already able to see that job; a tenancy test uses two accounts and two plans |
| Timer rules fire every worker run | Synthetic trigger id + unique index; test runs the worker five times |
| An event is undone (reopened) after a notification opened | Story 08 cancels it; this story only opens |
| Loose `== null` treats 0 as missing | Ids are checked `!= 0`; timestamps use a realistic epoch in every test, never 0 |

## Governance

- **Errors:** `E-COMM-010` (off), `E-COMM-011` (no fallback person; raises a Health issue), `E-COMM-040` matcher failed.
- **Events:** `comm.match.made`, `comm.match.none`, `comm.notification.opened`, `comm.match.failed`.
- **Trace:** one `notification_trace` row per decision: event id, job step, rule key (if any), person (if any), reason code, time. Append-only.
- **Delete behaviour:** `notification` and `notification_trace` are never edited or deleted by a user. A task removes rows older than 90 days and logs its count. Queue rows are removed when matched.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-05-1 | Match makes one notification per recipient with the right deadline |
| T-COMM-05-2 | Matcher forced to fail: step event still recorded; retried later |
| T-COMM-05-3 | Same event 10 times at once (real HTTP): one notification each |
| T-COMM-05-4 | Each "nothing sent" reason R-01 to R-05 produces its trace line |
| T-COMM-05-5 | Job pinned to an older version does not get a newer rule (R-03) |
| T-COMM-05-6 | The performer is not told about their own event |
| T-COMM-05-7 | FYI: no notification, one report row |
| T-COMM-05-8 | Timer rules fire once across five worker runs |
| T-COMM-05-9 | Exception reason filter matches and does not match |
| T-COMM-05-10 | Two accounts, two plans: no cross-over |
| T-COMM-05-11 | Endpoint 563 response time within 10% of before |
| T-COMM-05-12 | LOG-1 suite green; all 35 (status, event) pairs unchanged |

## Build notes (2026-11-29)

- **Decision (founder, 2026-11-29):** "plan admins" = the account owner + every user whose role is admin in the job's account. There is no per-plan admin role.
- **Tables (new, live):** `notification` 194 (unique on work_task_id + rule_key + trigger_event_id + recipient_user_id), `notification_trace` 195, `comm_match_queue` 196.
- **Functions (new, live):** `communication/select_rules` 582, `pick_recipients` 583, `resolve_audience` 584, `open_notification` 585 (the only writer; a failed insert is R-08 only if the row is really there, else "failed" + E-COMM-040), `match_event` 586 (the only matcher).
- **Changed (live):** `log/record_task_event` 251: for blocked / completed / skipped / reopened only, one `comm_match_queue` row inside the event's transaction; the matcher runs after the commit inside `try_catch`, and the queue row is deleted when it finishes. Endpoint 610: matches `exception.raised` after its own commit, inside `try_catch`. Before both pushes the live source was compared with the last commit with formatting stripped (Xano re-prints code on save): identical. `ops/error_catalog` 69: E-COMM-040.
- **New reason codes:** R-12 the only person was the one who caused the event (nobody told), R-13 the job was never published to a live day. Added to SUPPORT.md.
- **Decided on the way:** timer rules are accepted by the matcher (`due:<task>` / `long:<task>`), but the scan that finds late or long steps comes with the worker in story 08. An FYI rule's "report row" is its R-04 trace line. A text input that may be "" must be optional: a required text input refuses "" ("Missing param", found live).
- **App twin:** `matchRules.ts` + `matchFixtures.json` + `matchRules.test.ts` (45 tests).

## Test Results

Live tests ran on a throwaway job (686) in **test account 3**, driven through the real engine (`log/record_task_event`), then every row was deleted.

| Check | Result |
|---|---|
| App: `matchRules.test.ts` | **45 / 45 pass**; whole `npm test` **1475 / 1475**; `tsc` clean |
| Twins agree (`select_rules`, `pick_recipients`) | 13 golden cases through the live functions, **all match** (sort by rule key, FYI R-04, R-03, R-02, exception reason filter both ways, R-05 fallback, R-12, duplicates and 0 ids dropped) |
| Engine still works after the change | started, blocked, unblocked, completed all recorded with the right status moves and job status; a non-trigger event ("started") writes no trace |
| T-COMM-05-1 | Blocked by an admin: the step's person got one notification ("matched"); deadlines exactly 15 min (now) and 4 h (today) |
| T-COMM-05-4 | R-01 (off: one line, nothing read), R-02, R-03 (rule only in the newer version), R-04 (FYI), R-05 (fallback, marked no owner), R-12, R-13 (step not on a live day) each traced live |
| T-COMM-05-5 | Job pinned to v1 did **not** get v2's rule (R-03) |
| T-COMM-05-6 | The performer who blocked their own step was not told (R-12) |
| T-COMM-05-3 | The same event matched 10 more times: **exactly one** notification per recipient, every repeat traced R-08. **Not proven truly simultaneous:** the calls may have run one after another |
| T-COMM-05-9 | exception.raised with reason missing_information matched the rule filtered on it |
| T-COMM-05-10 | The next step's person is in **another account** (user 7, account 4): filtered out, fallback told instead |
| Queue | Emptied after every match; empty after the run. No `comm.match.failed` events anywhere since the push |
| T-COMM-05-11 speed | **Off (every real account today): no measurable cost.** On, with 4 rules on the stage: "blocked" took about **2.2 s against about 1.1 s** without matching. **Over the 10% target** for an account with communication on. Fix before switching any real account on: see below |
| **Not run** | T-COMM-05-2 (forcing a matcher failure; the catch path is written, not exercised), T-COMM-05-8 (timer rules over 5 worker runs: no worker yet), real parallel HTTP, endpoint 610 end to end, `workflow_tests/1-12` and the 35 LOG-1 pairs (`log/next_status` is untouched) |

**Speed (decided, D-10, 2026-11-29):** matching runs inside the performer's request after the commit, which roughly doubles a matched event's time once an account is on. Founder decision: **move matching to the story 08 worker**, which drains `comm_match_queue` every minute. Until then no real account is switched on, so nobody is affected.

## Opus review (2026-11-29)

No blockers. Findings and what was done:

| # | Finding | Done |
|---|---|---|
| 1 | Re-running the matcher (retry or repeat) wrote every "nothing sent" and FYI line again | **Fixed.** New `communication/write_trace` writes each (event, rule, reason, person) line once; `match_event` never writes a trace row directly. R-08 lines stay one per losing attempt (the spec asks for that) |
| 2 | A failed `exception.raised` match from 610 is never retried (no queue row) | **Open, story 08.** The worker must re-scan exceptions with no trace line, or 610 must queue them |
| 3 | No next / previous step (last or first stage) was reported as "nobody on the step" and sent to the fallback person | **Fixed.** New reason **R-14**: nobody told, never the fallback. Twin and 2 fixtures added |
| 4 | Fallback needed but no fallback person set: no trace line at all | **Fixed.** Traced R-05 with detail "no fallback person" |
| 5 | The step's person was read from every slot the step sits on | **Fixed.** First link only, exactly as the engine reads it |
| 6 | Matching runs inside the performer's request (speed) | **Open, founder decision** (move it to the story 08 worker) |
| 7 | A frozen rule missing a key would throw | Safe: `pub/build_map_snapshot` always writes all ten fields (story 03). No change |
| 8 | Nested ternary for the deadline minutes | **Fixed.** Folded into arithmetic |
| 9 | Twin sort: JS `<` vs Xano text sort | Rule keys are `r-` + lowercase uuid, so both agree. No change |

After the fixes: `npm test` **1478 / 1478**, `tsc` clean.

**Pushed (founder's yes) and re-tested live, 2026-11-29:** new `communication/write_trace` (589); `pick_recipients` (583), `resolve_audience` (584), `match_event` (586) updated. On a fresh throwaway job (687, test account 3):
- `pick_recipients` live: R-14 with no_target; R-05 + note "no fallback person" when the fallback is 0; duplicates still removed.
- Completing the LAST stage with a next-step rule: **R-14**, nobody told, no fallback notification.
- The same "blocked" event matched twice more: the R-04 and R-12 lines stay **once each**; only R-08 lines are added. Still exactly 2 notifications, deadlines exact (4 h, 15 min).
- Not re-tested: the `this_week` deadline branch (arithmetic, covered by the app twin only).
- Cleaned up: 2 notifications, 9 traces, 4 events, the settings row and every fixture row; both scratch functions deleted.
