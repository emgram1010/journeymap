# US-MAPKIND-1-04 — Plans refuse knowledge maps

**Epic:** MAPKIND-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** 01

## Description

Only action maps can go into a plan. The one rule every path uses learns one more reason.

## User story

**As** a planner, **I want** a knowledge map kept out of my plans, **so that** nobody is ever scheduled to "do" a playbook.

## Acceptance criteria

```gherkin
Scenario: every way into a plan
  Given a published knowledge map
  When it is added by the plan screen (570), a template create (550), a template edit (552) or the plan_accept_map tool
  Then each is refused with E-PLAN-017 naming the map
  And a rejected event is logged with E-PLAN-017

Scenario: action maps are unchanged
  Given a published action map
  Then all four paths accept it as today

Scenario: order of reasons
  Then a map of another account is still "not found", checked before its kind

Scenario: the lookup fails
  Then the map is refused, never let in
```

## Counter-measures

- One change, in `planner/assert_maps_publishable`; callers only map the new reason to E-PLAN-017.
- Two passes (CLAUDE.md): record each map's kind as a field first, branch on the loop item second.
- Only maps someone marked knowledge are affected, so pushing this changes nothing today.
- Tests first: UT-MAPKIND-06, 08.
