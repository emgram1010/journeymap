// MAPKIND-1 story 05 — what kind a map is ("action" or "knowledge"), and whether that is now fixed (the map has a published version). Read-only, account-scoped: another account's map is "not found". The kind comes from map/kind_of (the one rule; no row = action). The path matches PATCH journey_map/{id}/kind (endpoint 709) on purpose: a different verb, so no collision, and three segments, so endpoint 23 (GET journey_map/{id}) never swallows it. NOT PUSHED until the founder says yes.
query "journey_map/{journey_map_id}/kind" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id filters=min:1
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    db.query journey_map {
      where = $db.journey_map.id == $input.journey_map_id && $db.journey_map.account_id == $actor.account_id
      return = {type: "count"}
    } as $owned_count

    precondition ($owned_count > 0) {
      error_type = "notfound"
      error = "Journey map not found"
    }

    function.run "map/kind_of" {
      input = {map_ids: [$input.journey_map_id]}
    } as $kind_answer

    var $map_key {
      value = $input.journey_map_id|to_text
    }

    var $kind_value {
      value = (($kind_answer.kinds|get:$map_key:null) ?? "action")
    }

    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id == $input.journey_map_id
      return = {type: "count"}
    } as $version_count

    var $is_locked {
      value = ($version_count > 0)
    }
  }

  response = {
    journey_map_id: $input.journey_map_id
    kind          : $kind_value
    locked        : $is_locked
  }
}
