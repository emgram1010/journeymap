# US-ROUTE-1-05 — Final review

**Epic:** ROUTE-1 · **Size:** S · **Model:** Opus 5.5 · **Status:** 📝 Draft
**Depends on:** 00–03 (and 04 if built).

## Description

An Opus pass over everything ROUTE-1 changed, with fresh eyes: does every order still land somewhere,
do intake and same-day placement always agree, does the flag-off path match today byte for byte, and
does every fallback show up on the Health page.

## User story

**As** the founder, **I want** an independent review before I switch routing by date on, **so that** live orders are not misplaced.

## Acceptance criteria

```gherkin
Scenario: review done
  Then a findings list is written here, ranked by severity, each with a fix or a reason to leave it
  And every serious finding is fixed and re-tested before the flag is switched on
```

## Checklist

- Chain walk: loops, deleted plans, cross-account rows.
- XanoScript traps from CLAUDE.md: `|contains`, `conditional` in `foreach`, `|get` with a variable key, loose `== null`, object-literal ternaries.
- Flag off = today's behaviour (golden test).
- Events and error codes present in both catalogs.

## Test Results

_None yet._
