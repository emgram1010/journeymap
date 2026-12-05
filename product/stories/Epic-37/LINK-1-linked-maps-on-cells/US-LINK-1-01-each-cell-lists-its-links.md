# US-LINK-1-01 — Each cell lists its links

**Epic:** LINK-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live on Xano (2026-12-05)
**Depends on:** story 00. **Read with:** `epic.md` §2, §4.

## Description

`get_map` and `get_slice` return every cell with a `links` array: the maps that branch off that cell, the kind of
branch, and its label. This is the fix for the problem found in the founder's test. It is read-only: nothing is
written, no table changes.

The reading is done by **one new function**, `journey/map_links`, so `get_map`, `get_slice` and later the app can
never disagree.

## User story

**As** an AI reading a map, **I want** every cell to list the maps linked from it, **so that** I know the exceptions and sub-processes while walking the happy path.

## What each link holds

`link_id`, `link_type`, `label` (empty text when none), `target_map_id`, `target_map_title`, `target_map_status`
(`draft` / `published` / `archived` / `missing` / `not_visible`), `managed` (true when an Items cell owns the link,
see story 03).

## Acceptance criteria

```gherkin
Scenario: a cell with a link
  Given map A's cell at stage s2 links to map B as "exception" with the label "Customer ghosted"
  When get_map is called for map A
  Then that cell's links has one entry with link_id, link_type "exception", the label, map B's id, title and status

Scenario: a cell with no link
  Then its links is an empty array, never null and never missing

Scenario: a cell with several links
  Given a cell with three links
  Then links has three entries, oldest first

Scenario: the summary counts links
  Then summary.links holds total and a count per type, with 0 for a type that has none

Scenario: get_slice returns the same
  When get_slice is called for a stage, a row or a single cell
  Then each returned cell has the same links as in get_map

Scenario: a link an Items cell owns is marked
  Given a sub_journey link on an Items cell
  Then it is returned with managed true

Scenario: a target that is gone or hidden
  Given a link row whose target map no longer exists
  Then it is returned with target_map_status "missing" and an empty title, and get_map does not fail
  And a target the caller may not see returns its id with status "not_visible" and no title

Scenario: nothing else in the answer changed
  Then every field get_map and get_slice returned before is still there with the same value
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A second copy of the "which links does a cell have" rule appears | One function. A test greps the read tools for a direct `journey_link` query and fails on one |
| Slow on a big map | One link query per map and one `id in $ids` query for target titles. No query inside the cell loop |
| `links` comes back null for cells with none | Every cell id is pre-seeded with an empty array before the grouping loop (the `|get` default with a variable key is ignored, CLAUDE.md) |
| A ternary or a filter inside the link object drops later keys | Every value is hoisted into a var before the object is built |
| A branch inside the loop reads a var updated in the same pass and writes nothing | Conditions read the loop item only; status is folded with arithmetic or pre-built lookups |
| An AI client breaks on the bigger answer | Only added keys. A test compares the old keys before and after on the test pair |
| A missing target crashes the read | Read through `??` into a var; a missing map gives status `missing` and is logged once as a Health event |
| The published status is read from the wrong place | "published" = the target has a published version, the same test `exceptions/exception_targets` uses. One helper, not a second rule |

## Governance

- **Tables:** none changed. **Functions (new):** `journey/map_links`. **Tools changed:** `get_map`, `get_slice` (both copies of each, and nothing else).
- **Errors:** none new (a read). **Events:** `link.read_missing_target` only when a missing target is found.
- **Delete behaviour:** not applicable.

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-01-1 | `journey/map_links` on the test pair: 0, 1 and 3 links on a cell, live, non-empty data |
| T-LINK-01-2 | `get_map`: links on the s2 cell; empty array elsewhere; summary counts with zeros |
| T-LINK-01-3 | `get_slice` stage, row and cell return the same links as `get_map` |
| T-LINK-01-4 | Managed flag on an Items sub_journey link |
| T-LINK-01-5 | Missing target and not-visible target do not fail the read |
| T-LINK-01-6 | Old keys unchanged (before / after comparison) |
| T-LINK-01-7 | No direct `journey_link` query in a read tool |

## Build notes and Test Results (2026-12-05, Sonnet 5.5)

- **Function (live, id 659):** `journey/map_links` returns `by_cell` (every cell of the map has a key, empty array when none) and `counts` (total and per type). One query each for cells, lenses, links, target maps and target versions. Nothing runs inside the per-link loop.
- **Tools changed (live):** `get_map` (id 52) and `get_slice` (id 8). Both call the function; neither queries `journey_link`. Before the push, live was compared with the local file: identical apart from formatting, so no drift.
- **Each link holds:** link_id, link_type, label, target_map_id, target_map_title, target_map_status, **target_has_published_version**, managed. `summary.links` is on get_map only (get_slice has no map-wide summary, same as before).
- **Tests:** `links/mapLinksFiles.test.ts` 9 of 9; whole `npm test` 1629 of 1629; `tsc` clean.
- **Live, through the real connector (map 402):** get_map shows "Customer ghosted" on the s2 cell, empty arrays on s1 and s3, summary.links = 1 exception. get_slice in column, row and cell mode returns the same link for the s2 cell and empty arrays elsewhere.
- **Live, on the function:** 0, 1 and 3 links on a cell (maps 402, 298); an archived target with a published version (map 193 → 224: status archived, has_published_version true); a link on an Items cell (managed true; the same link as anti_journey or exception is false); a target that does not exist (status missing, empty title). Three temporary link rows were made for this and deleted: the table is back to 20 rows. Scratch functions deleted.

**Differences from the story**

- **Status words.** Maps use draft / active / archived (not "published"), so the answer gives the map's own word plus a separate `target_has_published_version` (decided in story 00).
- **Numbered copies not changed.** `tools/52_get_map.xs` and `tools/8_get_slice.xs` were already stale (no tool gate) and are not what runs. `ai/tool/*` is canonical (live matches it), so only those were edited.

**Not tested**

- **`not_visible`** is in the code but could not be produced: no map with a different owner exists in the same architecture. Logic is a plain owner comparison; recheck when one exists.
- **`link.read_missing_target` event** (listed in Governance) was not added: a read tool logging on every read of a broken link would be noisy. Story 06's orphan check is where missing targets are reported. Say if you want the event anyway.
- **Not run:** `workflow_tests/1–12` and the Playwright specs (nothing they cover was touched).
- **`mcp_servers/8_journey_map.xs` and `ai/mcp_server/journey_map.xs`** were not edited: story 01 adds no tool, so their lists are unchanged.

