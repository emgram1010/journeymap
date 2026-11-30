# US-TEAM-1-08 — Final review by a higher model

**Epic:** TEAM-1 · **Size:** S · **Model:** Fable 5.2 · **Status:** ✅ Review done (2026-11-30, read-only). Fixes wait for the founder's yes
**Depends on:** stories 01–05 built and live.

## Description

A higher model reviews everything TEAM-1 added, read-only first, with a written report to the founder. Fixes are made
only after the founder has read it.

## Acceptance

```gherkin
Scenario: the review is written down
  Then the founder gets a short report: what is fine, what is risky, what was fixed, what is left
  And nothing is changed on the real account without the founder's yes
```

---

# Review report (2026-11-30, Fable 5.2)

**Verdict: safe to use.** No way was found for one account to see or change another's teams, no way for a non-admin
to change anything, and nothing that sends a message to the wrong business. Seven things should be tidied; two of
them before Communication is switched on for the real account.

## How it was reviewed

- Read every TEAM-1 file again from scratch: 9 team functions, 8 endpoints, 3 tables, the 7 changed communication
  functions, the publish gate, the 3 screens, the tests.
- **Closed two "not tested" gaps from stories 01–02, over real HTTP:**
  - No login → 401 on `GET /team`.
  - A member without the maps module (test user 6) → all 8 team endpoints refused (403).
  - A test admin (user 7, account 4, module granted for the test and removed after): full path worked — list, create,
    taken id (E-TEAM-002), bad id (E-TEAM-001), add member, add twice (no-op), a person of another account
    (E-TEAM-004), remove, archive.
  - **Tenancy:** that admin tried to rename, archive, add to, and set a place on the REAL account's teams (ids 6, 7):
    every call answered "not found" (E-TEAM-003). The real teams were untouched.
- Route check: no older endpoint in the group collides with `team`, `team/...` (the CLAUDE.md routing trap).
- Test rows deleted (team 8, the module grant). Nothing on account 2 was changed.

## What is fine

| Area | Finding |
|---|---|
| Tenancy | Every team read and write is scoped by the caller's own account on the server; the browser never sends an account |
| Admin only | Every endpoint runs the admin check first; over HTTP a non-admin is refused before anything is read |
| Rules | A rule stores `team:<key>`, never a person. Same shape check in the app and on the server (run live, 4 cases agree) |
| Who is told | Members at the moment of the event, in the job's account, minus whoever caused it; empty / archived / unknown team → fallback person (R-05) |
| Publish | A rule naming a missing or archived team is refused at Publish version (E-TEAM-005); map 193 still passes |
| Pipe-agnostic | No pipe is named in any team function, table or the Teams screen; one row per (team, pipe kind) |
| Retry | A held or failed team message goes back to the team's place (the gap Opus found and fixed is really fixed) |
| Old rules | step_performer, next / previous and plan_admins behave exactly as before (checked live) |

## Findings (most important first)

| # | Finding | Why it matters | Fix (size) |
|---|---|---|---|
| F-1 | **Account 2 has no fallback person set** (fallback = 0) | If a team is ever empty or archived, the rule tells NOBODY (R-05 with no fallback). Same for a step with no owner | Founder picks one in Settings → Channels before switching Communication on (no code) |
| F-2 | **A switched-off (deactivated) person in a team is still told** | The epic promised they would be ignored. They keep getting notices and Slack mentions. The same is true today for a deactivated admin under "plan admins" | `resolve_audience` drops people whose `user_status` is inactive, for every audience (small, Opus-level care: it touches the matcher) |
| F-3 | **Every time a non-admin opens a Communication cell, a "refused" warning is logged** | The rule editor asks for the team list through the admin-only door; the refusal is logged at `warn`. Health fills with noise, and the non-admin sees no teams | Add a small read-only "team names" endpoint (key + label only) for anyone in the account with the maps module; the editor uses it (small) |
| F-4 | **A fallback notice still lands in the archived / empty team's channel** | `place_for_notification` does not check `archived` or whether the recipient is the fallback person. The fallback person is told, but the post appears in the team's place | Use the team place only when the team is active and the notice is not a fallback (`no_owner` false) (small) |
| F-5 | **The map editor's checklist does not show the team problem** | The server refuses at Publish version (correct), but the on-screen checklist stays green until then, because the app's copy of the check is not given the team list | Pass the active team keys to `communicationFindings` in `App.tsx` (uses F-3's endpoint) (small) |
| F-6 | **Teams screen: after Save, the place box jumps back to "Pick a place…"** | The saved place is shown in the label ("now: #x") but the box looks empty; confusing, not harmful | Clear the draft instead of setting it to empty (one line) |
| F-7 | Small things | (a) a team name accepts HTML tags (shown safely escaped; other names in the product refuse them); (b) two admins creating the same id at the same instant: the second gets a raw database message instead of E-TEAM-002; (c) an empty name over HTTP says "Missing param: label"; (d) the refusal text says "communication settings" on the Teams page; (e) R-05's trace line does not name the team; (f) the "this stage tells X about 4 things" warning does not count team rules | Tidy together (small) |

## Design choices to confirm (not bugs)

| # | Choice made | Alternative |
|---|---|---|
| D-1 | **One post per member in the team's place** (3 members = 3 posts in the job's thread, each mentioning one person) | One post per team mentioning everyone. Quieter in Slack; needs a change in how a notification is delivered (medium, Opus) |
| D-2 | **Archiving a team that a published rule uses is allowed**; its messages go to the fallback person until the map is fixed | Refuse the archive and list the maps that use it (the epic's first idea). Needs a scan of published versions (medium) |
| D-3 | **An AI member in a team is "told" like a person** (an in-app notice nobody reads; no Slack) | Skip AI members for team rules until story 13 (agents as recipients) |
| D-4 | Team endpoints sit behind the **maps module** (the group's rule) | Fine today: both real admins have it. An admin without the maps module could not open Settings → Teams |

## Still not tested (needs the founder)

- The three screens in a browser (Teams page, the rule editor's team list, Why not? teams line): needs `emgram-2026-11-30-teams2.zip` uploaded.
- A real turnaround job telling the Inventory team: needs map 193 switched (10 dropdowns), Publish version, and Communication on.

## Recommendation

1. Fix F-2, F-3, F-4, F-5, F-6 and F-7 now (one sitting; F-2 and F-4 on Opus or higher).
2. Founder: set the fallback person (F-1) when switching Communication on.
3. Decide D-1 (one post per team) after seeing the first real messages in Slack; leave D-2 to D-4 as they are.
