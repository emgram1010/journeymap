// TEAM-1 story 02 - "team T is reached at D on pipe P". Checks, first problem wins: the team is found inside the
// caller's account (E-TEAM-003), the pipe is connected for this account (E-COMM-020), the destination is a usable id
// on the pipe and not a web link (E-COMM-022). A refusal is logged (team.destination_rejected) and nothing is saved.
// Upserts on the unique (team, pipe): the second save for the same pair replaces the first. Logs team.destination_set
// (ids only). Names no pipe: the kind is whatever the caller sends, and "connected" comes from the channel table.
function "team/set_destination" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    int team_id filters=min:1
    text channel_kind filters=trim|lower
    text destination?
    text correlation_id? filters=trim
  }

  stack {
    db.query team {
      where = $db.team.id == $input.team_id && $db.team.account_id == $input.account_id
      return = {type: "single"}
    } as $team

    var $team_found {
      value = (($team|get:"id":0) ?? 0) > 0
    }

    var $team_msg {
      value = "That team was not found. (E-TEAM-" ~ "003)"
    }

    precondition ($team_found) {
      error_type = "notfound"
      error = $team_msg
    }

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == $input.channel_kind && $db.comm_channel.enabled == true
      return = {type: "count"}
    } as $connected_count

    var $outside {
      value = ($input.channel_kind != "in_app")
    }

    var $connected {
      value = ($connected_count > 0) && $outside
    }

    function.run "communication/validate_address" {
      input = {address: $input.destination}
    } as $checked

    var $err_code {
      value = ""
    }

    var $err_text {
      value = ""
    }

    conditional {
      if ($connected == false) {
        var.update $err_code {
          value = "E-COMM-020"
        }

        var.update $err_text {
          value = "That pipe is not connected for this account."
        }
      }

      elseif ($checked.ok == false) {
        var.update $err_code {
          value = "E-COMM-022"
        }

        var.update $err_text {
          value = $checked.friendly
        }
      }
    }

    conditional {
      if ($err_code != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "team"
            step          : "team.destination_rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "team"
            entity_id     : $input.team_id
            correlation_id: $input.correlation_id
            error_code    : $err_code
            message       : "A team destination change was refused."
          }
        } as $_rejected_logged
      }
    }

    var $err_message {
      value = ($err_code == "") ? "" : ($err_text ~ " (" ~ $err_code ~ ")")
    }

    precondition ($err_code == "") {
      error_type = "inputerror"
      error = $err_message
    }

    db.query team_destination {
      where = $db.team_destination.team_id == $input.team_id && $db.team_destination.channel_kind == $input.channel_kind
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    var $replaced {
      value = ($existing_id > 0)
    }

    conditional {
      if ($replaced) {
        db.patch team_destination {
          field_name = "id"
          field_value = $existing_id
          data = {updated_at: "now", destination: $checked.address, updated_by_user_id: $input.actor_user_id}
        } as $_patched
      }

      else {
        db.add team_destination {
          data = {updated_at: "now", account_id: $input.account_id, team_id: $input.team_id, channel_kind: $input.channel_kind, destination: $checked.address, updated_by_user_id: $input.actor_user_id}
        } as $_added
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "team"
        step          : "team.destination_set"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.actor_user_id
        account_id    : $input.account_id
        entity_type   : "team"
        entity_id     : $input.team_id
        correlation_id: $input.correlation_id
        message       : "A team destination was set."
        metadata      : {channel_kind: $input.channel_kind, replaced: $replaced}
      }
    } as $_set_logged
  }

  response = {team_id: $input.team_id, channel_kind: $input.channel_kind, destination: $checked.address, replaced: $replaced}
}
