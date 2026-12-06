# LINK-1 — Linked maps (exceptions, anti-journeys, sub-journeys) are visible on the parent's cells

**Epic ID:** LINK-1
**Status:** 🟡 In build. Approved 2026-12-04 (L-1 to L-4 as recommended). Stories 00–04 built and live; 00–03 committed. Opus review of story 03 done. Story 04 built and live (2026-12-06; endpoint 76 left untouched, decision for founder). Story 05 built (2026-12-06; unit-tested, browser tests T-LINK-05-5/6 not run, frontend not uploaded). Story 06 built and live (2026-12-06; unique index added; Opus review fixes live). Story 07 built and live (2026-12-06; frontend waits for the next zip). Opus review of 07 done (fixes live). Story 08 final review done (Fable 5.2): no serious problem, 13 findings; all 13 fixed and live (2026-12-06); browser check of the two app fixes waits for the next upload.
**Raised by:** founder, 2026-12-04, after a test: map 402 (happy path) linked to map 403 ("Customer ghosted") and `get_map(402)` showed no trace of the link.
**Written by:** Fable 5.2, against the repo files. Live Xano is compared in story 00.
**Size:** M (eight MVP stories plus a final review; one deferred)
**Model:** Sonnet 5.5 by default · **Opus 5.5** for stories 03 (AI change and remove tools), 06 (deletes and orphans) and 07 (the published snapshot) · a final review by Fable 5.2 (else Opus).
**Depends on:** PUB-1 (Publish version, the snapshot and its hash), EXC-1 (exception links start child jobs), ITEM-1 (Items cells own their sub-journey links), DEL-1 (map delete), COP-1 (`journey/tool_gate`), AIM-1 (`aim/policy`).
**Read first:** this file, then `../../link-map-mcp-epic.md` (LM-1, how `link_map` was built).

---

## 1. Goal

**Pain:** a cell in one map can link to another map (`exception`, `anti_journey`, `sub_journey`, each with a
label). The link saves, but an AI reading the parent map cannot see it, cannot change or remove it, and cannot
follow a chain of links. In the app a cell shows one small icon only: no label, and only one link even when the
cell has several.

**Win:** whoever reads a map, a person in the app or an AI through the connector, sees on each cell which maps
branch off it, what kind of branch each is, and its label, and can follow the chain down and back up.

*Maps 402 / 403 and "Customer ghosted" are the founder's test. The design is generic: any map, any number of
links on a cell, any depth.*

## 2. What already exists (checked in the repo 2026-12-04, reuse it)

This is the main finding of the review: **most of the plumbing is built. The gap is what the AI can read and do,
plus a few holes.**

