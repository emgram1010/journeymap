// BRIEF-1 (US-BRIEF-1-04) — Which brief fields the architect has
// UNCHECKED on one row of a map, one row per lens that has any.
// Only the exceptions are stored: a lens with no row here uses the
// defaults (every working field travels), so a field added to the list
// later is on by default. A side table, not a journey_lens column,
// because journey_lens has trimmed text columns and updateTableSchema
// drops their validators. hidden_fields is json: db.patch MERGES json,
// so writers patch it to null first, then to the new list.
table journey_lens_brief {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    date updated_at?

    int journey_lens? {
      table = "journey_lens"
      description = "The lens (row of the map) these unchecked fields apply to. One row per lens — see the unique index."
    }

    json hidden_fields? {
      description = "Array of field keys the architect unchecked for this row, sorted. Empty or missing means every working field travels. On the Description row the keys are content and stage_goal."
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree", field: [{name: "created_at", op: "desc"}]}
    {type: "btree|unique", field: [{name: "journey_lens", op: "asc"}]}
  ]
}
