# US-ROUTE-1-00 — Look at what is live

**Epic:** ROUTE-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📝 Draft
**Depends on:** nothing. **Read with:** epic §2, `functions/orders/process.xs`, table `plan_repeat`.

## Description

Before changing where orders go, look at the real data: which rules exist, which plans they point at,
how the plans chain through repeats, and where the last 30 days of orders went versus where the new rule
would send them. Read-only. The output is a dry-run table the founder reviews before story 01 is switched on.

## User story

**As** the founder, **I want** to see where recent orders went and where they would go by date, **so that** I trust the change before it touches live orders.

## Acceptance criteria

```gherkin
Scenario: the dry-run report
  When story 00 runs
  Then it lists each routing rule: source, fulfilment type, plan, and that plan's family (plans repeated from it, with their dates)
  And for every order in the last 30 days: its work date, the plan it went to, the plan it would go to by date, and whether they differ

Scenario: nothing is changed
  Then no row in any table is created, changed or deleted
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The look changes data | A scratch function with reads only; deleted after (standing OK for my own scratch functions) |
| Real customer details end up in a story file | The report shows order ids, dates and plan ids only; no names or notes |

## Governance

- **Tables, endpoints, errors, events:** none.

## Tests

| ID | Test |
|---|---|
| T-ROUTE-00-1 | The report's order count equals a plain count of `order_inbox` rows for the last 30 days |

## Test Results

_None yet._
