# Epic-30 — START HERE. Connections: outside systems in and out of Emgram

**Status (2026-11-25):** 📋 Draft. Nothing is built. No code, no Xano change.
**Raised by:** founder, 2026-11-25 ("integrate webhooks as a holistic solution, not a one-off").
**Written by:** Fable 5.2, same day, against the repo files. **Live Xano was not compared.**

| File | What it is |
|---|---|
| `README.md` | This file. |
| `EPIC-INT-1-integrations.md` | The epic: what exists today, the rule, eleven stories, decisions, governance, tests. |

## The problem in one line

Emgram talks to outside systems through four separate one-offs, each with its own key, log and gaps.

## The fix in one line

One **Connections** area: one address for events coming in, one queue for events going out, one
key model, one log, one screen, retries built in. A new kind of event is then a small add-on.

## What the repo showed (the three that matter most)

- The map push at Publish version is **not signed, tries once, and never tries a failed address again**.
- The token for outside tools is a **full user sign-in that lasts a year** and cannot be switched off.
- The order intake (DEMAND-1) is sound and is reused as the first handler, not rebuilt.

## Before building

- Ten decisions are in section 8 of the epic, each with a recommendation. None blocks story 00.
- Story 00 is read-only: it compares local files to live Xano and proves three platform questions (signing, reading the raw body, sending exact bytes). Do it first.
- Opus 5.5 for stories 03, 06, 07 and 10; Sonnet 5.5 for the rest; then an Opus review.
- Ask before every Xano push and every outward action (CLAUDE.md). Sending a test to any real address is outward.

## Build order

00 → 01 → 02 → 03 → 04 → 05 (events in) → 06 → 07 (events out) → 08 → 09 → 10 (move the old ones over). Story 11 is deferred.
