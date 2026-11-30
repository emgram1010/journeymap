# Epic-34 — START HERE. Communication: how a task reaches a performer, and how the answer comes back

**Status (2026-11-29):** 📋 Architecture settled: story 00 done (live checked), decisions D-1 to D-9 answered, D-3 deferred (phase 1 is people only). Nothing is built. No code, no Xano change, no Slack change.
**Raised by:** founder, 2026-11-28 / 29 (a Slack review that grew into an architecture).
**Written by:** Fable 5.2, against the repo files and the live map tools. Live Xano was compared in story 00 on 2026-11-29 (answers in its checklist).

---

## 1. What is in this folder

| File | What it is |
|---|---|
| `README.md` | This file. Read it first. |
| `COMM-1-communication/epic.md` | The epic: principles, architecture, what exists, tables, do-not-break, decisions, completion gate, Test Results. |
| `COMM-1-communication/US-COMM-1-*.md` | One file per story. 00–11 are the MVP (outgoing). 12–14 are designed but deferred. |
| `COMM-1-communication/SUPPORT.md` | The support playbook: "why didn't X get a message?", where the logs are, the fixed list of reasons. Written for a non-engineer or an AI. |
| `COMM-1-communication/MAPS.md` | Every map this work needs: new or existing, where it sits, what goes in it. |

## 2. The idea in five lines

1. **Communication is how any task reaches any performer** (a person, an AI agent, or both) and how their answer comes back.
2. **The map owns the rules.** A stage says "when this happens, tell this role, this urgently, so they do this."
3. **The plan supplies the person.** The role becomes whoever holds it on this job.
4. **Execution fires it.** A recorded event matches a rule and makes one notification.
5. **The channel is a pipe.** In-app notice, Slack, later SMS or an agent call. No rule ever names a channel.

