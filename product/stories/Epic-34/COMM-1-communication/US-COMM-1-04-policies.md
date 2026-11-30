# US-COMM-1-04 — Policies: time limits, quiet hours, fallback person, topics

**Epic:** COMM-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built, pushed to Xano workspace 1 and proven live on 2026-11-29 (founder's yes). Screen waits for story 06
**Depends on:** story 00 (decisions D-4, D-8)

## Description

Rules say **what** and **how urgent**. Policies say what "urgent" means for this business. They are
tuning, so they live in settings, not in a map version, and can change any day without publishing.

This story also adds the one switch that turns the whole feature on for an account. It is off by default.

## User story

**As** an admin, **I want** one page where I set how fast people must respond, when not to disturb them, and who catches what nobody owns, **so that** the rules fit how my team works.

## Acceptance criteria

```gherkin
Scenario: off by default
  Given an account that has never opened the page
  Then communication is off and nothing in this epic runs for it

Scenario: switching on needs a fallback person (principle P-3)
  When an admin switches communication on with no fallback person chosen
  Then it is refused with "Choose who is told when nobody else can be"

Scenario: time limits
  Then each urgency has a time limit the admin can change: now 15 minutes, today 4 hours, this week 2 days (defaults)
  And a limit must be between 5 minutes and 14 days, and now ≤ today ≤ this week

Scenario: quiet hours
  When quiet hours are 9 pm to 7 am in the account's time zone
  Then "today" and "this week" notifications opened in that window are held until 7 am
  And "now" notifications are never held
  And a held notification's deadline starts when it is released

Scenario: hourly cap
  Then one person receives at most N pushes an hour on outside pipes (default 12)
  And anything over the cap waits in their in-app list and is recorded with reason R-11

Scenario: topics
  When an admin adds the topics "stock" and "schedule"
  Then map owners can pick them on a rule
  And a topic used by any published rule can be archived but not deleted

Scenario: only an admin
  When a member who is not a team admin calls any settings endpoint
  Then it is refused

Scenario: every change is recorded
  Then each save writes who, when, and the before and after values
```

## Design

- Tables `comm_setting` (one row per account) and `comm_topic`. Both new.
- One reader `comm/policy_for(account)` returns the settings with defaults filled in. Nothing else reads the table.
- The time zone: use the account's if one exists (story 00 item 13), else a field on `comm_setting`, default UTC, with a visible warning until it is set.
- Screen: a "Policies" section on the Channels page (story 06).

## Counter-measures

| Risk | Prevention |
|---|---|
| An optional number arrives as `0` and wipes a limit | Each number is sent with a `has_x` flag, or read from the raw body with `\|has` |
| A decimal column defaults to `0`, read as "0 minutes" | `comm/policy_for` treats 0 as "not set" and returns the default; limits are stored as whole minutes (int), validated ≥ 5 |
| Quiet hours cross midnight, or a daylight-saving change | Stored as two local times; a pure function `comm/is_quiet(now, tz, from, to)` with a twin and fixtures across midnight and both clock changes |
| "Today" is tomorrow in UTC (Epic-27 F-8) | Every time rule goes through the account time zone in that one function |
| The fallback person leaves the team | A daily check: if the fallback person is inactive, a Health issue is raised and pushes go to the account owner |
| Two admins save at once | Unique index on (account); last save wins; both are in the change record |
| Changing a limit rewrites deadlines already running | Deadlines are stamped on the notification when it opens. A change affects new notifications only. Stated on the screen |
| The cap hides something urgent | "now" urgency is exempt from the cap |

## Governance

- **Errors:** `E-COMM-010` off · `011` no fallback person · `012` not an admin · `018` time limit, quiet time, zone or cap out of range (was 013: 013 and 014 were already taken by rule checks in story 02) · `019` topic in use (was 014) · `025` topic id or name not allowed, or duplicate (new).
- **Events:** `comm.setting.changed` (before and after, no secrets), `comm.topic.added`, `comm.topic.archived`.
- **Delete behaviour:** settings are never deleted. Topics are archived once used.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-04-1 | Default is off; nothing runs |
| T-COMM-04-2 | Cannot switch on without a fallback person |
| T-COMM-04-3 | Limits: defaults, range, ordering |
| T-COMM-04-4 | Quiet hours: across midnight, both clock changes, "now" never held |
| T-COMM-04-5 | Omitted fields keep their old values (no `0` or `""` overwrite) |
| T-COMM-04-6 | Non-admin refused on every endpoint |
| T-COMM-04-7 | Topic in use cannot be deleted, can be archived |
| T-COMM-04-8 | Change record has before and after |
| T-COMM-04-9 | Backend and app twins of `is_quiet` agree on all fixtures |

## Build notes (2026-11-29)

- **Tables (new, pushed):** `comm_setting` (192, unique on account) and `comm_topic` (193, unique on account + key). No existing table touched.
- **Functions (live):** `communication/policy_for` 574 (the one reader), `is_quiet` 575, `assert_admin` 576 (owner or admin via `usr/account_rank`, else E-COMM-012), `topics` 577, `validate_policy` 578, `add_topic` 579, `archive_topic` 580 (archive, or delete when no published rule uses it), `save_policy` 581 (the one writer). `ops/error_catalog` (69) updated with the six codes.
- **Endpoints (live, group journey-map):** GET and PUT `communication/settings` (715, 716), GET and POST `communication/topics` (717, 718), POST `communication/topics/{topic_id}/archive` (719), DELETE `communication/topics/{topic_id}` (720). Settings and topic writes are admin-only; the topic list is readable by any member so map owners can pick one.
- **App twin:** `policyRules.ts` + `policyFixtures.json` + `policyRules.test.ts` (48 tests).
- **Decision made on the way:** the time zone database does not refuse an invented zone ("Mars/Base" formatted as UTC), so a zone is valid only if it is on a fixed list of 50 supported zones, held in both twins (`TIME_ZONES`, and a list inside `validate_policy`). Keep both in step.
- **Not in this story:** the Policies screen (it lives on the Channels page, story 06) and the topic picker in the rule editor. The rule editor still takes a free short id; making it a dropdown of the account's topics is a small change for story 06 or a follow-up.

## Test Results

| Check | Result |
|---|---|
| App: `policyRules.test.ts` | **48 / 48 pass** (15 limit cases, 5 switch-on cases, 20 quiet-hour cases, 3 policy_for cases, omitted keys, change record, backend file checks) |
| App: whole `npm test` | **1430 / 1430 pass**; `tsc --noEmit` clean |
| T-COMM-04-3 / -5 live: `validate_policy` | 12 golden cases through the live function, **all match the app twin** (range 5 to 20160, not a whole number, now <= today <= week, hour 24, cap 0, invented zone refused, real zone accepted, on needs fallback, clearing it while on refused, switching off allowed) |
| T-COMM-04-4 / -9 live: `is_quiet` | 14 golden cases, **all match**: across midnight, start inclusive and end exclusive, "now" never held, spring-forward (01:30 CST, 03:30 CDT, 06:59, 07:00) and fall-back (both 01:30s, 07:00 CST), same instant in UTC and Chicago, daytime window, from = to |
| T-COMM-04-5 live: omitted fields keep their value | Saved `{hourly_cap: 5, timezone}` then `{limit_today_minutes: 480}`: cap and zone kept; the columns never set stayed **0 / ""** in the table (so "never set" is still visible) |
| T-COMM-04-2 live: needs a fallback person | `{enabled: true}` refused, "Choose who is told when nobody else can be. (E-COMM-011)" |
| T-COMM-04-6 live: admin only | `assert_admin` refuses an unknown user (Access Denied) and accepts the account owner. Every write endpoint calls it first |
| T-COMM-04-7 live: topics | Added "Stock" stored as `stock`; the same key again refused (E-COMM-025); archived (hidden from the default list, kept with `include_archived`); an unused topic deleted |
| T-COMM-04-8 | `save_policy` logs `comm.setting.changed` with the list of changes (field, before, after) and who. Written, not read back from the event table in this run |
| **Not run** | (a) real HTTP calls to the six endpoints (they are thin: they call the functions above; no test token without handling a password); (b) deleting a topic that a **published** rule uses (needs a published version carrying a topic; the in-use scan is written but not exercised); (c) a non-admin **member** (only an unknown user was tried); (d) the fallback-person-on-this-team check with a real user; (e) the daily "fallback person left" Health check from the counter-measures (belongs with the worker, story 08); (f) `workflow_tests/1-12` and Playwright |

Test data: a throwaway settings row on account id 99999 and one topic were created and **deleted** afterwards. Nothing on a real account was changed.
