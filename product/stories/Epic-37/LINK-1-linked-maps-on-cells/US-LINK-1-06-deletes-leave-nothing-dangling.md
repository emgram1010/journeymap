# US-LINK-1-06 — Deletes leave nothing dangling

**Epic:** LINK-1 · **Size:** M · **Model:** **Opus 5.5** · **Status:** ✅ Built
**Depends on:** stories 01–03; decision L-1. **Read with:** `epic.md` §3 (G-5, G-6), `functions/journey/delete_map_cascade.xs`, `assert_map_unused.xs`.

**Why Opus:** this story changes delete paths, a rule two callers share, and a check that protects work in flight.

## Description

Deleting a map already removes every link to and from it. The review found three holes around that:

1. **A linked-to map can be deleted with no warning.** `journey/assert_map_unused` counts plans, templates and
   jobs, not links from other maps. The parent's live link disappears silently. Worse, the parent's **published
   version still names the deleted map**, so starting an exception job from it would point at nothing.
2. **Removing a stage or a row leaves link rows behind.** `journey/remove_stage`, `journey/remove_lens`, the cell
   delete (37) and the cell de-dupe (213) delete cells and never touch `journey_link`.
3. **The "one link per cell and target" rule is checked in code only.** Two saves at the same moment can both pass.

## User story

**As** the owner, **I want** deleting or reshaping a map to clean up its links, **so that** nothing points at a map, stage or cell that is gone.

## Acceptance criteria

```gherkin
Scenario: deleting a map that only live links point at  (decision L-1, recommended)
  Given map A's live cell links to map B, and no published version of any map names B
  When a person deletes map B
  Then the confirm names map A and says its link will be removed
  And after the delete, map A's cell has no link to B and an event records what was removed

Scenario: deleting a map a published version names  (decision L-1, recommended)
  Given map A's newest published version holds a link to map B
  When a person deletes map B
  Then it is refused, and the message names map A and says to remove the link and Publish version first

Scenario: the architecture delete is unchanged
  When a whole architecture is deleted
  Then every map and link in it is removed as today (links cannot leave the architecture)

Scenario: removing a stage
  Given a stage whose cells hold links
  When the stage is removed
  Then those links are removed in the same save, and no link row points at a missing cell

Scenario: removing a row
  Then the same holds for the row's cells

Scenario: deleting or de-duping a single cell
  Then its links are removed (or moved to the surviving cell in a de-dupe), never left behind

Scenario: an Items row removal
  Then it behaves as today (endpoint 603 already removes its links)

Scenario: old orphans are found and cleaned
  Given link rows from before this story that point at a missing map or cell
  Then a Health check counts them
  And a one-time cleanup removes them after the founder's yes, on a clone first

Scenario: no duplicate links
  Given two requests create the same link at the same moment
  Then one succeeds and one is refused; never two rows

Scenario: nothing else is deleted
  Then no journey_map_version row is ever deleted by any of this
```

## Counter-measures

| Risk | Prevention |
|---|---|
| "In use" gets a second definition | The link check is added inside `journey/assert_map_unused` (the one place), and both callers get it |
| The published-version check reads every version of every map | Only the newest published version of maps in the same architecture, and only its `links[]` |
| A delete removes only the first of several link rows | Query first, then delete each by id in a loop, inside the transaction (CLAUDE.md: `db.del` touches one row) |
| A stage removal half-finishes and leaves cells without links or links without cells | Cells and links go in one `db.transaction` |
| The cleanup deletes links that are fine | Dry run first: it returns the list. Run on a clone of map 178. The count is checked by a separate query afterwards, not by the function's own number |
| A unique index fails to build because duplicates exist | Story 00 counted them. Duplicates are merged first (keep the oldest, log the rest). The index is **ask first** and clone first |
| The refusal blocks deleting an architecture | The architecture cascade deletes all its maps together, so a link inside it never blocks. Tested |
| A version row is touched | `historyTables.ts` already fails the build on `db.del journey_map_version`; the new code is covered by it |
| The race guard is a transaction, which does not serialise two requests | The unique index is the guard (CLAUDE.md, EXC-1 lesson). The second insert fails and is turned into the friendly "already linked" message |

## Governance

- **Tables:** `journey_link` gets one unique index on (source_cell, target_map). **Ask first. Clone first. Rollback = drop the index.** No column changes.
- **Functions changed:** `journey/assert_map_unused`, `journey/remove_stage`, `journey/remove_lens`; endpoints 37 and 213. **New:** `ops/link_orphans` (count and dry-run list), a one-time cleanup function.
- **Errors (new code, both catalogs):** map delete refused because a published version of another map links to it.
- **Events:** `link.removed_with_map`, `link.removed_with_stage`, `link.removed_with_row`, `link.orphans_removed`, and the existing delete-refused event with the new reason.
- **Delete behaviour:** links are real deletes; maps and versions follow DEL-1 unchanged.

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-06-1 | `assert_map_unused`: live inbound link only → allowed with the names; published inbound → refused with the name |
| T-LINK-06-2 | Map delete: links gone both ways, events written |
| T-LINK-06-3 | Architecture delete unchanged |
| T-LINK-06-4 | Stage removal and row removal: links gone, same transaction |
| T-LINK-06-5 | Cell delete and de-dupe: no link left behind |
| T-LINK-06-6 | Orphan check: count on hand-made orphans; dry run lists them; cleanup removes exactly those |
| T-LINK-06-7 | Two creates at once: one row |
| T-LINK-06-8 | No `journey_map_version` delete (build guard) |
| T-LINK-06-9 | Regression: DEL-1 tests, Items row delete, EXC-1 send-work |

