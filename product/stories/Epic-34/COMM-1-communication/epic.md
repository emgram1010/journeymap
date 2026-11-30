# COMM-1 — Communication: rules in the map, people from the plan, any pipe

**Epic ID:** COMM-1
**Status:** 📋 Architecture settled 2026-11-29 (story 00 done, decisions D-1 to D-9 answered, D-3 deferred). Nothing is built.
**Size:** XL (twelve MVP stories, three deferred)
**Model:** Sonnet 5.5 by default · **Opus 5.5** for stories 03, 05, 08 · an Opus review after each of those.
**Depends on:** OBS-1 (events, Health page), GOV-1, VAL-1, PUB-1 (publish check, versions), LOG-1 (step events),
EXC-1 (exceptions), LIVE-1 (live days), ITEM-1 (the first non-work row), MAPKIND-1 (Action and Knowledge maps),
AIM-1 (AI members). **Related, not built:** INT-1 (Epic-30, Connections). See D-1.
**Read first:** `../README.md`, then this file.

---

## 1. Goal

**Pain:** work happens in Emgram, but nobody is told. The team's three Slack channels are empty, and
the one real message in them says there are too many channels to keep up with. When something goes
wrong on a step (a count is short, damage is found, an item is stuck), it sits until someone looks.

**Win:** the map says who needs to know what, and when. The right person is told once, on the pipe
they use, with a deadline. If they do not act, someone else is told. And when anyone asks "why
didn't I get that message?", a non-engineer can find the answer in under two minutes.

## 2. The architecture

```
 DEFINITION (map)              COMMITMENT (plan)            RECORD (execution)
 ─────────────────             ─────────────────            ──────────────────
 Communication row             a job is pinned to a         a step event is recorded
 holds RULES per stage   ──►   version; each step has  ──►  (blocked, done, exception…)
 "when X, tell role Y,         a person or an agent              │
  urgency U, to do A"                                             ▼
                                                            MATCHER (one function)
                                                            event + pinned rules + who
                                                                  │  writes a reason every time,
                                                                  ▼  even when it does nothing
                                                            NOTIFICATION (one row, open)
                                                                  │
                                              ┌───────────────────┼───────────────────┐
                                              ▼                   ▼                   ▼
                                         in-app notice          Slack            (later: SMS,
                                         (always on)            pipe              agent call)
                                              └───────────────────┬───────────────────┘
                                                                  ▼
                                              closed by: the step moving · an acknowledgment
                                              otherwise: escalate to the next person, then the fallback
```

### The four generic parts

| Part | Lives in | Is | Never is |
|---|---|---|---|
| **Rule** | The map's Communication row, frozen into each version | trigger, audience, expected action, urgency, topic, message | a channel, a person's name |
| **Recipient** | Resolved from the plan when the event happens | the person or agent on that step, or the fallback person | stored on the map |
| **Notification** | A new table, one row per (rule, step, triggering event) | who, what, which step, deadline, state | a Slack message |
| **Pipe** | A small adapter per channel | how one notification reaches one address | a place where rules or decisions live |

### The rule (stored in the cell, like the Items row stores `lines`)

`journey_cell.actor_fields.rules[]` on the Communication row. One rule:

| Field | Values (controlled, never free text except the message) |
|---|---|
| `rule_key` | stable id inside the map, made once, never reused |
| `kind` | `push` or `fyi` |
| `trigger` | `step.blocked` · `step.completed` · `step.skipped` · `step.reopened` · `step.not_started_by_due` · `step.running_long` · `exception.raised` (with an optional `reason_code` filter) |
| `audience` | `step_performer` · `next_step_performer` · `previous_step_performer` · `plan_admins`. **Later, not in the MVP:** `ai_manager` (the manager of an AI member), added to the catalog with story 13 (D-3) |
| `expected_action` | required for `push`: `resolve_block` · `start_step` · `decide_exception` · `review` · `acknowledge` |
| `urgency` | `now` · `today` · `this_week` (each maps to a time limit in policies) |
| `topic` | optional, from the account's topic list (examples: stock, schedule). A pipe may use it to choose a destination |
| `message` | short text with a fixed set of placeholders: `{job}`, `{step}`, `{item_count}`, `{reason}`, `{link}` |

**Why these are lists and not text:** PRD principle 11. A machine must match them, and a support
person must be able to read them.

### The notification's life

`open → acted` (the step moved the way the rule wanted) · `open → acknowledged` · `open → escalated → …`
· `open → expired` (the job closed) · `open → cancelled` (the event was undone). A pipe's own send
attempts are separate rows; a failed send never closes a notification.

