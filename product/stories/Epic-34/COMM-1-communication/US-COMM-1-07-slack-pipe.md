# US-COMM-1-07 — The Slack pipe (outgoing only)

**Epic:** COMM-1 · **Size:** M · **Model:** Sonnet 5.5, Opus review · **Status:** ✅ Built and live on Xano (2026-11-30). Opus review done 2026-11-30, fixes live and re-tested. Frontend build not uploaded yet
**Depends on:** stories 06, 08, 09 (built last on purpose). Decisions D-1, D-2, D-4, D-7.
**Outward actions, each needs the founder's yes:** creating the Slack app, saving its key, sending any real message.

## Description

The first outside pipe. It takes a notification and an address and posts one message. It decides
nothing. If Slack is down, revoked or never connected, everything else in this epic still works.

**Slack is the first pipe, not the design.** Everything Slack-specific lives in `comm/pipe/slack/*`
and one settings panel.

**Before writing code:** read Slack's own current documentation and record in this file the exact
way to post a message, the limits, and what a failure looks like. What is written below about Slack
is **Assumed** from general knowledge.

## User story

**As** an admin, **I want** to connect our Slack once and map each person to their Slack name, **so that** notifications reach people where they already are.

## Acceptance criteria

```gherkin
Scenario: connect
  When an admin pastes the key and presses Connect
  Then Emgram checks it with Slack, stores it sealed, and shows "Connected to [workspace name]"
  And the key is never shown again, never logged, and never returned by any endpoint

Scenario: send test
  When the admin presses Send test
  Then one test message goes to the admin's own address and the result is shown in plain words

Scenario: a person's address
  When the admin picks a team member's Slack account from a list
  Then the stable Slack id is stored, not the display name

Scenario: a notification with a topic route
  Given the topic "stock" is routed to a chosen channel
  When a notification with that topic opens
  Then one message is posted there, mentioning the recipient, with the job, step, what to do, the deadline and a link

Scenario: no topic route
  Then the message goes to the person directly

Scenario: one thread per job
  Given an earlier message exists for the same job in the same destination
  Then the new message is posted as a reply in that thread

Scenario: Slack fails
  When a send fails
  Then it is retried after 1, 5 and 15 minutes, then marked "gave up"
  And the in-app notice is unaffected, the reason (R-09) is traced, and the Health page lists it with a Try again button

Scenario: the key is replaced (security rule S-1)
  Given Slack is connected
  When an admin pastes a new key and presses Replace
  Then the old sealed key is destroyed in the same save and the next send uses the new one
  And `comm.channel.key_replaced` is logged without either key

Scenario: an admin switches the pipe off at once (security rule S-1)
  When an admin presses Disconnect
  Then no further send is attempted, the sealed key is destroyed and `comm.channel.revoked` is logged
  And the in-app notice still arrives

Scenario: the key is revoked
  Then the pipe's state becomes "needs reconnecting", sends stop, and one Health issue is raised (not one per message)

Scenario: disconnect
  When the admin disconnects Slack
  Then the sealed key is destroyed and people's addresses are kept for a later reconnect
```

## Design

- `comm/pipe/slack/connect`, `/test`, `/send`. The key is sealed in `comm_channel_secret` with the same JWE pattern as `copilot/login_seal`.
- `notification_delivery` stores Slack's message id and thread id. **This is what lets replies work later (story 12); do not skip it.**
- Thread lookup: the latest delivery for the same job and destination.
- The message text is built from the generic envelope. No rule text is Slack-specific.
- Retries use `notification_delivery.next_try_at` and the worker from story 08. No redis.

## Carried over from story 06's review (2026-11-29)

- **Topic routes (story 06 review finding 1):** today `communication/deliver` uses a route only when the person also has a personal address on that pipe, records the PERSON's address on the delivery row, and would post once per recipient to a shared destination. Decide the semantics with the real pipe and fix them here: a routed topic sends once per notice to its destination (not once per recipient), the delivery row records the destination actually used, and the person's own address is used only when the topic has no route.
- **Two pipes at once (finding 3):** the outside-send branch in `deliver` is proven with one pipe only. Before the first real pipe, add a second enabled pipe on a test account (a second always-failing test kind in `pipe/dispatch` is enough) and prove: both are tried, each writes its own delivery row, and a failure of one never blocks the other or the in-app notice.
- **Plan for a new pipe (the plug-in rule):** one entry in `communication/pipe_kinds`, one branch in `communication/pipe/dispatch`, one adapter folder under `communication/pipe/<kind>/`. Nothing in the matcher, the tables or the Channels sections changes except that the People and Routes sections start showing the pipe because it is now connected.

## Counter-measures

