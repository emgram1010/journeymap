# MAPKIND-1 — Two kinds of map: Action and Knowledge

**Epic ID:** MAPKIND-1
**Status:** 📋 Docs written 2026-11-26. Nothing built. No Xano change.
**Raised by:** founder, 2026-11-26: "If the map is type action, then we publish [and it can go to a plan]. If it's just knowledge, playbooks, how-tos, there's no reason to create a plan. We just publish it. That means the reviewer (the human) has reviewed it, and it's ready for the AI to read, to understand, and also get the authority of taking action. Think about it almost like a sign-off."
**Size:** L
**Model:** **Opus 5.5** for stories 02 and 03 (publish gate, frozen versions), then an Opus review. **Sonnet 5.5** for 00, 01, 04, 05, 06. **Haiku 5.5** can draft 07's list.
**Depends on:** PUB-1 (built), PLAN-1 (built). Story 03 waits for **BRIEF-1** (Epic-28), which has open, uncommitted edits to the same files.
**Unblocks:** **TOOLMAP-1 story 03.** Its ~43 "how to use this tool" maps are knowledge maps; under today's check none of them can be published, so no AI write could ever be approved.

---

## 1. Goal

**Pain:** there is one publish check, built for work. It demands an owner, a task and a duration on
every stage. A map that is meant to be *read* (an idea, a playbook, a how-to, a tool map) can never
pass it, so it can never be signed off. And nothing stops a reading map from being dropped into a
plan, where it would generate tasks nobody should do.

**Win:** every map is one of two kinds, chosen up front.

| | **Action** | **Knowledge** |
|---|---|---|
| What it is | Steps someone does (a person or the AI) | Something to read: ideas, playbooks, how-tos, tool maps |
| Publish check | Today's check, unchanged | A light check: a real name, at least one stage, every stage named and written |
| What publishing means | The version plans can pin and run | **Human sign-off:** the AI may read it, follow it, and act on it where it grants that (TOOLMAP-1) |
| Can go in a plan | Yes | **No**, refused everywhere |

Automation is not a third kind: it is an action map whose owner is the AI. An overview is not a kind
either: it is any map with submaps, which `parent_map_id` already records.

## 2. The rule

1. **Two kinds only: `action` and `knowledge`.** A map with no kind recorded is `action`, so every existing map behaves exactly as today.
2. **One rule, one function.** `map/kind_of(map_ids)` answers the kind of each map. The publish gate, the plan check, the tools and Health all call it; none reads the table itself.
3. **A person chooses the kind.** The AI may suggest it and may set it on a draft it is building, but it can never change the kind of a published map.
4. **The kind is locked after the first publish** (decision 2). To change it, clone the map. This keeps every version's meaning fixed: an action version is always runnable; a knowledge version never is.
5. **Plans accept action maps only.** `planner/assert_maps_publishable` refuses a knowledge map with **E-PLAN-017**, on every path into a plan.
6. **Publishing a knowledge map is the sign-off.** It is the same Publish version button, a person's click, never the AI's (`publish_map` is a ceiling tool and off the MCP server). Its version freezes the map's full text, so what the AI reads is exactly what the person approved.

## 3. What exists today (from the repo, 2026-11-26; story 00 re-checks live)

| What | State |
|---|---|
| `journey_map` | Has `status`, `map_level`, `parent_map_id`. No kind. Many `filters=trim` text columns, so `updateTableSchema` would drop their validators (CLAUDE.md): **use a side table**, like `journey_stage_owner`. |
| `intent` (sop / automation / hybrid) | Returned by the map tools, overlaps this epic. Left alone here; retiring it is deferred (story 08). |
| Publish gate | `pub/evaluate_readiness` (a pure mirror of `readiness.ts`) → `pub/evaluate_gate` (adds the real-title and inactive-item rules). Called by endpoint 201 (Publish version), 520 (readiness), `pub/check_map_ready` (the `check_publish_ready` tool). |
| Frozen version | `pub/build_map_snapshot` keeps only cells on **work-doing rows**. A knowledge map's text would be lost from its version. Hashed by `pub/canonical_hash` ↔ `versionHash.ts`. **BRIEF-1 has uncommitted edits to 201, the snapshot and the hash right now.** |
| Into a plan | `planner/assert_maps_publishable` (owned + has a version). Called by 550 (template create), 552 (template edit), `planner_ops/accept_maps` (endpoint 570 and the `plan_accept_map` tool). `repeat/create_plan` copies links already accepted. |
| Sign-off for the AI | TOOLMAP-1: a write tool may run only while its tool map has a published version (`aim/tool_map_check`). Those maps are knowledge maps. |

