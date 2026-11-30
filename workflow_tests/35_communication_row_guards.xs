// COMM-1 story 01 (US-COMM-1-01) - Guard tests for the Communication row, a SYSTEM ROW.
//
// NOT RUN AS A WORKFLOW TEST. There is no exposed tool to execute a workflow_test from an AI session
// (CLAUDE.md). The pure part below is driven through runWorkspaceFunction when the story is pushed, and
// the database parts against a CLONE of map 193 (never map 178). Results go in the epic's Test Results.
// This file is the durable form of those checks. Its frontend twin is
// webapp/protype-2/src/communication/systemRow.test.ts.
workflow_test communication_row_guards {
  stack {
    // T-COMM-01-7 - one answer for every row kind
    function.run "journey/system_row_kind" {
      input = {template_key: "items-v1"}
    } as $k_items

    function.run "journey/system_row_kind" {
      input = {template_key: "communication-v1"}
    } as $k_comm

    function.run "journey/system_row_kind" {
      input = {template_key: "internal-v1"}
    } as $k_actor

    function.run "journey/system_row_kind" {
      input = {template_key: ""}
    } as $k_none

    expect.to_equal ($k_items.kind) {
      value = "items"
    }

    expect.to_equal ($k_comm.kind) {
      value = "communication"
    }

    expect.to_equal ($k_actor.kind) {
      value = ""
    }

    expect.to_equal ($k_none.kind) {
      value = ""
    }

    // T-COMM-01-2, -3, -4, -5, -8 need a fixture map: a CLONE of 193 whose id the runner passes in.
    // Each step below is the assertion to drive by hand through runWorkspaceFunction:
    //   1. communication/ensure_communication_row on the clone -> a lens with template_key
    //      "communication-v1" and one cell per stage, each actor_fields {rules: []}
    //   2. the same call again -> refused, E-COMM-008
    //   3. journey/insert_lens with template_key "communication-v1" -> refused, E-COMM-009
    //   4. endpoint 211 / ai tool update_stage_contract naming the row as a stage owner -> E-COMM-007
    //   5. set_lens_planned_work(true) on the row -> E-COMM-007; (false) is allowed
    //   6. pub/build_map_snapshot -> the row is in lenses[] with does_planned_work false; cells[] unchanged
    //      (cell_count identical before and after adding the row)
    //   7. pub/evaluate_readiness -> report identical before and after
    //   8. jobs/tasks_from_version over that version -> no task for the row
    //   9. ai/tool/get_gaps -> the row is never listed as a gap or as most_empty_lens
    //  10. journey/remove_lens on the row -> removed, cells gone, a comm.row.removed event written;
    //      a version published BEFORE the removal still has the row (versions are never edited)
    //  11. Items-only map: snapshot, readiness and tasks byte-identical before and after this story
  }
}