| Risk | Prevention |
|---|---|
| The key leaks into a log, an event or the diagnostic bundle | Never passed to `ops/log_event`; the bundle builder has an allow-list; a test greps every event and trace row written during the suite for the test key |
| The Slack API shape is guessed | Read the documentation first; record it here; a contract test against a fake Slack with the recorded shapes |
| Slack rate-limits a burst | The hourly cap (story 04) plus a per-run send limit; a "slow down" answer reschedules, it does not fail |
| The same notification posts twice after a retry | Unique (notification, channel_kind, attempt number); a send that timed out is checked before re-posting. **Assumed** Slack allows a lookup; if not, accept at-least-once and say so in `SUPPORT.md` |
| A customer's details reach Slack | The envelope has ids and counts only; a test scans every sent body for the fixture's customer name, phone and address |
| A display name matches two people | Store the Slack id; the picker shows name + handle |
| A person leaves Slack | A failed send with "user not found" clears nothing, flags the address as broken, and falls back to in-app |
| The wrong channel is flooded | Topic routes are admin-only; Send test shows the destination before sending; first real use is on a private test channel |
| The team already feels there are too many channels | Recommend one channel + threads per job in the Channels page help text; D-5 follows up |
| `now` object-literal trap, piped values dropping keys | Build the request body from plain variables; live smoke test reads back what was sent |
| Building a second key store beside INT-1 | Decision D-1. Tables are shaped like INT-1's so story INT-1-10 can fold them in |

## Governance

- **Errors:** `E-COMM-020` not connected · `021` key refused · `022` no address · `023` send failed · `025` needs reconnecting.
- **Events:** `comm.channel.connected`, `.disconnected`, `.test_sent`, `.needs_reconnect`, `comm.delivery.sent`, `.failed`, `.retry_scheduled`, `.gave_up`.
- **Delete behaviour:** disconnect destroys the secret row; the channel row and delivery history stay.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-07-1 | Connect with a good key; state shown; key never returned |
| T-COMM-07-2 | Connect with a bad key refused in plain words |
| T-COMM-07-3 | Send test reaches only the admin |
| T-COMM-07-4 | Topic route → channel with mention; no route → direct |
| T-COMM-07-5 | Second message for the same job lands in the same thread |
| T-COMM-07-6 | Fake Slack down: 3 retries, gave up, in-app intact, Health lists it |
| T-COMM-07-7 | Revoked key: one Health issue, sends stop |
| T-COMM-07-8 | No key in any event, trace, delivery or bundle |
| T-COMM-07-S1 | Replace the key: the next send uses the new key and the old one is gone from the table. Disconnect: no send is attempted afterwards |
| T-COMM-07-S2 | The `{link}` in a sent message carries no token: opened logged out it goes to login; opened by another account's member it is not found (security rule S-2) |
| T-COMM-07-9 | No customer detail in any sent body |
| T-COMM-07-10 | Disconnect destroys the secret, keeps addresses |
| T-COMM-07-11 | T-COMM-GATE-1 still passes |

## Slack connection proven (2026-11-30)

The founder created the Slack app and stored its bot token in Xano workspace 1 as the environment variable `SLACK_BOT_TOKEN` (never pasted in chat; read only server-side).
- App "Emgram" in workspace "jobs"; bot user `U0CMRGZ319T` ("emgram"). Scopes: chat:write, im:write, users:read, channels:read, groups:read. No user scopes, events, slash commands or interactivity.
- `auth.test` ok. `conversations.list` (private) found `#emgram-test` = `C0CN0HJPHKN`, bot a member. `users.list` returns the five people (Jav = `U0BS15T9NBC`).
- **Sent with the founder's yes:** one DM to Jav (`conversations.open` + `chat.postMessage`, ok) and one message to #emgram-test (ok). Both say they are a one-time setup check.
- The three temporary check functions were deleted. No token value was printed, logged or returned.

**Design difference to settle when building:** the story designs one sealed key per account (`comm_channel_secret`, D-7). The key is now one workspace environment variable, which serves ONE Slack workspace for the whole Emgram instance. Fine for the first account; a second account with its own Slack needs the sealed per-account store. Recommendation: build the pipe to read the per-account sealed key, and seed account 2's from the env variable once.

## Build notes (2026-11-30, Sonnet 5.5)

- **Table:** `comm_channel_secret` (201): the sealed key (JWE, same pattern as `copilot/login_seal`), workspace name and bot id. One row per account and pipe.
- **Functions (live):** `pipe/slack/call` (the only place the key is opened), `send`, `connect`, `disconnect`, `test`, `directory`, plus `worker_retry_sends`. Changed: `pipe_kinds` (Slack entry, `auto_retry`), `pipe/dispatch` (Slack branch, takes the account), `deliver` and `retry_delivery` (route semantics, target = destination else address, the row records where it went), `channels_state` (needs reconnecting + workspace), `worker_run` (retry part).
- **Endpoints (live, admin only, journey-map group):** `communication/slack/connect`, `/disconnect`, `/test`, `/directory`.
- **Screen:** `channels/SlackSection.tsx` (Connect with a pasted key or "Use the key saved on the server", Replace, Send test to me, Disconnect, state "Connected to jobs / Needs reconnecting"), with pick-lists (datalist) for Slack people and channels in People and Topic routes. **Built and zipped, not yet uploaded.**
- **Decisions made:** (1) the key can come from the server's saved variable (`SLACK_BOT_TOKEN`) so it is never pasted; it is still sealed per account. (2) A new error code E-COMM-026 "Slack needs reconnecting" (E-COMM-025 was already the topic code). (3) The plug-in gate test now allows a pipe's name in its own folder, the registry and its own settings doors only. (4) Auto-retry is a registry property, so the worker names no pipe.
- Routed topics: sent to the destination with or without a personal address (the address only mentions the person); the delivery row records the destination. One message per notification (so one per recipient), each mentioning its recipient: not one shared message per event. Recorded as the settled meaning of story 06's review finding 1.

