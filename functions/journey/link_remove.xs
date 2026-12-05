// LINK-1 story 03 — THE rule for removing a link. Endpoint 74 (the app) and the unlink_map AI tool both call this. Deletes ONE journey_link row by id; neither map, no cell and no published version is touched (a published version keeps the link until a person presses Publish version again). Refusals: link not found (E-LINK-001, also the answer to a second call), source map not in the caller's account (E-LINK-002), an Items cell owns the link (E-LINK-003). A refusal logs link.change_rejected before it is raised; a success logs link.removed with every old value, so a person can recreate the link.
function "journey/link_remove" {
  input {
    int link_id
    int account_id
    int user_id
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

    var $architecture_id {
      value = $link|get:"journey_architecture":0
    }

    db.query journey_map {
      where = $db.journey_map.id == $source_map_id
      return = {type: "single"}
    } as $source_map

    var $source_account {
      value = $source_map|get:"account_id":0
    }

    var $source_title {
      value = ($source_map|get:"title":null) ?? ""
    }

    db.query journey_map {
      where = $db.journey_map.id == $target_map_id
      return = {type: "single"}
    } as $target_map

    var $target_title {
      value = ($target_map|get:"title":null) ?? ""
    }

    function.run "journey/link_is_managed" {
      input = {source_cell_id: $source_cell_id, link_type: $old_type}
    } as $managed_now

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

      elseif ($managed_now.managed == true) {
        var.update $reject_code {
          value = "E-LINK-003"
        }
      }
    }

    var $via {
      value = $input.via ?? ""
    }

    conditional {
      if ($reject_code != "") {
        var $rej_meta {
          value = {link_id: $input.link_id, via: $via, action: "remove", source_map_id: $source_map_id, old_link_type: $old_type}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.change_rejected", outcome: "rejected", severity: "info", error_code: $reject_code, message: "A link removal was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_link", entity_id: $input.link_id, correlation_id: "", duration_ms: 0, metadata: $rej_meta}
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

    db.del journey_link {
      field_name = "id"
      field_value = $input.link_id
    }

    var $ok_meta {
      value = {link_id: $input.link_id, via: $via, journey_architecture_id: $architecture_id, source_map_id: $source_map_id, source_cell_id: $source_cell_id, target_map_id: $target_map_id, old_label: $old_label, old_link_type: $old_type}
    }

    function.run "ops/log_event" {
      input = {feature: "LINK-1", step: "link.removed", outcome: "success", severity: "info", error_code: "", message: "A link was removed.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_link", entity_id: $input.link_id, correlation_id: "", duration_ms: 0, metadata: $ok_meta}
    } as $_ok
  }

  response = {removed: true, link_id: $input.link_id, link_type: $old_type, label: $old_label, source_map_id: $source_map_id, source_map_title: $source_title, target_map_id: $target_map_id, target_map_title: $target_title}
}
