# US-AIREQ-1-05 — The AI has the context wherever it looks

**Epic:** AIREQ-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not built
**Depends on:** 02, 03, 04

## Description

A tool the AI does not understand gets used wrongly. Put the same plain-words guidance in every
place an AI reads, from one source, and make the build fail if one drifts or is missing.

## User story

**As** the support person, **I want** the AI to know what a requirement, a need and a hold are and what it may not do, **so that** I do not have to correct it.

## Acceptance criteria

```gherkin
Scenario: the MCP server text
  Then ai/mcp_server/journey_map.xs has a Requirements section (vocabulary, call order, never guess a step or id, you cannot record what a person holds) and the new tools are in its tools list

Scenario: both copilots
  Then emgram_copilot.xs and emgram_copilot_strong.xs carry the same section in the copilot's voice and list the new tools

Scenario: permission classes
  Then every new tool has a class in functions/aim/policy.xs (read, or draft_map)

Scenario: one vocabulary
  Then the vocabulary block is identical in all three places

Scenario: the AI is told to ask for a person
  Then when asked to record what someone holds, the guidance says to ask the owner to do it in Agents, and the tool refuses with the existing code

Scenario: an outside assistant sees the tools
  Then a caller with the right module sees them listed, and a caller without it does not (door probe, as in REPEAT-1 story 07)
```

## Counter-measures

- The strong copilot is generated: edit only `ai/agent/emgram_copilot.xs`, run `scripts/gen_strong_copilot.py`, push both; a test checks the twin is current.
- Source tests UT-AIREQ-01 and UT-AIREQ-02 (epic §8). Run with `npm test`.
- Push order: tools first, then the MCP server, the copilots and the policy, each with a drift check against git. **Ask before each push.**
- Live door probe with a real outside-assistant login; never print a token.
- After the push, ask the copilot in the app one question ("what does the unload step need?") and record the answer in Test Results.
