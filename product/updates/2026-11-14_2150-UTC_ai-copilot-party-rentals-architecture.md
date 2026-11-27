# Update: AI copilot architecture for the party rental business

- **When:** 2026-11-14, 21:50 UTC
- **Who:** Claude (chat session on Jav's phone), using the `xano-journey-map` tools
- **Status:** all drafts, nothing published

## What Jav asked for

Test the idea of an AI-coordinated business on his party rental business. The owner stays the decision-maker; an AI agent in Xano (scheduled tasks and triggers) does the legwork as a copilot. Build the architecture in Emgram: must-haves first, then nice-to-haves, using the Intelligence Layer map levels and sub-journeys.

## What was built

One new architecture workspace with 8 maps. Priorities come from the financial lens in `party-rentals-baseline` (map 176): first reply and delivery fee both scored 9, intake 8, scheduling and overbooking 7.

**Workspace:** `AI Copilot: Party Rentals` (architecture id **46**)

| Map id | Title | Level | Role |
| --- | --- | --- | --- |
| 227 | AI copilot rollout: must-haves to nice-to-haves | architecture | Top-level plan, 9 stages |
| 228 | Approval gate | atomic | Must-have sub-journey, 6 stages |
| 229 | Instant reply and intake | atomic | Must-have sub-journey, 6 stages |
| 230 | Quote with delivery fee | atomic | Must-have sub-journey, 6 stages |
| 231 | Availability check and hold | atomic | Must-have sub-journey, 5 stages |
| 232 | Contract and deposit follow-up | atomic | Nice-to-have stub, 5 stages |
| 233 | Delivery day plan and reminders | atomic | Nice-to-have stub, 5 stages |
| 234 | Weekly owner brief | atomic | Nice-to-have stub, 4 stages |

All seven sub-maps have `parent_map_id` 227.

### Stages of map 227 (build order)

1. **M1 Guardrails:** agent identity, enforced access, audit log. These are gaps 1, 2 and 4 in `Gaps to close (temporary)` (map 226). No sub-journey.
2. **M2 Approval gate:** anything touching a customer, a booking or money waits for the owner. Sub-journey 228.
3. **M3 Data foundation:** bookings, inventory, customers, inquiries and prices move from the Google Sheet into Xano tables. One-time build, no sub-journey.
4. **M4 Instant reply and intake:** greeting within minutes at any hour, then intake in English or Spanish. Sub-journey 229.
5. **M5 Quote with delivery fee:** itemised quote showing how the fee was worked out. Sub-journey 230.
6. **M6 Availability check and hold:** stock checked for the date before anything is committed. Sub-journey 231.
7. **N1 Contract and deposit follow-up.** Sub-journey 232.
8. **N2 Delivery day plan and reminders.** Sub-journey 233.
9. **N3 Weekly owner brief.** Sub-journey 234.

### Lenses

Maps 227 to 231 each have three rows: `description`, `lens-2` = Owner (decision-maker, actor type internal), `lens-3` = AI copilot (actor type ai_agent). Every cell is filled. Actor rows carry both `content` and `actor_fields.task_objective` (some AI cells also have `success_criteria`). On map 227 the two actor lenses also have persona, goal and standing constraints set.

Stub maps 232 to 234 have only the `description` row filled.

### Sub-journey links (12, all `link_type: sub_journey`, architecture 46)

From map 227, AI copilot row:

| Link id | From stage | To map |
| --- | --- | --- |
| 36 | M2 | 228 Approval gate |
| 37 | M4 | 229 Instant reply and intake |
| 38 | M5 | 230 Quote with delivery fee |
| 39 | M6 | 231 Availability check and hold |
| 40 | N1 | 232 Contract and deposit follow-up |
| 41 | N2 | 233 Delivery day plan and reminders |
| 42 | N3 | 234 Weekly owner brief |

Between sub-journeys, description row:

| Link id | From | To |
| --- | --- | --- |
| 43 | 229, Hand off to quote | 230 |
| 44 | 230, Availability check | 231 |
| 45 | 230, Owner approves | 228 |
| 46 | 231, Booking written | 228 |

## The design rule

The agent reads, drafts, checks and plans. Anything that messages a customer, changes a booking or touches money is written as pending and waits for the owner to approve, edit or reject. Pre-approved templates (the greeting, the intake question set) and internal notes run on their own. The gate is loosened per action type only when its edit rate stays low.

## Problems hit in the tools

1. **Intent does not save.** All 8 maps show `intent: null`, both when passed to `create_journey_map` and to `update_journey_settings`.
2. **Owner is 0.** The workspace and all 8 maps have `owner_user: 0` and `account_id: 0`, so they may not show under Jav's login.
3. **`scaffold_map` add-stage crash.** Adding a stage without `primary_actor_lens` fails with `Unable to locate var: op.primary_actor_lens`. Nothing was half-saved. Passing `primary_actor_lens` works.
4. **Gap counter and actor rows.** `get_gaps` counts an actor cell as empty unless `actor_fields` is filled, even when `content` has text. Fixed here by writing `task_objective` on every actor cell.

Items 1 and 2 match bugs already listed in map 226, stage 3.

## Open decisions for Jav

- **Who approves day to day?** Map 176 names Rochelle and a business partner. The row is labelled "Owner" until confirmed.
- **Can an integration read and send the inquiry messages?** Inquiries arrive through Facebook Marketplace and Messenger. Not verified. M4 depends on it.
- **Delivery-fee rule:** per mile, zones or flat.
- **Approval notifications:** text, email or in-app.
- **Hold length** on an open quote, and the wait time before the one follow-up nudge.
- **Success targets** on map 227 are proposals, not agreed numbers.

## Not done

- Nothing is published (`publish_map` not called).
- No Xano tables, tasks, agents or triggers were created. This is the plan only.
- Stub maps 232 to 234 have no Owner or AI copilot rows.
- No durations or cost rates, so `calculate_leakage` will not run on these maps yet.
- M1 depends on gaps 1, 2 and 4 in map 226. The agent should not run unattended until those are closed.

## How to pick this up in another session

- List the maps: `list_maps` with `architecture_id: 46`.
- Read the plan: `get_map` with `journey_map_id: 227`.
- Read before writing, and pass `actor_type` on every new lens and `primary_actor_lens` on every new stage.
- Suggested next step: Jav answers the open decisions, then fill the stub maps and start M2 (the approvals table) in Xano.
