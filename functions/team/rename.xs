// TEAM-1 story 01 - rename a team. Only the label changes: the id (key) is fixed at creation because rules will
// store it. The team is found inside the caller's account, so another account's team answers "not found"
// (E-TEAM-003). A bad name is refused (E-TEAM-001). Logs team.renamed. Names no pipe.
function "team/rename" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    int team_id filters=min:1
    text label filters=trim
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

    var $label_len {
      value = $input.label|strlen
    }

    var $label_ok {
      value = ($label_len >= 1) && ($label_len <= 40)
    }

    var $bad_label_msg {
      value = "Give the team a name of up to 40 characters. (E-TEAM-" ~ "001)"
    }

    precondition ($label_ok) {
      error_type = "inputerror"
      error = $bad_label_msg
    }

    var $now_ms {
      value = now|to_int
    }

    db.patch team {
      field_name = "id"
      field_value = $input.team_id
      data = {label: $input.label, updated_at: $now_ms}
    } as $after

    function.run "ops/log_event" {
      input = {
        feature       : "team"
        step          : "team.renamed"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "team"
        entity_id     : $input.team_id
        correlation_id: $input.correlation_id
        message       : "Team renamed."
      }
    } as $_logged
  }

  response = {team_id: $input.team_id, label: $input.label}
}
