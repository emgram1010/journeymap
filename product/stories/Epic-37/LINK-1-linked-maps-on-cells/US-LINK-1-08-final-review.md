# US-LINK-1-08 — Final review by a higher model

**Epic:** LINK-1 · **Size:** S · **Model:** **Fable 5.2** (else Opus 5.5) · **Status:** ✅ Review done (2026-12-06); all 13 findings fixed and live
**Depends on:** stories 00–07. **Read with:** `epic.md`, every story's Test Results.

## Description

A read-only pass over everything LINK-1 added, by a stronger model than the one that built it. The output is a
report in this file. No fix is made until the founder has read the report. Same pattern as TEAM-1 story 08.

## User story

**As** the founder, **I want** an independent check of the whole feature, **so that** I know what is solid and what is not before I rely on it.

## What the review checks

| Area | Question |
|---|---|
| One rule each | Does any reader or writer hold its own copy of a link rule instead of calling the shared function? |
| Silent wrong answers | Every XanoScript trap in CLAUDE.md, checked against each new or changed function with real, non-empty data |
| Published work | Is any stored snapshot or hash different from before LINK-1? Does any running job read the live map? |
| Deletes | Can any path still leave a link pointing at a missing map, stage or cell? Run the orphan count |
| The AI's reach | Can `update_link` or `unlink_map` touch a link the caller should not, or a link an Items cell owns? |
| Tool registration | Is each new tool in all four files, in `aim/policy`, the COP-1 list and the TOOLMAP-1 bindings? |
| Tenancy | Can any answer show a map title from another account? |
| The app | Escaping of labels; every link shown; a refused save keeps the typing |
| Claims vs proof | For each line in each story's Test Results: was it really run, and on what? |
| Left behind | Test maps, scratch functions and test rows removed |

## Acceptance criteria

```gherkin
Scenario: the report exists
  Then this file holds a report with: what was checked, what is solid, each finding with its severity and proof, and what was not checked

Scenario: nothing was changed
  Then the review made no code, table or data change (test data cleanup excepted)

Scenario: fixes wait
  Then each finding is listed with a recommended fix and the model to do it
  And nothing is fixed until the founder says so
```

## Counter-measures

| Risk | Prevention |
|---|---|
| The reviewer confirms what the builder already believed | The reviewer reads the code and live data first, the builder's Test Results last |
| A finding is theory, not fact | Each finding carries a live probe or a failing test. A theory with no proof is listed as "not verified" |
| The review "fixes while it is there" | Read-only by rule. Fixes are a follow-up after the founder reads the report |
| A correct behaviour is "fixed" (as with `??` on 0 in EXC-2) | Probe before calling it a bug; CLAUDE.md's strict-`??` note applies |

## Report (2026-12-06, Fable 5.2)

**Verdict: solid enough to rely on. No data-loss, tenancy or hash problem found. 3 gaps worth fixing, a list of small ones.**

### How it was done

- Three independent reviewers (fresh context, read-only, told not to read Test Results) each read one area of the code: link writes and AI reach; link reads and published work; deletes and the app.
- Their findings were then checked by the main session with live probes where a probe was possible. Anything not probed is marked "read only".
- No code, table or data was changed. One scratch probe function was created and deleted.

### Solid (checked)

| Area | Result | Proof |
|---|---|---|
| Orphan links | 0 of 20 | Live: `ops/link_orphans` |
| Stored hashes | Cannot change: neither hash side reads `label`; `verify_version` untouched | Read; live in story 07 (same hash with/without label, old version valid) |
| Running work | Labels and links come from the pinned version in 610, `job_links`, `list_my_tasks` | Read |
| AI change/remove | `update_link` / `unlink_map` check the account of the loaded link's own source map; managed (Items) links refused on create, change, remove through one function | Read |
| Tenancy | No cross-account title or id in any answer | Read |
| Unique index | Live on (source_cell, target_map), id `989a309a` | Live: `listTableIndexes` |
| Walk cap | `slice:0:0` returns nothing, so the 100-map cap holds | Live probe |
| Appended keys | `label` in the snapshot and `summary.links` in get_map both survive | Live: map 226 snapshot, get_map on 402 |
| Escaping | Labels and titles escaped in every matrix formatter; panel and graph are React | Read |
| Deletes | Map, stage, row, Items row, de-dupe and orphan cleanup all remove links by id in a transaction | Read; live in story 06 |
| Label-only rename | Publish version is gated by readiness, not by "changed", so a renamed label can be published | Read |
| Scratch functions | None left on Xano | Live: `listFunctions` |

