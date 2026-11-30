// COMM-1 story 05 - which rules of the PINNED version cover this event. Pure: no database.
// A rule covers an event when its stage and trigger match; for "exception.raised" its reason filter must
// also match (an empty filter means any reason). Push rules open notifications; FYI rules are reported.
// reason = "" when at least one push rule matched, else R-04 (FYI only), R-03 (only a NEWER version has a
// covering rule, so the job keeps its version), or R-02 (no rule covers it).
// Every branch reads only the loop item or a value declared fresh in that iteration (CLAUDE.md).
// Twin: webapp/protype-2/src/communication/matchRules.ts (selectRules); both run matchFixtures.json.
// reason_code is optional: a REQUIRED text input refuses "" ("Missing param", found live).
function "communication/select_rules" {
  input {
    json rules
    json newer_rules
    text stage_key
    text trigger
    text reason_code?
  }

  stack {
    var $is_exception {
      value = ($input.trigger == "exception.raised")
    }

    var $push_hits {
      value = []
    }

    var $fyi_hits {
      value = []
    }

    foreach ($input.rules) {
      each as $r {
        var $r_reason {
          value = $r.reason_code ?? ""
        }

        var $reason_fits {
          value = ($is_exception == false) || ($r_reason == "") || ($r_reason == $input.reason_code)
        }

        var $hit {
          value = ($r.stage_key == $input.stage_key) && ($r.trigger == $input.trigger) && $reason_fits
        }

        conditional {
          if ($hit && $r.kind == "push") {
            array.push $push_hits {
              value = $r
            }
          }
        }

        conditional {
          if ($hit && $r.kind == "fyi") {
            array.push $fyi_hits {
              value = $r
            }
          }
        }
      }
    }

    var $newer_hits {
      value = 0
    }

    foreach ($input.newer_rules) {
      each as $n {
        var $n_reason {
          value = $n.reason_code ?? ""
        }

        var $n_reason_fits {
          value = ($is_exception == false) || ($n_reason == "") || ($n_reason == $input.reason_code)
        }

        var $n_hit {
          value = ($n.stage_key == $input.stage_key) && ($n.trigger == $input.trigger) && $n_reason_fits
        }

        var.update $newer_hits {
          value = $newer_hits + ($n_hit|to_int)
        }
      }
    }

    var $push_sorted {
      value = $push_hits|sort:"rule_key":"text":true
    }

    var $fyi_sorted {
      value = $fyi_hits|sort:"rule_key":"text":true
    }

    var $push_count {
      value = $push_sorted|count
    }

    var $fyi_count {
      value = $fyi_sorted|count
    }

    var $reason {
      value = ""
    }

    conditional {
      if ($push_count == 0 && $fyi_count > 0) {
        var.update $reason {
          value = "R-04"
        }
      }

      elseif ($push_count == 0 && $newer_hits > 0) {
        var.update $reason {
          value = "R-03"
        }
      }

      elseif ($push_count == 0) {
        var.update $reason {
          value = "R-02"
        }
      }
    }
  }

  response = {push: $push_sorted, fyi: $fyi_sorted, reason: $reason}
}