### New tables (all new; ids are the next free ones, checked live in story 00)

| Table | One row is | Key rules |
|---|---|---|
| `comm_setting` | One account's communication settings | Unique (account). On/off switch, fallback person, time zone, quiet hours, time limit per urgency, hourly cap per person |
| `comm_topic` | One topic an account uses | Unique (account, key). Archived, never deleted, once used |
| `comm_channel` | One pipe switched on for one account | Unique (account, channel_kind). `channel_kind` is `in_app`, `slack`, later others. Holds no secret itself |
| `comm_channel_secret` | The sealed key for a pipe | Same JWE pattern as `copilot_connection_secret`. Never returned by any endpoint |
| `comm_address` | One person's address on one pipe | Unique (account, person, channel_kind) |
| `comm_topic_route` | "Topic T on pipe P goes to destination D" | Unique (account, channel_kind, topic) |
| `notification` | One need to tell one recipient | **Unique (job step, rule_key, trigger event id, recipient).** Append-only apart from state and timestamps |
| `notification_delivery` | One send attempt on one pipe | Unique (notification, channel_kind, attempt number). Holds the pipe's own message id |
| `notification_trace` | One decision the matcher made | Append-only. **Not pruned with `event_log`.** Kept 90 days |

The "person" in these tables is the lasting identity, not the per-plan member row. **Assumed:**
`user_id` when the member has a login, else `agent_profile` (129). Story 00 confirms.

## 3. Rule

**A notification is a promise that someone will act, written down.** It is made by one function,
from a rule a person published, for a person the plan named. It stays open until the record shows
the action. Every "nothing was sent" has a recorded reason.

## 4. Do not break

- **A map with no Communication row publishes to the same version hash as today**, byte for byte.
- Jobs already running: same tasks, same times, same statuses. They keep the version they were pinned to.
- The Communication row never becomes a task, never counts in readiness, never appears as an owner, never has a cost or a duration.
- The five step statuses stay fixed. A notification state is not a step status.
- `log/record_task_event` keeps its answers and its speed. The matcher runs **after** the event is stored, and a matcher failure never fails the event.
- Performers still see only their own work. A notification never shows another person's step.
- "Pause all AI" still pauses anything an AI would do.
- With `comm_setting` off (the default), nothing in this epic runs. That is the rollback.

## 5. Non-goals (MVP)

- Replies from a channel (story 12, designed, deferred).
- An AI agent as a recipient (story 13, designed, deferred).
- SMS, email, personal channel preferences, digests (story 14).
- Customer-facing messages. **In the MVP every recipient is a person on the team** (D-3, 2026-11-29). AI members as recipients come with story 13.
- Free-text triggers or "tell me when…" in plain English. Triggers are a fixed list.
- Posting to a channel on a timer (look-aheads, lineups). Those are pull reports; maps 299–301 are untouched.

## 6. Built to grow (not built now, but nothing here blocks it)

| Later | What already makes room for it |
|---|---|
| A new pipe (SMS, email, Teams) | One adapter + one `channel_kind`. The matcher, the trace and the screens do not change |
| Replies | `notification_delivery` already stores the pipe's message id and thread, so a reply can find its notification |
| Agents as recipients | Three things the MVP keeps generic: a recipient is a member (not assumed to be a person), audiences are a catalog (`ai_manager` is one more entry), and a pipe is an adapter (`agent_call` is one more pipe). Parked in idea map 388 |
| A second system row (risks, checklists) | Story 01 builds "system row" as a list of template keys behind one function, not a special case for communication |
| Personal preferences | `comm_address` is per person per pipe; a preference is one more column on a new side table |
| AI-written rules | PRD principle 8: the AI drafts a rule, a person presses Publish version |
| Other trigger sources | `trigger` is a catalog; a new entry plus one "emit" line, the same plug-in shape INT-1 uses |

## 7. Stories

