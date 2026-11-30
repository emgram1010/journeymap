// COMM-1 story 01 (US-COMM-1-01) — Creates the one Communication row a map may have: a journey_lens
// (key="communication", label="Communication", actor_type="", template_key="communication-v1") and one
// empty cell per existing stage ({rules: []}), all in a single db.transaction. Refuses E-COMM-008 when
// the map already has one.
//
// A SYSTEM ROW, built like the Items row (ITEM-1) but with NO journey_lens_planned_work side row:
// actor_type "" already resolves to "does no planned work" (functions/does_planned_work.xs), and a side
// row would be left behind when the generic row delete (journey/remove_lens) removes the lens.
//
// display_order comes from journey/next_lens_key, the one place that number is minted. The grid always
// draws system rows last whatever their raw number, so a later insert elsewhere cannot push the row
// into the middle.
//
// No function.run inside the transaction: next_lens_key and the stage list are resolved BEFORE it opens.
// Two overlapping creates can both pass the count check. The duplicate is harmless to work (it does none)
// and story 03's publish check refuses a map with two. It is not a data-loss risk.
function "communication/ensure_communication_row" {
  input {
    int journey_map_id filters=min:1
    int user_id?
    int account_id?
    text correlation_id? filters=trim
  }

  stack {
    db.query journey_lens {
      where = $db.journey_lens.journey_map == $input.journey_map_id && $db.journey_lens.template_key == "communication-v1"
      return = {type: "count"}
    } as $existing_count

    conditional {
      if ($existing_count > 0) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "row.add_refused"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "journey_map"
            entity_id     : $input.journey_map_id
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-008"
            message       : "Communication row create refused: this map already has one."
          }
        } as $_rejected_logged
      }
    }

    precondition ($existing_count == 0) {
      error_type = "inputerror"
      error = "This map already has a Communication row. (E-COMM-008)"
    }

    // COMM-1 story 03 - a knowledge map is read and signed off, never run: it has no steps to tell anyone
    // about. The kind comes from map/kind_of, the one rule (no row = action). The publish check refuses a
    // knowledge map that somehow holds the row anyway (for example, its kind changed after the row was added).
    function.run "map/kind_of" {
      input = {map_ids: [$input.journey_map_id]}
    } as $map_kind

    var $kind_key {
      value = $input.journey_map_id|to_text
    }

    var $is_knowledge {
      value = ((($map_kind.kinds|get:$kind_key:null) ?? "action") == "knowledge")
    }

    conditional {
      if ($is_knowledge) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "row.add_refused"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "journey_map"
            entity_id     : $input.journey_map_id
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-017"
            message       : "Communication row create refused: this is a knowledge map."
          }
        } as $_knowledge_logged
      }
    }

    precondition ($is_knowledge == false) {
      error_type = "inputerror"
      error = "A knowledge map can't hold a Communication row: it has no steps to tell anyone about. (E-COMM-017)"
    }

    function.run "journey/next_lens_key" {
      input = {journey_map_id: $input.journey_map_id}
    } as $mint

    db.query journey_stage {
      where = $db.journey_stage.journey_map == $input.journey_map_id
      sort = {display_order: "asc"}
      return = {type: "list"}
    } as $stages

    var $cells {
      value = []
    }

    db.transaction {
      stack {
        db.add journey_lens {
          data = {
            created_at   : "now"
            updated_at   : "now"
            journey_map  : $input.journey_map_id
            key          : "communication"
            label        : "Communication"
            actor_type   : ""
            template_key : "communication-v1"
            display_order: $mint.display_order
          }
        } as $comm_lens

        foreach ($stages) {
          each as $stage {
            db.add journey_cell {
              data = {
                created_at  : "now"
                updated_at  : "now"
                journey_map : $input.journey_map_id
                stage       : $stage.id
                lens        : $comm_lens.id
                content     : ""
                status      : "open"
                is_locked   : false
                actor_fields: {rules: []}
              }
            } as $cell

            array.push $cells {
              value = $cell
            }
          }
        }
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "row.added"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "journey_lens"
        entity_id     : $comm_lens.id
        correlation_id: $input.correlation_id
        message       : "Communication row added."
        metadata      : {cell_count: ($cells|count)}
      }
    } as $_success_logged
  }

  response = {
    lens : $comm_lens
    cells: $cells
  }
}
