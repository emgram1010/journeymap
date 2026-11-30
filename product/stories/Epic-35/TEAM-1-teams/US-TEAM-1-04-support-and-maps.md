# US-TEAM-1-04 — Support and maps know about teams

**Epic:** TEAM-1 · **Size:** S · **Model:** Sonnet 5.5 (built on Opus 5.5) · **Status:** ✅ Built and live on Xano (2026-11-30). Panel built, not uploaded or opened in a browser; the in-app maps 382 / 385 / 386 are updated in story 05 with the founder
**Depends on:** story 03, COMM-1 story 09 (Why not?, reason catalog, SUPPORT.md). **Read with:** `epic.md`.

## Description

When a rule names a team, support must be able to answer "why didn't X hear about it?" without reading code.
"Why not?" now shows, for a person, which teams they are in today. The fallback reason (R-05) says a team can be
the cause (empty or archived) and how to fix it. The support playbook and the maps document explain teams.

## User story

**As** support (a person or an AI), **I want** "Why not?" to show a person's teams, **so that** I can tell at once whether a team rule should have reached them.

## Acceptance criteria

```gherkin
Scenario: a person not in the team
  When support asks "Why not?" for a person
  Then the answer says which teams they are in now, or "Not in any team now"

Scenario: an empty or archived team
  When a team rule found nobody
  Then the line says R-05 in plain words, naming a team as a possible cause and Settings > Teams as the fix

Scenario: one account only
  Then a person's teams are read inside the account asked about, never another

Scenario: the playbook and maps agree
  Then SUPPORT.md has a Teams section and a step 6b, and MAPS.md says what maps 382, 385 and 386 gain
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The three R-05 texts drift apart | The existing test (T-COMM-09-6) plus a TEAM-1 test check server, app and SUPPORT.md say the same |
| A person's teams leak across accounts | Read with `account_id == $input.account_id` on both tables (test checks) |
| "Settings > Teams" trips the no-pipe-name gate | The gate test now ignores that exact page name (it is a page, not the Teams pipe) |

## Governance

- **Tables:** none new, none changed. **Errors:** none new. **Events:** none new (explain.run already logged).

## Tests (write first)

| ID | Test |
|---|---|
| T-TEAM-04-1 | R-05 names a team as a cause, the same in all three places |
| T-TEAM-04-2 | Why not? shows the person's active teams, read in the account, read-only |
| T-TEAM-04-3 | SUPPORT.md and MAPS.md explain teams |

## Build notes and Test Results (2026-11-30, Opus 5.5)

- **Live (updated):** `communication/reason_catalog` (623, R-05 wording), `communication/explain` (624, `person_teams`). The AI tool `comm_trace` reads `explain`, so it gets the teams line with no change.
- **App:** `supportRules.ts` (R-05, `personTeamsText`), `CommunicationPanel.tsx` (the teams line under Why not?), `xano.ts` (type). **Docs:** `SUPPORT.md` (step 6b, Teams section, R-05 row), `MAPS.md` (what maps 382 / 385 / 386 gain). **Gate test:** ignores the page name "Settings > Teams".
- **Tests:** `teams.test.ts` 26 of 26; whole `npm test` 1610 of 1610; `tsc` clean.
- **Live, on test account 3:** a person in no team → `person_teams: []`; after joining "T4 Support" → `["T4 Support"]`; the same person asked about on account 2 → `[]` (no leak). Test team and member deleted.
- **Not tested:** the panel in a browser.
- **Left for story 05:** the same sentences in the in-app maps 382, 385 and 386 (drafts; a person publishes).
