// COMM-1 story 08 - "Got it" from the recipient. Only the recipient (the caller's own login) may press it; anyone
// else is told it does not exist (E-COMM-030), so a notice id never reveals someone else's notice. What it does
// comes from the one rule (communication/ack_outcome):
//   acknowledged  an acknowledge / review notice closes
//   extended      any other action: stays open, deadline extended ONCE by the urgency's time limit ("seen, not done")
//   no_change     pressed again on an action notice: nothing happens
//   already_closed refused (E-COMM-031)
// Each change writes a trace line and an event.
function "communication/acknowledge" {
  input {
    int notification_id filters=min:1
    int user_id filters=min:1
    text correlation_id?
  }

  stack {
    db.get notification {
      field_name = "id"
      field_value = $input.notification_id
    } as $n

    var $recipient {
      value = ($n != null) ? $n.recipient_user_id : 0
    }

    var $mine {
      value = ($recipient > 0) && ($recipient == $input.user_id)
    }

    var $not_found_msg {
      value = "That notice was not found. (E-COMM-" ~ "030)"
    }

    precondition ($mine) {
      error_type = "notfound"
      error = $not_found_msg
    }

    var $extended_before {
      value = ($n.deadline_extended == true)
    }

    function.run "communication/ack_outcome" {
      input = {expected_action: $n.expected_action, state: $n.state, extended: $extended_before}
    } as $dec

    var $closed_msg {
      value = "This notice is already closed. (E-COMM-" ~ "031)"
    }

    precondition ($dec.outcome != "already_closed") {
      error_type = "inputerror"
      error = $closed_msg
    }

    var $now_ms {
      value = now|to_int
    }

    function.run "communication/policy_for" {
      input = {account_id: $n.account_id}
    } as $policy

    var $is_now {
      value = ($n.urgency == "now")|to_int
    }

    var $is_week {
      value = ($n.urgency == "this_week")|to_int
    }

    var $minutes {
      value = $policy.limit_today_minutes + ($is_now * ($policy.limit_now_minutes - $policy.limit_today_minutes)) + ($is_week * ($policy.limit_week_minutes - $policy.limit_today_minutes))
    }

    // Extend from the later of now and the old deadline, so a notice pressed after its deadline is not still late.
    var $late {
      value = ($now_ms > $n.deadline_at)|to_int
    }

    var $base {
      value = $n.deadline_at + ($late * ($now_ms - $n.deadline_at))
    }

    var $new_deadline {
      value = $base + ($minutes * 60000)
    }

    var $trace_ref {
      value = "ack:" ~ ($n.id|to_text)
    }

    // The whole chain of this event + rule (the originals and their escalation rows) closes together when an
    // acknowledge / review notice is acknowledged: someone saw it, so nobody else needs chasing.
    var $chain_root {
      value = ($n.escalated_from > 0) ? $n.escalated_from : $n.id
    }

    db.get notification {
      field_name = "id"
      field_value = $chain_root
    } as $root_row

    var $root_event {
      value = ($root_row != null) ? $root_row.trigger_event_id : $n.trigger_event_id
    }

    conditional {
      if ($dec.outcome == "acknowledged") {
        db.query notification {
          where = (($db.notification.trigger_event_id == $root_event && $db.notification.rule_key == $n.rule_key) || $db.notification.escalated_from == $chain_root) && ($db.notification.state == "open" || $db.notification.state == "escalated")
          return = {type: "list"}
          output = ["id"]
        } as $chain_live

        foreach ($chain_live) {
          each as $cl {
            db.patch notification {
              field_name = "id"
              field_value = $cl.id
              data = {state: "acknowledged", acknowledged_at: $now_ms, closed_at: $now_ms, closed_by_user_id: $input.user_id}
            } as $_acked
          }
        }
      }

      elseif ($dec.outcome == "extended") {
        db.patch notification {
          field_name = "id"
          field_value = $n.id
          data = {acknowledged_at: $now_ms, deadline_extended: true, deadline_at: $new_deadline}
        } as $_extended
      }
    }

    var $changed {
      value = ($dec.outcome == "acknowledged") || ($dec.outcome == "extended")
    }

    conditional {
      if ($changed) {
        function.run "communication/write_trace" {
          input = {
            account_id       : $n.account_id
            trigger_event_id : $trace_ref
            trigger          : $n.trigger
            work_item_id     : $n.work_item_id
            work_task_id     : $n.work_task_id
            stage_key        : $n.stage_key
            rule_key         : $n.rule_key
            recipient_user_id: $n.recipient_user_id
            reason           : $dec.outcome
            notification_id  : $n.id
            detail           : ""
          }
        } as $_t

        var $step_name {
          value = ($dec.outcome == "acknowledged") ? "notification.acknowledged" : "notification.seen"
        }

        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : $step_name
            outcome       : "success"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $n.account_id
            entity_type   : "notification"
            entity_id     : $n.id
            correlation_id: $input.correlation_id
            message       : "Got it pressed."
            metadata      : {outcome: $dec.outcome}
          }
        } as $_logged
      }
    }

    db.get notification {
      field_name = "id"
      field_value = $n.id
    } as $after
  }

  response = {outcome: $dec.outcome, state: $after.state, deadline_at: $after.deadline_at}
}
