// TEAM-1 story 01 - archive a team, or bring it back. A team is NEVER deleted: archiving takes it off the active
// list but it stays readable, so old traces keep their meaning. (Story 03 adds the refusal for a team that a
// published rule names.) Found inside the caller's account (E-TEAM-003). Logs team.archived / team.restored.
// Names no pipe.
function "team/archive" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    int team_id filters=min:1
    bool archived
    text correlation_id? filters=trim
  }

  stack {
    db.query team {
      where = $db.team.id == $input.team_id && $db.team.account_id == $input.account_id
      return = {type: "single"}
    } as $team

    var $found {
      value = (($team|get:"id":0) ?? 0) > 0
    }

    var $not_found_msg {
      value = "That team was not found. (E-TEAM-" ~ "003)"
    }

    precondition ($found) {
      error_type = "notfound"
      error = $not_found_msg
    }

    var $now_ms {
      value = now|to_int
    }

    db.patch team {
      field_name = "id"
      field_value = $input.team_id
      data = {archived: $input.archived, updated_at: $now_ms}
    } as $after

    var $step {
      value = $input.archived ? "team.archived" : "team.restored"
    }

    function.run "ops/log_event" {
      input = {
        feature       : "team"
        step          : $step
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "team"
        entity_id     : $input.team_id
        correlation_id: $input.correlation_id
        message       : "Team archive state changed."
      }
    } as $_logged
  }

  response = {team_id: $input.team_id, archived: $input.archived}
}
