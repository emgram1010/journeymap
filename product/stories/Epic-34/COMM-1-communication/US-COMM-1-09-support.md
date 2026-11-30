# US-COMM-1-09 — Support: the Health panel, the "why not?" trace, and the AI tool

**Epic:** COMM-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live on Xano (2026-11-30). Opus review done 2026-11-30, fixes pushed and re-tested live. Frontend not deployed
**Depends on:** stories 05, 06, 08
**Read with:** `SUPPORT.md` (this story builds what that playbook describes).

## Description

People will ask "why didn't we get that message?". The person answering is a product manager or an
AI, not an engineer. The answer must be a lookup, not an investigation.

The matcher already records a reason for every decision (story 05). This story puts those reasons
where support can reach them, in plain words, with who fixes it and how.

## User story

**As** the support person, **I want** to enter a person and a job and get the reason in one sentence, **so that** I can answer in two minutes without reading code.

## Acceptance criteria

```gherkin
Scenario: why not?
  Given support enters a person and a job (or a step, or a time range)
  When they press Explain
  Then they see one line per decision, newest first: time, what happened, the reason in plain words, who can fix it, and the fix
  And every reason is one of the eleven in SUPPORT.md

Scenario: nothing recorded at all
  Given no trace line exists for that step
  Then the answer says "No event was recorded for this step. Check Execution, then Health for a failed event" with a link

Scenario: a notification's life
  When support opens a notification by its Reference
  Then they see every state change and every send attempt in order, with times

Scenario: the Health panel
  Then a Communication panel shows: on or off, the worker's last run, each pipe's state, and counts for 24 hours (opened, acted, acknowledged, escalated, failed sends)
  And three lists: failed sends (with Try again), open past deadline, nobody acted

Scenario: try again
  When an admin presses Try again on a failed send
  Then one new attempt is made and recorded; pressing twice does not send twice

Scenario: the AI can do the same lookup
  When an AI calls the read-only tool comm_trace with a person and a job
  Then it gets the same lines, with ids and reason codes, and no message text

Scenario: the diagnostic bundle
  Then Copy diagnostic bundle includes the trace, deliveries and settings state for the chosen notification
  And no key, no address, no message text and no person's name

Scenario: the lists never disagree
  Then the reasons in the catalog, SUPPORT.md and the trace function are the same eleven codes
```

## Design

- `comm/explain(person, job, step, from, to)` reads `notification_trace` and returns the lines with text from the reason catalog. One function, used by the screen and by the AI tool.
- Health panel: one new ops endpoint in the Ops API group (`/ops/comm`), admin-only, like `/ops/exceptions`.
- AI tool `comm_trace`: read-only, behind `journey/tool_gate`, with an approved-map entry per TOOLMAP-1. It follows the knowledge map "Support — a message did not arrive" (`MAPS.md` M-6).
- The bundle: extend `ops/build_diagnostic_bundle` with a `comm` section built from an allow-list of fields.

## Counter-measures

| Risk | Prevention |
|---|---|
| The trace is pruned before support looks | `notification_trace` is its own table, kept 90 days, not touched by `prune_event_log` |
| A reason is added in code and never documented | T-COMM-09-6 compares the three lists |
| The trace shows another account's data | Every query is scoped by account on the server; cross-account test |
| The AI tool leaks message text or addresses | Returns ids and reason codes only; test asserts the field list |
| The frontend calls `/ops/comm` on the wrong base address | Use `getXanoOpsBaseUrl()`; the path includes the `:v1` suffix (CLAUDE.md) |
| "Try again" is pressed twice | The new attempt has the next attempt number; the unique index refuses a second with the same number |
| Support cannot tell a system fault from a people matter | Each reason carries "who fixes it"; R-10 says plainly it is not a fault |
| The panel says healthy while the worker is dead | The panel's first line is the heartbeat age, red after 10 minutes |
| The explain query is slow on a busy account | Indexed on (account, person, time) and (job step); limited to 200 lines with "show more" |
| The panel is visible to non-admins | Admin-only, as D-41 |

## Governance

- **Errors:** `E-COMM-012` not an admin · `030` not found · `031` already closed.
- **Events:** `comm.explain.run` (who looked up what, no content), `comm.delivery.retry_requested`.
- **Delete behaviour:** none. Read-only apart from Try again.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-09-1 | Ten staged cases, one per reason R-01 to R-10: Explain names the right one. R-11 as an eleventh |
| T-COMM-09-2 | No trace at all: the "no event recorded" answer |
| T-COMM-09-3 | Notification detail shows states and attempts in order |
| T-COMM-09-4 | Health panel numbers match a counted fixture |
| T-COMM-09-5 | Try again twice: one new attempt |
| T-COMM-09-6 | Reason list equal in catalog, `SUPPORT.md` and trace function |
| T-COMM-09-7 | `comm_trace` returns ids and codes only; refused for another account |
| T-COMM-09-8 | Bundle has no key, address, name or message text |
| T-COMM-09-9 | Non-admin cannot open the panel or call the endpoint |
| T-COMM-09-10 | Playwright: enter a person and job, read the answer |

## Build notes (2026-11-30)

