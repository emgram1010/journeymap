# US-COMM-1-01 — System rows: the Communication row

**Epic:** COMM-1 · **Size:** M · **Model:** Sonnet 5.5 · **Status:** ✅ Built and pushed to Xano workspace 1 on 2026-11-29 (founder's yes). Backend and the screen checked on test maps. Workflow tests 1–12 and Playwright are still open (see Test Results)
**Depends on:** story 00

## Description

A map has rows. Most are actors (a person or an agent who does work, or a customer who adds
context). One row today is neither: **Items** (`actor_type ""`, `template_key "items-v1"`). About
fifteen places in the code skip it by checking that one key.

Communication needs a second such row. Copying the key check into fifteen places a second time
would mean a third and fourth time later. So this story makes **"system row"** a real idea, held in
one place: a system row belongs to the map, does no work, and is never a person.

## User story

**As** a map owner, **I want** to add a Communication row to a map, **so that** each stage can hold its own "who needs to know" rules, visible on the grid.

## Acceptance criteria

```gherkin
Scenario: add the row
  Given a map with no Communication row
  When the owner chooses "Add row → Communication"
  Then a row labelled "Communication" appears with an empty cell per stage
  And it is marked as a system row, not an actor

Scenario: only one
  Given a map that already has a Communication row
  When anyone (the app, the API or an AI tool) tries to add another
  Then it is refused with a friendly message

Scenario: it never does work
  Given a map with a Communication row
  Then it cannot be set as a stage owner
  And its "does planned work" switch is absent and cannot be turned on
  And it produces no task, no card, no estimate line and no cost
  And readiness, gaps and leakage do not count its cells as empty work

Scenario: one rule decides
  When any code asks "is this a system row?"
  Then it calls one function (backend) or its one twin (app)
  And the Items row gets the same answer it gets today everywhere

Scenario: remove the row
  When the owner removes the Communication row from a draft
  Then its rules go with it, and published versions are unchanged
```

## Design

- Stored like Items: `actor_type ""`, `template_key "communication-v1"`. **No enum change, no new column.**
- New function `journey/system_row_kind` → `"items"`, `"communication"` or `""`. TypeScript twin in `webapp/protype-2`.
- Every place that checks `items-v1` today is changed to ask the function, **only where the meaning is "not an actor"**. Places that truly mean "the items row" (estimates, the items lookup in the snapshot) keep their specific check.
- Label and key are fixed; the row cannot be renamed into something that looks like an actor.

## Counter-measures

| Risk | Prevention |
|---|---|
| One of the fifteen places is missed, and the row becomes a task or blocks publishing | Story 00 item 2 lists them. A test builds a map with the row and runs every path: snapshot, readiness, gaps, owner picker, tasks from version, estimate, leakage, remove row |
| Changing a check breaks the Items row | Golden test: a map with Items only gives byte-identical snapshot, readiness and tasks before and after |
| A check that meant "items specifically" is widened by mistake | Each changed line is reviewed against the question "items, or any system row?" and the answer is written in the PR notes |
| An AI tool adds or fills the row as if it were an actor | `scaffold_map`, `fill_cells`, `update_cell`, `get_gaps`, `update_stage_contract` are in the test list; system-row cells are refused by the generic cell tools with a message naming the right tool (story 02) |
| The planner app reads rows from a different path | **Assumed** the planner only sees the snapshot. Story 00 confirms; a Playwright check opens a plan on the test map |
| Old published versions have no such row | Nothing reads the row from an old version; absent means "no rules" |

## Governance

- **Errors:** reuse the existing "row cannot be an owner" code if one exists; else `E-COMM-007` "A system row cannot own a stage or do work", `E-COMM-008` "This map already has a Communication row".
- **Events:** `comm.row.added`, `comm.row.removed`.
- **Delete behaviour:** removing the row from a draft deletes its cells; versions keep theirs.

## Tests (write first)

| ID | Test |
|---|---|
| T-COMM-01-1 | Add the row; it shows on the grid as a system row |
| T-COMM-01-2 | A second one is refused (app, API, AI tool) |
| T-COMM-01-3 | Cannot be a stage owner; planned-work switch cannot be set |
| T-COMM-01-4 | Map with the row: no extra task, card, estimate line or cost |
| T-COMM-01-5 | Readiness and gaps unchanged by the row |
| T-COMM-01-6 | Items-only map: snapshot, readiness, tasks byte-identical before and after |
| T-COMM-01-7 | Backend function and TypeScript twin agree on every row kind |
| T-COMM-01-8 | Remove the row from a draft; a published version still has its rules |

## Build notes (2026-11-29, Sonnet 5.5)

Differences from the draft above, and why:

- **No `journey_lens_planned_work` row for the Communication row.** `actor_type ""` already means "does no planned work", and a side row is left behind by the generic row delete. Items keeps its explicit row, unchanged.
- **Remove = the existing generic row delete** (toolbar "Delete row", endpoint 50). The row has no side tables, so nothing is orphaned. `journey/remove_lens` now writes `comm.row.removed`.
- **Third error code `E-COMM-009`**: "added and edited with its own controls". It covers the generic add-row path (`journey/insert_lens`) and a plain cell save that writes `actor_fields` (endpoint 44). `E-COMM-007` and `008` are as drafted.
- **AI tools cannot add the row at all** (`scaffold_map` / `add_lens` only accept the fixed actor types), so "refused for an AI tool" holds by construction. `get_gaps` and `update_stage_contract` ask the one function.
- **Items row untouched on the generic add path**: `insert_lens` refuses only `communication-v1`, so no Items behaviour changed.
- **A map with the row publishes a new hash** (the row adds a `lens|` line). A map without it is byte-identical. Story 03 pins both.

**What is in the repo, not yet live:** new `functions/journey/system_row_kind.xs`, `functions/communication/ensure_communication_row.xs`, endpoint `apis/journey_map/NEW_…communication_row_POST.xs`; changed `actor_template`, `insert_lens`, `remove_lens`, `set_lens_planned_work`, `ops/error_catalog`, endpoints 211 and 44, tools `get_gaps` and `update_stage_contract`; frontend `communication/` (twin, API client), matrix ordering and row/cell rendering, an "Add Communication Row" button. No table or schema change.

## Test Results

**Pushed 2026-11-29 (founder approved):** new functions `journey/system_row_kind` (563) and `communication/ensure_communication_row` (564), new endpoint **713** `POST journey_map/{id}/communication-row`; edited `set_lens_planned_work` (89), `journey/insert_lens` (193), `journey/remove_lens` (197), `journey/actor_template` (190), `ops/error_catalog` (69), endpoints 211 and 44, tools `get_gaps` (9) and `update_stage_contract` (70). No table or schema change. Story 00 row 2 closed: before overwriting, all 8 existing items were compared with the repo (all matched the last commit; the 3 `pub/*` files had matched earlier).

| Check | Result |
|---|---|
| Frontend: `src/communication/systemRow.test.ts` (14 tests) | **14 / 14 pass** |
| Frontend: whole `npm test` | **1286 / 1286 pass**; `tsc --noEmit` clean |
| Error catalog (JSON and `.xs` agree, registry guard) | pass |
| Live: `journey/system_row_kind` for communication / items / actor / empty | `communication`, `items`, `""`, `""` as expected |
| Live, on a throwaway map (id 389, since deleted): add the row | row `communication-v1`, one `{rules: []}` cell per stage |
| Live: add a second row | refused, **E-COMM-008** |
| Live: generic add row with `template_key communication-v1` | refused, **E-COMM-009** |
| Live: planned-work switch set to true | refused, **E-COMM-007** |
| Live: name the row as a stage owner through the AI tool | refused, **E-COMM-007**. **Found and fixed during this check:** the tool wrote the row's key onto the stage *before* refusing. Guard moved ahead of the write. Re-tested: stage stays untouched after a refusal, and a normal owner assignment still works |
| Live: snapshot with and without the row | lenses 2 → 3 (row has `does_planned_work false`), cells stay at 1: no extra task |
| Live: readiness with and without the row | identical report |
| Live: `get_gaps` with the row | identical gaps; the row is never listed |
| Live: remove the row (generic row delete) | cells gone, stage contract cleared |
| Frontend twin vs backend function | test reads the `.xs` file and compares: pass |
| Xano audit log (T-COMM-00-2) | not re-read after the push; this session's writes are the 12 listed above plus the throwaway map |
| **Browser check (2026-11-29, signed in as the founder, throwaway map 390, since deleted)** | The "Add Communication Row" button called the **real endpoint 713** and the row appeared **last**, labelled "Communication" with a "system" pill, **no edit button, no planned-work switch, no move arrows**, and "no rules" in every cell. The button then disabled with the tooltip "This map already has a Communication row". Selecting a Communication cell showed **no Content or Actor editors**. The toolbar **Remove Row** removed it (endpoint 50) and re-enabled the button. No console errors |
| **Not run yet** | (a) HTTP check of endpoints 44 and 211 (the owner-picker path for 211 is covered by the AI-tool test, which uses the same guard); (b) `workflow_tests/1–12` (cannot be run from a session, CLAUDE.md); (c) the existing Playwright specs; (d) ~~the `comm.row.removed` event row~~ read back in `event_log` on 2026-11-29 (story 02 check); (e) publishing a map that has the row: story 03 pins the version hash both ways |
