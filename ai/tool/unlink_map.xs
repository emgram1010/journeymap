// LINK-1 story 03 — remove one link. The rules live in journey/link_remove (the app's endpoint 74 uses the same function). Deletes the link row only: both maps, every cell and every published version stay as they are.
tool unlink_map {
  instructions = "Remove one link between a cell and another map. Take link_id from get_map (each cell's links array). Only the link is removed: both maps and all their cells stay, and a published version keeps the link until a person presses Publish version. The answer names what was removed (type, label, both map titles) so you can tell the person, and link_map can recreate it. A link an Items cell owns (managed true in get_map) is refused: change the method in that Items cell instead. A link that is already gone answers not found."

  input {
    int link_id filters=min:1 {
      description = "The link's id, from get_map: cells[].links[].link_id."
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
      input = {journey_map_id: $gate_map_id, journey_architecture_id: 0, ticket: $input.ticket, tool: "unlink_map", kind: "write"}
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

    function.run "journey/link_remove" {
      input = {link_id: $input.link_id, account_id: $caller_account, user_id: $caller_user, via: "ai"}
    } as $r
  }

  response = $r
}