- Functions (live): `communication/reason_catalog` (623), `explain`, `notification_life` (625), `health_panel` (626), `retry_delivery` (627), `comm_bundle` (628).
- Endpoints in the Ops group (730-734): `ops/comm`, `ops/comm/explain`, `ops/comm/notification`, `ops/comm/retry`, `ops/comm/bundle`. Each checks `ops/require_platform_admin` first.
- AI tool `comm_trace` (tool 203), class `read` in `aim/policy`. Needs an admin of the caller's account (E-COMM-012); the account comes from the gate, never an input. No tool-map binding is needed (read tool).
- Screen: `health/CommunicationPanel.tsx`, mounted on the Health page: worker line (red after 10 min), pipes, 24-hour counts, Failed sends with Try again, Open past deadline, Nobody acted, Why not? with a notification's life and Copy diagnostic bundle.
- The bundle is a separate endpoint, not a change to `ops/build_diagnostic_bundle` (nothing existing was touched).
- Reasons are fourteen (R-01 to R-14), not eleven; the test compares SUPPORT.md, the TypeScript catalog and the server catalog.

## Test Results (2026-11-30)

- `supportRules.test.ts`: 14 of 14 pass. Whole `npm test`: 1563 of 1563 pass. `tsc` clean.
- Live on test account 3 with a made-up notification (rows deleted afterwards):
  - Explain by job: 3 lines newest first, with the reason, who fixes it and the fix. Account 4 sees nothing for the same job.
  - Notification life and bundle: states and attempts in order. The bundle holds no message text, address or reason text. Another account gets "not found".
  - Health panel: worker heartbeat 6 seconds old, counts and the failed send listed.
  - Try again: one new attempt (attempt 2). On the in-app pipe, or once a later attempt is ok, it refuses (E-COMM-031). Wrong account: not found.
  - The worker expired the made-up notice on its own (its job does not exist), which also showed the trace line for it.
- **Not tested:** the five endpoints over real HTTP as a non-admin (the admin check is the same call the other ops panels use); the `comm_trace` tool through the AI gate; Playwright (T-COMM-09-10); two people pressing Try again at the same instant (the unique index is the guard, not exercised); deploying the screen.

## Opus review (2026-11-30)

No blocker reached a real person (communication is off on every real account). Serious ones fixed and re-tested live on test account 3 (fixtures deleted).

| # | Finding | Done |
|---|---|---|
| 1 | **Wrong answer to the main question.** "Nobody was told" lines (R-01 to R-04, R-12 to R-14) are stored with no person. So "why didn't person X hear about job Y?" missed them and said "No event was recorded" | **Fixed.** Person + job (or step) also shows that job's no-person lines. Person alone says "Nothing was recorded for this person", not "for this step". **Re-tested:** person 6 + job found the R-02 line |
| 2 | **Try again could send twice.** The attempt row was written AFTER the send, so the unique index only refused the second record, not the second send | **Fixed.** The attempt is claimed first (a "sending" row); a second press with the same number is refused before the pipe. **Re-tested:** a simulated overlap was refused (E-COMM-032) and added no row |
| 3 | Try again sent "Needs you" for a closed notice (acted, expired...) | **Fixed.** Refused, E-COMM-031. **Re-tested** after the job closed |
| 4 | Try again ignored a pipe switched off since, or an address removed | **Fixed.** Same rule as the first send; refused, E-COMM-032 |
| 5 | Failed sends listed closed notices (a Try again that can only fail) | **Fixed.** Only live notices are listed |
| 6 | One code (E-COMM-031) meant "closed" and also "nothing to send" | **Fixed.** New E-COMM-032 "There is nothing to send again", in the app catalog. Not added to the server copy (`ops/error_catalog`): it is never logged as an error code, and its live text is stored in a re-rendered form too large to re-push safely |
| 7 | The retry event said "success" even when the pipe failed again; the screen guessed the refusal reason | **Fixed.** Outcome follows the result; the screen shows the server's own sentence |
| 8 | `comm_trace` is not in the copilot's tool list or the MCP server, so no AI can call it yet; and AI members are never admins, so they are always refused | **Left, decision for later:** wiring it into the copilot changes a live agent. Recommend adding it to the copilot when story 11's support map exists |
| 9 | A crash between claim and send leaves a "sending" row, which blocks Try again on that send | **Left** (rare; no automatic clean-up). Noted for the outside-pipe story (07) |
| 10 | The panel reads every late / nobody-acted / failed row per load, one or two queries per failed send | **Left.** Fine at today's volume (all zero); revisit when real accounts switch on |

Test results after the fixes: `npm test` 1564 of 1564; `tsc` clean.

## Follow-up (2026-11-30): comm_trace wired into the copilot

- `comm_trace` added to both copilot agents (40 standard, 43 strong, the twin regenerated and checked identical apart from the allowed differences), with a short "Why a message did or did not arrive" section in the prompt.
- **Fixed before wiring it:** the tool required an account admin, but the copilot runs as its own member-level AI login, so it would have refused every copilot call. Now allowed: an owner or admin of the account, or the account's own AI login (`usr/account_rank` is_ai). A plain member is still refused (E-COMM-012). Checked live: the copilot login (user 28) passes the rule; a member (user 32) does not.
- `npm test` 1564 of 1564. **Not tested:** a real copilot chat asking "why didn't X get a message?" (T-COMM-11-4); it needs a chat run and, ideally, the support map published.