## After this story

Recommend an **Opus review pass** before story 07.

## Test Results (2026-12-06, Opus 5.5)

**Built and live (workspace 1)**
- **Map delete (endpoint 22) and the one "in use" rule (`journey/assert_map_unused`, 170):** live links into the map no longer go unnoticed. The rule returns how many and which maps link in, the delete removes them, and the event `link.removed_with_map` records it. If the newest published version of another map in the same architecture links in, the delete is refused with **E-DEL-003**, naming that map and saying to remove the link and press Publish version first.
- **Architecture delete (69):** passes `skip_link_check: true`, so links inside it never block; otherwise unchanged.
- **Stage and row removal (`remove_stage` 196, `remove_lens` 197):** a cell's links are removed by one shared helper (`journey/delete_cell_links`, new, 672) inside the same transaction as the cell. Events `link.removed_with_stage` / `link.removed_with_row`.
- **De-dupe (live endpoint 428; local file is named 213):** a removed duplicate's links move to the kept cell; one the kept cell already has is dropped. Event `link.moved_with_dedupe`.
- **Orphans:** `ops/link_orphans` (new, 673) is the one rule; the nightly integrity audit (`ops/audit_integrity`, 80) adds its count (`journey_link_orphans`) so it reaches the Health page. `ops/clean_link_orphans` (new, 674) is a dry run unless `dry_run: false` and `confirm: true`.
- **App:** the three map delete confirms (Dashboard, architecture page, scenarios) name the maps that link in and say those links will be removed (`MapDeleteLinkNote`).
- **Catalogs:** E-DEL-003 added to both.

**Tests**
- `links/linkDeletes.test.ts`: 17 tests, written first and run red (failed to load), then green.
- `npm test`: 1697 of 1697. `tsc --noEmit` clean.
- **Live, on real data:**
  - T-LINK-06-1: map 403 → ok, `linked_from_names` "TEST — happy path (delete me)". Map 228 → ok, names its 3 parents. Map 224 → the published version of "item-turnaround" is found (`published_link_names`); the refusal reason is `has_jobs` because jobs are checked first. With `skip_link_check: true` the link fields are empty.
  - T-LINK-06-4: a throwaway map (404) with two linked cells: removing the stage removed 1 link (2 → 1), removing the row removed the other (1 → 0). The map was then deleted.
  - T-LINK-06-6: `ops/link_orphans` on live data: 20 links checked, 0 orphans, before and after the test.
  - The scratch function was deleted.

**Differences from the story**
- **There is no single-cell delete endpoint live.** The local file `37_journey_cell_journey_cell_id_DELETE.xs` is stale (group 4 has no journey_cell DELETE), so it was left unchanged. Cells are only removed through stage, row, map and de-dupe, all covered.
- **Unique index on journey_link (source_cell, target_map): added 2026-12-06 with the founder's yes** (index 989a309a, rollback = drop it). Live check: a second insert of an existing pair was refused ("Duplicate record detected"), and the pair still has one row. A refused race reaches the person as that generic message, not a friendly "already linked"; endpoints 71 and link_map still pre-check, so it only shows in a true race.
- Old orphans: none exist today, so the one-time cleanup has nothing to remove and was not run for real.
- The live `ops/audit_integrity` description is now doubled (its file has both a header comment and a `description` line, the known CLAUDE.md pattern). Harmless.

**Not tested**
- E-DEL-003 as the refusal reason end to end: no map on live data has a published inbound link without also having jobs or a plan. The rule's order is plain in code; the detection itself was proven on map 224.
- The de-dupe move live (it deletes cells across accounts; not run). The delete confirm note in the browser. `workflow_tests` and Playwright not re-run.
- The frontend is not rebuilt or uploaded.

**Recommend** an Opus review pass before story 07 (as the story says).

## Opus review and fixes (2026-12-06, Opus 5.5)

| # | Finding | Fix | Checked |
|---|---|---|---|
| 1 | Published check only looked in the same architecture; an Items-cell link can come from another architecture | `assert_map_unused` (170) also checks the newest published version of every map with a live link into this one | Pushed; unit test. No cross-architecture fixture exists live, so not exercised on real data |
| 2 | Delete confirm note read endpoint 749, which was owner-only — an admin deleting someone else's map saw no warning | 749 now allows the owner **or** an admin of the map's account (same rule as the delete, 22) | Pushed; unit test. Not called over HTTP as an admin |
| 3 | De-dupe (428) link moves not atomic | Link writes run in one `db.transaction`; counts taken in pass 1. Cell deletes stay outside it — a failure between leaves orphans the nightly audit reports | Pushed (parsed); not run (needs a real duplicate) |
| 4 | Published names repeated per link ("A, A, A") | Keyed by map, one name each | Live: map 224 → "item-turnaround" once |
| 5 | Audit counted orphans but listed none; a failure in the check would sink the whole audit | Each orphan is a `journey_link.orphan` finding (up to max_detail); check wrapped in `try_catch` | Live: audit ran, 20 links, 0 orphans |
| 6 | "and N more" counted links, not maps | Counts unique maps; a cut-short list says "and other maps" | Unit test |
| 7 | `delete_cell_links` header named endpoint 37 (not live) | Comment corrected | Pushed |

- Unit: 1702/1702 pass, tsc clean (5 new tests in `linkDeletes.test.ts`).
- Live: map 228 still names its 3 parents and is not blocked; map 224 still `has_jobs`.
- Out of scope, noticed: the audit reports 747 older findings (cells/stages/lenses on deleted maps) — pre-existing, not from links.
