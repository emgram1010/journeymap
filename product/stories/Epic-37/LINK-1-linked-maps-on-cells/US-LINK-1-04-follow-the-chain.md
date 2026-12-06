# US-LINK-1-04 — Follow the chain of links

**Epic:** LINK-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** ✅ Built and live on Xano (2026-12-06)
**Depends on:** story 01; decision L-3. **Read with:** `epic.md` §2 (endpoint 76).

## Description

A new read tool, `get_link_tree`, shows everything under a map: its links, the maps they lead to, those maps'
links, and so on. An exception inside a sub-journey inside the happy path becomes visible from the top.

The walk already exists for the exporter (endpoint 76: bounded, cycle-checked, depth-capped). This story moves
that walk into a shared function and offers it to the AI. Read-only; works on drafts and published maps.

**Answer shape (decision L-3, recommended: flat):** a list of maps, each with its depth, and a list of links,
each with the cell it starts from. Nothing is nested, so it stays small and is safe to build in XanoScript.

## User story

**As** an AI or owner, **I want** to see the whole tree under a map, **so that** sub-sub-journeys and exceptions inside exceptions are visible from the top.

## Inputs and answer

- **Inputs:** `journey_map_id`, `max_depth` (default 3, capped at 5).
- **maps[]:** `map_id`, `title`, `status`, `depth` (0 = the map asked for).
- **links[]:** `link_id`, `link_type`, `label`, `source_map_id`, `source_stage_key`, `source_stage_label`, `source_cell_id`, `target_map_id`, `cycle` (true when the target is already above it on the path).
- **flags:** `cut_by_depth`, `cut_by_size`, with how many links were not followed.

## Acceptance criteria

```gherkin
Scenario: a simple chain
  Given A links to B and B links to C
  When get_link_tree is called for A
  Then maps lists A at depth 0, B at depth 1 and C at depth 2
  And links lists both links with their stage, type and label

Scenario: a loop
  Given C also links back to A
  Then that link is returned with cycle true, A is not walked a second time, and the call ends

Scenario: two roads to the same map
  Given A links to B and to C, and both link to D
  Then D appears once in maps, with its smallest depth, and both links to it are listed

Scenario: depth cut
  Given a chain five maps deep and max_depth 3
  Then maps stops at depth 3 and cut_by_depth is true with the count of links not followed

Scenario: max_depth out of range
  When max_depth is 0, negative or over 5
  Then it is set to the nearest allowed value and the answer says which value was used

Scenario: size cut
  Given more than 100 maps would be reached
  Then the walk stops at 100 and cut_by_size is true

Scenario: a map with no links
  Then maps has the one map and links is empty

Scenario: read-only
  Then no row in any table changed
```

## Counter-measures

| Risk | Prevention |
|---|---|
| A loop never ends | A visited set and the depth cap, both. The loop case is a test with real rows |
| The visited check uses `|contains:` on an array, which is always false | Visited is a map keyed by `"m:" ~ id`, pre-read with an explicit null check (CLAUDE.md) |
| Two walkers drift apart (exporter and tool) | The walk moves to `journey/link_walk`; endpoint 76 calls it. Its answer is compared before and after on the test pair |
| A query per map makes a deep tree slow | One query of all links in the architecture (links never leave it), then walked in memory |
| The exporter also follows `parent_map_id` and agent manual maps; the tool would show things that are not links | The function takes flags; the tool turns those two off and says in its text that it shows cell links only |
| A map from another account is reached | Links cannot leave the architecture (enforced at create). The root passes the tool gate. Tested with a hand-made bad row: it is skipped and logged |
| The answer is too big for the AI | Depth cap 5, size cap 100 maps, flat rows with short fields |

## Governance

- **Tables:** none. **Functions (new):** `journey/link_walk`. **Tools (new):** `get_link_tree` (four files; `read` in `aim/policy`). **Changed:** endpoint 76 (calls the shared walk; same answer).
- **Errors:** map not found (existing). **Events:** none (a read).
- **Ask first:** pushing the changed endpoint 76 (existing, live).

## Tests (write first)

| ID | Test |
|---|---|
| T-LINK-04-1 | Chain A→B→C: depths and links, live rows |
| T-LINK-04-2 | Loop: cycle flag, ends |
| T-LINK-04-3 | Diamond: map once, both links |
| T-LINK-04-4 | Depth cut and size cut flags |
| T-LINK-04-5 | `max_depth` clamped |
| T-LINK-04-6 | Endpoint 76 answer identical before and after |
| T-LINK-04-7 | Tool present in all four files and `aim/policy` as read |

## Build notes and Test Results (2026-12-06, Sonnet 5.5)

- **Function (live, id 670):** `journey/link_walk`. Walks level by level: one query for all links starting in the current level, one for the maps they reach that are not listed yet. "Already listed" is decided by the database (`not in $visited_ids`), never by `|contains`. Depth 1 to 5 and 100 maps are caps in this one function.
- **Tool (live):** `get_link_tree` (read; gated as read; default depth 3; an omitted depth is told from a sent 0 through the raw body). Added to the MCP server list and to `aim/policy` as read.
- **Answer:** flat. `maps[]` (map_id, title, status, depth) and `links[]` (link_id, link_type, label, source_map_id, source_stage_key and label, source_cell_id, target_map_id, target_listed, cycle, shared_target), plus cut_by_depth, cut_by_size, links_not_followed, max_depth_used, max_depth_clamped.
- **Tests:** `links/mapLinksFiles.test.ts` 35 of 35 (5 new, run red first: 5 failed, then green).
- **Live, on real rows (architecture 46, maps 227 to 234):**
  - Chain and diamond: root 229 gives maps 229 (0), 230 (1), 228 (2), 231 (2); map 228 is listed once and both links into it are listed.
  - Loop: a temporary link 231 to 229 came back with `cycle: true`; the root was not walked again and the call ended.
  - Depth cut: max_depth 1 lists 229 and 230, `cut_by_depth: true`, 2 links not followed.
  - Clamp: max_depth 9 is used as 5 and 0 as 1, and the answer says so.
  - Size cut: with the cap lowered to 3, three maps, `cut_by_size: true`, and the link to the cut map has `target_listed: false`.
  - A map with no links (234): one map, empty links. An unknown map: Not Found.
  - Read-only: the temporary link and the scratch function are deleted; architecture 46 is back to its 11 links.

**Differences from the story**

- **Endpoint 76 was NOT changed.** The story planned to move its walk into this function. Reading it showed that its "already visited" test uses `|contains` on an array, which CLAUDE.md records as always false (not re-run here), and that it also follows parent maps and agent manual maps. Moving it would change the exporter's answer, and the story says to ask before pushing 76. So the exporter keeps its own walk and T-LINK-04-6 (answer identical before and after) does not apply. **Decision for the founder:** leave 76 alone (recommended) or fix its visited check as its own small change.
- **`cycle` means a real loop** (the target is above the source on the path the walk took). A second flag, `shared_target`, marks a map that is also reached another way (a diamond or shortcut). The story had one flag; on the real data one flag called a harmless shortcut a "cycle".
- **A target that is outside the architecture or missing is flagged in the answer (`target_listed: false`), not logged.** A read tool logging on every read would be noisy; story 06 is where orphans are reported.
- The loop check follows one path per map (the first link that reached it). A loop that only exists through a second parent would show as `shared_target`, not `cycle`. The map is still listed once and never walked twice.

**Not tested**

- The tool end to end through the real AI connector (it lists its tools only after a reconnect; an unsigned call is refused by the gate).
- `workflow_tests/1–12` and Playwright: nothing they cover was touched.
