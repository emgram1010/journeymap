# US-LINK-1-00 — Check what is live

**Epic:** LINK-1 · **Size:** XS · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
**Depends on:** nothing. **Read with:** `epic.md` §2.

## Description

The epic was written from the repo files. Live Xano can differ (it has before). This story compares the two,
writes down every difference, and sets up a test pair of maps so the later stories have real, non-empty data.
It changes nothing in the product.

## User story

**As** the builder, **I want** to know what is really live, **so that** no later story is built on a wrong picture.

## Acceptance criteria

```gherkin
Scenario: the link files are compared with live
  When each file in the checklist is fetched from live Xano and compared with the local file
  Then every difference is written in this story's checklist, with which side is right

Scenario: the two copies of link_map are reconciled on paper
  Given ai/tool/link_map.xs and tools/69_link_map.xs differ in the repo
  Then the checklist says which one live matches, and story 03 fixes the other

Scenario: a test pair exists
  When two maps are created on the test account in one architecture, with one exception link that has a label
  Then their ids are recorded here for stories 01 to 07
  And a second cell has three links (one of each type) for the "more than two" cases

Scenario: live links are counted
  Then the checklist records how many link rows exist, how many per type, how many have a label,
  and how many point at a map, cell or stage that no longer exists
  And how many (source_cell, target_map) pairs appear twice
```

## Checklist (fill in when run)

| Item | Local file | Live matches? | Note |
|---|---|---|---|
| Link table | `static/tables/14_journey_link.xs` | | |
| Create link endpoint | `apis/journey_map/71_*` | | |
| Read / change / delete / list | `apis/journey_map/72_*` to `75_*` | | |
| Graph walk | `apis/journey_map/76_*` | | |
| `link_map` tool | `ai/tool/link_map.xs`, `tools/69_link_map.xs` | | |
| `get_map`, `get_slice`, `list_my_tasks` | `ai/tool/*.xs` | | |
| Both MCP server tool lists | `ai/mcp_server/journey_map.xs`, `mcp_servers/8_journey_map.xs` | | |
| Snapshot links | `functions/pub/build_map_snapshot.xs` | | |
| Map delete | `functions/journey/delete_map_cascade.xs`, `assert_map_unused.xs` | | |
| Row counts: total, per type, with label, orphans, duplicates | | | |
| Test pair ids | | | |

## Counter-measures

| Risk | Prevention |
|---|---|
| A fix is made during a read-only story | This story edits only this file. Differences are listed, not fixed |
| Test maps left on a real account | Created on the test account only, ids recorded here, removed in story 08 |
| The orphan count is trusted from a count the function reports about itself | Counted by a separate query, as the security-cleanup lesson in CLAUDE.md says |

## Governance

- **Tables, errors, events:** none. Read-only, plus test maps on the test account.
- **Scratch functions** used for counting are deleted at the end (standing OK).

## Tests

| ID | Test |
|---|---|
| T-LINK-00-1 | Checklist is complete: every row has an answer |
| T-LINK-00-2 | Test pair readable through the app endpoint 75 by source and by target |

## Test Results (2026-12-05, Sonnet 5.5, workspace 1, read-only)

**Status:** 🟡 Mostly done. The Xano connector went down part-way, so four rows are still open (marked "not checked").

| Item | Live matches? | Note |
|---|---|---|
| Link table | ✅ Yes | Same columns. Index list **not checked** (connector error), so the "no unique index" claim in the epic is still from the file only |
| Create / read / change / delete / list endpoints (71–75), graph walk (76) | ⚪ Not checked | Connector error. Check before story 03 changes 73 and 74 |
| `link_map` tool (live id 69) | ✅ Live = `ai/tool/link_map.xs` | Only formatting differs. **`tools/69_link_map.xs` is the stale copy**: it has no tool gate and no `ticket` input. Story 03 brings it in line with `ai/tool` |
| `list_my_tasks` (live id 169) | ✅ Live = `ai/tool/list_my_tasks.xs` | Formatting only |
| `get_map`, `get_slice`, both MCP server files, snapshot, map delete functions | ⚪ Not checked | Connector error. Check at the start of stories 01, 06 and 07 |
| Test pair | ✅ Exists | Map **402** (happy path, live status draft) → map **403** (draft). Link **52**, cell 12675, exception, label "Customer ghosted", architecture 31. Not created, found as the founder left it |
| Row counts | ✅ | **20 links**: 17 sub_journey, 3 exception, 0 anti_journey. 18 have a label (empty: ids 19 and 34) |
| Orphans | ✅ None | Checked by a separate scratch function: every source map, target map and source cell exists, and every cell belongs to its link's source map |
| Duplicate (source_cell, target_map) | ✅ None | Cell 11438 has three links, to three different maps |

**What this changes in the epic**

- **Map status words are `draft`, `active`, `archived`, not `published`.** Live map 193 is `active`, its exception target 224 is `archived`. Stories 01 and 05 must map `active` to "published" in the answer, or return the raw word, and say which. Decided here: return the raw map status plus a separate `has_published_version` true/false.
- **Link 34 already points at an archived map** (193 → 224, exception). It is a real example for the "archived" badge in story 05.
- **Link 35 has `owner_user` 0** (map 226 in architecture 45). Endpoints 73 and 74 check `owner_user == $auth.id`, so nobody can change or remove it. Story 03 should treat a link whose owner is 0 by looking at the source map's owner. Not fixed here.
- **The three-link test cell is still to be made.** No cell has one of each type yet (11438 has three sub_journey links). Create one in story 01's test setup on the test account, and remove it in story 08.

**Left behind:** none. The scratch function `scratch/link_audit_00` was deleted and checked gone. No product file, table or data was changed.

**Not tested:** the endpoints over real HTTP, the table's indexes, the MCP server tool lists.

**Connector note:** the `xano` MCP server answers "Invalid token". The second Xano connector worked until it began returning errors near the end.
