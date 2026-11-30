// COMM-1 story 02 (US-COMM-1-02) - Save the FULL list of rules of one Communication cell. The list is
// REPLACED, never merged: the column is json and a single db.patch on a json column MERGES, so a removed
// rule would come back. The write is therefore the two-step null-then-value patch inside one
// transaction (CLAUDE.md). Nothing is sent and nothing goes live: this only edits the draft; rules reach
// a published version only when a person presses Publish version (story 03).
//
// WHO WRITES WHAT: this is the only path that writes a Communication cell's actor_fields. The generic
// cell update (endpoint 44) refuses it (E-COMM-009), and so do the AI cell tools.
//
// The server checks everything again (the editor's checks are only a convenience): every list, the
// message, the per-stage limit of 10 and the per-map limit of 100. A new rule arrives with NO key; the
// server mints it here, once, and it never changes. A key that is sent must be one this cell already
// holds. Every refusal is logged (comm.rule.rejected) with its code, and the typing is the caller's.
query "journey_map/{journey_map_id}/communication-cell/{journey_cell_id}/rules" verb=PUT {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id? filters=min:1
    int journey_cell_id? filters=min:1
    json rules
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

    db.get journey_cell {
      field_name = "id"
      field_value = $input.journey_cell_id
    } as $cell

    precondition ($cell != null && $cell.journey_map == $input.journey_map_id) {
      error_type = "notfound"
      error = "Communication cell not found"
    }

    db.get journey_lens {
      field_name = "id"
      field_value = $cell.lens
    } as $cell_lens

    precondition ($cell_lens != null && $cell_lens.template_key == "communication-v1") {
      error_type = "notfound"
      error = "Communication cell not found"
    }

    // ── what this cell holds right now ────────────────────────────────
    // An untouched json column can read as "" - treat it as no fields.
    var $cell_fields {
      value = ($cell.actor_fields == "") ? {} : $cell.actor_fields
    }

    var $held_rules {
      value = ($cell_fields|get:"rules":[])
    }

    var $held_keys {
      value = []
    }

    foreach ($held_rules) {
      each as $held_rule {
        array.push $held_keys {
          value = ($held_rule|get:"rule_key":"")
        }
      }
    }

    var $held_count {
      value = $held_keys|count
    }

    // ── how many rules the OTHER Communication cells of this map hold ──
    db.query journey_cell {
      where = $db.journey_cell.journey_map == $input.journey_map_id && $db.journey_cell.lens == $cell_lens.id && $db.journey_cell.id != $input.journey_cell_id
      return = {type: "list"}
    } as $other_cells

    var $other_count {
      value = 0
    }

    foreach ($other_cells) {
      each as $other_cell {
        var $other_fields {
          value = ($other_cell.actor_fields == "") ? {} : $other_cell.actor_fields
        }

        var $other_rules {
          value = ($other_fields|get:"rules":[])
        }

        var.update $other_count {
          value = $other_count + ($other_rules|count)
        }
      }
    }

    function.run "communication/validate_cell_rules" {
      input = {
        rules               : $input.rules
        existing_keys       : $held_keys
        other_map_rule_count: $other_count
      }
    } as $validated

    conditional {
      if ($validated.ok == false) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "rule.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $auth.id
            account_id    : $journey_map.account_id
            entity_type   : "journey_cell"
            entity_id     : $input.journey_cell_id
            correlation_id: $input.correlation_id
            error_code    : $validated.code
            message       : "Communication rules save refused."
            metadata      : {field: $validated.field, at: $validated.index}
          }
        } as $_rejected_logged
      }
    }

    precondition ($validated.ok == true) {
      error_type = "inputerror"
      error = $validated.message
    }

    // ── mint the key of every NEW rule (outside the transaction: no function.run inside one) ──
    var $final_rules {
      value = []
    }

    var $kept_count {
      value = 0
    }

    var $new_count {
      value = 0
    }

    foreach ($validated.rules) {
      each as $r {
        security.create_uuid as $minted_uuid

        var $minted_key {
          value = "r-" ~ ($minted_uuid|replace:"-":"")
        }

        var $is_new {
          value = ($r.rule_key == "")
        }

        var $final_key {
          value = $is_new ? $minted_key : $r.rule_key
        }

        var.update $new_count {
          value = $new_count + ($is_new|to_int)
        }

        array.push $final_rules {
          value = {
            rule_key       : $final_key
            kind           : $r.kind
            trigger        : $r.trigger
            reason_code    : $r.reason_code
            audience       : $r.audience
            expected_action: $r.expected_action
            urgency        : $r.urgency
            topic          : $r.topic
            message        : $r.message
          }
        }
      }
    }

    var $final_count {
      value = $final_rules|count
    }

    var $removed_count {
      value = $held_count - ($final_count - $new_count)
    }

    // ── replace, never merge: null first, then the new value ──
    db.transaction {
      stack {
        db.patch journey_cell {
          field_name = "id"
          field_value = $input.journey_cell_id
          data = {actor_fields: null}
        }

        db.patch journey_cell {
          field_name = "id"
          field_value = $input.journey_cell_id
          data = {
            actor_fields: {rules: $final_rules}
            updated_at  : "now"
          }
        } as $updated_cell
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "rule.saved"
        outcome       : "success"
        severity      : "info"
        user_id       : $auth.id
        account_id    : $journey_map.account_id
        entity_type   : "journey_cell"
        entity_id     : $input.journey_cell_id
        correlation_id: $input.correlation_id
        message       : "Communication rules saved."
        metadata      : {rule_count: $final_count, new_count: $new_count, removed_count: $removed_count}
      }
    } as $_saved_logged

    conditional {
      if ($removed_count > 0) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "rule.removed"
            outcome       : "success"
            severity      : "info"
            user_id       : $auth.id
            account_id    : $journey_map.account_id
            entity_type   : "journey_cell"
            entity_id     : $input.journey_cell_id
            correlation_id: $input.correlation_id
            message       : "Communication rules removed."
            metadata      : {removed_count: $removed_count}
          }
        } as $_removed_logged
      }
    }

    db.patch journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
      data = {updated_at: "now", last_interaction_at: "now"}
    } as $journey_map_touch

    db.get journey_cell {
      field_name = "id"
      field_value = $input.journey_cell_id
    } as $final_cell
  }

  response = {
    cell                  : $final_cell
    new_count             : $new_count
    removed_count         : $removed_count
    journey_map_updated_at: $journey_map_touch.updated_at
  }
}
