# US-TEAM-1-05 — Turnaround uses it (the real teams)

**Epic:** TEAM-1 · **Size:** S · **Model:** Sonnet 5.5 (done on Opus 5.5) · **Status:** 🟡 Teams set up live; map 193's rules wait for the founder (owner-only save, then Publish version)
**Depends on:** stories 01–04. **Read with:** `epic.md`.

## Description

The founder's real teams are set up on account 2, and map 193 (item-turnaround) is pointed at the Inventory team
instead of "plan admins". The three Communication maps (382, 385, 386) gain the team sentences. A person publishes.

## Acceptance criteria

```gherkin
Scenario: the real teams exist
  Then account 2 has "Customer service" (Rochelle, Gladys, Paris) and "Inventory" (Nick, Rochelle, the owner)

Scenario: map 193 tells the Inventory team
  Given the founder changed "Tell" from plan admins to the Inventory team on map 193 and pressed Publish version
  Then a blocked step on a turnaround job tells Nick, Rochelle and the owner (minus whoever blocked it)

Scenario: the knowledge maps say the same as SUPPORT.md
  Then maps 382, 385 and 386 mention teams, and pass the publish check
```

## Done (2026-11-30, Opus 5.5)

- **Teams (live, account 2):** `customer-service` (id 6): Rochelle Castro, Gladys Castro, Paris Castro. `inventory` (id 7): Nick Castro, Rochelle Castro, Jav. Made by the Copilot AI member (user 28), so the events show an AI did it. No team place on any pipe yet (see the founder decision below).
- **Maps 382, 385, 386 (drafts updated):** 382 "Person found", 385 "The person", 386 steps 2 and 6 now say what a team rule does and how support checks it. `check_publish_ready`: all three ready, no blockers.
- **Map 193:** still `ready` with the new team check in the gate (same one warning as before). Its rules still say "plan admins".
- **Frontend:** `emgram-2026-11-30-teams2.zip` (Teams page with places per pipe, the rule editor's team list, Why not? teams line). Replaces `teams1`.

## Why map 193 is not switched yet

A Communication cell's rules are saved ONLY by `PUT journey_map/{id}/communication-cell/{cell}/rules`, which is
owner-only (the map's owner, the founder). The AI cell tools are refused on purpose (E-COMM-009), and the old
`update_actor_cell_fields` tool is no longer exposed. Writing the rows directly would skip that endpoint's checks
and log, so it was not done. The founder does it in the app (below): ten dropdowns, then Publish version.

## Founder steps (in order)

1. Upload `emgram-2026-11-30-teams2.zip` to Xano hosting.
2. Map 193 → Communication row → on each stage, the rules that say "Tell: plan admins" → pick "the Inventory team" (10 rules: s1 ×2, s2, s3 ×2, s4, s5, s6, s7, s8; leave the s4 "running long → the person on the step" and the s6 FYI as they are). Save.
3. Publish version on maps 193, 382, 385, 386.
4. Optional: Settings → Teams → Inventory → a place on Slack (for example #item-turnaround). Without one, team messages follow the topic routes already set (stock, schedule → #item-turnaround).

## Not tested

- A real turnaround job telling the Inventory team (needs steps 2–3, and Communication switched on for account 2).
- The screens in a browser.
