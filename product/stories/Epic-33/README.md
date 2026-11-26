# Epic-33 — START HERE. Two kinds of map: Action and Knowledge

**Status (2026-11-26):** 📋 Docs written. Build starts with story 00 (read-only).
**Raised by:** founder, 2026-11-26.
**Written by:** Opus 5.5, against the repo files and the live map tools.

| File | What it is |
|---|---|
| `README.md` | This file. |
| `MAPKIND-1-action-and-knowledge-maps/epic.md` | The epic: the rule, what exists, design, governance, tests, decisions. |
| `MAPKIND-1-action-and-knowledge-maps/US-MAPKIND-1-*.md` | One file per story. |

## The problem in one line

Every map must pass the same publish check (owner, task, duration on every stage), so a map you
only *read* (an idea, a playbook, a "how to use this tool") can never be published or signed off.

## The fix in one line

Each map is one of two kinds. **Action** maps keep today's check and are the only kind a plan can
use. **Knowledge** maps get a light check; publishing one is the human sign-off that lets the AI
read it and follow it.

## What the repo showed (the three that matter most)

- One rule decides what a plan may accept (`planner/assert_maps_publishable`); all four paths use it. One change covers every way into a plan.
- The publish check is two functions (`pub/evaluate_readiness`, `pub/evaluate_gate`) with a TypeScript twin (`readiness.ts`). The kind branch goes in the gate, so the readiness mirror stays untouched.
- **A published version only freezes the work rows today.** A knowledge map's text would not be in its version. Story 03 fixes that, and must wait for BRIEF-1's open edits to the same files.

## Build order

00 → 01 → 04 → 02 → 05 → 06 → 03 (after BRIEF-1 lands) → 07. Story 08 is deferred.

## Before building

- Ask before every Xano push (CLAUDE.md). Story 01 adds one new table; no existing table changes.
- **Opus 5.5** for 02 and 03 (publish gate and the frozen version); **Sonnet 5.5** for the rest; **Haiku 5.5** can do 07's list.
