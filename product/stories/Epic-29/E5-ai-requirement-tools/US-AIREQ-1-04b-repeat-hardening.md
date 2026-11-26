# US-AIREQ-1-04b — A repeat refuses the dates and choices that make no sense

**Epic:** AIREQ-1 · **Size:** S · **Model:** Opus 5.5 (date rules shared by the screen and the AI) · **Status:** ✅ Built, pushed live and tested live (2026-11-26)
**Depends on:** 04 (live). **Found by:** a read-only review of the MCP server after story 04 (2026-11-26). Nothing here was probed live; story step 0 does that first.

## Description

`plan_repeat` and the planner's Repeat screen share one set of rules (`repeat/period_dates`, `repeat/build_plan`, `repeat/create_plan`). The review found the rules hold for the plan being copied, and stop there. Four gaps, all in the shared functions, so one fix covers the screen, the copilot and outside assistants:

| # | Gap today | What it allows |
|---|---|---|
| 1 | The overlap rule (E-REPEAT-003) compares the new dates with the SOURCE plan only | A second repeat that starts one day after an earlier repeat of the same plan: two copies of the same work covering the same days. Only the exact same start date is caught (E-REPEAT-005). |
| 2 | No limit on how far away the new plan is | A repeat that starts before the source plan (in the past), or any number of years ahead. |
| 3 | No check that the source plan is still in use | Repeating an archived plan. |
| 4 | `skip_people` and `skip_jobs` may both be true | A new plan with nothing in it, and no warning. |

What already holds and does not change: every MCP tool passes `journey/tool_gate` once, every tool has a class in `aim/policy`, every plan tool checks the plan is in the business, the exact-date race is settled by a unique index, and a repeat never publishes.

## User story

**As** an owner, **I want** a repeat refused when its dates collide with a copy I already made, or are clearly a mistake, **so that** neither I nor an AI can fill my plan list with duplicates.

## Decisions needed from the founder (each has a pick)

