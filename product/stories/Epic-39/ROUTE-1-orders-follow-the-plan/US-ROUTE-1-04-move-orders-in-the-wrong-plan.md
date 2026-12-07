# US-ROUTE-1-04 — Move orders that landed in the wrong plan

**Epic:** ROUTE-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ⏸ Deferred — build only if story 00 finds many orders in the wrong plan
**Depends on:** 01, 03. **Read with:** `functions/orders/admin.xs`, `planner_ops/create_work_item`.

## Description

Orders that arrived before ROUTE-1 (or whose date later changed) may sit in a plan that does not cover
their date. A list shows them with the plan they belong in, and "Move to Plan B" moves a job that has not
started. Started or live-day jobs are never moved; they are listed with the reason.

## User story

**As** a scheduler, **I want** to move orders that landed in last period's plan into the right one, **so that** I don't re-enter them by hand.

## Acceptance criteria

```gherkin
Scenario: list the misplaced
  Then each order whose work date is outside its plan's dates is listed with the plan that covers it

Scenario: move one
  Given the job has not started and is not on a live day
  When the scheduler taps "Move to Plan B" and confirms
  Then the job and its items are in plan B's Unscheduled list, removed from plan A, in one transaction

Scenario: cannot move
  Given the job has started or is on a live day
  Then no move is offered and the reason is shown
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A half move (copied, not removed) | One `db.transaction`; per-row deletes by id (never `db.del` by field, which touches only the first match) |
| Moving started work | Refused on the server, not only hidden in the UI |

## Governance

- **Events:** `orders.job_moved_plan` (success / failed). **Errors:** `E-ROUTE-003` "This job has started and can't move."

## Tests (write first)

| ID | Test |
|---|---|
| T-ROUTE-04-1 | Move a not-started job: all items move; plan A count drops by one |
| T-ROUTE-04-2 | Started job: refused with E-ROUTE-003, nothing changed |

## Test Results

_None yet._
