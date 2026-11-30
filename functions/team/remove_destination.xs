// TEAM-1 story 02 - take a team's destination off one pipe. The team is found inside the caller's account
// (E-TEAM-003). Removing one that is not there changes nothing (removed: false, nothing logged), so it is safe to
// repeat. The row is deleted; the team.destination_removed event keeps the history. Names no pipe.
function "team/remove_destination" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    int team_id filters=min:1
    text channel_kind filters=trim|lower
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

    db.query team_destination {
      where = $db.team_destination.team_id == $input.team_id && $db.team_destination.channel_kind == $input.channel_kind
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    var $removed {
      value = ($existing_id > 0)
    }

    conditional {
      if ($removed) {
        db.del team_destination {
          field_name = "id"
          field_value = $existing_id
        }

        function.run "ops/log_event" {
          input = {
            feature       : "team"
            step          : "team.destination_removed"
            outcome       : "success"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "team"
            entity_id     : $input.team_id
            correlation_id: $input.correlation_id
            message       : "A team destination was removed."
            metadata      : {channel_kind: $input.channel_kind}
          }
        } as $_removed_logged
      }
    }
  }

  response = {team_id: $input.team_id, channel_kind: $input.channel_kind, removed: $removed}
}
