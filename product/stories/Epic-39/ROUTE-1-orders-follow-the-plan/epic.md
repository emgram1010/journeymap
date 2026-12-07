# ROUTE-1 — Incoming orders land in the plan for their date

**Epic ID:** ROUTE-1
**Status:** 🟡 Approved 2026-12-06 (R-1 to R-3 as recommended). Nothing built. Next: story 00 (dry-run, read-only).
**Raised by:** founder, 2026-12-06 (voice): "I use a template for two weeks, then I replicate it for another two weeks. When Bookable pushes a turnaround order it only sends it to that [first] plan. If I create a new one it doesn't know to send to it."
**Written by:** Opus 5.5, from a read of `functions/orders/process.xs`, `functions/orders/place_live.xs`, `functions/repeat/create_plan.xs` and tables `order_route`, `order_route_live_day`, `plan_repeat`.
**Size:** M (one look-first story, four build stories, one final review)
**Model:** Sonnet 5.5 by default · **Opus 5.5** for story 01 (it changes where every live order goes) and the final review (story 05).
**Depends on:** DEMAND-1 (order intake and routing rules), REPEAT-1 (repeat a plan; `plan_repeat` records which plan came from which), GOV-1 (account feature flags).
**Read first:** this file, then `functions/orders/process.xs` lines 128–195 (how a rule picks the plan today).

---

## 1. Goal

**Pain:** a routing rule (one per order source and fulfilment type) is saved with **one fixed plan**
(`order_route.workspace_id`). Plans are short-lived on purpose: a scheduler runs a plan for a period,
then repeats it for the next period. Repeat makes a new plan but never touches the rule, so every new
order keeps landing in the **first** plan, even when its date belongs to the new one. Today the only
fix is to edit the rule by hand after every repeat, which is easy to forget and silent when forgotten.

**Win:** an order goes to the plan whose dates cover the order's work date, among the plans repeated
from the rule's plan. Repeating a plan is enough: the next period's orders find the new plan on their
own. When no plan covers the date, the order is never lost and the scheduler is told.

**Who this is for (in their shoes):** a scheduler who plans in periods (one week, two weeks, any length)
and lets an outside booking system send jobs in. They should not have to remember a settings screen
every time they roll the plan forward.

*Bookable and turnaround orders are illustrations. The design is generic: any order source, any
fulfilment type, any period length.*

## 2. What already exists (checked in the code 2026-12-06, reuse it)

| Thing | Where | What it does today |
|---|---|---|
| Routing rule | table `order_route` | One row per (account, source, fulfilment type) — unique index. Holds `workspace_id` (the plan) and `journey_map_id` |
| Picking the rule | `orders/process.xs` 128–195 | Exact fulfilment match wins over the catch-all; then `plan_id = route.workspace_id`. **The date is never looked at** |
| The order's date | `orders/process.xs`, `orders/place_live.xs` | Start date, or end date when start is empty (return / pickup orders, 2026-11-28 fix) |
| Same-day placement | `orders/place_live.xs`, table `order_route_live_day` | If the rule has a "same-day member" (`agent_id`) and that person's day for the order's date is live, the job goes to the end of that day. The member is a person **of the rule's plan** |
| Repeat lineage | table `plan_repeat` | One row per repeat: `source_workspace_id` → `new_workspace_id`, `new_start_date`, `shift_days` |
| People in a repeated plan | `repeat/create_plan.xs` ~585 | Each person is copied as a **new** `planner_agent` row (same `user_id`, name, kind); the old → new id map is not stored |
| Plan dates | `planner_workspace.planning_window_start / _end` | The period a plan covers |
| Retry of held / unrouted orders | `orders/process.xs` (retry path), `orders/admin` `retry` | Re-runs an order through routing |
| Feature flags | table `account_feature_flag` (GOV-1) | Per-account switches |

## 3. What is missing or wrong (the work)

1. Routing ignores the order's date, so a new period's orders go to an old plan.
2. Same-day placement points at a person of the old plan, so after a repeat it can never fire on the new plan.
3. Nothing tells the scheduler that an order landed in a plan whose dates do not cover it.
4. Orders that already landed in the wrong plan have no way to move to the right one.
5. The setup screen shows one plan per rule, so the scheduler cannot see which plan will get next week's orders.

## 4. The shape

- The rule keeps its plan as the **anchor**. The **family** of the anchor is the anchor plus every plan
  repeated from it, following `plan_repeat` forward (a repeat of a repeat counts).
- At intake, one shared function `orders/resolve_plan(route, work_date)` returns the plan to use:
  1. the family plan whose window covers the work date (if two overlap, the most recently made one);
  2. if none covers it: per decision R-1;
  3. deleted / archived plans are skipped.
- `orders/process` **and** `orders/place_live` both call `resolve_plan` (one rule, two readers — house rule).
- Same-day member: resolved inside the chosen plan by the member's linked login (`user_id`), then by
  name; if neither matches, placement is skipped and recorded (never guessed).
- Behind an account flag (decision R-3). Flag off = exactly today's behaviour.

## 5. Stories

