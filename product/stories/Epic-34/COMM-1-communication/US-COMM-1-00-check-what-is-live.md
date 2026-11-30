# US-COMM-1-00 — Check what is live (read-only)

**Epic:** COMM-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Checked 2026-11-29 (items 2 and 12 partly open)
**Depends on:** nothing. **This story changes nothing.**

## Description

Every fact in this folder came from repo files. Live Xano (workspace 1) can differ. This story
compares the two and records the answers here, so later stories build on what is true.

## User story

**As** the builder, **I want** a checked list of what really exists, **so that** I do not build on a wrong assumption.

## Acceptance criteria

```gherkin
Scenario: live is compared
  When the builder fetches each item in the checklist with getTableSchema / getFunction / getAPI
  Then each is marked "same", "differs" (with the difference) or "missing"
  And nothing is pushed, patched or deleted

Scenario: a difference is found
  Then the builder stops, lists it for the founder, and waits
```

**Checklist — answered 2026-11-29, read-only, workspace 1** (marks: ✅ same · ⚠️ differs · ❓ not fully checked)

| # | Check | Answer (2026-11-29) | Mark |
|---|---|---|---|
| 1 | Next free table ids | Highest live id is **190** (`journey_map_kind`, 2026-11-26). **191–199 are free** for the nine tables. The repo's `static/tables/` also ends at 190. Uncommitted `orders/*` work could still take an id before story 01: re-check at its start | ✅ |
| 2 | Places that skip `items-v1` | Repo grep (2026-11-29) finds **20 files** naming `items-v1` (functions: `actor_template`, `remove_lens`, `set_lens_planned_work`, `exception_targets`, `ensure_items_row`, `pub/build_map_snapshot`, `pub/check_map_ready`; tools `get_gaps`, `update_stage_contract`; endpoints 44, 211, 520, 601, 603–606; `ops/error_catalog`; table 137; workflow test 28). The three `pub/*` ones were diffed against live and match. **The other files were not diffed one by one against live** | ❓ |
| 3 | `pub/build_map_snapshot`, `pub/evaluate_gate`, `pub/canonical_hash`, endpoint 201 | All four fetched live and compared with the repo: same structure and markers (RATE-1 rates, BRIEF-1 briefs, MAPKIND-1 `knowledge_text`/`ktext`, REQ-1 `req/freeze_needs` at 201 line ~611, gate kind check). Live functions updated 2026-11-26 20:50–20:52, matching the MAPKIND-1 commits. **A map with no extra rows hashes as before.** No open edits found. Not a byte-for-byte diff | ✅ |
| 4 | `log/record_task_event` and endpoint 563 | Live equals repo. 563 only calls `log/record_task_event` (`soft = false`). **Safe place for the matcher call: inside `if ($will_write)`, after the transaction, after `log/sync_job_status` and the success `ops/log_event`, wrapped in `try_catch`.** A duplicate tap (`$is_duplicate`) never reaches it. Endpoint 610 (exception) sends its own blocked event through the same function | ✅ |
| 5 | EXC-1 reason codes and where an exception is recorded | Reason codes (one list, shared with `activity_log`): `waiting_on_someone`, `missing_information`, `something_went_wrong`, `other`. An exception is a row in **`work_item_exception` (140)** written by **endpoint 610**, plus a `note` on the parent step. So `exception.raised` is emitted from 610 after its commit; `step.blocked` comes from `activity_log` | ✅ |
| 6 | Lasting identity of a person | `agent_profile` (129): `user_id`, `kind` person/ai. `planner_agent_profile` (185): links `planner_agent_id` (116) to `agent_profile_id`. `ai_member_profile` (172): `user_id`, `manager_user_id`. The step's person today is **`planner_agent.user_id`** (what `record_task_event` reads). **Confirmed:** use `user_id` when the member has a login (AI members have one too), else `agent_profile` id | ✅ |
| 7 | `account_feature_flag`: add a flag without `updateTableSchema`? | **No.** `flag_key` is an enum with only `required_fields_ui` and `publish_gate`. A new flag needs `updateTableSchema`. **`comm_setting.is_on` is the only switch** (already the plan) | ✅ |
| 8 | `prune_event_log` | Task 11, active, daily 03:00 UTC, reads `retention_policy` (table 73). **That table is empty, so the task finds no enabled policy and deletes nothing today.** Pruning exists in name only. `notification_trace` stays its own table either way. See difference D-A below | ⚠️ |
| 9 | `account_owner` (167) and team-admin check | 167: one row, account 2, user 2 ("founder, seeded 2026-11-21"); unique on account and on user. `usr/account_rank` (function 416) answers owner / admin / member / AI. **Use it for "who may change settings" and the fallback person** | ✅ |
| 10 | API group for the new endpoints | Live groups: `planner` (id 24, canonical `PE5iDldw`, holds 563/610), `Ops` (id 23, canonical `-2MhtESP`, needs `:v1`), `journey-map` (id 4, `ER4MRRWZ`, holds 201). **None is for communication.** Recommend a new group `comm` (a Xano change, so ask first). Frontend needs its own base address, as CLAUDE.md warns | ✅ |
| 11 | INT-1 (Epic-30) built since 2026-11-25? | **No.** Epic-30 README still says "Draft, nothing built". No connections/outbox tables live. Related, already live: `copilot_connection` (156), `copilot_connection_secret` (158, JWE sealing via `copilot/login_seal`), `automation_connection` (29) | ✅ |
| 12 | Map 193: current published version and pinned plans | Latest version is **id 29, version 4** (hash `1dd2ebf9…d8ed`, published about 2026-11-20); 4 versions in all (v1–v4). It already has an Items row (rates, `schema_version 2`) and one exception link to map 224. **Which live jobs pin it was not checked** (that query was declined) | ❓ |
| 13 | Time zone per account | **None.** `account` has no time zone column; nothing else stores one (the time-window table says "no timezone"). `comm_setting` must hold it, as planned | ✅ |