## 4. Design

| Piece | What |
|---|---|
| **Table** | `journey_map_kind`: `journey_map_id` (unique), `kind` enum `action`/`knowledge`, `set_by_user_id`, `created_at`, `updated_at`. No row = action. No column on `journey_map`. |
| **The rule** | `map/kind_of(map_ids)` → `{kinds: {"<id>": "action"|"knowledge"}}`, every requested id answered (absent row → action). Read-only. |
| **Setting it** | `map/set_kind(actor, journey_map_id, kind)`: owner-scoped; refused once the map has a version (E-MAPKIND-001); bad value → E-VAL-001; logs `mapkind.set`. Endpoint `PATCH journey_map/{id}/kind`; the map tools take an optional `kind` on create and get one setter. |
| **Publish gate** | `pub/evaluate_gate` gets an optional `kind` input (empty = action, so old callers are unchanged). Knowledge: drops the work rules (owner, task, duration, partial cell), keeps the real title, at least one stage, every stage named, and adds "every stage has written text" (`STAGE_HAS_NO_TEXT`). `readiness.ts` gets the same branch and the same codes; golden fixtures pin both. `pub/evaluate_readiness` is not changed. |
| **Frozen text** | For a knowledge map, the snapshot also keeps every cell's text (not only work rows), under a new snapshot schema version, hashed the same on both sides. Action snapshots are byte-identical to today. |
| **Plans** | `planner/assert_maps_publishable` adds reason `knowledge_map` (checked after `not_found`, before `not_published`). Each caller turns it into E-PLAN-017 with the map's name. |
| **The app** | Map settings: Action / Knowledge with one line each. The readiness panel shows the right checklist. The planner's "add a map" list hides knowledge maps. Map lists show a small kind badge. |
| **The AI** | `get_map`, `list_maps`, `check_publish_ready` return `kind`; `list_maps` filters by it; `create_journey_map` takes it. Both copilot prompts and the MCP text say: a published knowledge map is a person's sign-off; read it before acting; never put one in a plan. |

**Not changed:** action maps' publish check, Publish to live, the approval levels (COP-2), TOOLMAP-1's rule.

## 5. Rules that must not bend

1. **No row = action.** Rollback is deleting rows (or ignoring the table); today's behaviour returns exactly.
2. **One rule, one function** (`map/kind_of`). Twin parity: the gate's knowledge branch and `readiness.ts` produce the same codes, pinned by a shared golden file.
3. **Fail closed in plans:** if the kind lookup fails, `assert_maps_publishable` refuses (never lets a map in on an error).
4. **Locked after first publish.** No path, human or AI, changes the kind of a map that has a version.
5. **Action snapshots do not change by a single byte** (existing version hashes must stay valid).
6. **Everything logged** (OBS-1): every kind set, every refusal, every publish carries the kind.

## 6. Stories

| Story | What | Size | Model | MVP |
|---|---|---|---|---|
| 00 | Check what is live: `journey_map` columns, next table id, BRIEF-1's state on 201 / snapshot / hash, every caller of the gate and of `assert_maps_publishable` | S | Sonnet | ✅ |
| 01 | The kind: `journey_map_kind`, `map/kind_of`, `map/set_kind`, endpoint, events | M | Sonnet | ✅ |
| 02 | Publish check by kind: gate branch, `readiness.ts` twin, golden file, callers pass the kind | M | **Opus** | ✅ |
| 03 | A knowledge version freezes the full text (snapshot + hash, both sides) | M | **Opus** | ✅ (after BRIEF-1) |
| 04 | Plans refuse knowledge maps (E-PLAN-017 on all four paths) | S | Sonnet | ✅ |
| 05 | The app: choose the kind, see the right checklist, planner hides knowledge maps | M | Sonnet | ✅ |
| 06 | The AI: tools read, filter and set the kind; prompts explain the sign-off | S | Sonnet | ✅ |
| 07 | Sort the existing maps: a suggested kind for each, the founder confirms | S | Haiku drafts | after MVP |
| 08 | Retire `intent` (sop / automation / hybrid) | S | Sonnet | ⏸ deferred |

