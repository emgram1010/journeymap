// COMM-1 story 08 - worker part: escalate notices past their deadline, ONCE PER EVENT (not once per person).
// A rule that told three people about one event is one chain: its ROOT is the lowest id among the notices that
// event + rule opened (escalated_from = 0); escalation rows carry escalated_from = that root. When any notice of a
// chain at level L is past its deadline, the next level is told once for the whole chain, and every open notice of
// that chain at level L becomes "escalated" together (Opus review: before this, each recipient escalated alone).
// Who is next comes from the one rule (communication/escalation_targets): level 1 = the plan's admins, level 2 =
// the fallback person, then "nobody acted". New rows are opened through communication/open_notification with
// trigger id "esc:<root>:<level>", so the unique index stops a second run telling the same person twice.
// Each notice is re-read just before it is changed: one already closed (Got it, acted, expired) is left alone.
// An account that switched communication off is skipped cheaply (policy first) and its notices stay open.
function "communication/worker_escalate" {
  input {
    text correlation_id?
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $zero {
      value = 0
    }

    db.query notification {
      where = $db.notification.state == "open" && $db.notification.deadline_at > 0 && $db.notification.deadline_at < $now_ms
      sort = {id: "asc"}
      return = {type: "list"}
    } as $due

    var $escalated_count {
      value = 0
    }

    var $nobody_count {
      value = 0
    }

    foreach ($due) {
      each as $n {
        // Fresh read: an earlier pass of this loop (a sibling in the same chain) or another run may have changed it.
        db.get notification {
          field_name = "id"
          field_value = $n.id
        } as $fresh

        var $still_open {
          value = ($fresh != null) && ($fresh.state == "open")
        }

        function.run "communication/policy_for" {
          input = {account_id: $n.account_id}
        } as $policy

        var $work {
          value = $still_open && ($policy.enabled == true)
        }

        conditional {
          if ($work) {
            // The chain root: for an escalation row it is stored; for an original, the lowest id of its event + rule.
            db.query notification {
              where = $db.notification.trigger_event_id == $n.trigger_event_id && $db.notification.rule_key == $n.rule_key && $db.notification.escalated_from == 0
              sort = {id: "asc"}
              return = {type: "list"}
              output = ["id", "trigger_event_id", "rule_key"]
            } as $originals

            var $first_original {
              value = $originals|first
            }

            var $original_root {
              value = $first_original|get:"id":0
            }

            var $root {
              value = ($n.escalated_from > 0) ? $n.escalated_from : $original_root
            }

            db.get notification {
              field_name = "id"
              field_value = $root
            } as $root_row

            var $root_event {
              value = ($root_row != null) ? $root_row.trigger_event_id : $n.trigger_event_id
            }

            var $root_rule {
              value = ($root_row != null) ? $root_row.rule_key : $n.rule_key
            }

            var $level {
              value = $n.escalation_level ?? 0
            }

            // Everyone already told in this chain: every original of the event + rule, and every escalation row.
            db.query notification {
              where = ($db.notification.trigger_event_id == $root_event && $db.notification.rule_key == $root_rule) || $db.notification.escalated_from == $root
              return = {type: "list"}
              output = ["id", "recipient_user_id", "state", "escalation_level", "escalated_from"]
            } as $chain

            var $told {
              value = []
            }

            foreach ($chain) {
              each as $c {
                array.push $told {
                  value = $c.recipient_user_id
                }
              }
            }

            function.run "communication/resolve_audience" {
              input = {work_task_id: $n.work_task_id, audience: "plan_admins"}
            } as $admins

            function.run "communication/escalation_targets" {
              input = {level: $level, admins: $admins.people, fallback: $policy.fallback_user_id, told: $told}
            } as $next

            var $is_now {
              value = ($n.urgency == "now")|to_int
            }

            var $is_week {
              value = ($n.urgency == "this_week")|to_int
            }

            var $minutes {
              value = $policy.limit_today_minutes + ($is_now * ($policy.limit_now_minutes - $policy.limit_today_minutes)) + ($is_week * ($policy.limit_week_minutes - $policy.limit_today_minutes))
            }

            var $deadline {
              value = $now_ms + ($minutes * 60000)
            }

            var $esc_ref {
              value = "esc:" ~ ($root|to_text) ~ ":" ~ ($next.next_level|to_text)
            }

            var $go {
              value = ($next.nobody_acted == false)
            }

            var $first_person {
              value = ($next.people|first) ?? 0
            }

            conditional {
              if ($go) {
                foreach ($next.people) {
                  each as $person {
                    function.run "communication/open_notification" {
                      input = {
                        account_id            : $n.account_id
                        work_item_id          : $n.work_item_id
                        work_task_id          : $n.work_task_id
                        stage_key             : $n.stage_key
                        journey_map_version_id: $n.journey_map_version_id
                        rule_key              : $n.rule_key
                        trigger               : $n.trigger
                        trigger_event_id      : $esc_ref
                        recipient_user_id     : $person
                        no_owner              : $n.no_owner
                        actor_user_id         : $zero
                        expected_action       : $n.expected_action
                        urgency               : $n.urgency
                        topic                 : $n.topic
                        message               : $n.message
                        deadline_at           : $deadline
                        trace_reason          : "escalated"
                        escalated_from        : $root
                        escalation_level      : $next.next_level
                        correlation_id        : $input.correlation_id
                      }
                    } as $_opened
                  }
                }
              }
            }

            // Every still-open notice of this chain at the level that passed moves on together.
            foreach ($chain) {
              each as $sib {
                var $same_level {
                  value = (($sib.escalation_level ?? 0) == $level) && ($sib.state == "open")
                }

                conditional {
                  if ($same_level) {
                    db.get notification {
                      field_name = "id"
                      field_value = $sib.id
                    } as $sib_fresh

                    var $sib_open {
                      value = ($sib_fresh != null) && ($sib_fresh.state == "open")
                    }

                    conditional {
                      if ($sib_open && $go) {
                        db.patch notification {
                          field_name = "id"
                          field_value = $sib.id
                          data = {state: "escalated", escalated_to_user_id: $first_person}
                        } as $_esc_patch
                      }

                      elseif ($sib_open) {
                        db.patch notification {
                          field_name = "id"
                          field_value = $sib.id
                          data = {state: "escalated", nobody_acted: true}
                        } as $_nobody_patch
                      }
                    }

                    var $sib_reason {
                      value = $go ? "escalated" : "nobody_acted"
                    }

                    conditional {
                      if ($sib_open) {
                        function.run "communication/write_trace" {
                          input = {
                            account_id       : $n.account_id
                            trigger_event_id : $esc_ref
                            trigger          : $n.trigger
                            work_item_id     : $n.work_item_id
                            work_task_id     : $n.work_task_id
                            stage_key        : $n.stage_key
                            rule_key         : $n.rule_key
                            recipient_user_id: $sib_fresh.recipient_user_id
                            reason           : $sib_reason
                            notification_id  : $sib.id
                            detail           : ""
                          }
                        } as $_t_sib
                      }
                    }
                  }
                }
              }
            }

            var $step_name {
              value = $go ? "notification.escalated" : "notification.nobody_acted"
            }

            var $log_outcome {
              value = $go ? "success" : "failure"
            }

            var $log_severity {
              value = $go ? "info" : "warn"
            }

            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : $step_name
                outcome       : $log_outcome
                severity      : $log_severity
                user_id       : $zero
                account_id    : $n.account_id
                entity_type   : "notification"
                entity_id     : $root
                correlation_id: $input.correlation_id
                message       : "A notice passed its deadline."
                metadata      : {root: $root, level: $next.next_level, people: $next.people, nobody_acted: $next.nobody_acted}
              }
            } as $_logged

            var.update $escalated_count {
              value = $escalated_count + ($go|to_int)
            }

            var $nobody_now {
              value = ($go == false)
            }

            var.update $nobody_count {
              value = $nobody_count + ($nobody_now|to_int)
            }
          }
        }
      }
    }
  }

  response = {escalated: $escalated_count, nobody_acted: $nobody_count}
}