| # | Question | Pick | Why |
|---|---|---|---|
| D-1 | Sibling overlap: refuse, or warn? | **Refuse** (new code E-REPEAT-011), naming the plan it collides with | A warning is easy for an AI to read past; a deleted or archived sibling does not count. |
| D-2 | A start date before the source plan | **Refuse** (E-REPEAT-012) | "Repeat for the next period" never means backwards. |
| D-3 | How far ahead | **At most 366 days after the source plan ends** (E-REPEAT-012, same code, different words) | Covers yearly plans; stops year-9999 typos. |
| D-4 | Archived source | **Refuse** (E-REPEAT-013): "Restore this plan before repeating it." | Archive means "not in use"; restore is one click. |
| D-5 | People and jobs both skipped | **Allow, with a warning in the answer** (reuse E-REPEAT-007's pattern) | An empty plan with the right dates and maps is a legitimate start; it must not be silent. |

## Acceptance criteria

```gherkin
Scenario: a repeat that collides with an earlier repeat of the same plan
  Given plan A was repeated to start 2027-01-01 for 14 days
  When anyone previews or creates a repeat of A starting 2027-01-05
  Then it is refused with E-REPEAT-011, naming the earlier copy
  And the same answer comes from the screen, the copilot and an outside assistant

Scenario: an earlier copy that was deleted or archived does not block
  Given the earlier copy was deleted (or archived)
  Then the repeat is allowed

Scenario: backwards, or too far ahead
  When the start date is before the source plan starts, or more than 366 days after it ends
  Then it is refused with E-REPEAT-012 and words that say which

Scenario: archived source
  When the source plan is archived
  Then preview and create are refused with E-REPEAT-013

Scenario: nothing would be copied
  When skip_people and skip_jobs are both true
  Then the preview and the draft message say the new plan will be empty, and the answer carries a warning

Scenario: nothing else changes
  When none of the above applies
  Then preview and create answer exactly as they do today (same counts, same names, same codes)

Scenario: several periods
  When a preview lists several periods and one collides or is out of range
  Then that period is marked as not possible, with its reason; the others are unaffected
```

## Counter-measures (governance)

- **One rule, one place.** Date limits go in `repeat/period_dates` (pure, already shared). The sibling check and the archived check go in `repeat/build_plan`, which the preview and the create both run. Nothing is added to `ai/tool/plan_repeat.xs` except passing the new warning into `message`.
- **Sibling check reads `plan_repeat` (table 181)** joined to the copies that still exist and are not archived. Constrain the query; do not skip rows with an `if` inside a loop (CLAUDE.md).
- **Refusals are returned, not thrown** (`reject_code` / `reject_msg`), like E-REPEAT-002/003, so each caller logs its own rejected event.
- **Error catalog:** E-REPEAT-011, 012, 013 added to `functions/ops/error_catalog.xs` and `webapp/protype-2/src/ops/errorCatalog.json` (008 and 009 are unused; check before choosing numbers).
- **Events:** a refusal logs `plan.repeat_preview` / `plan.repeat` with outcome `rejected` and the new code; the empty-plan warning logs severity `warning`.
- **The race stays with the unique index.** The sibling check is a read, so two overlapping requests at the same instant can both pass it; that is accepted and written down, not papered over with a transaction (CLAUDE.md: a transaction does not serialize).
- **No table change.** If the sibling query needs an index on `plan_repeat.source_workspace_id` alone, the existing unique index already leads with it.
- **Ask before pushing:** `repeat/period_dates`, `repeat/build_plan`, `repeat/create_plan`, `repeat/list_periods`, `ops/error_catalog`, tool 202. Drift-check each against live first.

## Tests (written before the code)

Step 0, before anything: probe today's behaviour live on test account 13 with `repeat/preview` (read-only) for gaps 1 to 4, and record what really happens. A gap that turns out to be closed already is struck from this story.

| ID | What | How |
|---|---|---|
| UT-AIREQ-04B-01 | `period_dates`: before the source, and 367 days ahead, are refused; 366 days is allowed; today's cases unchanged | unit (TypeScript twin, same table of cases) + live function |
| UT-AIREQ-04B-02 | the sibling and archived checks live in `build_plan`, not in the tool or the endpoint | source test |
| UT-AIREQ-04B-03 | new codes are in both catalogs | source test |
| T-AIREQ-04B-1 | sibling overlap refused; deleted and archived siblings do not block | live, account 13, fixtures made and deleted |
| T-AIREQ-04B-2 | archived source refused; restored source allowed | live |
| T-AIREQ-04B-3 | both skips: warning in preview and in the draft | live |
| T-AIREQ-04B-4 | several periods: one bad period does not spoil the rest | live |
| T-AIREQ-04B-5 | no change: plan 47's preview counts equal the ones recorded in story 04 | live |
| Existing | `npm test`, `tsc`, the REPEAT-1 and REPEAT-2 suites | all green |

## Out of scope (the founder's call, listed so they are not lost)

- **`publish_map` is on the MCP server.** A signed-in person's outside assistant can Publish version, while the same server's instructions say "a person presses Publish version". AI members are already blocked (`ceiling`). Options: leave it; take it off the MCP; or keep it and make it wait for approval. Needs its own decision.
- **`create_workspace` on the MCP** is in the same position (`ceiling` for AI members, open to a person's assistant).
- **A preview is a read with no cap** and takes about 3 seconds. Not a problem at today's volumes; a rate limit is a GOV-1-shaped item.
- **`skip_job_ids` is free-form JSON on the tool** and an `int[]` in the function. Junk is expected to be refused by the function; not verified.

## What changed from the plan above (decided while building)

- **D-3 refined:** the limit is 366 days after the source ends, **or 8 plan lengths when that is longer**. A flat 366 days would have broken "repeat for 8 periods" on any plan longer than about 45 days.
- **Two codes, not one:** the guard test GUARD-REG-01 allows one meaning per code, so "before the source" is E-REPEAT-012 and "too far ahead" is **E-REPEAT-015**.
- **D-5 has its own code:** the empty-plan warning is **E-REPEAT-014** (E-REPEAT-007 means something else: no job *could* be repeated).
- **The sibling rule is its own function**, `repeat/sibling_overlap`, called by `repeat/build_plan` and `repeat/list_periods` (house rule: a shared rule is never copied).
- **Catalog:** the five codes went into the app catalog only. The server-side `functions/ops/error_catalog.xs` holds no E-REPEAT code at all today (a gap older than this story; follow-up).
- **Tests live in** `webapp/protype-2/src/planner/repeatChoicesModel.test.ts`, because `npm test` runs a fixed list of files and that one is on it.
- **Several periods:** each period now carries `possible`, `reject_code`, `reject_msg`. The screen does not read them yet; a period that cannot be made is still refused by the server when it is created (follow-up: show it greyed out).

## Test Results

### Step 0 — live probe before any change (2026-11-26, read-only)

- `repeat/period_dates`, source 2026-11-15 to 2026-11-28: start **2026-01-01 accepted** (shift -318 days); start **9990-01-01 accepted**. Gap 2 is real.
- Gaps 1, 3, 4 confirmed by reading the code: no query of other copies, `is_archived` never tested in `repeat/*` or `planner/assert_workspace`, no warning when both skips are on.

### Repo (2026-11-26, nothing pushed)

- UT-AIREQ-04B-01a/b/c/d, -02, -03, -04: all pass.
- `npm test`: **1178 pass, 0 fail**. `tsc`: clean.
- Two guard tests caught mistakes on the way and were satisfied, not weakened: UT-OBS-1-01 (severity must be `warn`), GUARD-REG-01 (one code, one message).

### Live (2026-11-26, pushed with the founder's OK)

**Pushed:** new `repeat/sibling_overlap` (id 552); `repeat/period_dates` (503), `repeat/build_plan` (459), `repeat/preview` (515), `repeat/list_periods` (506), `repeat/create_plan` (465); tool `plan_repeat` (202).

**Drift check:** by timestamp, not by text. Each function's live `updated_at` was earlier than the commit that last changed its file, so nothing had been edited live since. The files were not diffed line by line.

**Tests, test account 13, source plan 47 (2026-11-15 to 2026-11-28), run with `runWorkspaceFunction`:**

| ID | Result |
|---|---|
| UT-AIREQ-04B-01 live twin | ✅ `period_dates`: before the source → E-REPEAT-012; day 366 after the end → allowed; day 367 → E-REPEAT-015; inside the source → E-REPEAT-003 (unchanged); empty → day after the end (unchanged) |
| T-AIREQ-04B-1 sibling overlap | ✅ copy A made for 11-29 to 12-12. A repeat starting 12-05: preview rule and a real create both refused with E-REPEAT-011, naming copy A and its dates. Same start date again → `exists` with copy A's id (E-REPEAT-005 behaviour unchanged). Copy A archived → no longer blocks. Copy A deleted → no longer blocks |
| T-AIREQ-04B-2 archived source | ✅ preview of the archived copy → E-REPEAT-013. "Restored source allowed" was not run separately (plan 47 is not archived and repeats normally) |
| T-AIREQ-04B-3 both skips | ✅ preview and the real create both carry the E-REPEAT-014 warning; the plan was made, empty, with its map |
| T-AIREQ-04B-4 several periods | ✅ 2 periods from 12-05: period 1 `possible: false` with E-REPEAT-011; period 2 `possible: true` |
| T-AIREQ-04B-5 no change | ✅ plan 47 preview: people 2, days 4, jobs 7, steps 14, slots 4, start times 1, windows 1, row estimate 41: identical to story 04 |
| Full write still works | ✅ a real, full repeat to 12-05 (after copy A was archived): `written` = 7 jobs, 14 steps, 4 placed, 4 reviews, 1 window, matching the preview |

**Cleaned up:** both test copies deleted with `planner/delete_workspace_cascade` (it reported every row, and `plan_repeat` has no rows left for plan 47); the scratch helper function deleted. Event-log rows from the tests remain, as intended.

**Not verified live:**
- The tool's own message with the warning in it: a tool needs a copilot ticket and cannot be run with `runWorkspaceFunction`. The functions it calls are all verified above.
- The refusals over real HTTP through the screen's endpoints (they call the same functions).
- The `plan.repeat_empty` event row was not read back.

**Found on the way:** `ai/tool/plan_repeat.xs` in the repo was missing one closing brace (the `var.update $out_message` in the draft branch). Live always had it, and both pushes supplied it; the repo file is now fixed to match.

**Follow-ups (not built):**
- The several-periods screen does not read `possible` yet.
- `repeat/list_periods` does not refuse an archived source by itself (the preview and the create do).
- A repeat of a repeat can still overlap a copy made from the original (different source); the sibling rule is per source.
- `functions/ops/error_catalog.xs` holds no E-REPEAT code.
- `create_workspace` on the MCP server (see Out of scope). `publish_map` is done, below.

### `publish_map` taken off the MCP server (2026-11-26, the founder's decision)

- Removed from the server's tool list (41 tools now) and from its instructions; the text now says a person presses Publish version, including in the scenario loop before `compare_scenarios`.
- UT-AIREQ-04B-05 added (`cop10Publish.test.ts`). `npm test`: 1179 pass, 0 fail. `tsc` clean.
- Pushed to MCP server 8 and read back: no `publish_map` anywhere in the live source. Live matched the repo before the push (this session pushed it last).
- The tool itself (`ai/tool/publish_map.xs`) still exists and is still `ceiling` for AI members; nothing calls it from the MCP server or either copilot.
- **Effect to know about:** an outside assistant can no longer finish the clone, edit, compare loop by itself; it must ask a person to publish the clone first.
- **Not verified:** that a connected outside assistant's tool list has dropped it (clients cache the list until they reconnect).

---

## 04c — follow-ups the founder approved (2026-11-26)

Five decisions were put to the founder, each with a pick; all five picks were approved.

| # | Decision | Outcome |
|---|---|---|
| 1 | Close the repeat-of-a-repeat gap | ✅ Pushed live and tested live (see below) |
| 2 | Show blocked periods on the several-periods screen | 🔧 Written and unit-tested; **not deployed** (frontend build + push, waiting for the OK) |
| 3 | Check the tool's own words live | ✅ Done through the real outside door, 17 of 17 |
| 4 | `create_workspace` on the MCP server | Left as it is (it makes a draft space; the build flow starts with it) |
| 5 | Repeat codes in the server-side catalog | Later, in its own small story |

### 1. The overlap rule covers the whole chain

- **Before:** `repeat/sibling_overlap` saw only the DIRECT copies of the plan being repeated. A → B → C: repeating A onto C's dates was allowed, because C is a copy of B, not of A.
- **Now:** it walks UP from the plan being repeated to the plan the chain started from, then DOWN to every copy and every copy of a copy, and refuses a window that shares a day with any of them that still exists and is not archived. Still E-REPEAT-011, still naming the plan it lands on.
- **Never counted:** the plan being repeated (E-REPEAT-003 covers it) and the copy for the exact same start date (E-REPEAT-005, "already repeated").
- **Bounded:** each walk stops after 20 steps, so a broken link cannot loop for ever. No conditional inside a loop.
- **Known limit:** two plans that were never linked by a repeat (made by hand for the same weeks) are not compared. That is a different rule ("no two plans may share dates") and was not asked for.
- Test: UT-AIREQ-04C-03.

### 2. The screen names a period that cannot be made

- `runPeriods` no longer sends a period the server marked `possible: false`. It is listed as "not made: <the server's reason>" in amber, counted as "not possible", and the periods after it are still made. Before, it was sent, refused, and everything after it was abandoned as "not tried".
- An older server answer with no `possible` field behaves exactly as before.
- Tests: UT-AIREQ-04C-01, -02. T-REPEAT-06-4 updated for the new `blocked` count (always 0 there).
- **Not checked in a browser.**

### 3. The tool through the real outside door

`tests/aireq04b_door_probe.py`, signed in as the test person usr2-q (account 13, business 47) with a one-time magic link, previews only (nothing written), source plan 102 picked from `plan_list`. **17 of 17 passed:**

- the door lists `plan_repeat` with the three choices, still lists `check_publish_ready`, and **no longer lists `publish_map`**;
- no choices: a plain preview, `choices` all false, no "By your choice", no warning;
- `skip_assignments`: "By your choice the scheduled assignments are left out.", 0 slots and 0 days, people and jobs unchanged;
- `skip_people`: "By your choice the people are left out (so no assignments either).", and the settled choice shows assignments off;
- `skip_jobs`: "By your choice the jobs are left out.";
- people and jobs both: "Warning: The new plan will be empty …", still only a preview;
- a start before the source → E-REPEAT-012; a start in 2099 → E-REPEAT-015;
- two periods: each carries `possible`.

Notes: this replaced the copilot chat that was proposed. It tests the same tool and the same words with no AI call, and through the door an outside assistant really uses. What it does not test is whether the copilot's own prompt makes it SET a choice when an owner asks in words. The first run hit plan 47, which is not in business 47, and was refused with E-COP-038: the tenancy rule doing its job. One call ended early in transport (IncompleteRead); the probe now retries a preview up to three times.

### Repo

`npm test`: **1236 pass, 0 fail**. `tsc`: clean.

### 1. Chain rule, live (2026-11-26, pushed with the founder's OK)

`repeat/sibling_overlap` (id 552) updated. Live matched the repo before the push (this session created it). Test chain on account 13: plan 47 (11-15 to 11-28) → copy B (11-29 to 12-12) → copy of B, C (12-13 to 12-26).

| Check | Result |
|---|---|
| Before any copy exists: plan 47 to 11-29 | ✅ allowed (no change for a plan with no copies) |
| **The gap:** plan 47 onto C's dates (12-13) | ✅ refused, E-REPEAT-011, naming C. A real create was refused the same way |
| B to 12-13, the date C was already made for | ✅ not a clash (it stays "already repeated") |
| From the end of the chain, C to 12-27 | ✅ allowed |
| From the end of the chain, a window on B's dates | ✅ refused, naming B (the walk UP works) |
| Plan 47 to 11-29, the date B was made for | ✅ not a clash |
| After both copies were deleted: plan 47 to 12-13 | ✅ allowed again |

Both test plans deleted with `planner/delete_workspace_cascade`. Not tested: a chain deeper than three plans, and the 20-step bound.
