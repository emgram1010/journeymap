# US-COMM-1-12 — Replies come back (DEFERRED: designed, not in the MVP)

**Epic:** COMM-1 · **Size:** L · **Model:** **Opus 5.5** · **Status:** ⏸ Deferred
**Depends on:** stories 05–09 built and in real use; AIM-1 (AI member, tool gate, daily cap)
**Why deferred:** outgoing must prove itself first. **Why written now:** outgoing has to save what replies will need.

> **Security gate (epic §8a, rule S-3, founder approved 2026-11-29).** This story is the first time
> anything comes IN from a pipe. Before any code is pushed: an Opus security review, recorded in the
> epic's Test Results. Every reply must pass the pipe's own signature check, a refusal of old or
> repeated requests, a match from the sender to one member of the same account, and a rate limit.
> A reply that fails any of these is dropped and logged, never acted on.

## Description

A person answers a notification where they received it: "done", "blocked, no truck", a photo, or a
question. The answer becomes a recorded event in Emgram, made **as that person**, through the same
engine and the same checks as the app. Nothing is decided in the channel (principle P-2).

Replies cost AI tokens only when nothing cheaper works:

| Tier | What | Cost |
|---|---|---|
| 1 | A button from the notification's generic reply options (Got it, Done, Blocked) | none |
| 2 | Plain words matched by a small fixed list ("done", "blocked: …", "start") | none |
| 3 | Anything else goes to the Emgram AI agent, on the cheapest model that works, with only that step's context | tokens, under a daily cap |

## What the MVP must already do so this is possible

- `notification_delivery` stores the pipe's message id and thread (story 07).
- Reply options are generic in the envelope (story 06).
- `comm_address` maps a pipe identity back to one person (story 06).
- The adapter contract has a fourth part, "say what a reply looked like", left unbuilt (story 06).

## User story

**As** a team member, **I want** to answer from where I got the message, **so that** I do not have to open another app to say "done".

## Acceptance criteria (draft)

```gherkin
Scenario: a button
  When I press Done on a notification about my step
  Then the step is marked done as me, the notification closes as acted, and no AI ran

Scenario: plain words
  When I reply "blocked: no truck" in the thread
  Then the step is marked blocked with that note, and no AI ran

Scenario: a question
  When I reply "what's the gate code?"
  Then the AI agent answers in the thread from what that job's record holds, or says it does not know
  And the tokens used are counted against the account's daily cap

Scenario: the cap is reached
  Then the reply is "I can't answer questions right now. Open the job: [link]" and buttons and plain words still work

Scenario: not you
  When someone other than the recipient replies, or the sender cannot be matched to a team member
  Then nothing changes and a trace line records it

Scenario: the sender is checked
  Then an incoming message is accepted only with the pipe's valid signature, once per message id

Scenario: an action that needs care
  When a reply would skip a step or decide an exception
  Then it asks for a confirm button first
```

## Counter-measures (to carry into the build)

| Risk | Prevention |
|---|---|
| Someone acts as another person | The pipe's signed user id → `comm_address` → one person; no match, no action |
| A reply text carries instructions aimed at the AI | The AI gets the text as data, can only call read tools plus `record_my_task_event` for that one step, behind `journey/tool_gate` |
| A forged or replayed incoming message | Signature check; unique index on the pipe's message id; reject old timestamps |
| Token cost grows unseen | Tiers 1 and 2 first; per-account daily cap; usage on the Health page; tiny context (one step) |
| The door has no sign-in | Its own path prefix; stored first, then acted on; rate-limited by a count on its own table |
| A reply lands after the step moved | The engine's own transition rules refuse it; the answer says the current status |
| Two pipes, two reply formats | Each adapter turns its format into one generic "inbound message"; the core sees only that |

## Open questions

- Does a free-form answer ever change a record, or only buttons and plain words? **Recommended:** only tiers 1 and 2 change records; the AI answers and suggests.
- Where does the incoming door live, and does it become INT-1's "in" side? Decide with D-1.
