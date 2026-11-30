// COMM-1 story 02 (US-COMM-1-02) - Checks the WHOLE list of rules one Communication cell is about to
// hold: the list shape, the per-stage and per-map limits, every rule (through communication/validate_rule),
// and the rule keys. Pure: no database, no logging. The save endpoint reads the database, passes the
// facts in, and logs; the publish check (story 03) can call this too.
//
// Inputs the caller supplies from the database:
//   existing_keys         the rule_key of every rule this cell holds RIGHT NOW
//   other_map_rule_count  how many rules every OTHER Communication cell of this map holds
//
// RULE KEYS: a new rule arrives with no key (the editor never sends one); the SERVER mints it on save.
// A key that IS sent must be one this cell already holds, and may appear only once. Anything else is
// refused (E-COMM-005), so a key can never be forged, moved between cells or reused.
//
// THREE PASSES, no early return, and no condition inside a loop that reads a variable updated earlier in
// the SAME iteration (CLAUDE.md: that silently discards the branch's writes):
//   pass 1 validates every rule and records its answer;
//   pass 2 collects the failures with a condition on the loop item, and takes the first;
//   pass 3 checks the keys, counting by arithmetic and conditions on the loop item only.
// Lookup keys are prefixed ("k:") so a key is never empty (an empty key in |get returns the whole object).
function "communication/validate_cell_rules" {
  input {
    json rules
    json existing_keys
    int other_map_rule_count
  }

  stack {
    var $code {
      value = ""
    }

    var $field {
      value = ""
    }

    var $friendly {
      value = ""
    }

    var $bad_index {
      value = -1
    }

    var $is_list {
      value = ($input.rules|is_array)
    }

    var $rule_list {
      value = []
    }

    conditional {
      if ($is_list) {
        var.update $rule_list {
          value = $input.rules
        }
      }
    }

    var $held_keys {
      value = []
    }

    conditional {
      if (($input.existing_keys|is_array)) {
        var.update $held_keys {
          value = $input.existing_keys
        }
      }
    }

    var $rule_count {
      value = $rule_list|count
    }

    var $total_after {
      value = $input.other_map_rule_count + $rule_count
    }

    // ── list-level checks ─────────────────────────────────────────────
    conditional {
      if ($is_list == false) {
        var.update $code {
          value = "E-COMM-013"
        }

        var.update $field {
          value = "rules"
        }

        var.update $friendly {
          value = "The rules must be sent as a list."
        }
      }
    }

    conditional {
      if ($code == "" && $rule_count > 10) {
        var.update $code {
          value = "E-COMM-006"
        }

        var.update $field {
          value = "rules"
        }

        var.update $friendly {
          value = "A stage can hold at most 10 rules. Remove one first."
        }
      }
    }

    conditional {
      if ($code == "" && $total_after > 100) {
        var.update $code {
          value = "E-COMM-015"
        }

        var.update $field {
          value = "rules"
        }

        var.update $friendly {
          value = "A map can hold at most 100 rules in all. Remove one first."
        }
      }
    }

    // ── pass 1: validate every rule, keep each answer ─────────────────
    var $results {
      value = []
    }

    var $norm_rules {
      value = []
    }

    var $position {
      value = 0
    }

    var $run_rules {
      value = ($code == "")
    }

    var $rules_to_check {
      value = ($run_rules ? $rule_list : [])
    }

    foreach ($rules_to_check) {
      each as $one {
        function.run "communication/validate_rule" {
          input = {rule: $one}
        } as $vr

        array.push $results {
          value = {
            at     : $position
            ok     : $vr.ok
            code   : $vr.code
            field  : $vr.field
            message: $vr.message
          }
        }

        array.push $norm_rules {
          value = $vr.rule
        }

        var.update $position {
          value = $position + 1
        }
      }
    }

    // ── pass 2: collect failures (condition on the loop item), take the first ──
    var $failures {
      value = []
    }

    foreach ($results) {
      each as $res {
        conditional {
          if ($res.ok == false) {
            array.push $failures {
              value = $res
            }
          }
        }
      }
    }

    var $failure_count {
      value = $failures|count
    }

    var $first_failure {
      value = ($failures|first)
    }

    var $first_message {
      value = ""
    }

    conditional {
      if ($failure_count > 0) {
        var.update $code {
          value = $first_failure.code
        }

        var.update $field {
          value = $first_failure.field
        }

        var.update $bad_index {
          value = $first_failure.at
        }

        var.update $first_message {
          value = $first_failure.message
        }
      }
    }

    // ── pass 3: the keys ───────────────────────────────────────────────
    var $held_map {
      value = {}
    }

    foreach ($held_keys) {
      each as $hk {
        var $held_slot {
          value = "k:" ~ ($hk|to_text)
        }

        var.update $held_map {
          value = $held_map|set:$held_slot:true
        }
      }
    }

    var $seen_map {
      value = {}
    }

    var $sent_count {
      value = 0
    }

    var $unknown_count {
      value = 0
    }

    var $keys_to_check {
      value = ($code == "" ? $norm_rules : [])
    }

    foreach ($keys_to_check) {
      each as $nr {
        conditional {
          if ($nr.rule_key != "") {
            var $sent_slot {
              value = "k:" ~ ($nr.rule_key|to_text)
            }

            var $held_hit {
              value = $held_map|get:$sent_slot:null
            }

            var $is_unknown {
              value = ($held_hit == null)
            }

            var.update $seen_map {
              value = $seen_map|set:$sent_slot:true
            }

            var.update $sent_count {
              value = $sent_count + 1
            }

            var.update $unknown_count {
              value = $unknown_count + ($is_unknown|to_int)
            }
          }
        }
      }
    }

    var $distinct_count {
      value = $seen_map|keys|count
    }

    var $duplicate_count {
      value = $sent_count - $distinct_count
    }

    conditional {
      if ($code == "" && ($unknown_count > 0 || $duplicate_count > 0)) {
        var.update $code {
          value = "E-COMM-005"
        }

        var.update $field {
          value = "rule_key"
        }

        var.update $friendly {
          value = "That rule changed since you opened it. Reload the cell and try again."
        }
      }
    }

    var $ok {
      value = ($code == "")
    }

    // A rule's own message already carries its code; a list-level problem gets its code added here.
    var $message_out {
      value = ($ok ? "" : (($first_message != "") ? $first_message : ($friendly ~ " (" ~ $code ~ ")")))
    }

    var $rules_out {
      value = ($ok ? $norm_rules : [])
    }
  }

  response = {
    ok     : $ok
    code   : $code
    field  : $field
    message: $message_out
    index  : $bad_index
    rules  : $rules_out
  }
}
