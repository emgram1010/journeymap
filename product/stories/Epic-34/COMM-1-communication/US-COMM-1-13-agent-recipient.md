# US-COMM-1-13 — An AI agent as a recipient (DEFERRED: designed, not in the MVP)

**Epic:** COMM-1 · **Size:** L · **Model:** **Opus 5.5** · **Status:** ⏸ Deferred
**Depends on:** stories 05, 08; AIM-1 (AI members); COP-1 (run tickets, scheduled runs). Decision D-3.

> **Parked by the founder, 2026-11-29 (decision D-3 deferred).** Phase 1 of Emgram is people only.
> The idea, its open question and its guardrails are kept in idea map **388**
> ("Idea — AI agents in the communication layer"). Pick it up when the people-only loop is live and
> AI members are doing real steps.

## Description

Emgram manages work for people, for agents, and for both together. So a recipient can be an AI
member. The rule does not change, the notification does not change. **Only the pipe differs:** a
person gets a message; an agent gets called with the task.

| Step is done by | Who is told | How |
|---|---|---|
| A person | The person | In-app + outside pipes |
| An agent | The agent | The `agent_call` pipe: the notification appears in its work list and, if allowed, starts a run |
| An agent, with a person responsible | The agent acts; the person (`ai_manager`) hears exceptions and approvals only (D-3, recommended) | Both pipes, from the same rule |

## What the MVP must already do so this is possible

- `resolve_audience` returns members by their lasting identity and is not written for people only (story 05). In the MVP it only ever returns people.
- The audience list is a catalog, so `ai_manager` can be **added with this story**. It is not in the MVP catalog (changed 2026-11-29).
- The adapter contract does not assume a human reads the message (story 06).

## User story

**As** an owner, **I want** an AI member to be told about its work the same way a person is, and a person to be told when the AI cannot act, **so that** mixed teams run on one set of rules.

## Acceptance criteria (draft)

```gherkin
Scenario: an agent is told
  Given a step assigned to an AI member and a rule for "step performer"
  Then the notification is delivered on the agent_call pipe and shows in list_my_tasks / a new list_my_notifications tool

Scenario: an agent acts
  When the agent records the step event through record_my_task_event
  Then the notification closes as acted, exactly as it would for a person

Scenario: an agent does not act
  Then it escalates at the deadline to the agent's manager, a person

Scenario: paused
  Given "Pause all AI" is on
  Then nothing is delivered to agents; notifications escalate to their managers at once

Scenario: no loops
  Given an agent's action triggers a rule whose audience is the same agent
  Then it is not told about its own action

Scenario: cost
  Then a run started by a notification counts against the AI member's daily cap, and a refused run escalates to the manager
```

## Counter-measures (to carry into the build)

| Risk | Prevention |
|---|---|
| Two agents notify each other for ever | The actor is never told about its own event; a per-job cap on agent-to-agent notifications |
| An agent is "delivered to" and nobody notices it did nothing | Same deadline and escalation as a person; the top of every chain is a person |
| A notification gives an agent more power | It carries no permission. The agent still passes `journey/tool_gate` for every action |
| Message text is treated as an instruction | The agent receives ids and the rule's fixed fields; the free-text message is marked as data |
| Runaway cost | Daily cap from AIM-1; "runs, then tells you" approval levels unchanged |
