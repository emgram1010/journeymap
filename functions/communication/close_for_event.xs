// COMM-1 story 08 - one step event closes the notices it answers. Runs in the worker BEFORE matching the same
// event, so one event can close old notices and open new ones. Every open (or escalated) notice on the event's
// step is checked against the one closing table (communication/close_decision): acted (the record shows the
// asked-for action, whoever did it) or cancelled (the cause was undone). The escalation rows of a chain sit on
// the same step, so the whole chain closes together. Each change: db.patch by id (never a "patch where"), a
// trace line (communication/write_trace), and an event. Safe to run twice: a closed notice is not "open" again.
function "communication/close_for_event" {
  input {
    int activity_log_id filters=min:1
    text correlation_id?
  }

  stack {
    db.get activity_log {
      field_name = "id"
      field_value = $input.activity_log_id
    } as $log_row

    precondition ($log_row != null) {
      error_type = "notfound"
      error = "Event not found"
    }

    var $event_type {
      value = $log_row.event_type ?? ""
    }

    var $actor {
      value = $log_row.performer_user_id ?? 0
    }

    var $event_ref {
      value = "log:" ~ ($input.activity_log_id|to_text)
    }

    var $now_ms {
      value = now|to_int
    }

    db.query notification {
      where = $db.notification.work_task_id == $log_row.work_task_id && ($db.notification.state == "open" || $db.notification.state == "escalated")
      sort = {id: "asc"}
      return = {type: "list"}
    } as $open_rows

    var $acted_count {
      value = 0
    }

    var $cancelled_count {
      value = 0
    }

    foreach ($open_rows) {
      each as $n {
        function.run "communication/close_decision" {
          input = {expected_action: $n.expected_action, trigger: $n.trigger, event_type: $event_type}
        } as $dec

        // An event never closes a notice it opened itself (a retry or an overlapping run runs close before match).
        var $own_event {
          value = ($n.trigger_event_id == $event_ref)
        }

        var $closes {
          value = ($dec.outcome != "") && ($own_event == false)
        }

        var $is_acted {
          value = $closes && ($dec.outcome == "acted")
        }

        var.update $acted_count {
          value = $acted_count + ($is_acted|to_int)
        }

        var $is_cancelled {
          value = $closes && ($dec.outcome == "cancelled")
        }

        var.update $cancelled_count {
          value = $cancelled_count + ($is_cancelled|to_int)
        }

        conditional {
          if ($closes) {
            db.patch notification {
              field_name = "id"
              field_value = $n.id
              data = {state: $dec.outcome, closed_at: $now_ms, closed_by_user_id: $actor}
            } as $_closed

            function.run "communication/write_trace" {
              input = {
                account_id       : $n.account_id
                trigger_event_id : $event_ref
                trigger          : $n.trigger
                work_item_id     : $n.work_item_id
                work_task_id     : $n.work_task_id
                stage_key        : $n.stage_key
                rule_key         : $n.rule_key
                recipient_user_id: $n.recipient_user_id
                reason           : $dec.outcome
                notification_id  : $n.id
                detail           : $event_type
              }
            } as $_t

            var $step_name {
              value = "notification." ~ $dec.outcome
            }

            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : $step_name
                outcome       : "success"
                severity      : "info"
                user_id       : $actor
                account_id    : $n.account_id
                entity_type   : "notification"
                entity_id     : $n.id
                correlation_id: $input.correlation_id
                message       : "Notification closed by a step event."
                metadata      : {event_type: $event_type, activity_log_id: $input.activity_log_id}
              }
            } as $_logged
          }
        }
      }
    }
  }

  response = {acted: $acted_count, cancelled: $cancelled_count}
}