**Order:** 00 → 01 → 04 → 02 → 05 → 06 → 03 → 07. Nothing refuses anything until 04 is pushed, and 04 only refuses maps someone has marked knowledge.

## 7. Governance

- **Tables:** one new table `journey_map_kind` (GOV-1: id, created_at, updated_at, unique `journey_map_id`). Delete behaviour: a map's hard delete removes its kind row in `journey/delete_map_cascade`. No existing table changes. **Ask before pushing.**
- **Validation (friendly, server re-checks):** kind must be `action` or `knowledge` (E-VAL-001, "Choose Action or Knowledge."). Keep the user's choice on a refused save.
- **Error codes (catalog, both copies, with guard tests):**
  - **E-MAPKIND-001** — "This map has been published, so its kind is fixed. Clone it to make a [other kind] version." (user, info)
  - **E-MAPKIND-002** — "Only a person can change the kind of a published map." (AI caller refused; user, info)
  - **E-PLAN-017** — "'[map]' is a knowledge map. Only action maps can be used in a plan." (user, info)
- **Events (feature MAPKIND-1):** `mapkind.set` (success / rejected), `mapkind.check_failed` (failure); `PUB-1` publish events gain `metadata.kind`; `PLN-9` / `PLAN-1` refusals carry E-PLAN-017.
- **Rollback:** delete the kind rows (all maps become action again); the gate's empty-kind path is today's code.

## 8. Tests

| ID | Test |
|---|---|
| UT-MAPKIND-01 | The table: unique `journey_map_id`, enum of exactly two values, `updated_at`; the schema audit knows it. |
| UT-MAPKIND-02 | `map/kind_of` only reads, answers every requested id, and treats a missing row as action. |
| UT-MAPKIND-03 | `map/set_kind` refuses a map with a version (E-MAPKIND-001) before writing, and logs both outcomes. |
| UT-MAPKIND-04 | `readiness.ts`: a knowledge map with no owners, tasks or durations is ready; one with an unnamed stage or a stage with no text is not; an action map's result is unchanged (existing golden file still green). |
| UT-MAPKIND-05 | Gate source: the knowledge branch skips exactly the four work codes and keeps title, stage and placeholder rules; an empty kind takes the old path. |
| UT-MAPKIND-06 | `assert_maps_publishable` checks kind through `map/kind_of`, returns `knowledge_map`, and every caller maps it to E-PLAN-017. |
| UT-MAPKIND-07 | Snapshot: an action map's snapshot is byte-identical to today (pinned hash); a knowledge snapshot carries every cell's text and hashes the same in XanoScript and TypeScript. |
| UT-MAPKIND-08 | Error codes E-MAPKIND-001/002 and E-PLAN-017 are in both catalogs. |
| Live | On throwaway maps: set knowledge → publish with no owners passes; unnamed stage refused; add it to a plan by endpoint 570, template 550/552 and `plan_accept_map` → E-PLAN-017 each time; change kind after publish → E-MAPKIND-001; an action map → everything as today. |

## 9. Decisions (picks marked; founder to confirm)

1. **Only two kinds.** ✅ *Agreed with the founder 2026-11-26.* Automation and overview are not kinds.
2. **Kind locked after first publish.** *Pick:* yes, clone to change. Keeps every version's meaning fixed and needs no per-version kind. Alternative: allow a change, which then needs a kind stored on each version and a fresh publish before plans can use it.
3. **What "knowledge ready" needs.** *Pick:* a real name, at least one stage, every stage named, and some written text on every stage. Alternative: name and one stage only (faster, but an empty stage could be signed off).
4. **Default for a new map.** *Pick:* action, the same as today, so nothing changes until someone chooses. Alternative: ask on create.
5. **Does publishing an action map create a plan?** *Pick:* no. Publishing makes it **available** to plans; a person still creates the plan and adds jobs (PRD D-31). Alternative: publish also drafts an empty plan.

