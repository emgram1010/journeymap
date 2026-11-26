# US-AIREQ-1-00 — Check what is live (read-only)

**Epic:** AIREQ-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Done (2026-11-26)

## Description

The epic was written from the repo. Before anything is built, compare it with live Xano. Nothing
is changed in this story.

## User story

**As** the builder, **I want** to know what is really live, **so that** I do not build on a wrong picture.

## Acceptance criteria

```gherkin
Scenario: tool names are free
  Then none of requirement_list, requirement_add, step_needs_get, step_need_set, row_need_set, people_hold exists live or in ai/tool

Scenario: plan_repeat is as described
  Then live plan_repeat passes skip_job_ids only and the repeat/create_plan inputs include skip_people, skip_jobs, skip_assignments

Scenario: the context places match the repo
  Then the live MCP server text, both copilot agents and aim/policy match the repo files (drift check), or the differences are listed

Scenario: the shared logic
  Then the list of what is inline in endpoints (add requirement, list, apply to row) is confirmed against the live endpoints
```

## Counter-measures

- Read-only: `getFunction`, `getTool`, `getMCPServer`, `getAgent`, `getAPI`. No push.
- Record the findings in the epic's Test Results, and stop and ask if live differs.
