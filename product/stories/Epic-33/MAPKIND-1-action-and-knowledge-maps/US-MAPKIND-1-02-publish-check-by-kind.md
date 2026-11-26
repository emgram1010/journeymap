# US-MAPKIND-1-02 — The publish check follows the kind

**Epic:** MAPKIND-1 · **Size:** M · **Model:** **Opus 5.5** · **Status:** 📋 Not started
**Depends on:** 01

## Description

Action maps keep today's check. Knowledge maps get a light check: a real name, at least one stage, every stage named and written. The app and the server agree, case for case.

## User story

**As** a reviewer, **I want** to sign off a playbook or how-to without inventing owners and durations, **so that** the AI can follow knowledge I approved.

## Acceptance criteria

```gherkin
Scenario: a knowledge map with no work fields
  Given a knowledge map whose stages are named and written but have no owner, task or duration
  Then the publish check answers ready

Scenario: what a knowledge map still needs
  Then an empty or placeholder title, no stages, an unnamed stage, or a stage with no text is a blocker
  And STAGE_HAS_NO_TEXT says "Write what this stage says."

Scenario: action maps are unchanged
  Given any action map
  Then the check gives exactly today's blockers and warnings (existing golden file green)

Scenario: the same answer everywhere
  Then Publish version (201), the readiness view (520), check_publish_ready and readiness.ts give the same codes for the same map
```

## Counter-measures

- The branch lives in `pub/evaluate_gate` (optional `kind` input; empty = action). `pub/evaluate_readiness` stays a pure mirror and is not edited.
- "Written text" needs the stage's non-work cells, which the snapshot does not carry yet: the gate's callers pass a small `stage_text` list until story 03 puts the text in the snapshot.
- Twin parity: a new golden file `knowledge-readiness-golden.json` read by both sides.
- Endpoint 201 has BRIEF-1's open edits: add only the kind lookup and one input to its gate call, and re-diff live before pushing.
- Tests first: UT-MAPKIND-04, 05.
