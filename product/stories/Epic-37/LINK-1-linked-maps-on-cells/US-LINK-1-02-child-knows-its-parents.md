# US-LINK-1-02 — A child map knows where it is called from

**Epic:** LINK-1 · **Size:** XS · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live on Xano (2026-12-05)
**Depends on:** story 01 (`journey/map_links`). **Read with:** `epic.md` §4.

## Description

When an AI opens an exception or sub-journey map, `get_map` also says which maps link **to** it and from which
stage and cell. The AI then knows what happened before this map starts and where the work returns. Read-only.

A map can be linked from several places. All are returned, not only the newest.

## User story

**As** an AI opening an exception or sub-journey map, **I want** to see where it is called from, **so that** I know what happens before it and where to return.

## What each entry holds

`link_id`, `link_type`, `label`, `source_map_id`, `source_map_title`, `source_stage_key`, `source_stage_label`,
`source_lens_key`, `source_lens_label`, `source_cell_id`.

## Acceptance criteria

```gherkin
Scenario: a child map
  Given map A's s2 cell links to map B
  When get_map is called for map B
  Then linked_from has one entry naming map A, stage s2 with its label, the row and the cell

Scenario: nothing links to the map
  Then linked_from is an empty array

Scenario: several parents
  Given two maps link to map B, and one of them from two cells
  Then linked_from has three entries, oldest first

Scenario: a parent whose stage or cell is gone
  Given a link row whose source cell no longer exists
  Then the entry is returned with empty stage and row fields and "source_missing" true, and get_map does not fail

Scenario: a parent the caller may not see
  Then its id is returned with no title and status "not_visible"
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A second query shape for incoming links | The same function as story 01 returns both directions |
| A popular child map (used by many parents) makes the answer huge | Capped at 50 entries with `linked_from_truncated: true` and the real count |
| The stage label is read with an empty key and returns the whole lookup object | Lookup keys are prefixed (`"s:" ~ id`), so a key is never empty (CLAUDE.md) |
| The other kinds of parent (`parent_map_id`, a row's agent manual map) are confused with links | `linked_from` holds cell links only. The field name and the tool text say so; the other two stay where they are |
| An orphan source crashes the read | Read through `??`; flagged, not thrown |

## Governance

- **Tables:** none. **Functions changed:** `journey/map_links` (incoming side). **Tools changed:** `get_map`.
- **Errors, events:** none new. **Delete behaviour:** not applicable.

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-02-1 | One parent: every field filled |
| T-LINK-02-2 | No parent: empty array |
| T-LINK-02-3 | Three entries from two maps, in order |
| T-LINK-02-4 | Missing source cell does not fail |
| T-LINK-02-5 | Cap and truncated flag |

## Build notes and Test Results (2026-12-05, Sonnet 5.5)

- **Function changed (live, id 659):** `journey/map_links` takes a new `include_incoming` flag and returns `linked_from`, `linked_from_total` and `linked_from_truncated`. The flag is off by default, so `get_slice` pays nothing for it (its incoming query matches no rows).
- **Tool changed (live, id 52):** `get_map` asks for incoming links and returns the three new top-level keys. Every key it returned before is unchanged.
- **Each entry:** link_id, link_type, label, source_map_id, source_map_title, source_stage_key, source_stage_label, source_lens_key, source_lens_label, source_cell_id, source_missing, source_not_visible.
- **Cap:** 50 entries, oldest first, in one place (`|slice:0:50`). `linked_from_total` is the real count.
- **Tests:** `links/mapLinksFiles.test.ts` 18 of 18 (9 new); whole `npm test` 1638 of 1638; `tsc` clean. The 8 new file-shape tests were run red first (8 failed), then green.
- **Live, through the real connector:** `get_map(403)` shows `linked_from` naming map 402, stage s2 "Follow up with customer", row "Description", cell 12675. `get_map(402)` has `linked_from: []`. `get_slice` is unchanged and still works.
- **Live, on the function:** map 228 has three parents from three different maps (227, 230, 231): all three returned with stage and row labels. Map 403 with 56 temporary links (one source map, two cells, plus 53 copies): 50 returned, total 56, truncated true. Two parents from the same map in different cells both returned. A link whose source cell is gone and one whose source map is gone: both returned with `source_missing: true` and no crash (labels blank where the data is gone). With the flag off, `linked_from` is empty.
- **Cleanup:** 55 temporary link rows and both scratch functions deleted; the link table is back to 20 rows (checked by a separate count).

**Differences from the story**

- Added `source_lens_key`, `source_lens_label`, `source_missing` and `source_not_visible` (the story named the other fields); `linked_from_total` and `linked_from_truncated` are the cap's report, as the counter-measure asked.
- The "50 entries" counter-measure shipped as stated. The sort is by link id, which is creation order.

**Not tested**

- **`source_not_visible`** (a parent owned by someone else) is in the code but could not be produced: no map with a different owner shares an architecture with these maps. Same gap as story 01's `not_visible`.
- `workflow_tests/1–12` and Playwright were not run; nothing they cover was touched.

**Heads-up for story 05:** `get_map` is where the app's "called from" strip can read all parents in one call (it shows only the newest today).