| # | Story | Size | Model | MVP |
|---|---|---|---|---|
| 00 | [Look at what is live](US-ROUTE-1-00-look-at-what-is-live.md) | S | Sonnet | ✅ |
| 01 | [Orders pick the plan by date](US-ROUTE-1-01-orders-pick-the-plan-by-date.md) | M | **Opus** | ✅ |
| 02 | [Same-day placement follows the new plan](US-ROUTE-1-02-same-day-follows-the-new-plan.md) | S | Sonnet | ✅ |
| 03 | [See which plan gets which dates](US-ROUTE-1-03-see-which-plan-gets-which-dates.md) | S | Sonnet | ✅ |
| 04 | [Move orders that landed in the wrong plan](US-ROUTE-1-04-move-orders-in-the-wrong-plan.md) | M | Sonnet | ⏸ Deferred unless story 00 finds many |
| 05 | [Final review](US-ROUTE-1-05-final-review.md) | S | **Opus** | ✅ |

## 6. Acceptance (the whole epic)

```gherkin
Scenario: the next period's order finds the repeated plan
  Given plan A covers Dec 1–14 and the Bookable rule points at plan A
  And plan B was repeated from plan A and covers Dec 15–28
  When an order arrives for Dec 17
  Then its job lands in plan B's Unscheduled list
  And the order's record names plan B and says "chosen by date"

Scenario: the current period still works
  When an order arrives for Dec 3
  Then its job lands in plan A, as today

Scenario: no plan covers the date
  Given no plan in the family covers Jan 5
  When an order arrives for Jan 5
  Then the order is handled per decision R-1, never dropped
  And the Health page shows "1 order has no plan for its date" with the date and the source

Scenario: the flag is off
  Given ROUTE-1 is off for the account
  Then every order goes to the rule's plan, exactly as before

Scenario: same-day placement after a repeat
  Given the rule's same-day member is Sam, and plan B has Sam (same login)
  And Sam's Dec 17 day in plan B is live
  When an order for Dec 17 arrives
  Then the job is added to the end of Sam's live Dec 17 day in plan B

Scenario: an order changes date
  Given an order's job is in plan A and the order is updated to a date in plan B
  Then the job is NOT moved automatically (existing rule: a changed order only flags or replaces items)
  And the job is flagged "date now belongs to plan B"
```

## 7. Counter-measures (the whole feature)

| Risk | Prevention |
|---|---|
| Live orders start going somewhere unexpected the day this ships | Account flag, off by default; story 00 dry-runs `resolve_plan` against the last 30 days of real orders and lists where each would have gone before the founder switches it on |
| Intake and same-day placement disagree on the plan | Both call `orders/resolve_plan`; a test feeds the same order to both and compares |
| A repeat chain loops or is very long | Walk `plan_repeat` with a visited list checked by a `db.query ... in` (never `|contains`, which is always false — CLAUDE.md), capped at 52 steps; a loop records a failure event |
| Two family plans overlap the date | Rule: the most recently made one wins; the order record says which and why |
| An order lands in a plan the rule's owner cannot see | The family only follows `plan_repeat` rows of the same account; tenancy check stays in `orders/process` |
| Silent fallback hides a missing plan | Every fallback writes an event and appears on the Health page (OBS-1, "never fail silently") |
| The same-day member is guessed wrong in the new plan | Match by linked login, then exact name; no match = skip placement and record why |

## 8. Governance

- **Tables:** no change to existing tables. Possibly a new side table `order_route_choice` (order_inbox id → chosen plan, reason) if `order_inbox` cannot carry it; decided in story 01 after reading `order_inbox`.
- **Flag:** `route_by_date` in `account_feature_flag` (GOV-1 pattern).
- **Errors:** `E-ROUTE-001` "No plan covers this order's date" (owner: user), `E-ROUTE-002` "Repeat chain could not be followed" (owner: engineer). Both in `src/ops/errorCatalog.json` and `functions/ops/error_catalog.xs`.
- **Events:** `orders.route_resolved` (success: plan, reason), `orders.route_no_plan` (warn), `orders.route_chain_failed` (error), `orders.live_member_unmatched` (warn).
- **Delete behaviour:** a deleted plan simply drops out of the family; the rule's anchor being deleted = the rule falls back to the newest surviving family plan, and the Health page says so.

## 9. Decisions for the founder — ✅ all approved as recommended, 2026-12-06

| # | Question | My pick | Why |
|---|---|---|---|
| R-1 | When no plan in the family covers the order's date, where does it go? | **The newest plan in the family, flagged "date outside this plan", plus a Health warning** | Never loses an order, the scheduler sees it in a plan they use; the other option (hold it until a plan exists, then retry) is cleaner but invisible until someone looks |
| R-2 | Which plans count as "the family"? | **Automatic: the rule's plan plus every plan repeated from it** | Matches how the founder already works (repeat the plan); nothing new to set up |
| R-3 | Ship behind a per-account switch? | **Yes, off until you switch it on after the story 00 dry-run** | It changes where live orders go; you see the dry-run first |

## 10. Notes found during the read (not changed)

- The unique index on `order_route` (account, source, fulfilment) means one plan per source and fulfilment type; this epic keeps that and adds the date step after it.
- `repeat/create_plan` copies people as new rows but does not store the old → new map; story 02 matches by login instead of adding a table.

## 11. Completion gate

- Stories 00–03 and 05 done; tests green (`npm test`, the new XanoScript checks via `runWorkspaceFunction`, existing order workflow checks).
- Dry-run report reviewed by the founder; flag switched on by the founder, not by the AI.
- Health page shows the new warnings.

## 12. Test Results

_None yet._