**Differences found (live vs repo / vs this folder)**

| ID | Difference | Why it matters |
|---|---|---|
| D-A | `retention_policy` is empty, so `prune_event_log` deletes nothing. README F-9 says `event_log` "is pruned by a task" | `notification_trace` is safe anyway. Support traces on `event_log` are not at risk today, but it grows without limit |
| D-B | **The plan allows 10 scheduled tasks and all 10 are listed** (ids 11–16, 18–21; task 18 `ops_heartbeat` is **inactive**). `copilot/prune_runs`'s own header says the same | Stories 05/08 need a worker (escalation, retries, heartbeat). It has no free slot. Options: reuse task 18's slot, or call the worker from an existing hourly task |
| D-C | `copilot_connection_secret` live description still says "encrypted value, or a reference", but the repo shows `copilot/login_seal` now seals it with JWE | None for COMM-1: the JWE pattern the epic names is real. The live description is just stale |

**Audit log (T-COMM-00-2):** this session's only entries are `workspace:read`. The function updates seen on 2026-11-28 (`orders/place_live`, `orders/overview`) are the earlier uncommitted work, not this session.

## Counter-measures

| Risk | Prevention |
|---|---|
| A "read-only" check writes by accident | Only `get*` and `list*` tools. No `runWorkspaceFunction` on anything that writes |
| The check goes stale before the build | Date every answer. Re-run items 3 and 4 at the start of stories 03 and 05 |
| Open decisions are built on a guess | List D-1 to D-8 with their recommended answers and get a yes or no on each before story 01 |

## Governance

No errors, no events, no data. Output is the filled-in checklist in this file and a "Decisions answered" table in `epic.md` §9.

## Tests

| ID | Test |
|---|---|
| T-COMM-00-1 | Every checklist row has an answer and a date |
| T-COMM-00-2 | The Xano audit log shows no write by this session |