| Thing | Where | State |
|---|---|---|
| Link table | `static/tables/14_journey_link.xs` (architecture, source_map, source_cell, target_map, link_type, label, owner_user) | Built. No status column. No unique index on (source_cell, target_map): the rule is checked in code only |
| Create a link (app) | `apis/journey_map/71_..._link_POST.xs` | Built |
| Create a link (AI) | `ai/tool/link_map.xs` + numbered copy `tools/69_link_map.xs` | Built. The two files differ (the numbered copy has no tool gate). Its instructions still tell the AI to call `publish_map`, which the AI may not do |
| Read, change, delete, list a link (app) | endpoints 72 (GET), 73 (PATCH type and label), 74 (DELETE), 75 (list by source or target map) | Built, owner-only. PATCH cannot clear a label (empty text is dropped) |
| Walk the chain | `apis/journey_map/76_..._export_linked_graph_GET.xs` (bounded walk, cycle check, depth cap, for the exporter) | Built. Not offered to the AI |
| AI reads a map | `ai/tool/get_map.xs`, `ai/tool/get_slice.xs` | Built. **Neither returns links** |
| App: icon on a linked cell | `journeyMatrixTabulatorHelpers.ts` (`jm-link-indicator`) | Built, but **one link per cell** (the lookup is keyed by cell, so a second link is lost) and **no label** |
| App: "called from" strip on a child map | `App.tsx` (`inboundContext`) | Built, but shows **only the newest** parent |
| App: links listed in the cell panel | `App.tsx` (`cell-existing-links`) | Built: type and target, click to open. No label, no rename, no remove |
| App: delete a link | `ArchitectureDetail.tsx` (architecture page only) | Built |
| Links in the published version | `functions/pub/build_map_snapshot.xs` writes `links[]` = stage_key, lens_key, link_type, target_map_id | Built. **No label, no link id.** These four fields are part of the version hash |
| Exception links start a child job | EXC-1: `functions/exceptions/exception_targets.xs`, `webapp/.../exceptions/exceptionLinks.ts`, spawn endpoint 610 | Built. Reads the job's pinned snapshot. `exception` only (EXC-1 D-6) |
| Items cells own their sub-journey links | `apis/journey_map/605_..._items_cell_..._PATCH.xs` rewrites the `sub_journey` links of an Items cell on every save (label = the method's key) | Built. **An outside edit to one of these links is undone on the next save of the cell** |
| Deleting a map removes its links | `functions/journey/delete_map_cascade.xs` deletes links where the map is either end (hard delete, founder's decision 2026-10-18) | Built |
| "Is this map in use?" before a delete | `functions/journey/assert_map_unused.xs` counts plans, templates and jobs | Built. **Does not count links from other maps** |
| Cloning a scenario | endpoint 126 / `clone_scenario` | Links are NOT copied, on purpose |

## 3. What is missing or wrong (the work)

| # | Gap | Story |
|---|---|---|
| G-1 | `get_map` and `get_slice` return no links, outgoing or incoming | 01, 02 |
| G-2 | The AI cannot rename, retype or remove a link | 03 |
| G-3 | The AI cannot follow a chain of links | 04 |
| G-4 | The app shows one link per cell, no label, one parent only, and no rename or remove at the cell | 05 |
| G-5 | A map that another map links to can be deleted with no warning. The parent's live link vanishes silently, and the parent's **published version still names the deleted map**, so starting an exception job from it would point at nothing | 06 |
| G-6 | Removing a stage or a row deletes its cells but leaves their link rows behind (`journey/remove_stage`, `journey/remove_lens`, cell delete 37, de-dupe 213 never touch `journey_link`) | 06 |
| G-7 | The published snapshot carries no label, and `list_my_tasks` returns no links, so an AI or person on a step cannot see its branches by name | 07 |
| G-8 | `link_map` text is out of date (publish_map; "delete via API"), and its two copies have drifted | 03 |

## 4. The shape

```
 READ (one shared function, used by every reader)
   journey/map_links(map)  ->  outgoing: per cell [link_id, type, label, target id / title / status, managed]
                               incoming: [link_id, type, label, source map / stage / cell]
   get_map, get_slice, the app  all read through it. No second copy of the rule.

 CHANGE (one shared function per action, used by the app endpoints AND the AI tools)
   journey/link_update(link, label?, type?)     journey/link_remove(link)
   refused for a link an Items cell owns ("change it in the Items cell")

 DRAFT vs PUBLISHED (already true, now tested)
   a link is a row on the live map  ->  frozen into links[] at Publish version  ->  a job reads only its frozen copy
```

## 5. Stories

Build in this order. It is the founder's order (read, then change, then tree, app, delete, running work).

| # | Story | Model | Why that model |
|---|---|---|---|
| 00 | **Check what is live** — compare the local link files with live Xano, list the drift, recreate a test pair of maps on the test account | Sonnet | Reading and diffing |
| 01 | **Each cell lists its links** — shared reader `journey/map_links`; `get_map` and `get_slice` give every cell a `links` array, and the summary counts links by type | Sonnet | One new read function and two read tools |
| 02 | **A child map knows where it is called from** — `get_map` adds `linked_from` | Sonnet | Same function, other direction |
| 03 | **The AI can change and remove a link** — tools `update_link` and `unlink_map`; app endpoints 73 and 74 move onto the same shared functions; `link_map` text fixed | **Opus** | New AI write tools through the gate, a delete, and three places that must agree (Items cells, EXC-1 readiness, the app) |
| 04 | **Follow the chain** — read tool `get_link_tree` with a cycle guard and a depth cap | Sonnet | Reuses the walk in endpoint 76 |
| 05 | **The app shows every link on the cell** — a badge per link with its label, "+N more", every parent in the "called from" strip, rename / change type / remove at the cell | Sonnet | Screen work on existing parts |
| 06 | **Deletes leave nothing dangling** — deleting a linked-to map is warned or refused by rule, removing a stage or row removes its links, a Health check finds orphans | **Opus** | Deletes, a rule shared by two callers, and work in flight must not break |
| 07 | **Links reach the running work** — the label travels in the published snapshot; `list_my_tasks` returns the step's links | **Opus** | Touches the snapshot PUB-1 freezes and the hash rule |
| 08 | **Final review by a higher model** — read-only report on everything LINK-1 added; fixes after the founder has read it | **Fable 5.2** (else Opus) | Independent read |

**Mechanical parts Haiku can do more cheaply:** the test fixtures, the error-catalog entries, the numbered tool copies, and the `link_map` text fix.

**Deferred:** 09 **Offer anti-journey maps when a step is skipped or blocked** — today only `exception` links start a job (EXC-1 D-6). Changing that is a product decision with its own design. **Out of scope:** links across architectures; switching to an exception map without a person choosing it; copying links when a scenario is cloned.

## 6. Acceptance (the whole epic)

```gherkin
Scenario: the AI sees a branch while reading the happy path
  Given map A's cell at stage s2 links to map B as "exception" with the label "Customer ghosted"
  When an AI calls get_map for map A
  Then that cell's links hold one entry with the type, the label, map B's id, title and status
  And the summary counts one exception link

Scenario: the child knows its parent
  When an AI calls get_map for map B
  Then linked_from names map A, the stage s2 and the cell

Scenario: a link can be renamed and removed by the AI
  When the AI renames the link, and later removes it
  Then get_map shows the new label, and then no link
  And both maps still exist

Scenario: a link an Items cell owns is not changed from outside
  Given a sub_journey link created by an Items cell's method
  When anyone tries to rename, retype or remove it by its link id
  Then it is refused in plain words that say where to change it

Scenario: the chain can be followed
  Given A links to B and B links to C and C links back to A
  When the AI calls get_link_tree for A
  Then A, B and C are listed with their depth, and the link back to A is marked as a cycle and not followed

Scenario: the app shows every link
  Given a cell with three links
  Then the cell shows two badges with icon and label, and "+1 more"
  And clicking a badge opens the target map

Scenario: published work is not changed by a draft edit
  Given map A has a published version with the link
  When the link is removed on the live map
  Then a job running on the published version still shows it
  And the next Publish version drops it

Scenario: deleting a linked map does not leave a hole
  When a person deletes map B while map A still links to it
  Then the delete follows the rule in decision L-1, with map A named in the message
  And no link row is left pointing at a map, stage or cell that no longer exists

Scenario: nothing that works today breaks
  Then creating a link, the exception send-work flow, Items cells and Publish version behave exactly as before
```

## 7. Counter-measures (the whole feature)

| Risk | Prevention |
|---|---|
| Two readers disagree about what links a cell has | One function, `journey/map_links`. `get_map`, `get_slice` and the app's read all call it. A test fails if a second query of `journey_link` appears in a read tool |
| The app and the AI change a link by different rules | Endpoints 73 / 74 and the tools call the same `journey/link_update` / `journey/link_remove` (house rule: a shared rule lives in its own function) |
| An outside edit fights the Items cell, which rewrites its own sub-journey links | Such a link is returned as `managed: true` and every change to it by link id is refused (new code) with "change it in the Items cell" |
| `get_map` gets slow or huge on a big map | One query of links per map, grouped in one loop. Never a query per cell. Target titles come from one `id in $ids` query |
| A silent wrong answer from XanoScript (the `|get` default with a variable key, a ternary inside an object, a branch on a variable updated in the loop) | Every key that will be looked up is pre-seeded; object values are hoisted into vars; conditions read the loop item only. Each function is smoke-tested with **non-empty** data: a cell with 0, 1 and 3 links |
| A map from another account leaks through a link | The source map passes `journey/tool_gate` as today; the target must be in the same architecture (already enforced at create). A target the caller cannot see returns its id only, with status `not_visible` |
| The AI removes links it should not | `unlink_map` and `update_link` are `draft_map` actions in `aim/policy`, go through `journey/tool_gate` as writes, log an event with the old values, and are added to the TOOLMAP-1 binding list so they need an approved map when that epic lands |
| Removing a link breaks a job in flight | A job reads its pinned snapshot, never the live rows. Tested in story 03 and again in story 07 |
| A label added to the snapshot changes every version hash | The label is written into `links[]` but is **not** part of the hash string (the hash is built field by field). The golden hash fixtures on both sides must stay green unchanged |
| A retyped link silently changes what starts a job | Changing a type to or from `exception` changes the readiness result (EXC-1). The tool's answer says so, and `check_publish_ready` reports it as today |
| A child map is deleted while a published parent still names it | Story 06: the delete check counts inbound links (live rows and the newest published snapshot of each parent) and follows decision L-1 |
| Orphan link rows build up | Story 06: stage, row and cell removal delete their links in the same transaction, by id, in a loop (`db.del` removes only the first match). A Health check counts orphans |
| Two saves at once create the same link twice | Today the uniqueness is checked in code only. Story 06 proposes a unique index on (source_cell, target_map) after a duplicate check on a clone (table change: ask first) |
| The words "exception" (a link type) and "Exceptions" (the jobs panel) get mixed up | LINK-1 screens say "linked map" and "exception link". The Exceptions panel is not renamed and is in the regression list of every story |
| A new tool exists in one MCP file and not the other | Each tool is added in four places (`ai/tool`, `tools/N`, both MCP server files) plus `aim/policy`. A test lists them all; story 00 records today's drift |

## 8. Governance

- **Tables:** no new table and no changed table in stories 01–05 and 07. Story 06 may add one unique index on `journey_link` (ask first, clone first).
- **Errors (new codes, catalogued in both places):** link not found; link not yours; link owned by an Items cell; nothing to change; depth or size limit reached (a flag in the answer, not an error). Delete refused because another map links to it (only if L-1 = refuse).
- **Events:** `link.updated`, `link.removed`, `link.change_rejected`, `link.orphans_removed`. Ids and old / new values only.
- **Delete behaviour:** a link is a real delete (no history table). The event is the record. Removing a link never deletes either map.
- **Regression list for every story:** `npm test` in `webapp/protype-2`, the EXC-1 send-work flow, Items cell save, Publish version on a map with links, the architecture page's link list.

## 9. Decisions for the founder (before story 01)

**Answered 2026-12-04: founder approved all four as recommended.**

| # | Question | Recommendation |
|---|---|---|
| L-1 | Someone deletes a map that other maps link to. Refuse, or allow and clean up? | **Allow with a named warning** when only live links point at it (they are removed, and the parent's owner sees it in the event feed). **Refuse** when a parent's published version names it, because running work could try to start a job on it. Same pattern as DEL-1: the reason is named |
| L-2 | The link label in the published version: add it, and should a label-only rename count as "unpublished changes"? | **Add it, do not count it.** No stored hash changes, old versions fall back to the target map's title. A rename shows up after the next Publish version |
| L-3 | `get_link_tree` answer: a flat list (each map with its depth and the link that led to it) or nested? | **Flat list with depth.** Same information, safer to build in XanoScript, smaller. The app can draw it as a tree |
| L-4 | May the AI remove a link without asking a person first? | **Yes, on a draft-level permission**, like `untag_map`. It is logged with the old values and can be recreated. Never for a link an Items cell owns |

## 10. Differences from the founder's draft (2026-12-04)

| Draft said | Review found | What the epic does |
|---|---|---|
| "There is no tool to list, change or remove a link" | True for the AI. The app has endpoints for all three | Story 03 adds the two AI tools on shared functions |
| Story 4: add a marker and a "called from" line | Both exist, in a one-link, no-label form | Story 05 upgrades them |
| Story 6: mark links broken when a map is deleted | Map delete already removes its links. The real holes are the published snapshot and stage / row removal | Story 06 covers those; no "broken" status is added to the table |
| Target status can be "deleted" | A link to a deleted map cannot exist after the cascade | Status values: draft, published, archived, plus `missing` for an orphan found before story 06 cleans up |
| Story 7: blocked or skipped offers exception and anti-journey maps | Exception maps are already offered (EXC-1 story 08). Anti-journeys are excluded there by decision D-6 | Story 07 adds the label and `list_my_tasks`; anti-journeys are deferred as story 09 |
| Changing a link on a published map only affects the draft | Already true by design | Tested, not built |

## 11. Completion gate

- Stories 00–07 green: new tests, `npm test`, the regression list in §8.
- Live smoke test for every pushed function with non-empty data.
- Story 08's report read by the founder.
- Test Results recorded in each story.

## 12. Test Results

*(empty until a story is built)*
