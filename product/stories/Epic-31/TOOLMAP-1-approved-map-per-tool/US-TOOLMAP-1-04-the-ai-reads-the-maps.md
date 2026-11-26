# US-TOOLMAP-1-04 — The AI reads the approved maps

**Epic:** TOOLMAP-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not built
**Depends on:** 02, 03

## Description

An approved map is the AI's instructions, not just a permission. get_how_i_work returns the approved tool maps that apply; the MCP server text and the copilot prompt explain the rule and what to do when refused.

## User story

**As** the owner, **I want** the AI to follow the approved steps, **so that** I do not have to correct it.

## Acceptance criteria

```gherkin
Scenario: the AI sees the steps
  When the AI calls get_how_i_work
  Then it gets the published steps of each approved tool map that applies

Scenario: a refusal tells it what to do
  When a write is refused with E-TOOLMAP-001
  Then the message names the tool and says the owner must publish its map; the AI tells the owner and stops

Scenario: one wording everywhere
  Then the MCP server text and the standard copilot carry the same rule; the strong copilot is regenerated, never hand-edited
```

## Counter-measures

- **Ask before pushing** each changed object.
- Source test: the rule text is identical in the MCP text and the copilot.
