// LINK-1 story 03 review — refuses CREATING a link that an Items cell owns (a sub_journey link on an Items-row cell). Endpoint 605 rebuilds those links from the cell's methods on every save, so a hand-made one would be deleted silently on the next save, and update_link / unlink_map refuse it in the meantime. Called by the link_map AI tool and the app's create endpoint (71) just before they write; the managed rule itself lives in journey/link_is_managed. A refusal logs link.create_rejected, then raises E-LINK-006. A label over 120 characters is refused the same way with E-LINK-007. Exception and anti_journey links on an Items cell are allowed (605 never touches them).
function "journey/link_create_guard" {
  input {
    int source_cell_id
    text link_type? filters=trim
    int source_map_id
    int target_map_id
    int account_id
    int user_id
    text via? filters=trim
    text label? filters=trim
  }

  stack {
    function.run "journey/link_is_managed" {
      input = {source_cell_id: $input.source_cell_id, link_type: $input.link_type}
    } as $m

    var $refuse {
      value = $m.managed == true
    }

    var $label_text {
      value = $input.label ?? ""
    }

    var $label_len {
      value = $label_text|strlen
    }

    var $label_too_long {
      value = $label_len > 120
    }

    var $via {
      value = $input.via ?? ""
    }

    conditional {
      if ($refuse == true) {
        var $rej_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, link_type: $input.link_type}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-006", message: "A link an Items cell would own was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $rej_meta}
        } as $_rej
      }
    }

    precondition ($refuse != true) {
      error_type = "inputerror"
      error = "This is an Items cell: its sub-journey links come from its methods and are rebuilt on every save. Add that map as a method in the Items cell instead, or use exception or anti_journey. (E-LINK-006)"
    }

    conditional {
      if ($refuse != true && $label_too_long == true) {
        var $long_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, label_length: $label_len}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-007", message: "A link label over 120 characters was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $long_meta}
        } as $_long
      }
    }

    precondition ($refuse == true || $label_too_long != true) {
      error_type = "inputerror"
      error = "A link label can be at most 120 characters. Shorten it and try again. (E-LINK-007)"
    }
  }

  response = {ok: true}
}