## Test Results (2026-11-30)

- `slackPipe.test.ts` 14 of 14; whole `npm test` 1578 of 1578; `tsc` clean.
- **Live, on test account 3, against the real Slack workspace "jobs" (test channel #emgram-test and a DM to Jav):**
  - a made-up key and a wrong-shaped key: refused in plain words (E-COMM-021), nothing stored.
  - connect with the server's key: stored sealed (281 characters, "eyJ", no "xoxb" in it); the event holds only the workspace name and flags.
  - Send test: reached only the admin's own Slack (a user with no address was refused, E-COMM-022).
  - Routed topic "stock" to #emgram-test: posted, the recipient mentioned; a second message for the same job landed as a reply in the first message's thread (thread root kept in the delivery row); a topic with no route went as a direct message to Jav.
  - Corrupted key (stand-in for a revoked one): the pipe switched itself off with exactly ONE `channel.needs_reconnect` event; the state read "needs reconnecting"; Replace overwrote the bad key and switched it back on.
  - Retries: a failed 2nd attempt older than 5 minutes was retried by the worker (a threaded post); a failed 4th attempt was marked gave up ONCE (a second worker run did nothing); the in-app notice was untouched.
  - Disconnect: the key row was deleted, sends refused (E-COMM-020), a second press did nothing new.
  - No event in the whole account contained the token.
- **Slack messages left behind** (cannot be deleted by me): about five posts in #emgram-test and three direct messages to Jav, all clearly test text.
- **Not tested:** the screen in a browser; an HTTP call as a non-admin (the endpoints call `communication/assert_admin` first, like the others); Slack really rate-limiting; two accounts with different Slack workspaces (the server key serves one workspace; each account has its own sealed row); the account-level quiet-hours and hourly-cap holding (settings exist, holding is not built; the retry path does not apply them); the full path from a real step event to a Slack message (the staged notices went through `deliver` directly).

## Opus review (2026-11-30)

| # | Finding | Done |
|---|---|---|
| 1 | **Quiet hours and the hourly cap were never applied.** The policy page and map 384 promise them, but no code held or limited a Slack send: a "today" notice would post at 3 a.m. and a noisy rule had no limit | **Fixed** in `deliver` (no pipe named): outside sends inside quiet hours are **held** (row "held", trace R-07) and released by the worker when quiet hours end; over the hourly cap they are **not sent outside** (row "capped", trace R-11, the in-app notice is there). Urgency now is never held or capped; in-app is never touched. **Re-tested live:** a today notice at 06:07 UTC (inside 21:00-07:00) was held, the worker kept it while still quiet, then sent it once quiet hours moved; an urgency-now notice went straight out; with the cap at 1 the next notice was capped; Why not? showed R-07 and R-11 |
| 2 | Replace with a key for a DIFFERENT Slack workspace kept the old people's Slack ids and channel routes, which then fail quietly | **Fixed:** connect answers `workspace_changed`, logs it, and the panel tells the admin to check addresses and routes |
| 3 | The notice link is relative, so it is not clickable in Slack | **Fixed when configured:** an "Open:" line with the full address is added when the server variable `APP_BASE_URL` is set. **Not set yet:** needs the live app's address |
| 4 | Disconnect pressed twice logged a second "revoked" event | **Fixed:** logs only when something was switched off or destroyed |
| 5 | A failed DM open (bad key) said "Slack said: key_unreadable" instead of the reconnect words | **Fixed:** the reconnect flag is carried from the DM-open step too |
| 6 | Xano's own request logs may record the Authorization header of outbound calls (the same is true of the existing ANTHROPIC key use) | **Left:** platform-level; only platform admins can read those logs. Never use trace on these functions (written in each file) |
| 7 | A notice that closes while its send is failing is retried every minute (each try refused, no send) until the 2-hour window ends | **Left:** harmless (capped at 20 per run, nothing sent); revisit if it shows in the logs |
| 8 | Held sends do not move the deadline to when quiet hours end (the policy text says the deadline starts then) | **Left:** the deadline still counts from opening; escalation may come earlier than the text says. Small follow-up |
| 9 | A crash between the claim and the send leaves a "sending" row that blocks Try again for that send | **Left** (from story 09) |

Tests after the fixes: `slackPipe.test.ts` 16 of 16; whole suite below. All test data on account 3 deleted (Slack messages remain in #emgram-test and Jav's DMs).
