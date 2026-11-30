// TEAM-1 story 03 - which team (if any) a notification was sent for, so delivery can use the team's own place on
// each pipe. Read-only. The rule is read from the VERSION the job is pinned to (never the draft), found by the
// notification's rule_key; its audience is team:<key>. The team is looked up in the notification's own account.
// Answers team_id 0 when: the rule names no team, the rule is not found, the team is gone, or the notification is an
// escalation (escalated_from > 0: an escalation goes to admins, not to the team's place). Names no pipe.
function "team/place_for_notification" {
  input {
    int notification_id filters=min:1
  }

  stack {
    db.get notification {
      field_name = "id"
      field_value = $input.notification_id
    } as $n

    var $version_id {
      value = (($n|get:"journey_map_version_id":0) ?? 0)
    }

    var $escalated {
      value = ((($n|get:"escalated_from":0) ?? 0) > 0)
    }

    var $rule_key {
      value = (($n|get:"rule_key":"") ?? "")
    }

    var $account_id {
      value = (($n|get:"account_id":0) ?? 0)
    }

    var $rules {
      value = []
    }

    conditional {
      if ($version_id > 0 && $escalated == false) {
        db.get journey_map_version {
          field_name = "id"
          field_value = $version_id
        } as $version

        var.update $rules {
          value = (($version|get:"snapshot":null) ?? {})|get:"communication":[]
        }
      }
    }

    var $audience {
      value = ""
    }

    foreach (($rules ?? [])) {
      each as $r {
        conditional {
          if ((($r.rule_key ?? "")) == $rule_key && $rule_key != "") {
            var.update $audience {
              value = ($r.audience ?? "")
            }
          }
        }
      }
    }

    var $is_team {
      value = ("/^team:/"|regex_matches:$audience)
    }

    var $team_key {
      value = $audience|replace:"team:":""
    }

    var $team_id {
      value = 0
    }

    conditional {
      if ($is_team && $account_id > 0) {
        db.query team {
          where = $db.team.account_id == $account_id && $db.team.key == $team_key
          return = {type: "single"}
        } as $team_row

        var.update $team_id {
          value = (($team_row|get:"id":0) ?? 0)
        }
      }
    }
  }

  response = {team_id: $team_id, team_key: $team_key}
}
