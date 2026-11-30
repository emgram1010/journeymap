// TEAM-1 story 01 - put a person (or an AI member) in a team. The team is found inside the caller's account
// (E-TEAM-003) and the person is looked up in THIS account on the server, never on the browser's word (E-TEAM-004).
// Adding someone who is already in the team changes nothing (already_member: true, no error, no event): a double
// click is harmless. A person can be in many teams. Team membership only decides who is TOLD; it never touches an AI
// member's allowed actions (AIM-1). Logs team.member_added (ids only). Names no pipe.
function "team/add_member" {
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

    db.query user {
      where = $db.user.id == $input.user_id && $db.user.account_id == $input.account_id
      return = {type: "count"}
    } as $person_count

    var $person_msg {
      value = "That person is not in this account. (E-TEAM-" ~ "004)"
    }

    precondition ($person_count > 0) {
      error_type = "inputerror"
      error = $person_msg
    }

    db.query team_member {
      where = $db.team_member.team_id == $input.team_id && $db.team_member.user_id == $input.user_id
      return = {type: "count"}
    } as $already_count

    var $already_member {
      value = ($already_count > 0)
    }

    conditional {
      if ($already_member == false) {
        try_catch {
          try {
            group {
              stack {
                db.add team_member {
                  data = {account_id: $input.account_id, team_id: $input.team_id, user_id: $input.user_id, added_by_user_id: $input.actor_user_id}
                } as $_added

                function.run "ops/log_event" {
                  input = {
                    feature       : "team"
                    step          : "team.member_added"
                    outcome       : "success"
                    severity      : "info"
                    user_id       : $input.actor_user_id
                    account_id    : $input.account_id
                    entity_type   : "team"
                    entity_id     : $input.team_id
                    correlation_id: $input.correlation_id
                    message       : "A member was added to a team."
                    metadata      : {member_user_id: $input.user_id}
                  }
                } as $_logged
              }
            }
          }

          catch {
            var.update $already_member {
              value = true
            }
          }
        }
      }
    }
  }

  response = {team_id: $input.team_id, user_id: $input.user_id, already_member: $already_member}
}
