// LINK-1 story 05 — the cell links of one map, for the app. A thin door over journey/map_links, the SAME reader the AI's get_map uses, so the app and the AI can never disagree about which links a cell has. Returns by_cell (every cell of the map has a key), counts, and linked_from (every map that links TO this one, with stage and row). Readable by the map's owner or an admin of its account (the people who may delete it). Read-only.
query "journey_map/{journey_map_id}/links" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_map_id? filters=min:1
  }

  stack {
    db.get journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
    } as $model

    precondition ($model != null) {
      error_type = "notfound"
      error = "Not Found"
    }

    // Owner, or an admin of the map's own account: the same people who may delete it (endpoint 22), so an admin's
    // delete confirm can name the maps that link here (Opus review of story 06).
    db.get user {
      field_name = "id"
      field_value = $auth.id
    } as $actor

    var $actor_account {
      value = $actor.account_id ?? 0
    }

    var $is_admin_here {
      value = ($actor.role == "admin" && $actor_account != 0 && $model.account_id == $actor_account)
    }

    precondition ($model.owner_user == $auth.id || $is_admin_here == true) {
      error_type = "accessdenied"
      error = "Access denied"
    }

    function.run "journey/map_links" {
      input = {journey_map_id: $input.journey_map_id, include_incoming: true}
    } as $links
  }

  response = $links
}
