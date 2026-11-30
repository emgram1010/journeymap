// COMM-1 story 01 (US-COMM-1-01) — Add the map's one Communication row. Does only what a function
// cannot (proves the caller owns the map), the same split as the Items row's endpoint (602). The
// actual work is communication/ensure_communication_row.
//
// The row is REMOVED by the existing generic row delete (journey_lens/remove, endpoint 50): the
// Communication row has no side tables, so that path leaves nothing behind, and it logs comm.row.removed.
query "journey_map/{journey_map_id}/communication-row" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id? filters=min:1
    text correlation_id? filters=trim
  }

  stack {
    db.get journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
    } as $journey_map

    precondition ($journey_map != null) {
      error_type = "notfound"
      error = "Journey map not found"
    }

    precondition ($journey_map.owner_user == $auth.id) {
      error_type = "accessdenied"
      error = "Access denied"
    }

    function.run "communication/ensure_communication_row" {
      input = {
        journey_map_id: $input.journey_map_id
        user_id       : $auth.id
        account_id    : $journey_map.account_id
        correlation_id: $input.correlation_id
      }
    } as $created

    db.patch journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
      data = {updated_at: "now", last_interaction_at: "now"}
    } as $journey_map_touch
  }

  response = {
    lens                  : $created.lens
    cells                 : $created.cells
    journey_map_updated_at: $journey_map_touch.updated_at
  }
}
