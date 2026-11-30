// COMM-1 story 05 - who is told, from the people a rule's audience resolved to. Pure: no database.
// - The person who caused the event is never told about it.
// - Nobody at all = the step has no owner: the fallback person is told, marked no_owner (R-05), even if
//   they caused it (a step with nobody on it is a problem someone must see).
// - The actor was the ONLY person = nobody is told (R-12).
// - The same person twice is told once; ids of 0 are ignored.
// - no_target (review fix): the audience names the next/previous step and this job has none (last / first
//   stage). That is NOT "nobody on the step": nobody is told and the reason is R-14, never the fallback.
// - Nobody and no fallback person set: nobody is told, R-05, with a note so the decision is still traced.
// `notes` holds one {reason} per trace line the caller must write (so the caller loops instead of branching).
// Twin: webapp/protype-2/src/communication/matchRules.ts (pickRecipients); both run matchFixtures.json.
function "communication/pick_recipients" {
  input {
    int[] people
    int actor_user_id
    int fallback_user_id
    bool no_target?
  }

  stack {
    var $seen {
      value = {}
    }

    var $real {
      value = []
    }

    foreach ($input.people) {
      each as $p {
        var $p_key {
          value = "u:" ~ ($p|to_text)
        }

        var $p_seen {
          value = ($seen|get:$p_key:null) ?? false
        }

        var $p_new {
          value = ($p > 0) && ($p_seen == false)
        }

        conditional {
          if ($p_new) {
            array.push $real {
              value = $p
            }

            var.update $seen {
              value = $seen|set:$p_key:true
            }
          }
        }
      }
    }

    var $others {
      value = []
    }

    foreach ($real) {
      each as $q {
        conditional {
          if ($q != $input.actor_user_id) {
            array.push $others {
              value = {user_id: $q, no_owner: false}
            }
          }
        }
      }
    }

    var $real_count {
      value = $real|count
    }

    var $others_count {
      value = $others|count
    }

    var $recipients {
      value = $others
    }

    var $reason {
      value = ""
    }

    conditional {
      if ($input.no_target == true) {
        var.update $reason {
          value = "R-14"
        }

        var.update $recipients {
          value = []
        }
      }

      elseif ($real_count == 0) {
        var.update $reason {
          value = "R-05"
        }

        var.update $recipients {
          value = []
        }

        conditional {
          if ($input.fallback_user_id > 0) {
            array.push $recipients {
              value = {user_id: $input.fallback_user_id, no_owner: true}
            }
          }
        }
      }

      elseif ($others_count == 0) {
        var.update $reason {
          value = "R-12"
        }
      }
    }

    var $notes {
      value = []
    }

    var $recipient_count {
      value = $recipients|count
    }

    conditional {
      if ($reason == "R-12") {
        array.push $notes {
          value = {reason: "R-12", detail: "self"}
        }
      }

      elseif ($reason == "R-14") {
        array.push $notes {
          value = {reason: "R-14", detail: "no next or previous step"}
        }
      }

      elseif ($reason == "R-05" && $recipient_count == 0) {
        array.push $notes {
          value = {reason: "R-05", detail: "no fallback person"}
        }
      }
    }
  }

  response = {recipients: $recipients, reason: $reason, notes: $notes}
}
