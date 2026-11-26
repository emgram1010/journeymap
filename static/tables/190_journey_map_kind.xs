// MAPKIND-1 story 01 — what kind of map this is: "action" (steps someone does; the only kind a plan can use) or "knowledge" (something to read; publishing it is a person's sign-off for the AI). One row per map (unique journey_map_id). NO ROW MEANS ACTION, so every map made before this table behaves exactly as before. Read only through map/kind_of; written only through map/set_kind, which refuses once the map has a published version. A side table: journey_map has trim-filtered text columns, and updateTableSchema drops validators (CLAUDE.md), so no column is added to it.
// NOT PUSHED until the founder says yes. New table; no existing table is changed.
table journey_map_kind {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    timestamp updated_at?

    int journey_map_id? {
      table = "journey_map"
      description = "The map. One row per map."
    }

    enum kind? {
      values = ["action", "knowledge"]
      description = "action = can go in a plan; knowledge = read and signed off, never planned."
    }

    int set_by_user_id? {
      table = "user"
      description = "Who last set it (0 when the AI set it on a draft it was building)."
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "journey_map_id", op: "asc"}]}
    {type: "btree", field: [{name: "set_by_user_id", op: "asc"}]}
  ]
}