6. **The older COP-4 label (insight / runnable).** ✅ *Decided by the founder 2026-11-27: Action / Knowledge is the one kind; the old label is retired (the pick below).* *Found 2026-11-27 (my miss in story 00).* `copilot_map_profile.kind` already labels a map "insight" (read) or "runnable" (plan and run), written by the copilot's `label_map` tool and shown in "What the copilot knows". *Pick:* **Action / Knowledge is the real kind (it is enforced); the old label stops being a separate choice.** insight = Knowledge, runnable = Action, read from `journey_map_kind` (no row = Action); `label_map` keeps its other fields (made by, sources, research note, tested) and its `kind` input is retired or mapped onto `map/set_kind`. *Alternatives:* (a) keep both and let them disagree (confusing); (b) copy the old values across once, then retire the old column; (c) drop MAPKIND-1's table and enforce on the old label instead (needs a stricter table and a rework of stories 01–04). Nothing changes until the founder decides.

## 10. Test Results

### Story 00 — what is live (2026-11-26, read-only, partial)

- **Next free table id:** 190 (live tops out at 189, `ai_tool_map`).
- **No map/kind function or table exists live.**
- **`planner/assert_maps_publishable` (live id 125) and `planner_ops/accept_maps` (347):** same logic as the repo.
- **Not yet checked:** live 550 / 552 / `journey/delete_map_cascade` against the repo (do just before pushing), and BRIEF-1's state on 201 / snapshot / hash (needed for stories 02 and 03).

### Decision 6 — pushed live and checked (2026-11-27, founder's yes)

- **Pushed:** new function `map/kind_word` (561); tools `label_map` (165) and `get_business_memory` (164); endpoints 652 and 648; agents "Emgram Copilot" (40) and "Emgram Copilot Strong" (43). The strong agent's generator (`scripts/gen_strong_copilot.py`) was run first: its output is identical to the edited file. Live 165, 164, 648, 652 and 40 were compared with the repo first (same logic).
- **`map/kind_word` live:** Insight → knowledge, runnable → action, action → action, empty → ok with no kind, "recipe" → not ok.
- **Readers, live (a scratch function replayed the exact code over the 5 real label rows, then was deleted):** before the carry-over every label answered "action"; after it, map 258 answers "knowledge" and the other four "action". The old column is no longer read.
- **Carry-over:** map 258 (old "insight", test account 13, never published) set to Knowledge through `map/set_kind` (as a system change: `set_by_user_id` 0). The four "runnable" maps need no row.
- **Strong agent, live:** prompt says `kind "knowledge"`, model claude-opus-5-5, no `request_step_up` tool. (Xano added `canonical` and `temperature: 1` defaults itself, as it did for the standard agent.)
- **Not tested over real HTTP:** endpoints 652 and 648, and the `label_map` tool through a real copilot chat (these need a sign-in or a run ticket). Their new pieces (`map/kind_word`, `map/set_kind`, `map/kind_of`, the row loop) were each run live.
- **The app screens** (label editor and chips) still need a frontend build and push to Xano static hosting. Until then the live label editor still says Insight / Runnable, and sends those words, which the server still accepts.

### Decision 6 — one kind; the old insight / runnable label retired (2026-11-27, Sonnet 5.5). Written and tested locally.

