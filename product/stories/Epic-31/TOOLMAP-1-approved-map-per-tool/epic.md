# TOOLMAP-1 — No AI write without an approved "how to use this tool" map

**Epic ID:** TOOLMAP-1
**Status:** 📋 Docs only. Nothing is built. No Xano change, no code.
**Raised by:** founder, 2026-11-26: "Make this a global requirement. Any MCP tools that are used have to have an associated map, and that map has to be approved."
**Size:** L
**Model:** **Opus 5.5** for stories 01, 02 and 05 (they change the AI gate every tool passes through), then an Opus review. Sonnet 5.5 for 00, 04, 06. **Haiku 5.5** can draft the maps' text in story 03.
**Depends on:** nothing. **Blocks:** AIREQ-1 stories 02–05 (the requirement tools are built to obey this from day one).

---

## 1. Goal

**Pain:** an AI tool that changes something works from its own short instructions, written by a
builder. No person ever approved *how* that work should be done, and nothing ties an AI's action
to a process a person signed off. A new tool is live the moment it is pushed.

**Win:** every tool that changes something has one map that says how to use it: when to call it,
in what order, what to check first, what to refuse, when to stop and ask. The AI may call that
tool only while that map has a **published version**. Approving the map is how a person switches
the capability on; withdrawing it switches it off. Every AI change traces back to a process a
person published.

## 2. The rule (agreed with the founder, 2026-11-26)

