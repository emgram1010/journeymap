// MAPKIND-1 story 01 — THE one rule that says what kind each map is: "action" or "knowledge". The publish gate, the plan check (planner/assert_maps_publishable), the map tools and Health all call this; none reads journey_map_kind itself. Takes a list of map ids and answers every one of them in a set keyed by the id as text: {kinds: {"357": "action", "365": "knowledge"}}. NO ROW MEANS ACTION, so every requested id is seeded with "action" BEFORE the rows are read (a |get with a variable key ignores its default, CLAUDE.md), and a caller can read any requested id with |get:$key:"action" and never see null. Read-only. Does not check the account: callers scope their own map lists first.
function "map/kind_of" {
  input {
    json map_ids
  }

  stack {
    var $requested {
      value = $input.map_ids ?? []
    }

    var $kinds {
      value = {}
    }

    var $k {
      value = ""
    }

    foreach ($requested) {
      each as $mid {
        var.update $k {
          value = $mid|to_text
        }

        var.update $kinds {
          value = $kinds|set:$k:"action"
        }
      }
    }

    // A sentinel keeps the `in` list from ever being empty (CLAUDE.md).
    var $ids {
      value = [-1]
    }

    foreach ($requested) {
      each as $rid {
        array.push $ids {
          value = $rid
        }
      }
    }

    db.query journey_map_kind {
      where = $db.journey_map_kind.journey_map_id in $ids
      return = {type: "list"}
    } as $rows

    foreach ($rows) {
      each as $r {
        var.update $k {
          value = $r.journey_map_id|to_text
        }

        var.update $kinds {
          value = $kinds|set:$k:(($r.kind == "knowledge") ? "knowledge" : "action")
        }
      }
    }
  }

  response = {kinds: $kinds}
}
