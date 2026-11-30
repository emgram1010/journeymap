# US-TEAM-1-02 — A team's destination on each pipe

**Epic:** TEAM-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live on Xano (2026-11-30). Screen built, not uploaded or opened in a browser
**Depends on:** story 01, COMM-1 (pipes, addresses, the directory pick-list). **Read with:** `epic.md`.

## Description

For each connected outside pipe, an admin picks where a team is reached (a Slack channel today; a group or list on a
later pipe). The page also shows which team members have no address on that pipe, so nobody is missed without
anyone noticing. This story only STORES and SHOWS the destination. Using it when a rule names a team is story 03.

Pipe-agnostic: one row per (team, pipe kind). Nothing in the team code names a pipe; the pick-list for a pipe's
places comes from that pipe's own screen code.

## User story

**As** an admin, **I want** to say where each team is reached on each pipe, **so that** a message for the team lands in the right place.

## Acceptance criteria

```gherkin
Scenario: set a destination
  Given a pipe is connected
  When an admin sets the destination for "Inventory" on that pipe
  Then the Teams page shows it under the team, and a reload shows the same

Scenario: change and remove
  When an admin sets another destination for the same team and pipe
  Then it replaces the first (one per team and pipe)
  And removing it is safe to repeat

Scenario: a pipe that is not connected
  When an admin sets a destination on a pipe that is not connected
  Then it is refused in plain words (E-COMM-020) and nothing is saved

Scenario: not a usable destination
  When the destination is empty, a web link, or longer than 200 characters
  Then it is refused (E-COMM-022) and what the admin typed stays

Scenario: who is missing
  Given "Inventory" has three members and one has no address on the pipe
  Then the team shows that person as having no address on that pipe

Scenario: one account only, admin only
  Then a non-admin is refused (E-COMM-012) and a team of another account answers "not found" (E-TEAM-003)
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A team becomes Slack-only | One row per (team, pipe kind); no pipe column; a test greps the team code for any pipe name |
| A destination on a pipe that is later disconnected | Kept, shown greyed as "pipe not connected"; never silently deleted |
| A pasted web link instead of an id | Same check as addresses and routes (`communication/validate_address`, E-COMM-022) |
| Two admins save at once | Unique (team, pipe); the second write patches the same row |
| A team of another account is changed | The team is looked up inside the caller's account first (E-TEAM-003) |

## Governance

- **Table (new):** `team_destination` (account, team, channel_kind, destination, updated_by). Unique (team, channel_kind). No existing table changed.
- **Errors:** E-COMM-020 pipe not connected, E-COMM-022 not a usable destination, E-TEAM-003 team not found, E-COMM-012 not an admin. No new codes.
- **Events:** `team.destination_set`, `team.destination_removed`, `team.destination_rejected` (ids only).
- **Delete behaviour:** a destination row is deleted on remove (the event keeps the history); an archived team keeps its rows.

## Tests (write first)

| ID | Test |
|---|---|
| T-TEAM-02-1 | Set: pipe connected check, destination check, upsert on (team, pipe), event |
| T-TEAM-02-2 | Remove is safe to repeat, logged only when something was removed |
| T-TEAM-02-3 | Table unique per (team, pipe kind); team state returns destinations |
| T-TEAM-02-4 | Endpoints admin only, account from the login |
| T-TEAM-02-5 | No pipe name in team code |
| T-TEAM-02-6 | Client rules: who has no address on a pipe |
| T-TEAM-02-7 | The Teams screen shows destinations and missing addresses |

## Build notes and Test Results (2026-11-30, Sonnet 5.5)

- **Table (live):** `team_destination` (204), unique per (team, pipe kind). **Functions (live):** `team/set_destination` (653), `team/remove_destination` (654); `team/state` (652) now returns each team's destinations. **Endpoints (live, admin only):** `POST team/destination` (745), `POST team/destination/remove` (746).
- **Screen:** each team card shows, per connected pipe, where the team is reached (pick-list of places when the pipe can list them, a text box for an id otherwise), Save and Remove, and who on the team has no address on that pipe. The pick-list code lives in `communication/channels/destinationChoices.ts`; the Teams screen names no pipe.
- **Tests:** `teams.test.ts` 16 of 16; whole `npm test` 1596 of 1596; `tsc` clean.
- **Live, on test account 3:** pipe not connected refused (E-COMM-020); with a test pipe row on: set works; a web link refused (E-COMM-022); another account's team answers not found; a second save replaces the first; state shows the destination; remove works and a second remove changes nothing. Test team and test pipe row deleted.
- **Not tested:** the screen in a browser; the endpoints over real HTTP as a non-admin.
- **Difference from the epic:** the epic said "the team's topics route there". That use moves to story 03, where a rule naming a team decides what is sent to the team's place. This story only stores and shows it.
