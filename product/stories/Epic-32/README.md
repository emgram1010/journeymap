# Epic-32 — START HERE. Dashboard: task metrics, planned vs actual, progress on our goals

**Status (2026-11-26):** 🟡 Stories 00, 01 and 02 done (read-only check of live Xano; definitions table; totals maths in TypeScript, 24 tests). Story 03 built and live in Xano (functions 559 and 147, endpoint 710). Stories 04 to 07 (the page, at `/overview`) built locally and checked by hand, **not deployed**. Story 08 not done. **The live per-job report changed** (multi-step cards corrected).
**Raised by:** founder, 2026-11-26.

| File | What it is |
|---|---|
| `README.md` | This file. |
| `EPIC-DASH-1-dashboard.md` | The epic: what exists, eight decisions, nine stories, definitions, governance, tests. |

## The problem in one line

Planned versus actual can only be read one job at a time (Reports → Plan vs Action). There is no page that adds the work up, and no place that shows whether we are meeting our goals.

## The fix in one line

A read-only "Dashboard" in the left menu: task counts by status, planned vs actual across all jobs and per stage, the two PRD goals with their targets, and a list of what needs attention.

## Before building

- **All eight decisions are settled** (epic part 2). D-3 was replaced and D-8 added after story 01: planned vs actual is **two** comparisons (process and plan), and "over" uses the existing 10% band.
- `/dashboard` is already the journey-map list. This page lives at `/overview`, with the menu label "Dashboard" (D-1).
- This epic builds VAR-1's three deferred stories (stage totals, tweak signal, panel) instead of duplicating them (D-7).
- The per-job report runs one query per task. The Dashboard must not call it once per job; story 03 loads the range in bulk and shares one rule with the per-job report.
- Stories 02–04 on Opus 5.5, then an Opus review. The rest on Sonnet 5.5.
- Story 00 is read-only and compares local files to live Xano. Do it first.
- Ask before every Xano push (CLAUDE.md).

## Build order

00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08.
