// LM-1: MCP tool — create a directed cell→map link within a Journey Architecture.
// Delegates to the journey_link table. Loads the records and gates the caller; every create rule (self-link, architecture, cell, Items-managed, label, duplicate) lives in journey/link_create_guard.
// A true race on (source_cell, target_map) is caught by the unique index and gets the same friendly E-LINK-011.
tool link_map {
  instructions = "Create a directed link from a specific cell in one map to another map within the same Journey Architecture. Call get_map first to find the source_cell_id — match by stage_key + lens_key in the cells array. link_type: exception = something went wrong here and the target map handles recovery; anti_journey = actor did NOT follow expected path and target map handles the alternate; sub_journey = target map is a delegated sub-process invoked at this cell. Both maps must belong to the same architecture. One cell can only link to a given target map once — re-submitting the same pair returns an error. The link changes the live map at once; a published version includes it only after a person presses Publish version (you never publish). To rename a link or change its type use update_link; to remove one use unlink_map. A sub_journey link from an Items-row cell is refused: add the map as a method in that Items cell instead."

  input {
    int journey_architecture_id filters=min:1
    int source_map_id filters=min:1
    int source_cell_id filters=min:1
    int target_map_id filters=min:1
    enum link_type {
      values = ["exception", "anti_journey", "sub_journey"]
    }
  
    text label? filters=trim

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    // COP-1: who is calling, and is this map theirs? Reports only until usr/tool_gate_mode says enforce.
    function.run "journey/tool_gate" {
      input = {journey_map_id: $input.source_map_id, ticket: $input.ticket, tool: "link_map", kind: "write"}
    } as $cop1_gate

    function.run "journey/tool_gate" {
      input = {journey_map_id: $input.target_map_id, ticket: $input.ticket, tool: "link_map", kind: "write"}
    } as $cop1_gate_2

    // 1 — Verify architecture
    db.get journey_architecture {
      field_name = "id"
      field_value = $input.journey_architecture_id
    } as $architecture
  
    precondition ($architecture != null) {
      error_type = "notfound"
      error = "Journey Architecture not found"
    }
  
    // 2 — Verify source map belongs to architecture
    db.get journey_map {
      field_name = "id"
      field_value = $input.source_map_id
    } as $source_map
  
    precondition ($source_map != null) {
      error_type = "notfound"
      error = "Source map not found"
    }
  
    // 3 — Verify target map belongs to architecture
    db.get journey_map {
      field_name = "id"
      field_value = $input.target_map_id
    } as $target_map
  
    precondition ($target_map != null) {
      error_type = "notfound"
      error = "Target map not found"
    }
  
    // 4 — Verify source cell belongs to source map
    db.get journey_cell {
      field_name = "id"
      field_value = $input.source_cell_id
    } as $source_cell
  
    precondition ($source_cell != null) {
      error_type = "notfound"
      error = "Source cell not found"
    }
  
    // LINK-1 review — every create rule lives in the guard.
    var $guard_user {
      value = $cop1_gate.user_id ?? 0
    }

    var $guard_account {
      value = ($source_map|get:"account_id":null) ?? 0
    }

    function.run "journey/link_create_guard" {
      input = {journey_architecture_id: $input.journey_architecture_id, source_cell_id: $input.source_cell_id, link_type: $input.link_type, source_map_id: $input.source_map_id, target_map_id: $input.target_map_id, account_id: $guard_account, user_id: $guard_user, via: "ai", label: $input.label}
    } as $create_guard

    var $link {
      value = null
    }

    var $add_failed {
      value = false
    }

    // 5 — Create the link (owner_user inherited from architecture). The unique index on (source_cell, target_map) catches two creates at once.
    try_catch {
      try {
        group {
          stack {
            db.add journey_link {
              enforce_hidden_fields = false
              data = {
                created_at          : "now"
                updated_at          : "now"
                journey_architecture: $input.journey_architecture_id
                source_map          : $input.source_map_id
                source_cell         : $input.source_cell_id
                target_map          : $input.target_map_id
                link_type           : $input.link_type
                label               : $input.label
                owner_user          : $architecture.owner_user
              }
            } as $new_link

            var.update $link {
              value = $new_link
            }
          }
        }
      }

      catch {
        var.update $add_failed {
          value = true
        }
      }
    }

    conditional {
      if ($add_failed == true) {
        var $race_meta {
          value = {via: "ai", action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, reason: "unique_index"}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-011", message: "A second link from the same cell to the same map was refused.", user_id: $guard_user, account_id: $guard_account, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $race_meta}
        } as $_race
      }
    }

    precondition ($add_failed != true) {
      error_type = "inputerror"
      error = "A link from this cell to that map already exists. Edit the existing link instead. (E-LINK-011)"
    }
  }

  response = {
    id                  : $link.id
    journey_architecture: $link.journey_architecture
    source_map          : $link.source_map
    source_cell         : $link.source_cell
    target_map          : $link.target_map
    link_type           : $link.link_type
    label               : $link.label
    created_at          : $link.created_at
  }

  guid = "SsBt8Wm7t0O6-9WMPaGZTw5yVC0"
}