| File | Story | MVP |
|---|---|---|
| `US-COMM-1-00-check-what-is-live.md` | Read-only check of live against this folder | ✅ |
| `US-COMM-1-01-system-rows.md` | The Communication row and the "system row" rule | ✅ |
| `US-COMM-1-02-the-rule.md` | Rule shape, editor, validation | ✅ |
| `US-COMM-1-03-publish-check-and-freeze.md` | Publish check; rules frozen in the version | ✅ |
| `US-COMM-1-04-policies.md` | Time limits, quiet hours, fallback person, topics | ✅ |
| `US-COMM-1-05-matcher-and-notification.md` | Event → rule → person → one notification | ✅ |
| `US-COMM-1-06-channels-and-in-app.md` | Channels page, addresses, the in-app notice | ✅ |
| `US-COMM-1-07-slack-pipe.md` | Slack, outgoing only | ✅ |
| `US-COMM-1-08-close-the-loop.md` | Acted, acknowledged, escalated, expired | ✅ |
| `US-COMM-1-09-support.md` | Health panel, "why not?" trace, AI tool | ✅ |
| `US-COMM-1-10-turnaround-uses-it.md` | Map 193 gets its Communication row | ✅ |
| `US-COMM-1-11-the-maps.md` | The architecture, action, knowledge and support maps | ✅ |
| `US-COMM-1-12-replies.md` | Replies come back | Deferred |
| `US-COMM-1-13-agent-recipient.md` | An AI agent is told and answers | Deferred |
| `US-COMM-1-14-more-pipes.md` | More pipes, preferences, digests | Deferred |

## 8. Governance (applies to every story)

- **Errors (suggested; register the final codes in `errorCatalog.json` and `ops/error_catalog.xs`):**
  `E-COMM-001` rule has no expected action · `002` unknown trigger · `003` unknown audience ·
  `004` message too long or has an unknown placeholder · `005` rule key repeated · `006` too many rules on a stage · `013` a rule field is not on its list (the answer names the field) · `014` a message has a web address, @mention, channel name or formatting · `015` too many rules on a map ·
  `010` communication is switched off · `011` no fallback person set · `012` not an admin · `018` a time limit, quiet time, time zone or hourly cap is out of range · `019` a topic used by a published rule cannot be deleted · `025` a topic id or name is not allowed or already exists ·
  `020` pipe not connected · `021` key refused by the pipe · `022` no address for this person ·
  `023` send failed · `024` hourly cap reached · `030` notification not found · `031` already closed.
- **Events (`feature = "comm"`):** `rule.saved`, `rule.rejected`, `match.made`, `match.none`,
  `notification.opened`, `.acted`, `.acknowledged`, `.escalated`, `.expired`, `.cancelled`,
  `delivery.sent`, `.failed`, `.retry_scheduled`, `.gave_up`, `worker.heartbeat`, `setting.changed`, `channel.connected`, `channel.test_sent`.
- **Delete behaviour:** rules are archived with their map version (versions are never deleted).
  `notification` and `notification_trace` are never edited; rows older than 90 days are removed by a task that logs its count.
  A `comm_channel` with any delivery is switched off, never deleted. Removing a person's address is allowed and logged.
- **Validation:** the UI helps; the server checks again; a rejected save keeps the user's typing.
- **Who may change what:** only a team admin changes settings, pipes, addresses and topic routes. Anyone who can edit a map can draft a rule. Only a person publishes.

### 8a. Security requirements (added 2026-11-29, founder approved)

The MVP only sends, so it opens no new way into Emgram. These three rules close the gaps found in the story 00 review.

| # | Requirement | Applies to | How it is checked |
|---|---|---|---|
| S-1 | **A pipe's key can be replaced or revoked at once.** An admin can replace the key or switch the pipe off in one action. The old key stops being used immediately. Both are logged (`channel.key_replaced`, `channel.revoked`) without the key value. `SUPPORT.md` gets a "the key may be stolen" step list | Story 07 (and story 06 for the screen) | A test replaces the key, then proves the next send uses the new one and the old one is gone from the table |
| S-2 | **The link in a message opens nothing by itself.** `{link}` is a plain address to a job and step. It carries no token and no login. Opening it requires a logged-in member, and the server applies the normal rule: a performer sees only their own work | Stories 05, 06, 07 | A test opens the link logged out (sent to login) and as another account's member (not found) |
| S-3 | **Nothing comes in until story 12, and story 12 has a security gate.** Before any reply is accepted: the pipe's own signature check, a refusal of old or repeated requests (replay), a match from the sender to one member of the same account, and a rate limit. An unverified reply is dropped and logged, never acted on. **An Opus security review is required before story 12 is built** | Story 12 (deferred) | The review is recorded in Test Results before any story 12 code is pushed |

## 9. Decisions

