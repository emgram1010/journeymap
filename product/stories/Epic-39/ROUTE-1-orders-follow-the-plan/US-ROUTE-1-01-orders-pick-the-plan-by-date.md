# US-ROUTE-1-01 — Orders pick the plan by date

**Epic:** ROUTE-1 · **Size:** M · **Model:** Opus 5.5 · **Status:** 📝 Draft
**Depends on:** 00, decisions R-1 to R-3. **Read with:** `functions/orders/process.xs` 128–195, `functions/orders/place_live.xs`, table `plan_repeat`, CLAUDE.md XanoScript constraints.

## Description

Add one function, `orders/resolve_plan(account_id, route_id, work_date)`. It takes the rule's plan as the
anchor, walks `plan_repeat` forward to build the family, and returns the family plan whose
`planning_window_start..end` covers the work date (most recently made wins on overlap), with a reason
(`anchor`, `by_date`, `no_plan_fallback`). `orders/process` calls it in place of `route.workspace_id`
when the account's `route_by_date` flag is on. The chosen plan and reason are stored on the order's record.

## User story

**As** a scheduler who rolls my plan forward each period, **I want** each new order to land in the plan for its date, **so that** I never have to re-point the order rule after a repeat.

## Acceptance criteria

```gherkin
Scenario: an order for the next period
  Given plan A (Dec 1–14) is the rule's plan and plan B (Dec 15–28) was repeated from A
  When an order for Dec 17 arrives
  Then its job is made in plan B and the order record says "by_date"

Scenario: a repeat of a repeat
  Given plan C (Dec 29–Jan 11) was repeated from plan B
  When an order for Jan 2 arrives
  Then its job is made in plan C

Scenario: overlapping plans
  Given plans B and B2 both cover Dec 17
  Then the most recently made one is chosen, and the record says so

Scenario: no plan covers the date
  When an order for a date no family plan covers arrives
  Then it is handled per decision R-1, an "orders.route_no_plan" event is written, and E-ROUTE-001 shows on Health

Scenario: a return order with only an end date
  Then the end date is the work date, the same rule place_live already uses

Scenario: flag off
  Then the job is made in the rule's own plan, unchanged from today

Scenario: a deleted plan in the chain
  Then it is skipped and the walk continues through its repeats
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A loop in `plan_repeat` | Visited ids checked with `db.query ... where id in $visited` (never `|contains`); 52-step cap; `orders.route_chain_failed` on hit |
| `[index]` access and `conditional` inside `foreach` fail silently in XanoScript | Track "best so far" with arithmetic folds on the loop item (the `process.xs` exact/any pattern), not branches on vars updated in the loop |
| Empty work date | Same sentinel `place_live` uses; resolves to the anchor with reason `no_date` |
| Date compare on a text input | Compare a text date against the `date` column inside the `where` (confirmed working) |

## Governance

- **Flag:** `route_by_date` (GOV-1). **Errors:** E-ROUTE-001, E-ROUTE-002. **Events:** `orders.route_resolved`, `orders.route_no_plan`, `orders.route_chain_failed`.
- **Tables:** store choice on the order record; new side table only if `order_inbox` cannot carry it (additive only, ask first).

## Tests (write first)

| ID | Test |
|---|---|
| T-ROUTE-01-1 | `resolve_plan`: covered date → that plan; two-step chain; overlap → newest; no cover → R-1; deleted plan skipped; loop → error event |
| T-ROUTE-01-2 | `process` with flag off → anchor plan (golden: today's behaviour) |
| T-ROUTE-01-3 | Live smoke via `runWorkspaceFunction` on a test account, realistic epoch dates (never 0) |
| T-ROUTE-01-4 | Existing DEMAND-1 order checks still pass |

## Test Results

_None yet._
