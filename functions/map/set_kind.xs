// MAPKIND-1 story 01 — THE one writer of a map's kind ("action" or "knowledge"). The endpoint (PATCH journey_map/{id}/kind) and the map tools call it; nothing else writes journey_map_kind. The caller resolves the actor ({user_id, account_id}) and says whether it is an AI (is_ai); a function has no $auth. Refusals, each logged as "rejected" before it is raised, nothing written: a kind other than action/knowledge is E-VAL-001; a map that is not this account's, does not exist, or is soft-deleted is "not found"; a map that already has a published version is E-MAPKIND-002 for an AI caller and E-MAPKIND-001 for a person (the kind is fixed after the first Publish version; clone to change it). Setting the kind a map already has is a no-op success, never a refusal, so it is safe to call twice. One row per map: an existing row is edited in place, otherwise one is added (the unique index is the race guard).
function "map/set_kind" {
  input {
    json actor
    int journey_map_id filters=min:1
    text kind? filters=trim
    bool is_ai?
    text correlation_id? filters=trim
  }

  stack {
    var $zero {
      value = 0
    }

    var $map_key {
      value = $input.journey_map_id|to_text
    }

    db.query journey_map {
      where = $db.journey_map.id == $input.journey_map_id && $db.journey_map.account_id == $input.actor.account_id
      return = {type: "count"}
    } as $owned_count

    function.run "journey/deleted_map_ids" {
      input = {}
    } as $deleted

    var $is_deleted {
      value = (($deleted.set|get:$map_key:null) != null)
    }

    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id == $input.journey_map_id
      return = {type: "count"}
    } as $version_count

    function.run "map/kind_of" {
      input = {map_ids: [$input.journey_map_id]}
    } as $current

    var $previous_kind {
      value = (($current.kinds|get:$map_key:null) ?? "action")
    }

    var $same_kind {
      value = ($previous_kind == $input.kind)
    }

    var $reject_code {
      value = ""
    }

    var $reject_msg {
      value = ""
    }

    var $reject_type {
      value = "inputerror"
    }

    conditional {
      if ($input.kind != "action" && $input.kind != "knowledge") {
        var.update $reject_code {
          value = "E-VAL-001"
        }

        var.update $reject_msg {
          value = "Choose Action or Knowledge. (E-VAL-001)"
        }
      }
    }

    conditional {
      if ($reject_code == "" && ($owned_count == 0 || $is_deleted == true)) {
        var.update $reject_code {
          value = "not_found"
        }

        var.update $reject_msg {
          value = "This map wasn't found."
        }

        var.update $reject_type {
          value = "notfound"
        }
      }
    }

    conditional {
      if ($reject_code == "" && $same_kind == false && $version_count > 0 && $input.is_ai == true) {
        var.update $reject_code {
          value = "E-MAPKIND-002"
        }

        var.update $reject_msg {
          value = "Only a person can change the kind of a published map. (E-MAPKIND-002)"
        }
      }
    }

    conditional {
      if ($reject_code == "" && $same_kind == false && $version_count > 0) {
        var.update $reject_code {
          value = "E-MAPKIND-001"
        }

        var.update $reject_msg {
          value = "This map has been published, so its kind is fixed. Clone it to make a map of the other kind. (E-MAPKIND-001)"
        }
      }
    }

    conditional {
      if ($reject_code != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "MAPKIND-1"
            step          : "set_kind"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.actor.user_id
            account_id    : $input.actor.account_id
            entity_type   : "journey_map"
            entity_id     : $input.journey_map_id
            correlation_id: $input.correlation_id
            error_code    : $reject_code
            message       : "Set map kind refused."
            metadata      : {kind: $input.kind, previous_kind: $previous_kind, is_ai: $input.is_ai}
            duration_ms   : $zero
          }
        }
      }
    }

    precondition ($reject_code == "" || $reject_type != "notfound") {
      error_type = "notfound"
      error = $reject_msg
    }

    precondition ($reject_code == "") {
      error_type = "inputerror"
      error = $reject_msg
    }

    db.query journey_map_kind {
      where = $db.journey_map_kind.journey_map_id == $input.journey_map_id
      return = {type: "list"}
    } as $existing_rows

    var $existing_id {
      value = 0
    }

    foreach ($existing_rows) {
      each as $row {
        var.update $existing_id {
          value = $row.id
        }
      }
    }

    var $set_by {
      value = (($input.is_ai == true) ? 0 : $input.actor.user_id)
    }

    conditional {
      if ($same_kind == false && $existing_id != 0) {
        db.edit journey_map_kind {
          field_name = "id"
          field_value = $existing_id
          data = {kind: $input.kind, set_by_user_id: $set_by, updated_at: "now"}
        } as $edited
      }
    }

    conditional {
      if ($same_kind == false && $existing_id == 0) {
        db.add journey_map_kind {
          data = {journey_map_id: $input.journey_map_id, kind: $input.kind, set_by_user_id: $set_by, updated_at: "now"}
        } as $added
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "MAPKIND-1"
        step          : "set_kind"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.actor.user_id
        account_id    : $input.actor.account_id
        entity_type   : "journey_map"
        entity_id     : $input.journey_map_id
        correlation_id: $input.correlation_id
        error_code    : ""
        message       : "Map kind set."
        metadata      : {kind: $input.kind, previous_kind: $previous_kind, changed: ($same_kind == false), is_ai: $input.is_ai}
        duration_ms   : $zero
      }
    }
  }

  response = {journey_map_id: $input.journey_map_id, kind: $input.kind, previous_kind: $previous_kind, changed: ($same_kind == false)}
}
