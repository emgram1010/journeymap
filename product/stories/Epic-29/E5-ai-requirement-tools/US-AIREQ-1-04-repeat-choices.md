# US-AIREQ-1-04 — The AI can repeat a plan with the screen's choices

**Epic:** AIREQ-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 🔧 Written in the repo and tests green; NOT pushed to Xano (waiting for the founder's OK)
**Depends on:** 00 (independent of 01–03)

## Description

The screen lets a planner choose not to carry people, jobs or assignments into a repeat
(REPEAT-2). The AI tool `plan_repeat` still passes only `skip_job_ids`. Add the same three
choices. Omitted means copy everything, as today.

## User story

**As** an owner, **I want** to say "repeat next week, but leave the assignments out", **so that** the AI does what the screen would.

## Acceptance criteria

```gherkin
Scenario: choices are passed through
  When the AI calls plan_repeat with skip_assignments true
  Then the preview and the draft leave assignments out, and the message says so

Scenario: omitted means copy everything
  When the AI leaves all three choices out
  Then the result is exactly what plan_repeat gave before

Scenario: the preview shows each choice
  Then the counts say how many people, jobs and assignments were left out by choice

Scenario: still a draft, still the same checks
  Then nothing else about the tool changes
```

## Counter-measures

- Pass the three flags through `repeat/preview` and `repeat/create_plan`, which already take them (confirmed in the repo, re-checked in story 00).
- Existing `repeatAiTool.test.ts` still passes; add UT-AIREQ-05.
- Update the tool's `instructions`, the MCP `plan_repeat` text and both copilot prompts in the same change (story 05 checks all three agree).
- **Ask before pushing** (existing live tool).
