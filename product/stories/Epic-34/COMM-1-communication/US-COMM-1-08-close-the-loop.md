# US-COMM-1-08 — Close the loop: acted, acknowledged, escalated, expired

**Epic:** COMM-1 · **Size:** L · **Model:** **Opus 5.5**, then an Opus review · **Status:** ✅ Built, pushed to Xano workspace 1 and proven live on 2026-11-30 (founder's standing yes). Worker task live (every minute). Opus review: done 2026-11-30, fixes pushed and re-tested live
**Depends on:** stories 05, 06

## Description

Principle P-4: delivery is not done until someone acts. "Sent" proves nothing. This story gives a
notification its ending, and builds the one scheduled worker the epic needs.

A notification closes in one of four ways:

| Ending | When |
|---|---|
| **Acted** | The record shows the action the rule asked for (the block was cleared, the step started, the exception was decided) |
| **Acknowledged** | The person pressed "Got it". Enough only when the rule's expected action is `acknowledge` or `review`; otherwise it stops the clock once and the notification stays open |
| **Expired / cancelled** | The job closed, or the event was undone (a reopened step, a withdrawn exception) |
| **Escalated** | The deadline passed. It stays open and a new person is told |

## User story

**As** an owner, **I want** anything nobody acted on to reach someone else before it is too late, **so that** a missed message never becomes a missed job.

## Acceptance criteria

```gherkin
Scenario: acted
  Given an open notification asking to resolve a block
  When the step is unblocked by anyone
  Then the notification closes as "acted", with who and when

Scenario: acknowledged
  When the recipient presses "Got it" on a rule that asks only for acknowledgment
  Then it closes as "acknowledged"

Scenario: acknowledged is not enough
  Given a rule that asks to resolve a block
  When the recipient presses "Got it"
  Then it stays open, the deadline is extended once by the urgency's time limit, and it says "seen, not done"

Scenario: escalate
  Given an open notification past its deadline
  When the worker runs
  Then the next person is told: first the plan's admins, then the fallback person
  And the original recipient's notice says "escalated to [name]"
  And each level is told once

Scenario: the top of the chain
  Given the fallback person has been told and their deadline also passes
  Then no further message is sent; the notification is listed under "Nobody acted" on the Health page

Scenario: the event is undone
  When a blocked step is reopened or the exception is withdrawn before anyone acts
  Then open notifications for it close as "cancelled" and their in-app notices disappear

Scenario: the job closes
  Then every open notification for it closes as "expired"

Scenario: the worker's heartbeat
  Then every run writes a heartbeat with counts: matched, sent, retried, escalated, closed
  And if no heartbeat is seen for 10 minutes the Health page shows "Communication worker stopped"

Scenario: the worker catches up
  Given the worker was off for an hour
  When it runs again
  Then every queued event is matched once, every due retry is sent once and every missed deadline escalates once
```

## Design

- `comm/close_for_event(event)` runs in the same after-commit step as the matcher: one event can both close old notifications and open new ones.
- A fixed table (in the catalog, with a twin) says which event closes which expected action: `resolve_block` ← `unblocked`/`completed`/`skipped`; `start_step` ← `started`/`completed`; `decide_exception` ← the exception's own decision event; and so on.
- **Task slot (D-9, 2026-11-29):** the Xano plan allows 10 scheduled tasks and all 10 are used. `comm_worker` takes the slot of task 18 `ops_heartbeat`, which is inactive. Before touching task 18: check nothing reads it, then ask the founder (it is a delete or replace on Xano). If it must stay, the worker is called from an existing hourly task instead, and the "10 minutes" heartbeat limits in this story and in story 09 change to match.
- **Matching moves here (D-10, 2026-11-29):** story 05 matches inside the performer's request, which doubles a matched step's time once an account is on. This story changes that:
  - `log/record_task_event` stops calling `communication/match_event` after commit; it keeps writing the one `comm_match_queue` row inside the event's transaction (already live).
  - The worker drains `comm_match_queue` every minute: for each row, `match_event` (source "log"), then delete the row; on failure add 1 to `attempts`, log E-COMM-040, and leave it for the next run. Give up after a set number of attempts with a Health issue.
  - Exceptions get the same safety: endpoint 610 writes a queue row (or the worker re-scans `work_item_exception` rows that have no trace line), so a failed `exception.raised` match is retried, not lost (story 05 review finding 2).
  - Re-matching is safe: notifications are guarded by the unique index, and trace lines by `communication/write_trace`.
  - Tests: endpoint 563 response time back within 10% of before; a queued row survives a forced matcher failure and is matched on the next run; an exception match failure is retried.
- Scheduled task `comm_worker`, every 5 minutes: drain the match queue, send due retries, release quiet-hours holds, escalate, expire. Each part is its own function so one failing part does not stop the others.
- Escalation writes a **new notification row** linked to the first (`escalated_from`), so the unique index and the trace treat it like any other.
- State changes are `db.patch` by id; every change also writes a `notification_trace` line, so history is never lost.

## Counter-measures

| Risk | Prevention |
|---|---|
| The worker fails silently for hours (it happened: OBS-1 heartbeat) | Heartbeat every run; the Health check compares the heartbeat count to runs expected; a live test stops the task and watches the Health page |
| A `where` clause calling a filter made that task write nothing | Cutoff times computed into `var`s first |
| Two worker runs overlap and escalate twice | Escalation row has unique (escalated_from, level); the loser is caught and traced |
| `db.patch` by field touches only the first row | Query, then loop and patch each by id inside a transaction |
| An escalation loop | Levels are fixed at two; the chain is computed once; a person already told at an earlier level is skipped |
| The fallback person is the original recipient | Skipped as a level; goes straight to "Nobody acted" |
| "Acted" closes on the wrong event | The closing table is one catalog, tested pair by pair like LOG-1's transitions |
| Someone else fixes it and the recipient is still nagged | Closing is by event, not by who; the notice then reads "resolved by [name]" |
| Escalation storms after an outage | Catch-up escalates each notification once, by current level only |
| Quiet-hours release sends a burst at 7 am | Released in order of urgency with the hourly cap applied |
| A function called in a loop per row on a request path | Only the worker loops; no request path does |
| Time zone mistakes on deadlines | Deadlines are stored as UTC timestamps at open time; only quiet-hours uses local time |

## Governance

- **Errors:** `E-COMM-031` already closed · `E-COMM-041` worker part failed (names the part).
- **Events:** `comm.notification.acted`, `.acknowledged`, `.escalated`, `.expired`, `.cancelled`, `comm.worker.heartbeat`, `comm.worker.part_failed`.
- **Health:** lists "Open past deadline", "Escalated today", "Nobody acted".

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-08-1 | Every (expected action, closing event) pair closes; every other event does not |
| T-COMM-08-2 | "Got it" closes an acknowledge rule; extends once on an action rule; second press does nothing |
| T-COMM-08-3 | Deadline passes: level 1, then level 2, then "Nobody acted"; each once |
| T-COMM-08-4 | Reopened step cancels; closed job expires |
| T-COMM-08-5 | Worker run five times in a row: no second escalation |
| T-COMM-08-6 | Two workers at once: one escalation |
| T-COMM-08-7 | Worker off one hour, then on: everything once |
| T-COMM-08-8 | One part throws: the others still run; heartbeat records the failure |
| T-COMM-08-9 | Heartbeat missing 10 minutes: Health shows it |
| T-COMM-08-10 | Realistic epoch timestamps only (never 0) in every fixture |

## Build notes (2026-11-30)

- **Table change (additive, on this epic's own `notification` table 194):** `closed_by_user_id`, `acknowledged_at`, `deadline_extended`, `escalated_from`, `escalation_level`, `escalated_to_user_id`, `nobody_acted`. Indexes kept; new integers default to 0 (checked with a probe row, deleted).
- **Functions (new, live):** `communication/close_decision` 609 (THE closing table), `escalation_targets` 610 (THE escalation rule), `ack_outcome` 611, `close_for_event` 612, `acknowledge` 613, `worker_escalate` 614, `worker_expire` 615, `worker_drain_queue` 616, `worker_run` 617. Updated: `open_notification` 585 (carries the chain), `notice_view` 596 (seen / escalated-to / closed-by), `notices_for` 599 (an escalated notice still counts), `ops/error_catalog` 69 (E-COMM-030, 031, 041).
- **Endpoint (new):** POST `communication/notices/acknowledge` 729 ("Got it"; the person is the login).
- **Engine (D-10):** `log/record_task_event` 251 now writes one `comm_match_queue` row for EVERY event except a note (inside the event's transaction) and no longer matches in the request. Before pushing, the live text was checked to be the version this epic pushed last.
- **Worker:** task 18 is now `comm_worker` (D-9: the inactive `ops_heartbeat`'s slot; nothing live read it), every 60 seconds. Each run: drain the queue (close, then match, per event; failures retried up to 5 times, then one `match.gave_up`), re-match any exception from the last 24 h with no trace and no notification, escalate, expire; one `comm.worker.heartbeat` event with counts per run.
- **App:** `closeRules.ts` + `closeFixtures.json` + `closeRules.test.ts` (all 245 action x trigger x event combinations, escalation and Got it cases); "Got it" on the Notices page and the performer Notices tab; the list says "Seen, not done yet", "Escalated to [name]" / "Nobody acted in time", "Resolved by / Undone by [name]".
- **Decided on the way:** (1) `decide_exception` closes when the parent step moves on (unblocked / completed / skipped): there is no separate "decision" event yet. (2) An exception cannot be "withdrawn" today (no such event), so exception notices end by being acted, acknowledged, escalated or expired. (3) Escalation rows reuse the existing unique index with trigger id `esc:<root>:<level>` instead of a new index (a unique index on escalated_from would collide on every root's 0). (4) Endpoint 610 still matches `exception.raised` right after its own commit (exceptions are rare and the worker re-matches any that failed); every other step event goes through the worker. (5) Outside-pipe retries and quiet-hours release wait for the first outside pipe (story 07): nothing is held or retried yet.

## Test Results

Live on a throwaway job (689) in **test account 3**, driven through the real engine with the worker run by hand; every row deleted afterwards (7 notifications, 6 deliveries, 16 traces, 10 events, the settings) and the scratch functions removed.

| Check | Result |
|---|---|
| App: `closeRules.test.ts` | **26 / 26 pass** (incl. all 245 combinations); whole `npm test` **1549 / 1549**; `tsc` clean |
| Twins agree live | `close_decision` (acted, cancelled, a note closes nothing, exception trigger + start_step), `escalation_targets` (admins de-duplicated and the told one skipped; fallback = original = nobody acted; no admins -> straight to level 2), `ack_outcome` (escalated + extended = no change) all match |
| Speed (D-10) | A "blocked" tap: **0.38 s** with matching in the worker, against about 2.2 s when it ran in the request. Endpoint 563's 10% target is met for recording a step |
| Queue | started and blocked each wrote one queue row; the worker matched both and emptied the queue |
| T-COMM-08-1 acted | Unblocking closed the "resolve" notice as **acted**, closed by the person who unblocked it |
| T-COMM-08-2 Got it | On a resolve notice: deadline extended **by exactly 15 minutes**, "seen" recorded; second press **no change**; another person: **not found**. On an acknowledge notice: **acknowledged** (closed); second press refused **E-COMM-031** |
| T-COMM-08-4 cancelled / expired | Reopening a done step **cancelled** its "step done" notice. Setting the job to completed **expired** its open notice; the next run expired nothing more |
| T-COMM-08-3 escalation | A notice past its deadline (made-up recipient, so the fallback person differs from them): no admins in the account, so straight to the **fallback person at level 2** (`esc:34:2`, new deadline 15 min); the original shows **escalated to** them. That row past its deadline: **nobody acted**, recorded once |
| T-COMM-08-5 no second escalation | Re-running the worker after each step changed nothing |
| Chain closing | One unblock closed the original, its escalation row and a fresh notice together as **acted** |
| Heartbeat | Every run wrote `comm.worker.heartbeat` with its counts; the run id bug ("worker-0", `now` inside an expression) was found and fixed |
| **Not run** | T-COMM-08-6 (two workers at once: guarded by the unique index, not raced live); T-COMM-08-7 (worker off one hour); T-COMM-08-8 (a part forced to throw); T-COMM-08-9 (the Health page showing a stopped worker: story 09 builds that panel); level 1 (plan admins) live: test account 3 has no admin (the rule is proven by the twin); "Got it" pressed in the browser; `workflow_tests/1-12`; the frontend is **not deployed** |

## Opus review (2026-11-30)

No blocker. Communication is off on every real account, so none of these could reach a real person yet; all serious ones were fixed before any account is switched on.

| # | Finding | Done |
|---|---|---|
| 1 | Escalation was per RECIPIENT: a rule that told three people made three level-1 and three level-2 notices | **Fixed.** A chain is one event + rule; its root is the lowest id of that event's notices. The next level is told once for the whole chain and every notice at the passed level moves on together. **Re-tested live:** two people told about one event, both past deadline: ONE level-2 notice for the fallback person, both originals "escalated" |
| 2 | An event could close the notice it opened itself (retry or overlapping run runs close before match); and a step.completed + start_step rule can never be "acted" | **Fixed** the first: an event never closes a notice whose trigger is that same event. The second is a rule-design gap: left, noted for story 09 (flag such rules in the publish check) |
| 3 | One failed queue row let a later event on the same step run first (an "unblocked" before its "blocked") | **Fixed.** When a row fails, later rows of the SAME step wait for the next run |
| 4 | A notice could be overwritten after it closed (escalation patch without a fresh read) | **Fixed.** Each notice is re-read just before escalation changes it |
| 5 | "Got it" on an acknowledge notice closed one row, not its chain | **Fixed.** It closes the whole chain (the originals and every escalation row). **Re-tested live:** one Got it closed all three |
| 6 | Per-minute cost: full scans, a switched-off account re-processed forever, exception re-scan with no give-up, no per-run cap, a patch outside try_catch | **Fixed:** indexes on `notification` (state + deadline, event + rule, escalated_from); policy checked first so a switched-off account costs one read per notice; exceptions re-matched for 1 hour only (trace count only); at most 200 queue rows per run; the attempts patch is inside try_catch. **Left:** `worker_expire` still reads every live notice per run (fine at today's volume; revisit when real accounts switch on) |
| 7 | A withdrawn exception never cancels its notices | **Known.** No "withdraw" event exists in the product yet |
| 8 | The queue insert inside the step transaction is a deployment risk | Checked: the table existed before the engine change, the insert is plain, and steps were recorded live after the push (0.38 s). Endpoint 563 itself was not called over HTTP |
| 9 | "Got it" after the deadline extended from the old deadline (could still be late) | **Fixed.** It extends from the later of now and the deadline. **Re-tested live:** a notice 15 minutes late got a deadline 15 minutes from now |
| 10 | Nits: no reason text on escalation rows; "Resolved by" blank for an AI agent; a fast double press on Got it shows E-COMM-031 | Left |

Twin drift: none. The scheduled worker (task 18) has written a heartbeat every minute since it was switched on, with no failed part.
