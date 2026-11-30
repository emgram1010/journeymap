# COMM-1 — The maps

The mapping layer holds this feature's own knowledge, the same way it holds any business's.
Maps are built in story 11. **An AI never publishes: Publish version is a button a person presses.**

## 1. The full list

| # | Map | Kind | New or existing | Where it sits | Purpose |
|---|---|---|---|---|---|
| M-1 | **Communication** | Architecture | **New** | Top level | The parent. One stage per part: rules, people, notification, pipes, replies, support |
| M-2 | **Send and confirm** | Action | **New** | Under M-1 | The happy path: event → rule matched → person found → notification opened → sent → acted or acknowledged |
| M-3 | **Escalate: nobody acted** | Action | **New** | Under M-1, linked from M-2 as its exception | No owner, or no action by the deadline: next person, then the fallback person |
| M-4 | **Communication policies** | Knowledge | **New** | Under M-1 | Urgency time limits, quiet hours, fallback person, hourly cap, the token budget for replies |
| M-5 | **How communication works** | Knowledge | **New** | Under M-1 | The flow in plain words, for a new team member or an AI: the four parts, the five principles, a notification's life |
| M-6 | **Support — a message did not arrive** | Knowledge | **New** | Under M-1 | `SUPPORT.md` as a map: the seven-step flow, the eleven reasons, where the logs are |
| M-7 | **Handle a reply** | Action | **New, placeholder only** | Under M-1 | Story 12. Stages named, cells left open |
| M-8 | **Slack channels** (#298) | Knowledge | **Existing, draft** | Move under M-1 (decision D-5) | Becomes the Slack pipe's own knowledge: which topic goes to which channel. Its "what goes in Dispatch / Inventory" cells get filled |
| M-9 | **item-turnaround** (#193) | Action | **Existing, active** | Stays where it is | Gains a Communication row. A new version; a person publishes. Story 10 |
| — | #299, #300, #301 (Bookings posts) | Action | Existing, draft | Unchanged | Timed posts are pull reports, out of scope |

### Drafts created 2026-11-29 (account 2, all status draft, none published)

| # | Map id | Title in Emgram | What is in it now |
|---|---|---|---|
| M-1 | **381** | Communication | 6 stages with goals, Description row filled |
| M-2 | **382** | Communication · Send and confirm | 6 stages with goals, Description filled. **System and Admin rows not added yet** |
| M-3 | **383** | Communication · Escalate: nobody acted | 4 stages with goals, Description filled. **System and Fallback rows not added yet** |
| M-4 | **384** | Communication · Policies | 5 stages, Description filled |
| M-5 | **385** | Communication · How it works | 6 stages, Description filled |
| M-6 | **386** | Communication · Support: a message did not arrive | 7 stages, three rows filled (Description, Where to look, Who fixes it) |
| M-7 | **387** | Communication · Handle a reply (later) | 5 stages, Description filled, marked placeholder |

**Read these as the design, not as what is built.** They describe screens and tools (Settings → Channels,
Health → Communication, `comm_trace`) that do not exist until stories 04–09 are built.
**Still to do in story 11:** set each map's kind (Action or Knowledge) in the app, add the missing rows
on 382 and 383 (owner, task and duration, so an Action map can pass its publish check), link 382 → 383
as its exception, and correct any cell the build changed. Maps 193 and 298 were not touched.

## 2. Happy path and exception paths, for the turnaround use case

| Stage on #193 | Rule | Kind | Trigger | Audience | Expected action | Urgency | Topic |
|---|---|---|---|---|---|---|---|
| s1 Receive at the dock | Count is short | push | `exception.raised` (reason: short count) | `plan_admins` | `decide_exception` | today | stock |
| s3 Triage Damages | Damage found | push | `exception.raised` (reason: damage) | `plan_admins` | `decide_exception` | today | stock |
| s4 Exception Lane | Item stuck without a decision | push | `step.running_long` | `step_performer`, then escalates | `resolve_block` | today | stock |
| any stage | Step blocked | push | `step.blocked` | `plan_admins` | `resolve_block` | now | schedule |
| s6 Rent-Ready | Batch is rent-ready | **fyi** | `step.completed` | — | — | — | stock |

Exception path for every push rule above is M-3: no action by the deadline → next person → fallback person.

**Assumed:** the EXC-1 reason codes for "short count" and "damage" exist under those meanings.
Story 00 lists the real codes; story 10 uses them.

## 3. What goes in each new map (outline for story 11)

**M-2 Send and confirm (Action).** Stages: Event recorded · Rule matched · Person found · Notification opened · Sent · Acted or acknowledged.
Rows: Description, System (owner of every stage; an AI-agent row, since the system does the work), Admin (what they can see and change at each stage).

**M-3 Escalate (Action).** Stages: Deadline passed · Next person told · Fallback person told · Closed by a person.
Rows: Description, System, Fallback person.

**M-4 Policies (Knowledge).** Stages: Urgency and time limits · Quiet hours · Fallback person · Hourly cap · Reply token budget.
One row: Description. Each cell: the rule, its default, who may change it, where.

**M-5 How communication works (Knowledge).** Stages: The rule · The person · The notification · The pipe · Closing the loop · When it goes wrong.
One row: Description, written for someone who has never seen the system.

**M-6 Support (Knowledge).** Stages are the seven steps in `SUPPORT.md` §2. Rows: Description, "Where to look", "What it means", "Who fixes it".
The eleven reasons go in the "Run the trace" stage.

**M-7 Handle a reply (placeholder).** Stages: Reply received · Matched to its notification · Button, plain words or AI · Recorded as an event · Answered.

**TEAM-1 (2026-11-30): teams in these maps.** M-2 "Person found": a rule may name a team; its members at that moment are
told. M-5 "The person": a team is a group in the business (Settings → Teams), not a row in a map. M-6: step 6b in
`SUPPORT.md` (the person's teams, an empty or archived team → R-05). The in-app maps 382, 385 and 386 get the same
sentences in their drafts; a person publishes them (TEAM-1 story 05).

## 4. Rules for these maps

- Knowledge maps must be published by a person before the AI may follow them (MAPKIND-1).
- When a story changes behaviour, the same change updates the map and `SUPPORT.md`. A test checks the reason codes in the catalog, `SUPPORT.md` and the trace function are the same list (T-COMM-09-6).
- No map names a channel except M-8.

## 5. Parked idea (added 2026-11-29)

| Map id | Title | Tag | What it holds |
|---|---|---|---|
| **388** | Idea — AI agents in the communication layer | Ideas | Founder decision: phase 1 is people only. Lists what is parked (story 13, `agent_call`, `ai_manager`, AI-read replies), what phase 1 keeps generic, the open "who is told first" question (was D-3), the guardrails, and when to pick it up. Draft, top level, not published |
