// TEAM-1 story 01 - create a team in ONE account. The id (key) is lowercase letters, numbers and hyphens, up to 30
// characters, and never changes afterwards (rules will store it); the name is up to 40 characters and can be renamed.
// A taken id or a bad name is refused in plain words (E-TEAM-001 / E-TEAM-002) and logged. Admin check is the
// caller's (team endpoints call communication/assert_admin first). Names no pipe.
function "team/create" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    text key filters=trim|lower
    text label filters=trim
    text correlation_id? filters=trim
  }

  stack {
    var $key_len {
      value = $input.key|strlen
    }

    var $label_len {
      value = $input.label|strlen
    }

    var $key_ok {
      value = ($key_len >= 1) && ($key_len <= 30) && ("/^[a-z0-9][a-z0-9-]*$/"|regex_matches:$input.key)
    }

    var $label_ok {
      value = ($label_len >= 1) && ($label_len <= 40)
    }

    db.query team {
      where = $db.team.account_id == $input.account_id && $db.team.key == $input.key
      return = {type: "count"}
    } as $same_count

    var $code {
      value = ""
    }

    var $err {
      value = ""
    }

    conditional {
      if ($key_ok == false) {
        var.update $code {
          value = "E-TEAM-001"
        }

        var.update $err {
          value = "A team id uses lowercase letters, numbers and hyphens, up to 30 characters."
        }
      }

      elseif ($label_ok == false) {
        var.update $code {
          value = "E-TEAM-001"
        }

        var.update $err {
          value = "Give the team a name of up to 40 characters."
        }
      }

      elseif ($same_count > 0) {
        var.update $code {
          value = "E-TEAM-002"
        }

        var.update $err {
          value = "A team with that id already exists."
        }
      }
    }

    conditional {
      if ($err != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "team"
            step          : "team.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "account"
            entity_id     : $input.account_id
            correlation_id: $input.correlation_id
            error_code    : $code
            message       : $err
          }
        } as $_rejected_logged
      }
    }

    var $err_msg {
      value = $err ~ " (" ~ $code ~ ")"
    }

    precondition ($err == "") {
      error_type = "inputerror"
      error = $err_msg
    }

    db.add team {
      data = {
        account_id        : $input.account_id
        key               : $input.key
        label             : $input.label
        archived          : false
        created_by_user_id: $input.user_id
      }
    } as $team

    function.run "ops/log_event" {
      input = {
        feature       : "team"
        step          : "team.created"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "team"
        entity_id     : $team.id
        correlation_id: $input.correlation_id
        message       : "Team created."
      }
    } as $_created_logged
  }

  response = {team: {id: $team.id, key: $team.key, label: $team.label, archived: false, members: []}}
}
