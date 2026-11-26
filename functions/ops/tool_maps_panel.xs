// TOOLMAP-1 story 02 (Health part) — the "Tool maps" panel: every write tool that is bound to a how-to-use map, whether that map is approved right now (aim/tool_map_check, the one rule), and the TOOLMAP-1 events of the last 7 days (would_refuse, refused, check_failed) with the tool each one names. Tools that are not bound at all show up only through their events; the screen merges the two lists (healthToolMaps model), so no conditional runs inside a loop here. Read-only. Platform admins only, through ops/tool_maps.
function "ops/tool_maps_panel" {
  input {
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $since {
      value = $now_ms - (7 * 86400000)
    }

    function.run "usr/tool_gate_mode" {
      input = {}
    } as $modes

    db.query ai_tool_map {
      sort = {ai_tool_map.tool_name: "asc"}
      return = {type: "list"}
    } as $bindings

    var $bound {
      value = []
    }

    foreach ($bindings) {
      each as $b {
        function.run "aim/tool_map_check" {
          input = {tool: $b.tool_name}
        } as $c

        array.push $bound {
          value = {tool: $b.tool_name, journey_map_id: $c.journey_map_id, ok: $c.ok, reason: $c.reason, version_id: $c.version_id}
        }
      }
    }

    db.query event_log {
      where = $db.event_log.feature == "TOOLMAP-1" && $db.event_log.created_at >= $since
      sort = {event_log.created_at: "desc"}
      return = {type: "list"}
      output = ["step", "metadata", "created_at"]
    } as $event_rows

    var $events {
      value = []
    }

    var $e_tool {
      value = ""
    }

    var $e_reason {
      value = ""
    }

    foreach ($event_rows) {
      each as $e {
        var.update $e_tool {
          value = (($e.metadata|get:"tool":"") ?? "")
        }

        var.update $e_reason {
          value = (($e.metadata|get:"reason":"") ?? "")
        }

        array.push $events {
          value = {step: $e.step, tool: $e_tool, reason: $e_reason, at: $e.created_at}
        }
      }
    }

    var $outside_mode {
      value = (($modes|get:"outside_toolmap":"off") ?? "off")
    }

    var $inapp_mode {
      value = (($modes|get:"inapp_toolmap":"off") ?? "off")
    }
  }

  response = {modes: {outside: $outside_mode, inapp: $inapp_mode}, bound: $bound, events: $events, since_days: 7}
}
