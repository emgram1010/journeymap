// LINK-1 story 03 — rename a link or change its type. The rules live in journey/link_update (the app's endpoint 73 uses the same function). Only the fields you send change: leave label out to keep it, send label "" to clear it (label null is read as not sent). Changes the live map only; a published version keeps the link as published until a person presses Publish version.
tool update_link {
  instructions = "Change one link's label, its type, or both. Take link_id from get_map (each cell's links array). Leave a field out to keep it; send label as an empty string to clear it. link_type: exception, anti_journey or sub_journey. Sending neither is refused. A link an Items cell owns (managed true in get_map) is refused: change the method in that Items cell instead. If the change involves exception, the answer has a note: exception links are checked at Publish version, so run check_publish_ready. This changes the live map only; a published version keeps the link until a person presses Publish version. You never publish."

  input {
    int link_id filters=min:1 {
      description = "The link's id, from get_map: cells[].links[].link_id."
    }

    text label? filters=trim {
      description = "The new label. Leave out to keep it; an empty string clears it."
    }

    enum link_type? {
      values = ["exception", "anti_journey", "sub_journey"]
      description = "The new type. Leave out to keep it."
    }

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    db.query journey_link {
      where = $db.journey_link.id == $input.link_id
      return = {type: "single"}
    } as $gate_link

    var $gate_map_id {
      value = $gate_link|get:"source_map":0
    }

    function.run "journey/tool_gate" {
      input = {journey_map_id: $gate_map_id, journey_architecture_id: 0, ticket: $input.ticket, tool: "update_link", kind: "write"}
    } as $cop1_gate

    var $caller_user {
      value = $cop1_gate.user_id ?? 0
    }

    var $caller_account {
      value = $cop1_gate.account_id ?? 0
    }

    precondition ($caller_user != 0 && $caller_account != 0) {
      error_type = "accessdenied"
      error = "Sign in to change a map's links. (E-SEC-020)"
    }

    util.get_raw_input {
      encoding = "json"
      exclude_middleware = false
    } as $raw_input

    // Three-way check (as update_stage_contract): omitted = keep, explicit null = keep (treated as not sent), explicit value (including "") = set or clear.
    var $label_raw {
      value = $raw_input|get:"label":"__absent__"
    }

    // `== null` is loose ("" equals null), so explicit null is told from "" by its JSON form.
    var $label_json {
      value = ($label_raw|json_encode)
    }

    var $has_label {
      value = ($label_raw != "__absent__" && $label_json != "null")
    }

    var $link_type_raw {
      value = $raw_input|get:"link_type":"__absent__"
    }

    var $link_type_json {
      value = ($link_type_raw|json_encode)
    }

    var $has_link_type {
      value = ($link_type_raw != "__absent__" && $link_type_json != "null")
    }

    function.run "journey/link_update" {
      input = {link_id: $input.link_id, account_id: $caller_account, user_id: $caller_user, has_label: $has_label, new_label: $input.label, has_link_type: $has_link_type, new_link_type: $input.link_type, via: "ai"}
    } as $r
  }

  response = {link_id: $r.link.id, link_type: $r.link.link_type, label: $r.link.label, old_link_type: $r.old_link_type, old_label: $r.old_label, source_map_id: $r.link.source_map, target_map_id: $r.link.target_map, note: $r.note}
}
