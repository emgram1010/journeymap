// LINK-1 story 04 — the whole tree of cell links under a map. The walk lives in journey/link_walk; this tool only gates the caller and applies the default depth. Read-only.
tool get_link_tree {
  instructions = "Show everything linked under a map: the maps its cells link to, those maps' links, and so on (exceptions inside sub-journeys inside the happy path). Read only; works on drafts and published maps. It follows cell links only (the same links get_map lists on each cell): a child map's parent or a row's agent manual map are not links and are not shown. Inputs: journey_map_id, and max_depth (how many levels down; default 3, 1 to 5; a value outside that is moved to the nearest allowed one and the answer says which was used in max_depth_used). The answer is flat. maps: map_id, title, status, depth (0 = the map you asked for). links: link_id, link_type, label, source_map_id, source_stage_key and source_stage_label (the stage the link starts from), source_cell_id, target_map_id, target_listed (false when the target is not in maps: the map is gone, sits in another architecture, or the 100-map limit cut it), cycle (true when the target is the link's own map, or a map above it on the path the walk took to reach it: a loop back up; that map is not walked again) and shared_target (true when the target is listed, is not a cycle, and this link is not the one that first listed it: two maps or two cells linking the same target; listed once, not walked again). Only maps in your own account are listed; a map from another account, or a deleted one, shows as target_listed false. Check cut_by_depth (true when links below max_depth were not followed; links_not_followed counts the links from the last level that lead to a map not in the list, each once; links back to maps already listed are not counted; ask again with a bigger max_depth to see them) and cut_by_size (true when more than 100 maps were reached). To change or remove a link use update_link or unlink_map with its link_id."

  input {
    int journey_map_id filters=min:1 {
      description = "The map to start from (depth 0)."
    }

    int max_depth? {
      description = "How many levels of links to follow. Default 3. Allowed 1 to 5; anything else is moved to the nearest allowed value."
    }

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    function.run "journey/tool_gate" {
      input = {journey_map_id: $input.journey_map_id, journey_architecture_id: 0, ticket: $input.ticket, tool: "get_link_tree", kind: "read"}
    } as $cop1_gate

    // An omitted optional int arrives as 0, which is also a value a caller could send: ask the raw body (CLAUDE.md).
    util.get_raw_input {
      encoding = "json"
      exclude_middleware = false
    } as $raw_input

    var $has_depth {
      value = ($raw_input|has:"max_depth")
    }

    var $depth_req {
      value = $has_depth ? $input.max_depth : 3
    }

    function.run "journey/link_walk" {
      input = {root_map_id: $input.journey_map_id, max_depth: $depth_req, max_maps: 0}
    } as $r
  }

  response = $r
}
