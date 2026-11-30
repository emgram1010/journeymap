// TEAM-1 story 01 - take a person (or AI member) out of a team. The team is found inside the caller's account
// (E-TEAM-003). Removing someone who is not in the team changes nothing (removed: false). The member row is deleted;
// the team.member_removed event keeps the history. Names no pipe.
function "team/remove_member" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    int team_id filters=min:1
    int user_id filters=min:1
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

    db.query team_member {
      where = $db.team_member.team_id == $input.team_id && $db.team_member.user_id == $input.user_id
      return = {type: "single"}
      output = ["id"]
    } as $row

    var $row_id {
      value = ($row|get:"id":0) ?? 0
    }

    var $removed {
      value = ($row_id > 0)
    }

    conditional {
      if ($removed) {
        db.del team_member {
          field_name = "id"
          field_value = $row_id
        }

        function.run "ops/log_event" {
          input = {
            feature       : "team"
            step          : "team.member_removed"
            outcome       : "success"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "team"
            entity_id     : $input.team_id
            correlation_id: $input.correlation_id
            message       : "A member was removed from a team."
            metadata      : {member_user_id: $input.user_id}
          }
        } as $_logged
      }
    }
  }

  response = {team_id: $input.team_id, user_id: $input.user_id, removed: $removed}
}
