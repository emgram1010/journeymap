# ROUTE-1 — Start here (for a new session)

Read this first, then `epic.md`, then the story you are building. Do not ask the founder to re-explain.

## The problem in one paragraph

Plans run for a period (one week, two weeks) and are then **repeated** into a new plan. Incoming-order
rules (`order_route`, one per order source + fulfilment type) are saved with **one fixed plan**, so after a
repeat, new orders keep landing in the old plan. ROUTE-1 makes each order go to the plan whose dates cover
the order's work date, among the rule's plan and every plan repeated from it (`plan_repeat` lineage).

## Decisions (approved by the founder 2026-12-06 — don't re-ask)

| # | Decision |
|---|---|
| R-1 | No plan covers the order's date → it goes to the **newest plan in the family**, flagged "date outside this plan", plus a Health page warning (E-ROUTE-001) |
| R-2 | The family is **automatic**: the rule's plan + every plan repeated from it, following `plan_repeat` forward |
| R-3 | Behind account flag `route_by_date`, **off** until the founder has seen the story 00 dry-run and switches it on themself |

## Build order and model per story

| # | Story | Model | Notes |
|---|---|---|---|
| 00 | Look at what is live | **Sonnet 5.5** | Read-only dry-run; scratch function, delete after |
| 01 | Orders pick the plan by date | **Opus 5.5** | Risky: changes where every live order goes. One shared function `orders/resolve_plan` |
| 02 | Same-day placement follows the new plan | **Sonnet 5.5** | Match the member by login, then exact name; never guess |
| 03 | See which plan gets which dates | **Sonnet 5.5** | Setup screen + Health; check at 375px too |
| 04 | Move orders in the wrong plan | **Sonnet 5.5** | ⏸ Deferred — build only if story 00 finds many |
| 05 | Final review | **Opus 5.5** | Fresh-eyes pass before the flag goes on |

Tell the founder the model at the start of each story; if the current model doesn't match, say so and wait.

## Code to read first

| What | Where |
|---|---|
| Where a rule picks the plan today | `functions/orders/process.xs` lines ~128–195 |
| Same-day placement | `functions/orders/place_live.xs` (work date = start date, else end date) |
| Rule table | `static/tables/*order_route*.xs` (unique on account + source + fulfilment) |
| Same-day member | `static/tables/178_order_route_live_day.xs` |
| Repeat lineage | `static/tables/181_plan_repeat.xs` (`source_workspace_id` → `new_workspace_id`) |
| How repeat copies people | `functions/repeat/create_plan.xs` ~585 (new agent rows, same `user_id`; no old→new map stored) |
| Rule admin | `functions/orders/admin.xs`, endpoint `apis/planner/681_order-setup-change_POST.xs` |
| Setup screen | `webapp/protype-2/src/orders/IncomingOrdersTab.tsx` |
| Feature flags | `static/tables/108_account_feature_flag.xs` (GOV-1) |

## Rules that bite here (from CLAUDE.md)

- `|contains` is always false on arrays: check "visited" in the chain walk with `db.query ... where id in $visited`.
- Never branch (`conditional`) inside a `foreach` on a var updated in the same loop: fold with arithmetic, like the exact/any pick in `process.xs`.
- `|get` with a variable key ignores its default; `== null` is loose (`0`, `""` equal null).
- A `where` clause can't call filters: hoist dates into a `var` first.
- `db.del` / `db.patch` by field touch only the first match: loop by id in a transaction.
- Never use `0` as a stand-in timestamp in a smoke test.
- Ask before any Xano push, table change or delete. Test on a test account, never the founder's real one.

## Done means

Stories 00–03 and 05 built, tests green, Test Results filled in each story and `epic.md` §12, dry-run
reviewed by the founder, flag switched on by the founder (not the AI).

## Today's workaround (until built)

After repeating a plan, open Incoming Orders settings and point each rule at the new plan.
