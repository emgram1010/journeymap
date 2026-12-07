# US-ROUTE-1-03 — See which plan gets which dates

**Epic:** ROUTE-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📝 Draft
**Depends on:** 01. **Read with:** `src/orders/IncomingOrdersTab.tsx`, `functions/orders/overview.xs`, `src/health/`.

## Description

The incoming-orders setup shows, under each rule, its family of plans with their dates ("Dec 1–14 → Plan A,
Dec 15–28 → Plan B") and a line when no plan covers the next 7 days. Each order in the list shows the plan it
went to and why ("by date"). The Health page lists orders that had no plan for their date.

## User story

**As** a scheduler, **I want** to see which plan will receive next week's orders, **so that** I know before the orders arrive if I forgot to roll the plan forward.

## Acceptance criteria

```gherkin
Scenario: the family under a rule
  Given the Bookable rule's plan was repeated twice
  Then the setup shows all three plans with their dates, newest last

Scenario: a gap is coming
  Given no family plan covers any of the next 7 days
  Then the rule shows "No plan covers <dates> yet. Repeat the plan to receive these orders."

Scenario: an order's plan and reason
  Then each order in the list shows its plan and "by date", "rule's plan" or "no plan for this date"

Scenario: Health
  Given an order had no plan for its date
  Then the Health page shows it with the source, date and the plan it went to (E-ROUTE-001)

Scenario: flag off
  Then the screen looks exactly as today
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Screen and server disagree about the family | The screen reads the family from `orders/overview`, which calls the same walk as `resolve_plan` |
| Works on desktop only | Checked at 375px too (MOB-1 rules: 44px taps, no sideways scroll) |

## Governance

- **Errors:** E-ROUTE-001 message shown as written in the catalog. **Events:** none new (reads only).

## Tests (write first)

| ID | Test |
|---|---|
| T-ROUTE-03-1 | Unit: family list sorted by start date; gap line shown only when the next 7 days are uncovered |
| T-ROUTE-03-2 | Playwright 1280 and 375: family list and order reasons visible |

## Test Results

_None yet._
