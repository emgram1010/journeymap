// IL-00-07: MCP tool — get full map state.
// Thin wrapper over the existing get_map_state tool logic.
// Returns stages, lenses, cells, fill status.
tool get_map {
  instructions = "Read the full current state of a journey map: stages, lenses, cells with content and status. Pass journey_map_id. Returns the complete map bundle plus a fill summary. Every cell has a links array: the other maps that branch off that cell (exception, anti_journey or sub_journey), each with link_id, link_type, label, target_map_id, target_map_title, target_map_status (the map's own status, or missing when it is gone or deleted / not_visible when it is in another account; maps of teammates in your account are shown) and managed (true when an Items cell owns the link). summary.links counts links by type. linked_from (top level) lists the maps that link TO this map from one of their cells, oldest first, at most 50: link_id, link_type, label, source_map_id, source_map_title, source_stage_key, source_stage_label, source_lens_key, source_lens_label, source_cell_id, source_missing, source_not_visible; linked_from_total is the real count and linked_from_truncated says whether the list was cut. It is empty when nothing links to the map. These are cell links only: a map's parent_map_id and a row's agent map are not links."

  input {
    int journey_map_id filters=min:1

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    // COP-1: who is calling, and is this map theirs? Reports only until usr/tool_gate_mode says enforce.
    function.run "journey/tool_gate" {
      input = {journey_map_id: $input.journey_map_id, ticket: $input.ticket, tool: "get_map", kind: "read"}
    } as $cop1_gate

    db.get journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
    } as $journey_map
  
    precondition ($journey_map != null) {
      error_type = "notfound"
      error = "Journey map not found"
    }
  
    db.query journey_stage {
      where = $db.journey_stage.journey_map == $input.journey_map_id
      sort = {display_order: "asc"}
      return = {type: "list"}
    } as $stages
  
    db.query journey_lens {
      where = $db.journey_lens.journey_map == $input.journey_map_id
      sort = {display_order: "asc"}
      return = {type: "list"}
    } as $lenses
  
    db.query journey_cell {
      where = $db.journey_cell.journey_map == $input.journey_map_id
      sort = {id: "asc"}
      return = {type: "list"}
    } as $raw_cells
  
    // Build stage and lens lookup maps
    var $stage_index {
      value = {}
    }
  
    foreach ($stages) {
      each as $s {
        var.update $stage_index {
          value = $stage_index|set:($s.id|to_text):$s
        }
      }
    }
  
    var $lens_index {
      value = {}
    }
  
    foreach ($lenses) {
      each as $l {
        var.update $lens_index {
          value = $lens_index|set:($l.id|to_text):$l
        }
      }
    }
  
    // LINK-1 (US-LINK-1-01): the links of every cell, from the ONE shared reader.
    function.run "journey/map_links" {
      input = {journey_map_id: $input.journey_map_id, include_incoming: true}
    } as $map_links

    // Enrich cells
    var $cells {
      value = []
    }
  
    var $filled {
      value = 0
    }
  
    foreach ($raw_cells) {
      each as $c {
        var $s_rec {
          value = $stage_index|get:($c.stage|to_text)
        }
      
        var $l_rec {
          value = $lens_index|get:($c.lens|to_text)
        }

        var $cell_link_key {
          value = "c:" ~ ($c.id|to_text)
        }

        var $cell_links {
          value = ($map_links.by_cell|get:$cell_link_key:null) ?? []
        }
      
        array.push $cells {
          value = {
            id          : $c.id
            stage_key   : $s_rec.key
            lens_key    : $l_rec.key
            actor_type  : $l_rec.actor_type
            actor_fields: $c.actor_fields
            content     : $c.content
            status      : $c.status
            is_locked   : $c.is_locked
            links       : $cell_links
          }
        }
      
        conditional {
          if ($c.content != null && $c.content != "") {
            var.update $filled {
              value = $filled + 1
            }
          }
        }
      }
    }
  
    var $total {
      value = $raw_cells|count
    }
  }

  response = {
    journey_map: ```
      {
        id        : $journey_map.id
        title     : $journey_map.title
        status    : $journey_map.status
        intent    : $journey_map.intent
        ai_summary: $journey_map.ai_summary
      }
      ```
    stages     : $stages
    lenses     : $lenses
    cells      : $cells
    linked_from: $map_links.linked_from
    linked_from_total: $map_links.linked_from_total
    linked_from_truncated: $map_links.linked_from_truncated
    summary    : ```
      {
        total_cells : $total
        filled_cells: $filled
        empty_cells : $total - $filled
        links       : $map_links.counts
      }
      ```
  }

  guid = "IL00GetMapTool000000000001"
}