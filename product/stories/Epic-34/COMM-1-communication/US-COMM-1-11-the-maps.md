# US-COMM-1-11 — The maps: architecture, action, knowledge and support

**Epic:** COMM-1 · **Size:** M · **Model:** Haiku 5.5 or Sonnet 5.5 · **Status:** ✅ Done 2026-11-30: 381 to 386 published by the founder; 387 (placeholder) and 298 (Slack, waits for story 07) stay drafts
**Depends on:** MAPKIND-1 (Action and Knowledge kinds). Content can be drafted any time; publish after story 09.
**Read with:** `MAPS.md` (the list and the outline of each map).

## Description

Emgram's own features should be explained the way a customer's business is: in maps. This story
builds the maps in `MAPS.md`, so that a new team member, a support person or an AI can learn how
communication works, and what to do when it does not, from the mapping layer itself.

## User story

**As** a support person or an AI, **I want** the communication flow and the support steps as maps, **so that** I can follow them without asking an engineer.

## Acceptance criteria

```gherkin
Scenario: the maps exist
  Then M-1 to M-7 from MAPS.md exist as drafts under the Communication architecture
  And each one's kind (Action or Knowledge) matches MAPS.md

Scenario: the support map matches the playbook
  Then M-6's stages are the seven steps of SUPPORT.md §2, in order
  And the eleven reasons appear with the same codes and words

Scenario: links
  Then M-2 links to M-3 as its exception path
  And M-1's stages link to the maps that detail them

Scenario: a person signs off
  When the founder has read each map
  Then the founder presses Publish version on each; an AI never does

Scenario: the AI follows the published map
  Given M-6 is published
  When an AI is asked "why didn't X get a message?"
  Then it follows M-6's steps and uses comm_trace

Scenario: map 298 (decision D-5)
  Given the founder said yes
  Then "Slack channels" sits under the Communication architecture and its Dispatch and Inventory cells say which topic goes there
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A map describes behaviour that was built differently | Publish after story 09; each stage's cell cites the story that built it |
| `SUPPORT.md` and M-6 drift | T-COMM-09-6 covers the reason list; this story's test compares the stage list |
| An AI publishes a map | The tools cannot; say so and wait for the person |
| Moving 298 without a yes | D-5 must be answered first; until then, leave it and link to it |
| Maps name Slack and break the "pipe" rule | Only M-8 (298) may name a channel; a check searches the others |
| Drafts are mistaken for approved knowledge | The AI may only follow published Knowledge maps (MAPKIND-1) |

## Governance

No tables, errors or events. Map edits are recorded by the existing map history.

## Tests

| ID | Test |
|---|---|
| T-COMM-11-1 | All seven maps exist with the right kind and parent |
| T-COMM-11-2 | M-6 stages = `SUPPORT.md` §2 steps; reasons = the eleven codes |
| T-COMM-11-3 | No channel name in M-1 to M-7 |
| T-COMM-11-4 | After publish: an AI answers a staged "why not?" by following M-6 |

## Build notes and results (2026-11-30, Sonnet 5.5)

All maps are in account 2, still **drafts**: nothing published (an AI never publishes).

| Map | Kind (set through `map/set_kind`) | What changed |
|---|---|---|
| 381 Communication | Knowledge | Support stage says fourteen reasons and points to the Health page; the Slack mention removed (only 298 may name a channel) |
| 382 Send and confirm | Action | Added a **System** row (owner of all six stages, 1 minute each, task and done-when from the stage goals); publish check now **ready** (6 of 6). Sent-stage text corrected: holding and retries wait for story 07 |
| 383 Escalate | Action | Added a **System** row; publish check **ready** (4 of 4). "Every five minutes" corrected to every minute; "plan's admins" spelled out (owner and account admins) |
| 384 Policies | Knowledge | Quiet hours and the hourly cap say plainly that the settings are saved today and applied once an outside pipe exists |
| 385 How it works | Knowledge | Fourteen reasons; Slack mention removed |
| 386 Support | Knowledge | Seven stages in SUPPORT.md order; reason cell lists **R-01 to R-14** with who fixes each; Send test described as arriving with story 07; `comm_trace` noted as not yet in the copilot's tool list |
| 387 Handle a reply | Action (placeholder) | Unchanged; not for publishing |
| 298 Slack channels | unchanged (kept as it was) | Moved under 381 (founder's D-5 yes). Dispatch cell now says topic "schedule" goes there; Inventory cell says topic "stock". Still a draft |

**Tests:** T-COMM-11-1 (kinds and parent): checked live, 381 to 387 all under 381 with the kinds above. T-COMM-11-2: M-6 has the 7 steps in order; its reason cell holds R-01 to R-14 (read back after the edit). T-COMM-11-3: no channel name in 381 to 387 (read all seven). T-COMM-11-4 (an AI follows a published M-6): **not run**; needs M-6 published and `comm_trace` added to the copilot.

**Not done, and why**
- **Link 382 to 383 as the exception path:** the link tool needs both maps in one architecture; these maps hang under 381 by parent, not architecture (architecture 0), so the tool refuses. The founder can add the exception link on 382's "Acted or acknowledged" stage in the map editor, or we decide to give them an architecture. Not worked around.
- **The founder reads and presses Publish version** on 381, 382, 383, 384, 385, 386 (387 stays a draft placeholder; 298 stays a draft until story 07).
- Temporary helper functions were created and deleted.

## T-COMM-11-4 partly run (2026-11-30)

Map 386 (Support) was published by the founder. Frontend build 14 is live (founder uploaded).

**What was checked, through the real gate with a run ticket minted for the account's copilot login (user 28), on a staged case (two trace lines on job 695, deleted after; the tickets were ended):**
- the copilot asks `comm_trace` for person 30 on job 695 and gets the two lines newest first: **R-06** (no address on an outside pipe: who fixes it Admin, fix: add their address) and **R-02** (no rule: Map owner, publish a version). No message text, no address.
- a plain member's ticket (user 32): **Access Denied**.
- a call with no ticket: **Access Denied**.

**NOT checked, and why:** a real copilot chat that FINDS and FOLLOWS map 386. A chat needs a signed-in user and a live model call, and the copilot is pinned to one business: map 386 sits under map 381 with **no architecture** (architecture 0), so a business-pinned copilot may not see it at all. That is the same cause as the 382 to 383 link problem. Decision needed from the founder: give the Communication maps an architecture (and then link 382 to 383 and let the copilot read 386), or accept the maps as reading material for people only for now.

## Architecture made (2026-11-30, founder said yes)

- New architecture **60 "Emgram-Communication"** (account 2, draft). Maps **381 to 387 and 298** were set to it (they had none; 298 was in architecture 31, "Blooming-Party-Rentals", and moved as decision D-5 said).
- **Link added:** 382 "Acted or acknowledged" to 383 "Escalate: nobody acted" as an **exception** link (link id 51). It will count in 382's next published version only; 382 is still a draft.
- **Left as they were:** 299, 300 and 301 (the Bookings posts) are still in architecture 31 although their parent 298 moved. They are timed reports, out of scope; they can follow when story 07 comes.
- **Side effect to know:** the copilot is pinned to one business at a time, so it reads these maps only in a chat pinned to the "Emgram-Communication" business, not in a chat about Blooming. A support question asked inside Blooming still gets `comm_trace` but will not follow map 386. If the founder wants that, the support map would need to be copied into the Blooming business (a later decision).
- Helper function deleted.

## Published (2026-11-30)

Checked live: maps 381, 382, 383, 384, 385 and 386 are **active** (published by the founder). 387 (placeholder) and 298 (Slack channels) are still drafts, as intended. T-COMM-11-4 (a real copilot chat that follows 386) is the one test not run: see the notes above.
