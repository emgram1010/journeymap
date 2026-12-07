# US-MOB-1-09 — People on a phone

**Epic:** MOB-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built 2026-12-06 (Playwright and live writes not run — see epic §12)
**Depends on:** 01, 02. **Read with:** `components/AgentsPopover.tsx`, the agent branch of `EditModal.tsx`.

## Description

Added 2026-12-06 (founder: "be able to add users"). On site, a scheduler brings in a temp, a subcontractor or
an AI agent. "People" in the "⋯" menu opens a full-screen list of everyone in the plan with show / hide, and
**Add person**, which opens the existing agent dialog (name, person or AI, colour, capacity, login). Tapping
a person edits them. No new rules: the same dialog and save path as the desktop's Agents popover.

Inviting a brand-new *login* to the account is "Manage users" (`/team`), already in the app menu; this story
links to it rather than copying it.

## User story

**As** a scheduler on site, **I want** to add someone to the plan from my phone, **so that** I can give work to a person who just joined the job.

## Acceptance criteria

```gherkin
Scenario: see who is in the plan
  When the scheduler opens "⋯" then "People"
  Then every person and AI agent in the plan is listed with a show / hide switch

Scenario: add a person
  When they tap "Add person", type a name, set capacity and save
  Then the person is in the plan and gets a chip on the day view

Scenario: edit a person
  When they tap a person
  Then the existing edit dialog opens full screen

Scenario: a new login
  Then the list has a link "Invite someone to the account (Manage users)"

Scenario: a refused save keeps the typing
  Then the dialog stays open with the server's message
```

## Counter-measures

| Risk | Prevention |
|---|---|
| Two ways to add a person with different rules | The phone opens the same `handleOpenAddAgentModal` / `handleOpenEditAgentModal` flow |
| Hiding everyone leaves an empty day view with no way back | The empty state says "Everyone is hidden" with "Show all" |

## Governance

- **Tables, endpoints, errors:** none new. **Events:** existing agent events gain `surface: "phone"`.

## Tests (write first)

| ID | Test |
|---|---|
| T-MOB-09-1 | Playwright 375x812: People list, add person opens the agent dialog, it fits |
| T-MOB-09-2 | Unit: hidden people get no chip; "Everyone is hidden" state |

## Test Results

Built with stories 01–09 in one pass on 2026-12-06. Results, gaps and differences: `epic.md` §12.
