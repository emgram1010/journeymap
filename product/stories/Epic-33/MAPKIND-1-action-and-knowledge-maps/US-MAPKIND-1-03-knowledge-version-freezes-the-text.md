# US-MAPKIND-1-03 — A knowledge version freezes the full text

**Epic:** MAPKIND-1 · **Size:** M · **Model:** **Opus 5.5** · **Status:** 📋 Not started
**Depends on:** 02, and BRIEF-1's edits to the snapshot and hash being committed and pushed

## Description

Today a published version keeps only the work rows. For a knowledge map, the version must keep every cell's text, so what the AI reads is exactly what the person signed off.

## User story

**As** the founder, **I want** the AI to read the version I approved, not the draft someone edited since, **so that** my sign-off means something.

## Acceptance criteria

```gherkin
Scenario: the text is frozen
  Given a knowledge map is published
  Then its version holds every stage and every cell's text
  And a later draft edit does not change that version

Scenario: action versions do not move
  Given any action map
  Then its snapshot and hash are byte-identical to before this story (pinned)

Scenario: both sides hash the same
  Then pub/canonical_hash and versionHash.ts give the same hash for the knowledge golden fixture
```

## What BRIEF-1 already covers (checked 2026-11-26)

- BRIEF-1 story 03 (built locally, **not pushed, hash not yet reproduced by Xano**) adds `stage_briefs` (each stage's goal and Description text) and `cell_briefs` (work cells only) to the snapshot, presence-gated, with no schema bump (Epic-28 S-9).
- **Still missing for a knowledge map:** text on any other row (for example a "Done when" row with no actor type), and any text the author unchecked for display. A sign-off must freeze what was signed, so this story adds one more presence-gated array, `knowledge_cells` (every non-empty cell's text, by stage key and row key), for knowledge maps only, ignoring display hides.
- **Build on top of BRIEF-1's pushed copy**, not beside it: both change the same three files and the same hash.

## Counter-measures

- New snapshot schema version for knowledge only; action stays on its current version.
- Hash by explicit concatenation in a fixed order, never `json_encode` (CLAUDE.md); pin the expected hash on both sides.
- Wait for BRIEF-1: it is editing the same three files now. Rebase on its pushed copy.
- TOOLMAP-1 story 04 reads approved tool maps from this frozen text.
- Tests first: UT-MAPKIND-07.
