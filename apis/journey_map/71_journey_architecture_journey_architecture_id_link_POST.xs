// Create a directed link from a specific cell in one map to another map.
// Both maps must belong to the same architecture (rule lives in journey/link_create_guard, with every other create rule). The caller must own the architecture or be in the source
// map's own account: the same rule as changing or removing a link (73, 74) and the link_map AI tool (story 08 fix).
// Uniqueness enforced by the guard and, for a true race, by the unique index on (source_cell, target_map): a lost race gets the same friendly E-LINK-011.
// owner_user is inherited from the architecture — never accepted from client input.
query "journey_architecture/{journey_architecture_id}/link" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_architecture_id? filters=min:1
  
    // The map where the breakpoint originates.
    int source_map_id? filters=min:1
  
    // The specific cell anchor — required for cell-level precision.
    int source_cell_id? filters=min:1
  
    // The map being linked to.
    int target_map_id? filters=min:1
  
    // Type of relationship.
    enum link_type? {
      values = ["exception", "anti_journey", "sub_journey"]
    }
  
    // Optional label for the graph edge.
    text label? filters=trim
  }

  stack {
    // Validate required fields
    precondition ($input.source_map_id != null) {
      error_type = "inputerror"
      error = "source_map_id is required"
    }
  
    precondition ($input.source_cell_id != null) {
      error_type = "inputerror"
      error = "source_cell_id is required — links must start from a specific cell"
    }
  
    precondition ($input.target_map_id != null) {
      error_type = "inputerror"
      error = "target_map_id is required"
    }
  
    precondition ($input.link_type != null) {
      error_type = "inputerror"
      error = "link_type is required"
    }
  
    // Fetch architecture; verify ownership
    db.get journey_architecture {
      field_name = "id"
      field_value = $input.journey_architecture_id
    } as $architecture
  
    precondition ($architecture != null) {
      error_type = "notfound"
      error = "Journey Architecture not found"
    }
  
    // Verify source map belongs to this architecture
    db.get journey_map {
      field_name = "id"
      field_value = $input.source_map_id
    } as $source_map

    // THE LINK ACCESS RULE (story 08 fix): the architecture's owner, or anyone in the source map's own account.
    // Account 0 is no account. A missing source map is denied here, before anything about it is said.
    db.get user {
      field_name = "id"
      field_value = $auth.id
    } as $actor

    var $actor_account {
      value = $actor.account_id ?? 0
    }

    var $source_account {
      value = ($source_map|get:"account_id":0) ?? 0
    }

    var $same_account {
      value = ($actor_account != 0 && $source_account == $actor_account)
    }

    precondition ($architecture.owner_user == $auth.id || $same_account == true) {
      error_type = "accessdenied"
      error = "Access denied"
    }
  
    // LINK-1 review — every create rule (self-link, architecture, cell, Items-managed, label, duplicate) lives in the guard.
    var $guard_account {
      value = ($source_map|get:"account_id":null) ?? 0
    }

    function.run "journey/link_create_guard" {
      input = {journey_architecture_id: $input.journey_architecture_id, source_cell_id: $input.source_cell_id, link_type: $input.link_type, source_map_id: $input.source_map_id, target_map_id: $input.target_map_id, account_id: $guard_account, user_id: $auth.id, via: "app", label: $input.label}
    } as $create_guard

    var $link {
      value = null
    }

    var $add_failed {
      value = false
    }

    // Create the link — owner_user inherited from architecture. The unique index on (source_cell, target_map) catches two creates at once.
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
          value = {via: "app", action: "create", source_map_id: $input.source_map_id, source_cell_id: $input.source_cell_id, target_map_id: $input.target_map_id, reason: "unique_index"}
        }

        function.run "ops/log_event" {
          input = {feature: "LINK-1", step: "link.create_rejected", outcome: "rejected", severity: "info", error_code: "E-LINK-011", message: "A second link from the same cell to the same map was refused.", user_id: $auth.id, account_id: $guard_account, entity_type: "journey_cell", entity_id: $input.source_cell_id, correlation_id: "", duration_ms: 0, metadata: $race_meta}
        } as $_race
      }
    }

    precondition ($add_failed != true) {
      error_type = "inputerror"
      error = "A link from this cell to that map already exists. Edit the existing link instead. (E-LINK-011)"
    }
  }

  response = $link
}
