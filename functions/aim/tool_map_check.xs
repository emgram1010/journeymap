// TOOLMAP-1 story 01 — THE one rule for "may this AI tool write now?": the tool must be bound to a "how to use this tool" map (ai_tool_map) and that map must be approved, which means it has a published version (Publish version, a person's click) and is neither archived nor deleted. Later draft edits do not matter; the published version is what counts. Called by the AI gate (journey/tool_gate, writes only), by Health and by the build test, so they can never disagree. It only reads.
// Answers {ok, reason, journey_map_id, version_id, tool}. reason is one of, checked in this order: "exempt" (on the founder's exempt list; ok), "no_map" (no row for the tool), "deleted" (the map row is gone, or soft-deleted), "archived", "not_published" (no version yet), "ok". version_id is the newest published version (0 when there is none).
// Soft delete is read through journey/deleted_map_ids, the one place that reads that marker. Every fact is read up front and the reason is picked by one if/elseif chain on plain variables (no conditional inside a loop reads a variable set in that loop - CLAUDE.md).
function "aim/tool_map_check" {
  input {
    text tool filters=trim
  }

  stack {
    db.query ai_tool_map {
      where = $db.ai_tool_map.tool_name == $input.tool
      return = {type: "single"}
    } as $binding

    var $map_id {
      value = $binding|get:"journey_map_id":0
    }

    db.query journey_map {
      where = $db.journey_map.id == $map_id
      return = {type: "single"}
    } as $map

    var $map_found {
      value = $map|get:"id":0
    }

    var $map_status {
      value = (($map|get:"status":"") ?? "")
    }

    function.run "journey/deleted_map_ids" {
      input = {}
    } as $deleted

    var $map_key {
      value = $map_id|to_text
    }

    var $deleted_mark {
      value = ($deleted.set|get:$map_key:null)
    }

    // A soft-deleted map has a mark of 1; any other map gives null (a variable key ignores the default).
    var $is_deleted {
      value = (($deleted_mark ?? 0) == 1)
    }

    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id == $map_id
      return = {type: "list"}
      output = ["id"]
    } as $versions

    var $version_ids {
      value = [0]
    }

    foreach ($versions) {
      each as $v {
        array.push $version_ids {
          value = $v.id
        }
      }
    }

    var $version_id {
      value = $version_ids|max
    }

    // Founder, 2026-11-26: tools that need no tool map. record_my_task_event is an AI recording its
    // OWN work on a live job, already governed by that job's published map version. Keys are
    // prefixed so a key can never be empty (an empty |get key returns the whole object - CLAUDE.md).
    var $exempt {
      value = {"t::record_my_task_event": 1}
    }

    var $exempt_key {
      value = "t::" ~ $input.tool
    }

    var $exempt_mark {
      value = ($exempt|get:$exempt_key:null)
    }

    var $is_exempt {
      value = (($exempt_mark ?? 0) == 1)
    }

    var $reason {
      value = "ok"
    }

    conditional {
      if ($is_exempt == true) {
        var.update $reason {
          value = "exempt"
        }
      }

      elseif ($map_id == 0) {
        var.update $reason {
          value = "no_map"
        }
      }

      elseif ($map_found == 0 || $is_deleted == true) {
        var.update $reason {
          value = "deleted"
        }
      }

      elseif ($map_status == "archived") {
        var.update $reason {
          value = "archived"
        }
      }

      elseif ($version_id == 0) {
        var.update $reason {
          value = "not_published"
        }
      }
    }

    var $ok {
      value = ($reason == "ok" || $reason == "exempt")
    }
  }

  response = {ok: $ok, reason: $reason, journey_map_id: $map_id, version_id: $version_id, tool: $input.tool}
}