The first use is the item-turnaround map (#193). **It is a simple use case, not the design.** Nothing in
a table, field or function may be named for rentals, returns, Slack or any vendor.

## 3. The five principles (hard requirements, enforced by the server)

| # | Principle | How it is enforced |
|---|---|---|
| P-1 | A message exists only to change what someone does | A push rule must name an **expected action**. The publish check refuses it otherwise. |
| P-2 | The record is the truth; a message only points at it | Every notification points at a job and step. Every reply becomes a recorded event. Nothing is decided only in a channel. |
| P-3 | Every message has an owner and a deadline | A rule resolves to a person (or the fallback person) and its urgency gives a time limit. |
| P-4 | Delivery is not done until someone acts | A notification stays **open** until the step moves or it is acknowledged. If neither happens, it escalates. |
| P-5 | The channel is a pipe | Rules hold roles and urgency, never a channel. Reply options are generic; each channel shows them its own way. |

**Loose on purpose (tuning, changed any time in settings):** how long each urgency allows, quiet hours, the fallback person.

**The one escape hatch:** an **FYI** rule has no action. It can only feed a pull report. It is never pushed.

## 4. What the repo showed (the facts that shaped the design)

| # | Finding | Consequence |
|---|---|---|
| F-1 | No notification, outbox or message table exists. No Slack code exists. | Everything here is new. |
| F-2 | **Epic-30 (INT-1, not built) already plans "Connections"**: one linked outside system, a hashed key, an outbox with retries. | Do not build a second key store. See decision D-1 in the epic. |
| F-3 | Epic-27 decision D-8 says every "notify" is an **in-app notice**, and email is out. The notice list was never built (`PerformTabBar.tsx` says the Notifications tab was deferred). | The in-app notice is **channel number one** and is always on. Slack is channel number two. This amends D-8 (decision D-2). |
| F-4 | A map row that does no work already exists: the **Items** row is `actor_type ""` + `template_key "items-v1"`, and about 15 places skip it by that key. | The Communication row is built the same way (`communication-v1`), and those 15 places learn one shared rule instead of a second hard-coded key. |
| F-5 | Adding a value to the `actor_type` enum needs `updateTableSchema`, which drops text validators. | No enum change. No new column on `journey_lens`. |
| F-6 | A published version only freezes work rows and items. | The rules must be frozen into the version too, **without changing the hash of any map that has no rules**. |
| F-7 | Nothing maps a map role to a person. A step's person is the task's assignee, or the timeline's member (`planner/derive_tasks`). | Audiences are written relative to the step ("whoever does this step"), not as a named role, in the MVP. |
| F-8 | Step events live in `activity_log` (started, completed, blocked, unblocked, skipped, reopened, note). Exceptions (EXC-1) have reason codes. | These are the triggers. No new event kinds are invented. |
| F-9 | `event_log` + `ops/log_event` + the Health page + the diagnostic bundle exist. `event_log` has a prune task, **but it deletes nothing today: its `retention_policy` table is empty (story 00, 2026-11-29)**. | Reuse them. The support trace must not depend on rows that get pruned (story 09). |
| F-10 | `redis.*` is refused; a transaction does not stop a race; a scheduled task once ran 8 hours writing nothing. | Queues are tables, doubles are stopped by unique indexes, every worker writes a heartbeat. |

## 5. Rules for building anything in this folder

On top of `CLAUDE.md`, not instead of it.

1. **Read first:** `CLAUDE.md`, PRD §0, §2, §10, then `epic.md`, then the story you are building.
2. **One story per session where the story says Opus.** Tell the founder the model before writing code.
3. **Story 00 comes first and is read-only.** If live differs from the repo, stop and ask.
4. **Tests first**, then code. Run the new tests and the existing suites.
5. **Ask before** every Xano push, every schema change, every delete, every outward action. **Creating a Slack app, saving a Slack key, and sending a real Slack message are all outward.**
6. **Additive only.** New tables. No `updateTableSchema` on a table that has trim or lower filters.
7. **One rule, one place.** The matcher, the "is this a system row" test and the reason list each live in one function with one TypeScript twin where the app needs it.
8. **Never fail silently.** Every decision the matcher makes, including "I did nothing, because…", is recorded.
9. **Test data:** plan 146 "Blooming — item turnaround test". Work on a **clone** of map 193 until story 10. Never test on map 178.
10. **No channel name in the core.** A grep for `slack` outside the Slack adapter's own files must return nothing. This is a test (T-COMM-GATE-1).
11. **No customer details in a message.** Order number, item, step, a link. No names, phones, addresses or prices.

## 6. Build order

`00 → 01 → 02 → 03 → 04 → 05 → 06 → 08 → 09 → 07 → 10 → 11`

The in-app notice (06) proves the whole loop before Slack (07) is touched. Slack is last on purpose:
if it is never connected, everything else still works.

| Story | What | Model |
|---|---|---|
| 00 | Check what is live (read-only) ✅ done 2026-11-29 | Sonnet 5.5 |
| 01 | System rows: the Communication row | Sonnet 5.5 |
| 02 | The rule: shape, editor, validation | Sonnet 5.5 |
| 03 | Publish check and freezing rules into the version | **Opus 5.5** |
| 04 | Policies: deadlines, quiet hours, fallback person | Sonnet 5.5 |
| 05 | The matcher and the notification record | **Opus 5.5** |
| 06 | Channels page, people's addresses, the in-app notice | Sonnet 5.5 |
| 07 | The Slack pipe (outgoing) | Sonnet 5.5, Opus review |
| 08 | Close the loop: acted, acknowledged, escalated | **Opus 5.5** |
| 09 | Support: Health panel, the trace, the AI tool | Sonnet 5.5 |
| 10 | Turnaround map uses it | Sonnet 5.5 |
| 11 | The maps (architecture, action, knowledge, support) | Haiku 5.5 or Sonnet 5.5 |
| 12 | Replies come back (deferred) | Opus 5.5 |
| 13 | An AI agent as a recipient (deferred) | Opus 5.5 |
| 14 | More pipes, personal preferences, digests (deferred) | Sonnet 5.5 |

After 03, 05 and 08: an Opus review pass before moving on.
