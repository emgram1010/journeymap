# US-ROUTE-1-02 — Same-day placement follows the new plan

**Epic:** ROUTE-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📝 Draft
**Depends on:** 01. **Read with:** `functions/orders/place_live.xs`, table `order_route_live_day`, `functions/repeat/create_plan.xs` ~585.

## Description

A rule's same-day member is a person of the rule's own plan. After a repeat that person is a new row in
the new plan. `place_live` calls `orders/resolve_plan` for the plan, then finds the matching person in
that plan: same linked login (`user_id`), else exact same name. No match = no placement, the job stays in
Unscheduled, and the reason is recorded.

## User story

**As** a scheduler, **I want** same-day orders to keep landing on my crew member's live day after I repeat the plan, **so that** urgent jobs reach them without me resetting the rule.

## Acceptance criteria

```gherkin
Scenario: the member has a login
  Given the member Sam has a login and plan B has a person with the same login
  When an order for Sam's live Dec 17 day in plan B arrives
  Then the job is added to the end of that day

Scenario: matched by name
  Given the member has no login and plan B has exactly one person with the same name
  Then that person's live day is used

Scenario: no match
  Given plan B has no matching person
  Then the job stays in Unscheduled and "orders.live_member_unmatched" is recorded with the reason

Scenario: two people share the name
  Then nothing is guessed: no placement, reason "more than one match"
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Wrong person gets the job | Login first, exact name second, ambiguity = skip |
| Intake and placement pick different plans | Both call `resolve_plan`; a test feeds one order to both |

## Governance

- **Events:** `orders.live_member_unmatched` (warn). **Tables:** none new.

## Tests (write first)

| ID | Test |
|---|---|
| T-ROUTE-02-1 | Match by login; by name; none; two same names |
| T-ROUTE-02-2 | Same order through `process` and `place_live` → same plan id |

## Test Results

_None yet._
