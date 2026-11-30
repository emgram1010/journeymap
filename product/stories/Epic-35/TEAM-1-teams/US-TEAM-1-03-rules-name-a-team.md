# US-TEAM-1-03 — Rules can name a team

**Epic:** TEAM-1 · **Size:** M · **Model:** Opus 5.5 · **Status:** ✅ Built and live on Xano (2026-11-30, Opus). Rule editor built, not uploaded or opened in a browser
**Depends on:** stories 01–02, COMM-1 (rules, matcher, delivery, publish check). **Read with:** `epic.md`.

## Description

A Communication rule can say "tell **the Inventory team**" instead of only "the person on the step" or "plan
admins". The rule stores the team's fixed id (`team:inventory`), never a person. When the event happens, the team's
members AT THAT MOMENT are told (minus whoever caused the event). Nobody in the team, or a team that is gone or
archived, means the fallback person is told (R-05), exactly like any other empty audience. When the team has a place
on a pipe (story 02), the message goes there first; then the topic route; then the person's own address.

Publish version refuses a rule that names a team that does not exist or is archived (E-TEAM-005).

## User story

**As** an admin, **I want** a map rule to tell a whole team, **so that** the right group hears about it without me listing people in every map.

## Acceptance criteria

```gherkin
Scenario: a rule tells a team
  Given a published rule "when blocked, tell team:inventory, now, to resolve"
  And Inventory has Nick, Rochelle and the owner
  When Nick blocks that step
  Then Rochelle and the owner each get one notice, and Nick does not

Scenario: the team's place on a pipe
  Given Inventory has a place on a connected pipe
  When the rule fires
  Then the message goes to that place, even for a member with no address of their own

Scenario: an empty, unknown or archived team
  When the team has nobody in it, or is archived, or does not exist
  Then nobody in the team is told and the fallback person is (R-05)

Scenario: publish check
  When a person presses Publish version with a rule naming an unknown or archived team
  Then it is refused with E-TEAM-005 and the rule is named

Scenario: nothing else changes
  Then rules naming step_performer, next / previous or plan_admins work exactly as before
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A rule names a person through the back door | The audience is `team:<key>`; the shape is checked by both twins (same pattern) |
| Membership changes mid-job | Resolved at the moment of the event, like the step owner today |
| A member of another account is told | Team and members are looked up in the JOB's account, then the existing tenancy filter runs |
| The draft map is read at run time | The team place is read from the pinned VERSION's frozen rules, never the draft |
| A retry goes somewhere else than the first send | `retry_delivery` uses the same order as `deliver`; a test checks both files |
| An escalation lands in the team's channel | Escalations (escalated_from > 0) never use the team place |
| A pipe name sneaks into the core | The gate test (T-COMM-GATE-1) and a TEAM-1 test grep every file touched |

## Governance

- **Tables:** none new, none changed. Reads `team`, `team_member`, `team_destination`.
- **Errors:** E-TEAM-005 (new, app catalog): a rule names a team that does not exist or is archived. E-COMM-003 for a badly shaped team id.
- **Events:** none new; existing match / delivery events and traces cover it (R-05 when the team is empty).

## Tests (write first)

| ID | Test |
|---|---|
| T-TEAM-03-1 | The `team:<key>` shape, same in both twins (golden fixtures run live too) |
| T-TEAM-03-2 | The matcher resolves members in the job's account; archived = nobody |
| T-TEAM-03-3 | Nobody in the team falls back (R-05); the actor is dropped |
| T-TEAM-03-4 | Publish refuses an unknown or archived team (E-TEAM-005); older callers unchanged |
| T-TEAM-03-5 | Delivery and retry use the team place first, read from the pinned version |
| T-TEAM-03-6 | No pipe name in any touched file |
| T-TEAM-03-7 | The rule editor offers the active teams and keeps a missing one visible |

## Build notes and Test Results (2026-11-30, Opus 5.5)

- **Live (updated):** `communication/validate_rule` (566), `communication/resolve_audience` (584), `communication/gate_findings` (570), `pub/evaluate_gate` (94), `communication/deliver` (597), `communication/retry_delivery` (627). **Live (new):** `team/place_for_notification` (655).
- **App:** `ruleCatalog.ts` (team audience helpers, label "the Inventory team"), `ruleValidation.ts`, `gateFindings.ts` (optional `teamKeys`), `ruleFixtures.json` (+4 golden cases), `CommunicationCellEditor.tsx` ("A team" group under Tell), `errorCatalog.json` (E-TEAM-005).
- **Tests:** `teams.test.ts` 23 of 23; whole `npm test` 1607 of 1607 before the retry fix, 68 of 68 on the two affected files after it; `tsc` clean.
- **Live checks:**
  - `validate_rule` (server) agrees with the app on `team:inventory` (ok), `team:Inventory`, a 31-character id (both E-COMM-003), and `plan_admins` (unchanged).
  - `resolve_audience` on a test job (account 3): the team's member returned; unknown team → nobody; archived team → nobody; `plan_admins` unchanged.
  - `gate_findings`: unknown team blocked with E-TEAM-005, known team and `plan_admins` pass; without the team list (older callers) nothing changes.
  - Real map 193 (read only): still ready to publish, same single warning as before.
  - End to end on a test notification: `place_for_notification` found the team; `deliver` sent to the team's place (`TEAMPLACE1`) for a member with no address of their own (dummy pipe, so the send failed as expected). `retry_delivery` regression: not found still answers not found.
  - All test rows deleted (job, step, version, notification, deliveries, trace, team, member, place, test pipe).
- **Opus self-review:** found and fixed one real gap: a held or failed team message tried again ignored the team's place (went to the person's own address or was refused). Fixed in `retry_delivery`, with a test that keeps it in step with `deliver`.
- **Differences from the epic, and why:**
  - **Archiving a team used by a published rule is allowed**, not refused. A refusal needs a scan of every published version; instead the matcher falls back safely (R-05) and the next Publish version refuses the rule. Story 04 makes "Why not?" say so. Left for the final review (story 08).
  - **One message per member in the team's place** (each mentions its person), the same as topic routes do today. Three members means three posts in one job thread. One post per team is a later choice.
  - **Non-admins editing a map do not see the team list** (loading teams is admin only). A rule already naming a team still shows it.
  - The noise warning ("this stage tells X about 4 things") does not count team rules yet.
- **Not tested:** the rule editor in a browser; a real Publish version of a map with a team rule (story 05 does that on map 193 with the founder).
