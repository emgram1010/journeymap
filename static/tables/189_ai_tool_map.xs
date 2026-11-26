// TOOLMAP-1 story 01 — which approved "how to use this tool" map lets an AI use a write tool. One row per write tool (unique tool name); several tools that always go together may point at the same map. The AI gate asks aim/tool_map_check, which reads this table: a write tool with no row, or whose map has no published version or is archived or deleted, has no approved map. Rows are written only by an admin of the platform account (story 03); re-binding a tool edits its row in place, and every change is in event_log. A side table: no column is added to any existing table.
// NOT PUSHED until the founder says yes. New table; no existing table is changed.
table ai_tool_map {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    timestamp updated_at?

    text tool_name filters=trim {
      description = "The tool's name, exactly as in ai/tool (e.g. plan_repeat)."
    }

    int journey_map_id? {
      table = "journey_map"
      description = "The map that says how to use this tool. Its PUBLISHED version is what counts."
    }

    int bound_by_user_id? {
      table = "user"
      description = "The admin who last bound it."
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "tool_name", op: "asc"}]}
    {type: "btree", field: [{name: "journey_map_id", op: "asc"}]}
    {type: "btree", field: [{name: "bound_by_user_id", op: "asc"}]}
  ]
}