| # | Decision | Status | Answer |
|---|---|---|---|
| D-0a | Who owns communication: Emgram or the order workspace? | ✅ Founder, 2026-11-28 | **Emgram.** The order workspace only relays |
| D-0b | Where do rules originate? | ✅ Founder | **The map**, in its own row |
| D-0c | Is the Communication row an actor? | ✅ Founder | **No. A system row** |
| D-0d | Are the five principles hard or loose? | ✅ Founder, 2026-11-29 | **Hard for structure, loose for tuning.** FYI rules allowed, pull only |
| D-0e | Incoming and outgoing | ✅ Founder | **Design both, build outgoing first** |
| D-0f | Spending AI tokens on replies | ✅ Founder (direction) | Buttons first, plain words second, AI last, with a daily cap |
| D-1 | **Overlap with INT-1 (Connections, not built).** Reuse its key store, or build a small one here? | ✅ Founder, 2026-11-29 ("move forward" on my recommendation). **Answer: yes.** Build `comm_channel` + `comm_channel_secret` here now, in INT-1's shape, and fold them into Connections in INT-1 story 10 | A notification is not an INT-1 event: it has a person and stays open until acted on. Waiting for an XL epic would block this one |
| D-2 | Epic-27 D-8 said "notify" is in-app only | ✅ Founder, 2026-11-29: **yes, "for now".** Amend to "in-app always, plus any connected pipe". Email stays out | The founder asked for Slack; D-8 predates it |
| D-3 | A step has an agent and a person. Who is told first? | ⏸ **Deferred by the founder, 2026-11-29.** Phase 1 is people only. Not decided; parked in idea map **388** ("Idea — AI agents in the communication layer") | **MVP consequence:** every recipient is a person. The `ai_manager` audience and the `agent_call` pipe are not built in stories 00–11. What stays generic so agents plug in later: a recipient is a member (not assumed to be a person), audiences are a catalog, a pipe is an adapter. Story 13 stays deferred. Corrected 2026-11-29: the rule table in §2, the non-goals and story 13 now say this. Stories 02, 05 and 06 never named `ai_manager`, so they needed no change |
| D-4 | One Slack link per account, or per plan? | ✅ Founder, 2026-11-29: **per account** | Asked, not answered |
| D-5 | Move map 298 "Slack channels" under the Communication architecture | ✅ Founder, 2026-11-29: **yes** (done in story 11) | Asked, not answered |
| D-6 | A rule fix on a published map: does it reach jobs already running? | ✅ Founder, 2026-11-29: **no. New jobs only** (PRD principle 4). Tuning settings live outside the map and apply at once | Asked, not answered |
| D-7 | Slack: a bot key (can message a person, returns a message id) or a simple channel address (one channel, no id)? | ✅ Founder, 2026-11-29: **bot key.** **Assumed** from general knowledge of Slack; story 07 reads Slack's own documentation first | Replies later need the message id |
| D-8 | Who is the fallback person? | ✅ Founder, 2026-11-29: **the account owner** (`account_owner`, table 167), changeable in settings | Story 00 confirmed the table and `usr/account_rank` |
| D-9 | The worker needs a scheduled task, and all 10 task slots are used (story 00, difference D-B) | ✅ Founder, 2026-11-29: **reuse the slot of task 18 `ops_heartbeat`, which is inactive** | Removing or replacing task 18 is a Xano change: ask the founder again at story 08, and first check nothing reads it. Fallback if it must stay: call the worker from an existing hourly task |
| D-10 | Story 05 measured matching inside the performer's request: a matched "blocked" took about 2.2 s against 1.1 s once an account is on | ✅ Founder, 2026-11-29: **move matching to the worker.** The engine keeps writing one `comm_match_queue` row per trigger event; story 08's worker drains the queue every minute and also retries failed exception matches | A notification can arrive up to about a minute late. "now" (15 min) is unaffected in practice. No real account is on, so nothing changes until story 08 ships |

## 10. Completion gate

- A map with no Communication row: version hash identical before and after the whole epic (pinned on both sides).
- The same step event sent 10 times at once makes exactly one notification per recipient.
- Slack switched off or broken: the in-app notice still arrives, the step event still records, and the Health page says why.
- A notification nobody acts on is escalated at its deadline and reaches the fallback person.
- For ten staged "I got no message" cases (one per reason in `SUPPORT.md`), the trace names the right reason in plain words.
- `grep -ri slack` finds nothing outside the Slack adapter files, its tests and its settings screen.
- The worker switched off for an hour, then on: nothing is lost, nothing is sent twice, and the Health page showed it was down.
- No message, log row or trace row contains a customer name, phone, address or price.
- Existing suites green (`npm test` in `webapp/protype-2`, workflow tests 1–12, Playwright). Opus review passes done. Test Results filled in.

## 11. Test Results

Nothing built yet.
