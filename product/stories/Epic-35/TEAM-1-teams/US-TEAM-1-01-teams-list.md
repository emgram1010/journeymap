# US-TEAM-1-01 — Teams list

**Epic:** TEAM-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live on Xano (2026-11-30). Screen built and zipped, not uploaded; Opus review not needed (Sonnet story); frontend untested in a browser
**Depends on:** COMM-1 (admin check, events), AIM-1 (AI members). **Read with:** `epic.md`.

## Description

An admin can create teams (Customer service, Inventory…), rename them, archive them, and put people and AI
members in them. A person can be in several teams. Nothing is sent by a team yet: this story only records who
belongs where. Rules that name a team arrive in story 03.

Generic: any names, any number of teams. The founder's two (Customer service, Inventory) are an example.

## User story

**As** an admin, **I want** to list the teams in my business and who is in each, **so that** messages can later go to the right group.

## Acceptance criteria

```gherkin
Scenario: create a team
  When an admin creates "Inventory" with the id "inventory"
  Then it appears in the list with no members
  And the id never changes, only the name can

Scenario: add and remove members
  When an admin adds Nick, Rochelle and the owner to "Inventory"
  Then the list shows three members
  And adding Nick again changes nothing
  And Rochelle can also be in "Customer service"

Scenario: an AI member in a team
  When an admin adds an AI member to a team
  Then it is shown as an AI member
  And its allowed actions do not change

Scenario: only people of this account
  When someone adds a person from another account
  Then it is refused in plain words and nothing is saved

Scenario: archive, never delete
  When an admin archives a team
  Then it leaves the active list but stays readable, and can be brought back

Scenario: admin only, one account only
  Then a non-admin is refused (E-COMM-012) and nobody sees another account's teams

Scenario: reload
  Then a full reload shows exactly what is stored
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A team id is renamed and later rules break | The id (key) is fixed at creation; only the label changes |
| A person from another account is added | The server checks the person's account, never the browser's word |
| A team is deleted and old traces lose meaning | No delete: archive only |
| An AI member gains powers by joining | A team only decides who is TOLD; `ai_member_profile` is untouched (a test greps it) |
| The same person is added twice (a double click) | Unique index on (team, user); the second add is a no-op, not an error |
| A Slack-only design sneaks in | No pipe name anywhere in the team functions (a test greps) |

## Governance

- **Tables (new):** `team` (unique account + key), `team_member` (unique team + user). No existing table changed.
- **Errors (catalogued):** E-TEAM-001 team name or id not valid · E-TEAM-002 team id already used · E-TEAM-003 team not found · E-TEAM-004 person not in this account. Not an admin reuses E-COMM-012.
- **Events:** `team.created`, `team.renamed`, `team.archived`, `team.restored`, `team.member_added`, `team.member_removed` (ids only).
- **Delete behaviour:** teams are archived; a member row is deleted on remove (the event keeps the history).

## Tests (write first)

| ID | Test |
|---|---|
| T-TEAM-01-1 | Key and name rules (client twin = server) |
| T-TEAM-01-2 | Create, rename (key fixed), archive and restore |
| T-TEAM-01-3 | Add / remove member; double add is a no-op; one person in two teams |
| T-TEAM-01-4 | Person of another account refused |
| T-TEAM-01-5 | AI member can be added; AIM-1 profile untouched |
| T-TEAM-01-6 | Endpoints admin only, account from the login |
| T-TEAM-01-7 | No pipe name in team code |
| T-TEAM-01-8 | The Teams screen loads from the server and shows members and AI marks |

## Build notes and Test Results (2026-11-30, Sonnet 5.5)

- **Tables (live):** `team` (202), `team_member` (203).
- **Functions (live):** `team/state`, `create`, `rename`, `archive`, `add_member`, `remove_member`. **Endpoints (live, admin only, journey-map group):** `GET team`, `POST team`, `POST team/rename`, `POST team/archive`, `POST team/member`, `POST team/member/remove` (static paths; no dynamic route beside them).
- **Screen:** Settings > Teams (`teams/TeamsPage.tsx`, menu item Teams, admin only): create (the id is suggested from the name, fixed once created), rename, archive and bring back, add and remove members with AI members marked "(AI member)".
- **Errors catalogued (app):** E-TEAM-001..004. Not added to the server copy `ops/error_catalog` (same reason as E-COMM-032: it is never logged as an error code to look up).
- **Tests:** `teams.test.ts` 9 of 9; whole `npm test` 1589 of 1589; `tsc` clean.
- **Live, on test account 3:**
  - create "Inventory" and "Customer service"; a taken id refused (E-TEAM-002); a bad id refused (E-TEAM-001).
  - add the one test user to both teams; a second add changed nothing (already_member); one person in two teams works.
  - a person from another account refused (E-TEAM-004); another account's team answers not found (E-TEAM-003).
  - rename (key unchanged), archive, bring back; remove a member, removing again changed nothing.
  - on the founder's real account (read only): Copilot and Eli Claude are marked as AI members; the five humans are not.
  - test data on account 3 deleted.
- **Not tested:** the screen in a browser; the endpoints over real HTTP as a non-admin (each calls `communication/assert_admin` first, like the others); a clash with a pre-existing live route named `team/...` in the journey-map group (none in the repo).
