# US-LINK-1-04 — Follow the chain of links

**Epic:** LINK-1 · **Size:** S · **Model:** Sonnet 5.5 · **Status:** 📋 Not started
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

## Test Results

*(empty until built)*
