# Epic-28 — START HERE. Task brief: map context reaches the Planner and Execution

**Status (2026-11-25):** 📋 Written, not built. Nothing in Xano or the app was changed.
**Raised by:** founder, 2026-11-25.

| File | What it is |
|---|---|
| `README.md` | This file. |
| `EPIC-BRIEF-1-task-brief.md` | The epic: what is missing today, the rule, eight stories, governance, tests. |

## The problem in one line

A task designed on the map reaches the Planner and Execution with a title, a "done when" and minutes. The Description row, the stage goal and the other instructions are dropped at Publish version.

## The fix in one line

Publish a read-only "task brief" inside each map version, mark on the map every field that travels, let the architect uncheck any of them, and show it to the scheduler and the performer.

## Before building

- Settled: an uncheck covers the whole row (D-6); working fields travel by default, each is marked on the map and the architect can uncheck it (D-2); private fields never travel (D-3); free text shows in the brief but never creates tasks (D-4); Publish version refuses an over-long brief field (D-5). The 2,000-character limit is a guess to confirm after story 01.
- Story 03 changes the publish snapshot and its hash. Use Opus 5.5 for it, then an Opus review.
- Story 01 is read-only and compares local files to live Xano. Do it first.
- Ask before every Xano push (CLAUDE.md).

## Build order

01 → 02 → 03 → 04 → 05 → 06 and 07 (either order). Story 08 is deferred.
