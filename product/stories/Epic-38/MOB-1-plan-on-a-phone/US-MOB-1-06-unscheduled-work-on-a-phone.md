# US-MOB-1-06 — Unscheduled work on a phone: assign waiting jobs

**Epic:** MOB-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 02, 05. **Read with:** `components/BacklogDrawer.tsx`.

## Description

On the desktop, unscheduled work lives in a drawer resized by mouse, with a wide table and a Stages panel.
On a phone the **Unscheduled** tab is a full-screen list: quick-add at the top, one card per item with its
name, minutes and stage, and a "Place…" button (pick person and day) on each. Uses the drawer's existing
quick-add, "Place…" and "Add to timeline…" handlers.

## User story

**As** someone on a phone, **I want** to see unscheduled work and place it on someone's day, **so that** nothing is left unplanned when I am away from my desk.

## Acceptance criteria

```gherkin
Scenario: list
  When the person opens the Unscheduled tab
  Then every unscheduled item is listed, one per card, readable without sideways scroll
  And a count shows on the tab

Scenario: quick-add
  When they type a name in "Add to Unscheduled" and tap Add
  Then the item is at the top of the list

Scenario: assign a waiting job
  Given a job's card is waiting in Unscheduled (its role, steps and minutes shown)
  When the scheduler taps "Assign…", picks a person and a day, and confirms
  Then the card is on that person's day, through the same place action as the desktop's "Place…"
  And the same overload question ("Place anyway?") and live-day question appear when they apply

Scenario: place an item
  When they tap "Place…" on an item, pick Lee and Friday, and confirm
  Then the item is on Lee's Friday and removed from the list

Scenario: filter by stage
  Then a stage filter (one dropdown) replaces the Stages side panel on a phone

Scenario: empty
  Then "Nothing unscheduled" shows with the quick-add still available

Scenario: desktop unchanged
  Then at 1280 pixels the drawer, its resize and its Stages panel work as before
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The mouse-only resize code runs on touch | The phone list does not render the drawer's resize handles |
| Phone place and desktop place differ | Same handler; a unit test compares the request |
| A long list is slow | Same data the drawer already loads; no extra requests |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** existing add / place events gain `surface`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-06-1 | Playwright 375x812: quick-add, place, filter by stage, empty state |
| T-MOB-06-2 | Playwright: no sideways scroll with 30 items and long names |
| T-MOB-06-3 | Playwright 1280x800: existing backlog behaviour green |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
