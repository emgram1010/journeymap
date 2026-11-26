// AIREQ-1 story 01 — THE one rule for adding a requirement to an account's list. The catalog endpoint (POST requirement) and the AI tool `requirement_add` both call this, so the screen and an AI cannot disagree. It does NOT check who the caller is: each caller proves "account admin" itself (usr/assert_team_admin) before calling, and passes the account and user in.
// Answers {outcome, requirement, matches, reject_code, reject_msg}. A refusal (empty name E-REQ-001, over 60 characters E-REQ-008, HTML E-REQ-002, bad description E-REQ-009, 200 per account E-REQ-005) is LOGGED here as a rejected event and returned in reject_code/reject_msg; the caller turns it into its own error. Never throws on a bad name.
// outcome: "created", "exists" (same name in another case or spacing, E-REQ-003 is the meaning; nothing created), "similar" (a NEAR match, nothing created until confirm_similar is true), or "rejected". Two parallel adds of one name: the unique index refuses the second, which reads the winner and answers "exists".
function "req/add_requirement" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    text name? filters=trim
    text description? filters=trim
    bool confirm_similar?
    text correlation_id? filters=trim
  }

  stack {
    function.run "req/validate_name" {
      input = {name: $input.name}
    } as $v

    var $reject_code {
      value = ""
    }

    var $reject_msg {
      value = ""
    }

    conditional {
      if ($v.ok == false) {
        var.update $reject_code {
          value = $v.code
        }

        var.update $reject_msg {
          value = $v.message
        }
      }
    }

    var $desc_ok {
      value = (($input.description|strlen) <= 300) && (("/<[a-zA-Z][^>]*>/"|regex_matches:$input.description) == false)
    }

    conditional {
      if ($reject_code == "" && $desc_ok == false) {
        var.update $reject_code {
          value = "E-REQ-009"
        }

        var.update $reject_msg {
          value = "The description can be at most 300 characters and cannot contain HTML tags. (E-REQ-009)"
        }
      }
    }

    db.query requirement {
      where = $db.requirement.account_id == $input.account_id
      return = {type: "count"}
    } as $account_count

    db.query requirement {
      where = $db.requirement.account_id == $input.account_id && $db.requirement.name_key == $v.key
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    conditional {
      if ($reject_code == "" && $existing_id == 0 && $account_count >= 200) {
        var.update $reject_code {
          value = "E-REQ-005"
        }

        var.update $reject_msg {
          value = "This account already has 200 requirements, which is the limit. Archive or delete one you no longer use. (E-REQ-005)"
        }
      }
    }

    conditional {
      if ($reject_code != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "REQ-1"
            step          : "requirement.create"
            outcome       : "rejected"
            severity      : "info"
            error_code    : $reject_code
            message       : $reject_msg
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "requirement"
            entity_id     : 0
            correlation_id: $input.correlation_id
          }
        } as $_logged_reject
      }
    }

    var $outcome {
      value = "rejected"
    }

    var $row {
      value = null
    }

    var $near_matches {
      value = []
    }

    conditional {
      if ($reject_code == "") {
        function.run "req/similar" {
          input = {account_id: $input.account_id, key: $v.key, exclude_id: 0}
        } as $near

        var.update $near_matches {
          value = $near.matches
        }

        var.update $outcome {
          value = "created"
        }

        var.update $row {
          value = $existing
        }

        conditional {
          if ($existing_id != 0) {
            var.update $outcome {
              value = "exists"
            }
          }

          elseif (($near.matches|count) > 0 && $input.confirm_similar != true) {
            var.update $outcome {
              value = "similar"
            }
          }
        }

        var $write_ok {
          value = false
        }

        conditional {
          if ($outcome == "created") {
            try_catch {
              try {
                group {
                  stack {
                    db.add requirement {
                      data = {
                        account_id : $input.account_id
                        name       : $v.name
                        name_key   : $v.key
                        description: $input.description
                        is_active  : true
                        created_by : $input.user_id
                        updated_at : "now"
                      }
                    } as $new_row

                    var.update $row {
                      value = $new_row
                    }

                    var.update $write_ok {
                      value = true
                    }
                  }
                }
              }

              catch {
                var.update $write_ok {
                  value = false
                }
              }
            }
          }
        }

        // The loser of a parallel add: the unique index refused it. Read the winner.
        conditional {
          if ($outcome == "created" && $write_ok == false) {
            db.query requirement {
              where = $db.requirement.account_id == $input.account_id && $db.requirement.name_key == $v.key
              return = {type: "single"}
            } as $winner

            var.update $row {
              value = $winner
            }

            var.update $outcome {
              value = "exists"
            }
          }
        }

        conditional {
          if ($outcome == "created") {
            function.run "ops/log_event" {
              input = {
                feature       : "REQ-1"
                step          : "requirement.created"
                outcome       : "success"
                severity      : "info"
                error_code    : ""
                message       : "A requirement was added to the list."
                user_id       : $input.user_id
                account_id    : $input.account_id
                entity_type   : "requirement"
                entity_id     : $row.id
                correlation_id: $input.correlation_id
                metadata      : {name: $v.name}
              }
            } as $_logged
          }
        }
      }
    }

    var $shown {
      value = (($outcome == "similar") ? null : $row)
    }
  }

  response = {outcome: $outcome, requirement: $shown, matches: $near_matches, reject_code: $reject_code, reject_msg: $reject_msg}
}