- **What changed (additive; nothing dropped, no table touched):** new pure function `map/kind_word` (insight = knowledge, runnable = action, one copy of the mapping). The copilot tool `label_map` and the owner endpoint 652 (`copilot/map_label_set`) now send the kind through `map/set_kind`, before any label write (a refused change on a published map stops the whole label), and **never write** `copilot_map_profile.kind` again. The readers, endpoint 648 and tool `get_business_memory`, replace each label's `kind` with the real one from `map/kind_of`, so the old column is **never read**. The app's label editor offers Action / Knowledge and the chips say Action / Knowledge (old values still render as the new words). Both copilot prompts now say `kind "knowledge"`; the old words still work as aliases.
- **Tests first:** `src/mapkind/oneKind.test.ts`, 9 tests (failed before the code); the old chip test updated to the new words. `npm test` **1272 of 1272**; `tsc` clean except DASH-1's unfinished dashboard test files.
- **Live data checked (read-only):** `copilot_map_profile` has 5 rows, all on the test account (13): maps 258 ("insight") and 259, 260, 244, 288 ("runnable"). The four runnable maps need no row (no row = Action). **Map 258 should become Knowledge** so its old meaning carries over; it is a one-map write through `map/set_kind` (needs the founder's yes together with the push, and a check that it has no published version).
- **Not live:** `map/kind_word`, `label_map`, endpoint 652, endpoint 648, `get_business_memory`, and both copilot agents (the strong twin must change with the standard one). Until pushed, live label screens still say Insight / Runnable.

### Story 05 — server side pushed live (2026-11-27, founder's yes); app not built or pushed; screen test not run

- **Pushed:** new endpoint **711** `GET journey_map/{id}/kind` (journey-map group; sits beside 709 PATCH, registered), and `journey/attachable_maps` (302).
- **Picker, live:** before the push the list held **73** maps; after, **64**. Exactly the nine "How to use: …" maps (365–373) dropped out. Another session (TOOLMAP-1 story 03) had already marked those nine Knowledge through `map/set_kind` (table `journey_map_kind` now holds 9 rows, not 0), so the rule is already in use. Both planner doors (578 and 626) read this one function.
- **Not tested over real HTTP:** endpoint 711 (needs a sign-in token). It is three already-tested pieces (`planner/resolve_actor`, a count, `map/kind_of`).
- **⚠️ Overlap found, not caught in story 00:** the COP-4 map label `copilot_map_profile.kind` (table 153, tool `label_map`, endpoint 652, `get_business_memory`) already says "insight = knowledge/strategy to read; runnable = a process to plan and run from". Same idea as Action / Knowledge, different table and words, and it enforces nothing. Two kinds on one map can disagree. **Founder decision needed** (see section 9, decision 6).
- **Still not live:** the app (build and push to Xano static hosting) and the screen test.

### Story 05 — written and tested locally (2026-11-27, Sonnet 5.5). NOT pushed, screen test not run.

- **Server, written not pushed:** new `GET journey_map/{id}/kind` (answers `kind` and `locked`, account-scoped, via `map/kind_of`); `journey/attachable_maps` now leaves Knowledge maps out. That one function feeds both planner pickers (endpoint 578 and the planner group's 626), so no picker code changed.
- **App:** `src/mapkind/kindModel.ts` (choices, locked message, publish note, the knowledge checklist inputs); `xano.ts` `getMapKind` / `setMapKind`; `App.tsx`: an Action / Knowledge choice in Settings (disabled once published, with "Clone this map to change its kind"), a Knowledge pill by the progress line, the light checklist for Knowledge maps (new reason "Write what this stage says", which opens the stage's Description cell), and a sign-off note on the Publish button. A refused change puts the choice back and shows the reason; a failed read behaves as Action.
- **Tests first:** `src/mapkind/kindModel.test.ts`, 9 tests (failed before the code, pass after). `npm test` **1263 of 1263**; `tsc` clean except DASH-1's unfinished `src/dashboard/dashboardView.test.ts`.
- **Screen test written, NOT run:** `e2e/map-kind.spec.ts` (5 tests; it stands in for the kind endpoints with `page.route`, so it needs no server push). The saved test sign-in (`e2e/.auth/state.json`, 2026-11-25) has expired: the run landed on the sign-in page. A fresh token needs the documented magic-link step (CLAUDE.md), which signs in as a user, so it waits for the founder's yes.
- **Not live:** nothing is pushed, and the frontend is hosted on Xano static hosting, so it also needs a build and a push (ask first).

### Story 03 — pushed live and checked (2026-11-26, founder's yes)

- **Pushed:** `pub/canonical_hash` (91), then `pub/build_map_snapshot` (92), from the repo files.
- **Golden reproduced by Xano:** exactly the pinned canonical string and **`b15b16c5…15c4`**.
- **Stored versions:** `ops/audit_rates` after the hash push: 38 checked, 35 verify, the same 3 old map-200 mismatches. Unchanged.
- **Action map unchanged:** map 358's snapshot has no `knowledge_text` (stage and cell briefs only, as before).
- **Knowledge map (throwaway 378, deleted after):** `knowledge_text` held every word in map order: s1 Description, s1 "Done when" (a row BRIEF-1 skips), s2 goal as `_goal`, s2 multi-line Description. The server and `versionHash.ts` hash that real snapshot identically: `75ac52e1…c3b7`.
- **Not tested live:** the "display checkbox ignored" case (needs a `journey_lens_brief` row; covered by the source test, which proves the block never reads the hide lists), and Publish version over real HTTP.
- **Cleanup:** map 378 deleted; `journey_map_kind` back to 0 rows.

### Story 03 — written and tested locally (2026-11-26, Opus 5.5)

- **Built on top of BRIEF-1 story 03 (pushed the same day, 80e5bfb).** For a knowledge map only, `pub/build_map_snapshot` adds `knowledge_text`: each stage goal (`lens_key` "_goal"), then every row's text, in map order, **ignoring the brief's display checkboxes** (a sign-off freezes what was signed). Present only when non-empty, no schema bump, so every action snapshot and hash is unchanged. `pub/canonical_hash` and `versionHash.ts` add one `ktext|stage|row|text` line per entry, after the brief lines.
- **Tests first:** `src/mapkind/knowledgeText.test.ts`, 6 tests; new golden `version-hash-golden-knowledge.json`, hash **`b15b16c5…15c4`** (the hand-written canonical string matched the TypeScript on the first run). `npm test` **1242 of 1242**. `tsc`: two errors, both in DASH-1's unfinished `src/dashboard/dashboardView.test.ts` (another session's work), none in this story.
- **Push refused by the session's safety check** (asked to build, not to push). Nothing live changed: a run of the live `pub/canonical_hash` still gives no `ktext` lines, and `ops/audit_rates` is unchanged (38 versions, the same 3 old map-200 mismatches).
- **When allowed:** push 91 (hash), prove `b15b16c5…15c4` in Xano, re-run the audit, then push 92 (snapshot) and check a throwaway knowledge map's snapshot holds every row's text.

### Story 02 — pushed live and smoke-tested (2026-11-26, founder's yes)

- **Pushed:** `pub/evaluate_gate` (94), `pub/check_map_ready` (402, now also answers `kind`), endpoint 520 (also answers `kind`), endpoint 201 (live copy + the gate's `journey_map_id` only; BRIEF-1's block NOT pushed). The first 201 push was refused with a parse error and changed nothing; the second, matching the live layout, went through.
- **Action maps unchanged, live:** map 358 → ready 4/4, no warnings; map 357 → the same 14 blockers as this morning (NO_OWNER + PARTIAL_WORK_CELL on 7 stages). Both answer `kind: action`.
- **Knowledge map, live (throwaway map 376, deleted after):** text in a cell → ok; stage goal only → ok; spaces only → STAGE_HAS_NO_TEXT; no owner, task, duration or done-when rule appeared; 2/3 ready. After writing text on that stage → ready 3/3.
- **Not run live:** Publish version itself on a knowledge map (endpoint 201 needs a sign-in token; it calls the same gate the readiness check does, with the same input); the unnamed-stage and no-title cases (the map tools refuse a blank name, so they are covered by the golden file and readiness rules only).
- **Cleanup:** map 376 deleted through the cascade; `journey_map_kind` back to 0 rows.

### Story 02 — written and tested locally (2026-11-26, Opus 5.5)

- **Built:** `pub/evaluate_gate` takes an optional `journey_map_id`; with a knowledge map it keeps only NO_WORK_TYPE_NAME / NO_STAGES / NO_STAGE_NAME (an allow-list) plus PLACEHOLDER_TITLE and INACTIVE_ITEM, adds **STAGE_HAS_NO_TEXT** (the stage goal or any cell has text), drops the NO_DONE_WHEN warning, counts ready stages its own way, and answers `kind`. No id = action = the old check. `pub/evaluate_readiness` is untouched. Twin: `readiness.ts::computeKnowledgeReadiness`; golden file `src/fixtures/knowledge-readiness-golden.json` (8 cases). Callers 201, 520 and `pub/check_map_ready` pass the map id (one line each).
- **Tests first:** `src/mapkind/knowledgeReadiness.test.ts`, 7 tests, failed before the code, pass after. `npm test` **1233 of 1233**; `tsc` clean.
- **Live 201 differs from the repo:** BRIEF-1's brief-length block is in the repo file but not live. Push 201 as **live copy + the one-line change**, never the repo file. Live 94 (gate), 402 (`check_map_ready`) and 520 match their last commits.
- **Push refused by the session's safety check** (asked for start, not push). Waiting for the founder's yes. Order when allowed: 94 → 402 → 520 → 201; then run the golden cases on a throwaway knowledge map.
- **Story 03 still matters before real knowledge maps are published:** until it lands, a knowledge version freezes only the work rows, not the text.

### Stories 01 and 04 — pushed live and smoke-tested (2026-11-26, founder's yes)

- **Pushed:** table `journey_map_kind` (190), `map/kind_of` (557), `map/set_kind` (558), endpoint `PATCH journey_map/{id}/kind` (709, journey-map group), and updates to `planner/assert_maps_publishable` (125), `planner_ops/accept_maps` (347), template endpoints 550 and 552, `journey/delete_map_cascade` (171). Live 550 / 552 / 171 / 125 / 347 were diffed against the repo first: same logic.
- **Not pushed:** `ops/error_catalog` (69). The repo copy also holds BRIEF-1 / EST / RATE entries that are not live; the three new codes are in the frontend catalog and in the error messages themselves. Push it with BRIEF-1.
- **Live, on a throwaway draft map (374, deleted after):** no row → action; set knowledge → changed; same again → no-op; "recipe" → E-VAL-001; another account → not found; published map 193 → E-MAPKIND-001 (person) and E-MAPKIND-002 (AI); setting 193 to action → no-op, no row written.
- **Plan check live:** knowledge map → `knowledge_map`; published action map 193 → ok; draft action map 358 → `not_published`; another account → `not_found`; a mixed list → the knowledge map named. `planner_ops/accept_maps` on plan 145 → **E-PLAN-017** with the map's name, nothing added.
- **Cascade live:** deleting map 374 removed its kind row (table back to 0 rows).
- **Not tested live:** 550 / 552 / endpoint 709 over real HTTP (they need a sign-in token; same rule as accept_maps); the "action map still accepted" path through accept_maps (blocked by the session's safety check because it writes; unchanged code). Minor: a not-found refusal shows Xano's generic "Not Found" text instead of "This map wasn't found."

### Stories 01 and 04 — written and tested locally (2026-11-26, Opus 5.5)

- **Built:** table `journey_map_kind` (190), `map/kind_of`, `map/set_kind`, endpoint `PATCH journey_map/{id}/kind`, the kind row in the delete cascade; `planner/assert_maps_publishable` answers `knowledge_map`; 550, 552 and `planner_ops/accept_maps` turn it into **E-PLAN-017**; E-MAPKIND-001/002 and E-PLAN-017 in both catalogs; schema audit entry.
- **Tests first:** `src/mapkind/mapKind.test.ts`, 10 source tests, failed 10 of 10 before the code, pass 10 of 10 after. `npm test` **1225 of 1225**; `tsc` clean.
- **Not run:** `workflow_tests` (no tool can run them, CLAUDE.md) and Playwright (no screen changed yet). Live proof waits for the push.
- **Shared files:** `errorCatalog.json`, `ops/error_catalog` and `package.json` also hold BRIEF-1 / DASH-1's uncommitted edits; pushing `ops/error_catalog` sends their catalog entries too (text only).