1. **One map per write tool.** Each tool that changes anything has exactly one "how to use this tool" map.
2. **Approved = published.** The map must have a published version (Publish version, a person's click), and the map must not be archived or deleted. Later draft edits do not count until published again.
3. **Writes only.** Read-only tools are exempt, so the AI can always look before it acts.
4. **Checked at the gate, every call.** `journey/tool_gate` (the first line of every tool) refuses a write when the tool has no approved map. One rule, one function: `aim/tool_map_check`.
5. **The AI reads the map.** The published steps are given to the AI with the tool (the same way the playbook is), so the map is not just a permission but the instructions.
6. **Report first, then enforce.** The existing gate switch pattern (`usr/tool_gate_mode`: report / enforce, for outside assistants and in-app agents separately) is reused: first log what WOULD be refused, then refuse.

## 3. What exists today (from the repo, 2026-11-26; story 00 re-checks live)

| What | State |
|---|---|
| `journey/tool_gate` | Every AI tool calls it first, passing `tool` (its name) and `kind` (read / write). The natural place for the check. |
| `usr/tool_gate_mode` | Four switches (outside/in-app × read/write), each "report" or "enforce". All "enforce" today. |
| Tools | 72 tools; 43 can write (story 00). The MCP server lists 41 tools; the copilot 50. |
| Permission classes | `functions/aim/policy.xs`: read, draft_map, draft_plan, own_work, ceiling. |
| Playbook | Each account has a "Copilot's own: playbook" architecture (`copilot_home`) whose maps hold the copilot's working methods. Proves "maps as AI instructions" already works. |
| Published versions | `journey_map_version`; a map is "published" when it has at least one version. Soft delete lives in `journey_map_deleted`. |

## 4. Design

| Piece | What |
|---|---|
| **Where the maps live** | One platform architecture, **"Emgram: how to use the AI tools"**, owned by the Emgram (founder) account. One map per write tool, titled by the tool's name. Every account's AI follows the same approved maps. (Decision 1.) |
| **The binding** | A small table `ai_tool_map` (tool name → journey_map_id, one row per tool, unique tool name). Written only by an admin of the platform account. No column added to any existing table. |
| **The rule function** | `aim/tool_map_check(tool)` → `{ok, reason, journey_map_id, version_id}`. Reasons: `no_map`, `not_published`, `archived`, `deleted`. Used by the gate, by Health, and by a build test. |
| **The gate hook** | In `journey/tool_gate`, only when kind is write: call the check; in report mode log a `would_refuse` event; in enforce mode refuse with **E-TOOLMAP-001** (no approved map) naming the tool and what a person must do. |
| **The switch** | A new pair of switches in `usr/tool_gate_mode`: `outside_toolmap`, `inapp_toolmap`, each "off" / "report" / "enforce". Rollback = flip to report or off. |
| **What the AI sees** | The tool's answer to a refused call says, in plain words, "this action has no approved map; ask the owner". The published map's steps are offered to the AI through `get_how_i_work` (one call lists every approved tool map that applies). |
| **Health** | A "Tool maps" panel: every write tool, its map, approved or not, and how many calls were (or would have been) refused. |

**Not changed:** read tools; the approval levels (COP-2); the business pin (COP-3); caps. This is
one more check in front of them, never a replacement.

## 5. Rules that must not bend

1. **One rule, one function** (`aim/tool_map_check`), called by the gate, Health and the build test.
2. **Fail closed in enforce mode:** a lookup error refuses the write and logs a failure (never silently allows).
3. **No AI can approve its own map.** Publishing a tool map is a person's Publish version; the gate refuses any AI write to a map in the tool-maps architecture (it is a `ceiling` area).
4. **Ceiling tools stay ceiling.** `publish_map`, `create_workspace` and the rest stay refused for AI regardless of maps.
5. **A new write tool cannot ship without a map row:** a build test fails if a tool declares `kind: "write"` and has no entry in the binding list.
6. **Everything logged** (OBS-1): every refusal and every would-refuse is an event with the tool, the caller and the reason.

## 6. Stories

| Story | What | Size | Model |
|---|---|---|---|
| 00 | Check what is live: every tool and its kind, the gate code, the mode switch, how "published" and "deleted" are read | S | Sonnet |
| 01 | The binding table and the one rule (`ai_tool_map`, `aim/tool_map_check`), with tests | M | **Opus** |
| 02 | The gate hook, in report mode; Health panel | M | **Opus** |
| 03 | Write one map per write tool (40) in the platform architecture; founder publishes them | L | Haiku drafts, founder publishes |
| 04 | The AI reads the maps: `get_how_i_work`, the MCP server text and both copilot prompts explain the rule | S | Sonnet |
| 05 | Switch to enforce, one surface at a time, after a clean report period | S | **Opus** |
| 06 | Build guard: no write tool without a map; new tools (AIREQ-1) come with their map | S | Sonnet |

**Order:** 00 → 01 → 02 → 03 (while 02 reports) → 04 → 05 → 06. Nothing refuses anything until 05.

## 7. Governance

- **Tables:** one new table `ai_tool_map` (GOV-1: id, created_at, updated_at, unique tool name, indexed map id). No existing table changes. **Ask before pushing.**
- **Existing live objects changed (ask before each push):** `journey/tool_gate`, `usr/tool_gate_mode`, `get_how_i_work`, the MCP server text, the copilot (standard copy; regenerate the strong twin).
- **Error codes:** E-TOOLMAP-001 (no approved map for this tool), E-TOOLMAP-002 (the check itself failed; refused to be safe). Added to the catalog with their guard tests.
- **Events:** `toolmap.would_refuse`, `toolmap.refused`, `toolmap.check_failed` (feature TOOLMAP-1).
- **Rollback:** the mode switch. Off = today's behaviour exactly.

## 8. Tests

| ID | Test |
|---|---|
| UT-TOOLMAP-01 | Every tool file with `kind: "write"` has an entry in the binding list; read tools do not need one. |
| UT-TOOLMAP-02 | The gate calls `aim/tool_map_check` only for writes, and only the mode switch decides report vs enforce. |
| UT-TOOLMAP-03 | No tool can write into the tool-maps architecture (ceiling). |
| Live | For one tool: no map → would-refuse logged (report) / refused E-TOOLMAP-001 (enforce); map drafted but unpublished → refused; published → allowed; archived or deleted → refused; a read tool → never checked. Outside assistant and in-app copilot each. Mode off → identical to today. |

## 9. Decisions (founder accepted all four picks, 2026-11-26)

1. **Where the maps live.** ✅ *Decided: one platform set, owned by Emgram, used by every account.* One approval covers everyone and onboarding needs nothing. Alternative: each account approves its own set (more control per business, but ~40 maps to publish before any AI can write).
2. **What "approved" means.** ✅ *Decided: the map has a published version and is not archived or deleted.* Uses what exists. Alternative: a separate "approved for AI" sign-off on each version.
3. **Rollout.** ✅ *Decided: report for 7 days, then enforce in-app first, then outside assistants.* Alternative: enforce at once (faster, but any missing map stops the AI the same minute).
4. **`record_my_task_event`** (an AI recording its own work on a live job). ✅ *Decided: covered by the job's own published map version*, so it needs no separate tool map. Alternative: give it a tool map like the rest.

## 10. Test Results

### Story 00 — what is live (2026-11-26, read-only, nothing changed)

- **Tools:** 72 live, 72 in the repo, same names, no duplicates.
- **What really writes (read from each tool's gate call, not a text search):** 42 tools pass `kind: "write"`, 28 pass `"read"`. `plan_repeat` decides at run time (`$gate_kind`: read for a preview, write to create), so it counts as a write tool: **43 tool maps**, not 40. `search_xano_docs` never calls the gate (it only reads Xano's docs).
- **The epic's first count was wrong:** a plain text search missed tools whose gate call is written over several lines (`batch_update`, `fill_cells`, `clone_scenario`). Story 06's build guard must read the gate call itself and treat a variable kind as write.
- **Gate (`journey/tool_gate`, id 311) and switch (`usr/tool_gate_mode`, id 310):** identical in logic to the repo. All four switches are "enforce". `$kind` is final at repo line 43; the answer is at lines 748–760. A read goes through every check too (no early skip), so the new check must be added only on the write path.
- **Published, archived, deleted:** Publish version sets the map's status to "active" and writes a `journey_map_version`; an archived map cannot be published; soft-deleted maps are read through `journey/deleted_map_ids` (reuse it, do not re-query the table).
- **Platform architecture:** none exists yet. Story 03 creates "Emgram: how to use the AI tools" in the founder's account (2).
- **Changed meanwhile by another session:** `publish_map` was taken off the live MCP server (41 tools listed). It remains a write tool file, refused for AI as a ceiling tool.

### Story 01 — the binding table and the one rule (2026-11-26, Opus 5.5)

- **Built and pushed (founder's yes):** table `ai_tool_map` (id 189; unique tool name, indexes on map and binder) and function `aim/tool_map_check` (id 554). The gate does NOT call it yet (story 02), so nothing changed for any AI.
- **Tests first:** `src/copilot/toolMap.test.ts`, 5 source tests; the schema audit knows the table. `npm test` 1184 of 1184.
- **Live, on five throwaway rows (deleted after):** a published map (193) → ok, version 29; a draft never published (357) → not_published; an archived map (189) → archived; a soft-deleted map (356) → deleted; a map id that does not exist → deleted; a tool with no row (`plan_repeat`) → no_map. A second row for the same tool was refused by the database.
- **Not tested live:** "a published map edited again as a draft stays ok" (the rule reads only versions, so it holds by design).
- **Found:** `deleteTableContentBulk` reported success_total 0 and deleted nothing; the rows were removed one by one. Use single deletes for cleanup.

### Story 02 — the gate checks every write, in report mode (2026-11-26, Opus 5.5)

- **Pushed (founder's yes):** `journey/tool_gate` (311; the live copy was still the drift-checked one), `usr/tool_gate_mode` (310; adds `outside_toolmap` and `inapp_toolmap`, both "report"), `ops/tool_maps_panel` (555), `GET ops/tool_maps` (708, Ops group, platform admins only). App: Health "Tool maps" panel (needs a frontend build to show).
- **How report works:** the check runs only for writes, only when every other check passed. A missing map logs `toolmap.would_refuse` and marks the audit row `would_refuse` with E-TOOLMAP-001; the call goes ahead. Report never touches `$ok`, so the rule "an AI is refused on any failed check" cannot turn a report into a refusal. Enforce (story 05) refuses; a broken check refuses there too (E-TOOLMAP-002).
- **Tests first:** `health/toolMapsModel.test.ts`, 7 tests (panel model, writes-only, report never sets `$ok`, fail closed, switches, admin-only). `npm test` 1191 of 1191, `tsc` clean. Error codes E-TOOLMAP-001/002 in the catalog.
- **Live, outside assistant (real MCP):** a write (`update_journey_settings` on draft map 357) went ahead and logged one would-refuse with reason `no_map`; a read (`list_tags`) was not checked. Real traffic: another assistant in the founder's account was building maps 363/364 at the same time; its `update_stage_contract` calls all went ahead, each audited `would_refuse` / E-TOOLMAP-001. The panel function returns both modes on report and every event with its tool.
- **Not tested live:** the in-app copilot surface (same code path, keyed by context `inapp`), and the Health panel on screen (not in the deployed build yet).
- **Expected noise:** until story 03's maps are published, every AI write logs a would-refuse event.

### Story 03 — the tool maps (2026-11-26, drafted; waiting for the founder to publish)

- **Architecture 59** "Emgram: how to use the AI tools" (founder's account 2). Nine draft maps, all passing the Publish version checklist (6 of 6, no blockers):

| Map | Covers |
|---|---|
| 365 planning tools | the 11 plan_* write tools |
| 366 map building | create_journey_map, scaffold_map, scaffold_structure, mutate_structure, build_journey_map, clone_scenario |
| 368 cell content | fill_cells, update_cell, batch_update, set_cell_status, batch_set_status, update_actor_cell_fields |
| 369 map settings | update_journey_settings, update_stage_contract, update_actor_identity |
| 370 links and labels | link_map, tag_map, untag_map, label_map |
| 367 copilot memory and playbook | save_note, record_goal, save_skill, retire_skill, record_skill_used |
| 371 workflow runs | invoke_map, save_workflow_state, export_workflow_output |
| 372 research and stronger model | research_topic, request_step_up |
| 373 publishing and new businesses | publish_map, create_workspace |

- **Shape (founder approved the pilot):** six stages (When to use, Read first, Steps, What is refused, Stop and ask, Done when); rows Guidance, Tools this covers, and The AI (owner of every stage, with a task, a done-when and a 1-2 minute duration, which the checklist requires).
- **Bound:** 42 of the 43 write tools in `ai_tool_map` (rows 7-48); the list is saved as `tool-map-bindings.json` for story 06. Check: a bound tool now answers not_published.
- **Not bound:** `record_my_task_event` (decision 4 says it needs no map; the rule has no exemption yet, see "Gaps").
- **Gaps found, both decided by the founder (2026-11-26, accepted my picks):** (1) `aim/tool_map_check` gets a short exempt list; `record_my_task_event` is on it and answers `exempt` (ok). (2) Rule 3 (no AI writes into architecture 59) is built in story 05, before enforce.
- **Tool text to fix later:** `link_map`'s own instructions still tell the AI to call publish_map; `build_journey_map` calls an endpoint with an empty path and may build nothing (map 366 tells the AI to check with get_map).
- **Set to Knowledge (founder, 2026-11-27):** all nine are MAPKIND-1 "knowledge" maps (via `map/set_kind`, before any publish, because a map's kind locks at its first publish). `map/kind_of` reads knowledge for 365-373; maps 365 and 373 re-checked: still ready. A plan can never take them.
- **Next:** the founder presses Publish version on each of the nine maps.

### Exempt list (founder's decision 1, 2026-11-27)

- **Pushed (founder's yes):** `aim/tool_map_check` (554) now has an exempt list holding only `record_my_task_event`, decided before any other reason. The first push attempt was dropped by the connector and did not land (checked by its unchanged updated_at); the retry landed.
- **Live:** `record_my_task_event` answers ok / exempt; `plan_repeat` answers not_published (map 365, unpublished); an unknown tool answers no_map. Health shows exempt as "needs no map".
- **Tests:** UT-TOOLMAP-01-f added; `npm test` 1226 of 1226. `tsc` reports 2 errors in `src/mapkind/knowledgeReadiness.test.ts`, another session's unfinished MAPKIND-1 file, not this change.
- **All 43 write tools are now covered:** 42 bound to a map, 1 exempt.