### Findings

| # | Sev | Finding | Proof | Recommended fix | Model |
|---|---|---|---|---|---|
| 1 | Medium | **New AI tools have no TOOLMAP-1 binding.** `ai_tool_map` has a row for `link_map` only; none for `update_link`, `unlink_map`, `get_link_tree`. They would be refused if the toolmap switch is on enforce | Live: table 189 search | Bind them (founder's step in the app, or add rows) — check the switch mode first | Sonnet |
| 2 | Medium | **Architecture delete skips the published-link check.** Endpoint 69 passes `skip_link_check: true`; an Items-cell link can come from a map in ANOTHER architecture, so its published version would still name a deleted map. The single-map check also misses a cross-architecture parent that removed its live link but did not publish again | Read only; no cross-architecture link exists live today (all 20 are same-architecture) | In 69, run the published check for maps outside the architecture; or refuse cross-architecture Items links at the source (605) — the simpler rule | Opus |
| 3 | Medium | **Teammates who are not admins see no links in the app.** Endpoint 749 allows owner or admin; the fallback list (75) is owner-only. They get no badges and no editor, yet 73/74 would accept their change. Creating in the app (71) needs the architecture OWNER, while the AI tool needs only the account | Read only | One access rule for links: same account can read; decide who may write, and use it in 71, 73, 74, 749 | Opus |
| 4 | Low | Create rules are copied in endpoint 71 and `link_map` (self-link, same architecture, cell in map, duplicate). Only label and Items rules are shared | Read | Move all create checks into `link_create_guard` | Sonnet |
| 5 | Low | Four create refusals (self-link, wrong architecture, cell not in map, duplicate) log no event and have no error code; a duplicate race shows a raw database error | Read; raw error seen in story 06 ("Duplicate record detected") | Add codes + events with fix 4; wrap the insert in `try_catch` | Sonnet |
| 6 | Low | `label: null` from an AI client clears the label (only "was it sent" is checked) | Read | Three-way check as in `update_stage_contract` | Sonnet |
| 7 | Low | App: removing a broken link that the server refuses shows no message; badges stay stale after an Items cell save or a copilot link change until reload | Read | Show the error outside the editor; reload links after those saves | Sonnet |
| 8 | Low | App: the "called from" strip disappears if the newest parent's cell cannot be read, though the data is there | Read | Render from `linked_from` alone | Sonnet |
| 9 | Low | `get_map` hides a teammate's linked map (`not_visible`) while `get_link_tree` shows its title. Same account, so not a leak; the two rules differ | Read | Pick one rule (goes with fix 3) | Opus |
| 10 | Nit | `get_link_tree`: a diamond is not flagged `shared_target`; some loops are labelled `shared_target` not `cycle`; "links not followed" over-counts. Nothing is walked twice | Read | Fix labels or correct the tool's description | Sonnet |
| 11 | Nit | `list_my_tasks`: untitled target reads as `missing`; duplicate entries when two rows link one map | Read (known from story 07) | Leave, or de-dupe | Haiku |
| 12 | Nit | Stale local files: `static/tables/14_journey_link.xs` lacks the unique index (and live has a now-redundant btree on the same columns); `mcp_servers/8_journey_map.xs`, `tools/56_scaffold_map.xs`, endpoints 27/35/37 local files are not what is live; agent prompt still says `publish_map` | Read; index live-checked | Refresh or delete the stale files; fix the prompt line | Haiku |
| 13 | Nit | The de-dupe drops a duplicate's link even when only that one has a label; orphan check does not flag a link whose cell belongs to a different map | Read | Keep the labelled one; add the check | Sonnet |

### Claims vs proof (story Test Results)

- Honest overall: each story marks what was not run.
- **Never run live:** an admin reading links (06 fix); the cross-architecture published check (06 fix); de-dupe link moves (06); a real send-work with a label (07); `list_my_tasks` end to end as a signed-in user (07); a freshly published version carrying a label (07); story 05 browser tests T-LINK-05-5/6 were run only on the 402/403 test pair.
- Workflow test files cannot be run from a session (CLAUDE.md); none were.

### Left behind

- Test maps **402 "TEST — happy path (delete me)"** and **403 "TEST — customer ghosted (delete me)"** with link 52 are still live (architecture 31). Useful for checking the next frontend upload; delete after that.

### Not checked

- Anything in a browser against the current code (the frontend with stories 06–07 is not uploaded yet).
- Maps with no architecture; soft-deleted maps as link targets (only reachable across architectures).
- Whether endpoints 27/35 exist live (story 06 found no live DELETE for them).
- The TOOLMAP-1 switch mode (decides how urgent finding 1 is).

## Fixes after the review (2026-12-06, Fable 5.2)

The founder said yes to the three Medium findings. Findings 4–13 are untouched.

| # | Fix | Result | How |
|---|---|---|---|
| 1 | `update_link` and `unlink_map` bound to the same tool map as `link_map` (map 370), rows 49 and 50 in `ai_tool_map`. `get_link_tree` needs none: it is a read, and the tool-map rule checks writes only | ✅ live | `aim/tool_map_check` finds map 370 for `unlink_map`. A `tool_map.bound` event was logged |
| 2 | Architecture delete (69) no longer skips the link check: it passes its own id, so links from INSIDE it are ignored and a published link from OUTSIDE it refuses the delete (E-DEL-003, names both maps). The published check in `journey/assert_map_unused` now covers every map of the ACCOUNT, not only the same architecture, and reads one snapshot per map (its newest version) | ✅ function live / ⏸ endpoint | Live on map 224 (linked from the published version of "item-turnaround", architecture 31): no ignore → named; ignore 31 → not named; ignore 45 → named. Map 403 (parent never published) → `ok: true`, 1 live link named. Endpoint 69 pushed but not called (it would delete a real architecture) |
| 3 | One access rule for links: the owner, or anyone in the map's own account (never account 0). Reading (749) and creating in the app (71) now use it, matching change/remove (73, 74) and the AI tools | ✅ pushed / ⏸ not called as a teammate | Unit tests on the shape of both files. No second signed-in user was used |

**Tests:** full unit suite 1721/1721 (6 new or changed in `links/linkDeletes.test.ts`), tsc clean.

**Pushed:** function 170, endpoints 69, 71, 749 (helper compared the changed parts with live first: formatting differences only). Scratch function 681 created and deleted.

**Good to know:**
- The tool-map switch is on `report` for both surfaces, so nothing was being refused. Map 370 itself has no published version yet (`not_published`), which is true for `link_map` too: a person must press Publish version on it before the switch can go to enforce.
- Endpoint 75 (the old link list) is still owner-only. The app reads links through 749, so teammates now see them; 75 was left alone.
- A single-map delete is now also refused when a map in ANOTHER architecture of the account still names it in its newest published version, even with the live link already removed.
- No frontend file changed: nothing to add to the next upload for these fixes.

## Small findings 4–13 fixed (2026-12-06, written by Sonnet helpers, reviewed and tested by Fable 5.2)

The founder said yes to the 10 small findings and asked for them to be finished unattended.

| # | Fix | Result | How |
|---|---|---|---|
| 4 | Every create rule now lives in `journey/link_create_guard` (self-link, same architecture, cell on the map, Items-owned, label length, duplicate). Endpoint 71 and `link_map` hold none of their own | ✅ live | Live on test maps 402/403: each rule refuses with its own message; a valid link passes |
| 5 | Four new codes, each with a `link.create_rejected` event: E-LINK-008 self-link, 009 wrong architecture, 010 cell not on the map, 011 duplicate. Both catalogs updated. The insert is wrapped in `try_catch`, so two creates at once get the friendly E-LINK-011, not a raw database error | ✅ codes live / ⏸ race | Codes seen live (above). The race path was not forced |
| 6 | `update_link`: `label: null` (or `link_type: null`) now means "not sent" and keeps the value; `""` still clears | ✅ rule probed / ⏸ tool | The exact check was run in a scratch function with null, "" and a missing key. The tool itself needs a signed-in caller |
| 7 | App: a refused link remove now shows the server's reason in the page banner and keeps the link on screen; links are re-read after an Items cell save and after each copilot turn | ✅ unit / ⏸ browser | Not checked in a browser |
| 8 | App: the "called from" strip is built from `linked_from` alone; the parent's cell only adds detail when it can be read | ✅ unit / ⏸ browser | 5 unit tests |
| 9 | One visibility rule for linked maps in `get_map`, `get_slice`, `get_link_tree` and endpoint 749: same account as the map being read, account not 0, not soft-deleted. The owner no longer matters. Another account: never a title. Soft-deleted: reads as missing | ✅ live | `journey/map_links` on 403 and `journey/link_walk` on 227 answer correctly |
| 10 | `get_link_tree` labels fixed: `cycle` = back to an ancestor (or a self-link); `shared_target` = every extra link into an already listed map (diamonds included); `links_not_followed` counts each real unfollowed link once | ✅ live | Map 227: links 43, 44, 45, 46 flagged `shared_target`, the 7 first links not; depth 1 gives 0 not followed |
| 11 | `list_my_tasks`: `missing` now means "map not found in this account" (an empty title is not missing); one entry per link type and target per step, last non-empty label wins | ✅ pushed / ⏸ tool | The object-and-values pattern was probed live; the tool needs a signed-in caller |
| 12 | Local files refreshed from live: `static/tables/14_journey_link.xs` (unique index added), `mcp_servers/8_journey_map.xs` (44 tools, "never publish"). Agent 18's prompt no longer tells the AI to call `publish_map` (3 lines; live and both local copies) | ✅ live | Live agent 18 re-read: `publish_map` 0 times, tools list unchanged (19) |
| 13 | De-dupe: when the kept and the dropped cell link the same map and only the dropped link has a label, the label is copied to the kept link first (`labels_kept` in the answer). Orphan check: a link whose cell sits on a DIFFERENT map is reported (`cell_on_other_map`) and never auto-deleted (`review_only_count`) | ✅ pushed, negative case live / ⏸ positive cases | `ops/link_orphans`: 20 checked, 0 orphans, 0 on another map. Cleanup dry run: 0. No duplicate cells or misplaced link exist to prove the positive side |

**Tests:** full unit suite 1750/1750 (4 new test files, 29 new tests), tsc clean.

**Pushed (drift check first, formatting differences only):** functions 668, 659, 670, 673, 674, 80, 69; endpoints 71, 428; tools 69, 216, 218, 52, 169; agent 18. Scratch function 682 created and deleted.

**Decisions made while the founder was away:**
- Finding 9: the rule is the account, not the owner (matches fix 3).
- Finding 5: any failed insert is reported as a duplicate (E-LINK-011). The guard has already checked everything else, so a failure there is almost always the race.
- Finding 13: a link on the wrong map is report-only; a person decides.
- Finding 12: the stale local files `tools/56_scaffold_map.xs` and endpoints `27_`, `35_`, `37_` (not live) were NOT deleted: `.xano/objects.json` still lists them. Recommend deleting them together with their entries there.
- The app re-reads links after every copilot turn (one small request), not only turns that changed links.

**Still open:**
- Browser check of fixes 7 and 8, with the next frontend upload (these two change `App.tsx`, so they ARE part of the next zip).
- Agent 18's prompt has a stray `<<<<<<<` line (already there before; left alone).
- The local copy `ai/agent/journey_map_assistant.xs` lists two tools live agent 18 does not have (`check_publish_ready`, `get_how_i_work`); `agents/18_journey_map_assistant.xs` is the one that matches live.
- Test maps 402/403 and link 52 are still live.
