# TEAM-1 — Teams: who does what, who hears about what, and where

**Epic ID:** TEAM-1
**Status:** 🟢 Stories 01–04 built and live; 05 teams live, map 193 switch waits for the founder; 08 final review done (report in US-TEAM-1-08; fixes wait for the founder). (Approved 2026-11-30, T-1 to T-4.)
**Size:** M (five MVP stories, two deferred)
**Model:** Sonnet 5.5 by default · **Opus 5.5** for story 03 (rules that name a team) and a review after it.
**Depends on:** COMM-1 (rules, topics, routes, Slack pipe), AIM-1 (AI members), SAFE-1 (`usr/account_rank`).
**Read first:** this file, then `../../Epic-34/COMM-1-communication/epic.md` §2.

---

## 1. Goal

**Pain:** Emgram knows who is an admin and who is on each step, but not which part of the business each
person belongs to. Customer service (Rochelle, Gladys, Paris) and the turnaround / inventory side (Nick,
Rochelle, the owner) are not written down anywhere. So a map rule can only say "the person on the step" or
"the admins", and Slack routes can only say "this topic goes to that channel".

**Win:** an admin says once which **teams** the business has and who is in each (people and AI agents). From
then on a map rule can say "tell the Inventory team", a team has its own destination on each connected pipe (a
Slack channel today; a Telegram group, a WhatsApp group or an email list later), and the Channels page shows who
should be in each team's place.

**Pipe-agnostic by rule (founder, 2026-11-30):** nothing in TEAM-1 names a pipe. A team's destination is stored per
pipe kind, exactly like COMM-1's addresses and topic routes, so removing Slack or adding another pipe changes no
team, rule or map.

*Rochelle, Gladys, Paris, Nick and the two teams are the founder's example. The design is generic: any number of
teams, any names, a person in several teams, an AI agent in a team.*

## 2. What already exists (checked 2026-11-30, reuse it)

| Thing | Where | What TEAM-1 does with it |
|---|---|---|
| Account rank (owner / admin / member) | `usr/account_rank`, `user.role` | Unchanged. Only admins manage teams |
| AI members and their job description | `ai_member_profile` (AIM-1): purpose, allowed actions, plans | An AI member can be added to a team like a person. Its allowed actions do NOT change |
| Map roles (rows in a map, e.g. "Warehouse Operations", "Customer Service") | `journey_lens` | Kept separate: a map row is a role IN a process; a team is a group IN the business. Story 05 (deferred) may link them |
| Topics and Slack routes | `comm_topic`, `comm_topic_route` (COMM-1) | A team can own topics; its channel becomes the route for them |
| Rule audiences | `communication/rule_catalog` (COMM-1): step_performer, next / previous, plan_admins | One audience is added: `team` with a team key |
| People's Slack ids | `comm_address` (COMM-1) | Used to show who is (and is not) in the team's Slack channel |

## 3. The shape

```
 TEAM (per account)        name, key, topics it owns (optional), a destination per connected pipe (optional)
   └─ MEMBERS              people and AI members of the same account; a person can be in many teams

 RULE in a map             "when blocked, tell team:inventory, today, to resolve"
   └─ at match time        team members (minus whoever caused the event) are the recipients
                           nobody in the team -> the fallback person (R-05, as today)

 ROUTE                     the team's channel = the route for the team's topics (one place to set it)
```

## 4. Stories (MVP)

