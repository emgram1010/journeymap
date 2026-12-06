// LINK-1 review — THE rules for CREATING a link; the app's create endpoint (71) and the link_map AI tool hold none of their own, they load, authorise, call this, then write. Refusals in order, each logs link.create_rejected then raises its own code: self-link (E-LINK-008), a map not in this architecture (E-LINK-009), a cell not on the source map (E-LINK-010), a sub_journey link an Items cell would own (E-LINK-006; endpoint 605 rebuilds those on every save), a label over 120 characters (E-LINK-007), a link from this cell to that map that already exists (E-LINK-011). Exception and anti_journey links on an Items cell are allowed (605 never touches them). Managed rule itself lives in journey/link_is_managed. A race that gets past the duplicate check is caught by the unique index in the callers.
function "journey/link_create_guard" {
  input {
    int journey_architecture_id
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
    db.get journey_map {
      field_name = "id"
      field_value = $input.source_map_id
    } as $g_source

    db.get journey_map {
      field_name = "id"
      field_value = $input.target_map_id
    } as $g_target

    db.get journey_cell {
      field_name = "id"
      field_value = $input.source_cell_id
    } as $g_cell

    function.run "journey/link_is_managed" {
      input = {source_cell_id: $input.source_cell_id, link_type: $input.link_type}
    } as $m

    db.query journey_link {
      where = $db.journey_link.source_cell == $input.source_cell_id && $db.journey_link.target_map == $input.target_map_id
      return = {type: "exists"}
    } as $dup_exists

    var $via {
      value = $input.via ?? ""
    }

    var $zero {
      value = 0
    }

    var $src_arch {
      value = (($g_source|get:"journey_architecture":null) ?? 0)
    }

    var $tgt_arch {
      value = (($g_target|get:"journey_architecture":null) ?? 0)
    }

    var $cell_map {
      value = (($g_cell|get:"journey_map":null) ?? 0)
    }

    var $is_self {
      value = ($input.source_map_id == $input.target_map_id)
    }

    var $arch_ok {
      value = ($input.journey_architecture_id != $zero && $src_arch == $input.journey_architecture_id && $tgt_arch == $input.journey_architecture_id)
    }

    var $cell_ok {
      value = ($cell_map != $zero && $cell_map == $input.source_map_id)
    }

    var $is_managed {
      value = ($m.managed == true)
    }

    var $label_text {
      value = $input.label ?? ""
    }

    var $label_len {
      value = $label_text|strlen
    }

    var $label_too_long {
      value = ($label_len > 120)
    }

    var $is_dup {
      value = ($dup_exists == true)
    }

    // Each step only fires when every earlier rule passed, so one refusal logs once.
    var $pass_self {
      value = ($is_self != true)
    }

    var $pass_arch {
      value = ($pass_self == true && $arch_ok == true)
    }

    var $pass_cell {
      value = ($pass_arch == true && $cell_ok == true)
    }

    var $pass_managed {
      value = ($pass_cell == true && $is_managed != true)
    }

    var $pass_label {
      value = ($pass_managed == true && $label_too_long != true)
    }

    // 1 — a map cannot link to itself
    conditional {
      if ($pass_self != true) {
        var $self_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-008", message: "A link from a map to itself was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $self_meta}
        } as $_self
      }
    }

    precondition ($pass_self == true) {
      error_type = "inputerror"
      error = "A map cannot be linked to itself. Choose a different target map. (E-LINK-008)"
    }

    // 2 — both maps must be in this architecture
    conditional {
      if ($pass_self == true && $pass_arch != true) {
        var $arch_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, journey_architecture_id: $input.journey_architecture_id, source_architecture_id: $src_arch, target_architecture_id: $tgt_arch}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-009", message: "A link to or from a map outside this architecture was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $arch_meta}
        } as $_arch
      }
    }

    precondition ($pass_self != true || $pass_arch == true) {
      error_type = "inputerror"
      error = "Both maps must be in this journey architecture. Pick maps from the same architecture. (E-LINK-009)"
    }

    // 3 — the cell must be on the source map
    conditional {
      if ($pass_arch == true && $pass_cell != true) {
        var $cell_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, cell_map_id: $cell_map}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-010", message: "A link from a cell that is not on the source map was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $cell_meta}
        } as $_cell
      }
    }

    precondition ($pass_arch != true || $pass_cell == true) {
      error_type = "inputerror"
      error = "That cell is not on the source map. Pick a cell from the source map. (E-LINK-010)"
    }

    // 4 — an Items cell owns its sub_journey links
    conditional {
      if ($pass_cell == true && $pass_managed != true) {
        var $rej_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, link_type: $input.link_type}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-006", message: "A link an Items cell would own was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $rej_meta}
        } as $_rej
      }
    }

    precondition ($pass_cell != true || $pass_managed == true) {
      error_type = "inputerror"
      error = "This is an Items cell: its sub-journey links come from its methods and are rebuilt on every save. Add that map as a method in the Items cell instead, or use exception or anti_journey. (E-LINK-006)"
    }

    // 5 — label length
    conditional {
      if ($pass_managed == true && $pass_label != true) {
        var $long_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, label_length: $label_len}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-007", message: "A link label over 120 characters was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $long_meta}
        } as $_long
      }
    }

    precondition ($pass_managed != true || $pass_label == true) {
      error_type = "inputerror"
      error = "A link label can be at most 120 characters. Shorten it and try again. (E-LINK-007)"
    }

    // 6 — one link per (cell, target map)
    conditional {
      if ($pass_label == true && $is_dup == true) {
        var $dup_meta {
          value = {via: $via, action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-011", message: "A second link from the same cell to the same map was refused.", user_id: $input.user_id, account_id: $input.account_id, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $dup_meta}
        } as $_dup
      }
    }

    precondition ($pass_label != true || $is_dup != true) {
      error_type = "inputerror"
      error = "A link from this cell to that map already exists. Edit the existing link instead. (E-LINK-011)"
    }
  }

  response = {ok: true}
}
