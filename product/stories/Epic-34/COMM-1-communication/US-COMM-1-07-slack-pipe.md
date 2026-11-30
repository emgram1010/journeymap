# US-COMM-1-07 — The Slack pipe (outgoing only)

**Epic:** COMM-1 · **Size:** M · **Model:** Sonnet 5.5, Opus review · **Status:** 📋 Not built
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