| # | Story | Model |
|---|---|---|
| 01 | **Teams list** — create, rename, archive a team; add and remove members (people and AI members); a person can be in several teams. Settings > Teams, admin only | Sonnet |
| 02 | **A team's destination on each pipe** — for each connected pipe, pick the team's place (a Slack channel today); the page lists members with no address on that pipe. Using the place when a rule names a team is story 03 | Sonnet |
| 03 | **Rules can name a team** — new audience `team:<key>` in the rule editor; the matcher resolves it to the team's members at the moment of the event; a team with no members falls back (R-05); the publish check refuses a rule naming an archived or unknown team | **Opus** |
| 04 | **Support and maps** — "Why not?" shows "not in the team" and "the team is empty"; the Communication maps (M-2, M-5, M-6) and SUPPORT.md mention teams | Sonnet |
| 05 | **Turnaround uses it** — teams Customer service and Inventory set up for the real account (founder's list), map 193's "plan admins" rules switched to `team:inventory` after the founder's yes, then Publish version by a person | Sonnet |

| 08 | **Final review by a higher model** (Fable 5.2, else Opus) — read-only report on everything TEAM-1 added; fixes after the founder has read it | Fable / Opus |

**Deferred:** 06 **Access by team** (who can see which maps, jobs and reports) — bigger, needs its own design and an
Opus review. 07 **Emgram adds people to a pipe's channels itself** — per pipe (for Slack: the permission
`channels:manage`, with the founder's yes).

## 5. Acceptance (the whole epic)

```gherkin
Scenario: a team exists and has members
  Given an admin creates the team "Inventory" with Nick, Rochelle and the owner
  Then the team list shows it with three members
  And Rochelle can also be in "Customer service"

Scenario: a rule tells a team
  Given a published rule on a stage "when blocked, tell team:inventory, now, to resolve"
  When Nick blocks that step
  Then Rochelle and the owner each get one notice, and Nick does not (he caused it)

Scenario: the team's destination on a pipe
  Given the team "Inventory" has the destination #item-turnaround on the Slack pipe
  Then the team's topics are routed there on that pipe
  And the page lists any member with no address on that pipe

Scenario: another pipe changes nothing else
  Given a second pipe is connected (for example email)
  When the team "Inventory" is given a destination on it
  Then its notices also go there, and no team, rule or map was changed

Scenario: nothing breaks for existing rules
  Then every rule that names step_performer, next / previous or plan_admins works exactly as before

Scenario: support can explain it
  When a person was not told because they are not in the named team
  Then "Why not?" says so in plain words, with who fixes it (an admin, Settings > Teams)
```

## 6. Counter-measures

| Risk | Prevention |
|---|---|
| A rule names a person by the back door | A team is a group, not a person; the rule names the team key, never a member |
| Teams and map roles get confused | Different names and screens; story 05 is where they may be linked, and only if the founder wants it |
| A team key is renamed and old rules break | Keys never change after creation (the label can); archiving a team used by a published rule is refused with the list of maps that use it |
| An AI member gains powers by joining a team | Team membership only decides who is TOLD; what an AI may DO stays in its AIM-1 profile |
| A rule tells a whole big team about every small thing | The rule editor shows the team size; the hourly cap (COMM-1) still applies per person |
| Membership changes mid-job | Resolved at the moment of the event (like the plan's step owner today), and the trace records who was in the team then |
| A deleted user stays in a team | Membership rows of a deleted or deactivated user are ignored at match time and flagged on the Teams page |
| Channel membership on a pipe drifts | Emgram shows who should be in the team's place; adding people stays manual until story 07 |
| A team quietly becomes Slack-only | A test greps TEAM-1's code for any pipe name, like COMM-1's T-COMM-GATE-1 |

## 7. Governance

- **Tables (new, additive):** `team` (account, key, label, archived), `team_member` (team, user, added_by), `team_destination` (team, channel_kind, destination) - one row per pipe, never a Slack column. Unique (account, key) and (team, user). No change to any existing table.
- **Errors (new codes, catalogued in both places):** not an admin (reuse E-COMM-012), team key taken, team not found, archive refused (team used by a published rule), member not in this account.
- **Events:** `team.created`, `team.renamed`, `team.archived`, `team.member_added`, `team.member_removed`, `team.channel_set`. Ids only.
- **Delete behaviour:** a team is archived, never deleted, so old traces keep their meaning.

## 8. Decisions for the founder (before story 01)

| # | Question | Recommendation |
|---|---|---|
| T-1 | Call them "Teams"? (other words: Roles, Departments) | **Teams** — plain, and "role" already means the rows in a map |
| T-2 | Start with communication only, and do access by team later (story 06 deferred)? | **Yes** — communication is what is needed now; access needs its own design |
| T-3 | Should Emgram add people to a pipe's channels itself (for Slack it needs `channels:manage`)? | **Not now** — show who is missing; add it later if keeping channels in step by hand is a chore |
| T-4 | First teams for Blooming: Customer service = Rochelle, Gladys, Paris; Inventory = Nick, Rochelle, the owner? | Confirm the lists (story 05) |
