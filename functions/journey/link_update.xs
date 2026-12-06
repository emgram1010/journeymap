// LINK-1 story 03 — THE rule for changing a link's label or type. Endpoint 73 (the app) and the update_link AI tool both call this; neither holds a rule of its own. Callers say which fields were SENT with has_label / has_link_type (from the raw body), because an omitted optional text arrives as "" and cannot be told from an empty label (CLAUDE.md). has_label true with an empty label CLEARS it. Refusals, in order: link not found (E-LINK-001), source map not in the caller's account (E-LINK-002), an Items cell owns the link, before or after the change (E-LINK-003), nothing sent (E-LINK-004), unknown type (E-LINK-005), a label over 120 characters (E-LINK-007). Every refusal logs link.change_rejected before it is raised; a success logs link.updated with the old and new values. Only the live link row changes: a published version keeps the link as it was published until a person presses Publish version again.
function "journey/link_update" {
  input {
    int link_id
    int account_id
    int user_id
    bool has_label
    text new_label? filters=trim
    bool has_link_type
    text new_link_type? filters=trim
    text via? filters=trim
  }

  stack {
    db.query journey_link {
      where = $db.journey_link.id == $input.link_id
      return = {type: "single"}
    } as $link

    var $found_id {
      value = $link|get:"id":0
    }

    var $source_map_id {
      value = $link|get:"source_map":0
    }

    var $source_cell_id {
      value = $link|get:"source_cell":0
    }

    var $target_map_id {
      value = $link|get:"target_map":0
    }

    var $old_type {
      value = $link|get:"link_type":""
    }

    var $old_label {
      value = ($link|get:"label":null) ?? ""
    }

    db.query journey_map {
      where = $db.journey_map.id == $source_map_id
      return = {type: "single"}
    } as $source_map

    var $source_account {
      value = $source_map|get:"account_id":0
    }

    var $label_to_write {
      value = $old_label
    }

    conditional {
      if ($input.has_label == true) {
        var.update $label_to_write {
          value = $input.new_label ?? ""
        }
      }
    }

    var $label_len {
      value = $label_to_write|strlen
    }

    var $type_to_write {
      value = $old_type
    }

    conditional {
      if ($input.has_link_type == true) {
        var.update $type_to_write {
          value = $input.new_link_type ?? ""
        }
      }
    }

    var $type_valid {
      value = ($type_to_write == "exception") || ($type_to_write == "anti_journey") || ($type_to_write == "sub_journey")
    }

    function.run "journey/link_is_managed" {
      input = {source_cell_id: $source_cell_id, link_type: $old_type}
    } as $managed_now

    function.run "journey/link_is_managed" {
      input = {source_cell_id: $source_cell_id, link_type: $type_to_write}
    } as $managed_after

    var $reject_code {
      value = ""
    }

    conditional {
      if ($found_id == 0) {
        var.update $reject_code {
          value = "E-LINK-001"
        }
      }

      elseif ($input.account_id == 0 || $source_account != $input.account_id) {
        var.update $reject_code {
          value = "E-LINK-002"
        }
      }

      elseif ($managed_now.managed == true || $managed_after.managed == true) {
        var.update $reject_code {
          value = "E-LINK-003"
        }
      }

      elseif ($input.has_label != true && $input.has_link_type != true) {
        var.update $reject_code {
          value = "E-LINK-004"
        }
      }

      elseif ($type_valid != true) {
        var.update $reject_code {
          value = "E-LINK-005"
        }
      }

      elseif ($input.has_label == true && $label_len > 120) {
        var.update $reject_code {
          value = "E-LINK-007"
        }
      }
    }

    var $via {
      value = $input.via ?? ""
    }

    conditional {
      if ($reject_code != "") {
        var $rej_meta {
          value = {link_id: $input.link_id, via: $via, action: "update", source_map_id: $source_map_id, old_link_type: $old_type, new_link_type: $type_to_write}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.change_rejected", outcome: "rejected", severity: "info", error_code: $reject_code, message: "A link change was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_link", entity_id: $input.link_id, correlation_id: "", duration_ms: 0, metadata: $rej_meta}
        } as $_rej
      }
    }

    precondition ($reject_code != "E-LINK-001") {
      error_type = "notfound"
      error = "That link was not found. Call get_map to see the links a map has. (E-LINK-001)"
    }

    precondition ($reject_code != "E-LINK-002") {
      error_type = "accessdenied"
      error = "That link belongs to a map outside your account. (E-LINK-002)"
    }

    precondition ($reject_code != "E-LINK-003") {
      error_type = "inputerror"
      error = "An Items cell owns this link. Change the method in that Items cell instead. (E-LINK-003)"
    }

    precondition ($reject_code != "E-LINK-004") {
      error_type = "inputerror"
      error = "Nothing to change. Send a new label, a new link type, or both. (E-LINK-004)"
    }

    precondition ($reject_code != "E-LINK-005") {
      error_type = "inputerror"
      error = "A link type must be exception, anti_journey or sub_journey. (E-LINK-005)"
    }

    precondition ($reject_code != "E-LINK-007") {
      error_type = "inputerror"
      error = "A link label can be at most 120 characters. Shorten it and try again. (E-LINK-007)"
    }

    db.patch journey_link {
      field_name = "id"
      field_value = $input.link_id
      data = {label: $label_to_write, link_type: $type_to_write, updated_at: "now"}
    } as $updated

    var $note {
      value = ""
    }

    conditional {
      if ($old_type != $type_to_write && ($old_type == "exception" || $type_to_write == "exception")) {
        var.update $note {
          value = "Exception links are checked at Publish version: the target map must have a published version and an Items row. Run check_publish_ready to see the effect."
        }
      }
    }

    var $ok_meta {
      value = {link_id: $input.link_id, via: $via, source_map_id: $source_map_id, target_map_id: $target_map_id, old_label: $old_label, new_label: $label_to_write, old_link_type: $old_type, new_link_type: $type_to_write}
    }

    function.run "ops/log_event" {
      input = {feature: "LINK-1", step: "link.updated", outcome: "success", severity: "info", error_code: "", message: "A link was changed.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_link", entity_id: $input.link_id, correlation_id: "", duration_ms: 0, metadata: $ok_meta}
    } as $_ok
  }

  response = {link: $updated, old_label: $old_label, old_link_type: $old_type, note: $note}
}
