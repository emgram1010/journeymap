// COMM-1 story 05 - THE ONLY WRITER of `notification`. Opens one notification for one recipient and writes
// its trace line. The unique index on (work_task_id, rule_key, trigger_event_id, recipient_user_id) decides
// doubles: when the same event is matched twice at once, the second insert fails, is caught here, and is
// traced R-08 ("already notified, dropped on purpose"). It is never raised to the caller.
// trace_reason is "matched", or "R-05" when the fallback person is told because nobody is on the step.
// The deadline is stamped here, once: a later policy change never moves it.
// Inputs that may legitimately be "" or 0 are optional: a required text input refuses "" (found live).
function "communication/open_notification" {
  input {
    int account_id
    int work_item_id
    int work_task_id
    text stage_key?
    int journey_map_version_id?
    text rule_key
    text trigger
    text trigger_event_id
    int recipient_user_id
    bool no_owner
    int actor_user_id?
    text expected_action?
    text urgency?
    text topic?
    text message?
    int deadline_at
    text trace_reason?
    int escalated_from?
    int escalation_level?
    text correlation_id?
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $opened {
      value = false
    }

    var $notification_id {
      value = 0
    }

    try_catch {
      try {
        group {
          stack {
            db.add notification {
              data = {
                account_id            : $input.account_id
                work_item_id          : $input.work_item_id
                work_task_id          : $input.work_task_id
                stage_key             : $input.stage_key
                journey_map_version_id: $input.journey_map_version_id
                rule_key              : $input.rule_key
                trigger               : $input.trigger
                trigger_event_id      : $input.trigger_event_id
                recipient_user_id     : $input.recipient_user_id
                no_owner              : $input.no_owner
                actor_user_id         : $input.actor_user_id
                expected_action       : $input.expected_action
                urgency               : $input.urgency
                topic                 : $input.topic
                message               : $input.message
                state                 : "open"
                opened_at             : $now_ms
                deadline_at           : $input.deadline_at
                escalated_from        : $input.escalated_from
                escalation_level      : $input.escalation_level
              }
            } as $row

            var.update $opened {
              value = true
            }

            var.update $notification_id {
              value = $row.id
            }
          }
        }
      }

      catch {
        var.update $opened {
          value = false
        }
      }
    }

    // A failed insert is R-08 only when the row really is there already; anything else is a real failure.
    db.query notification {
      where = $db.notification.work_task_id == $input.work_task_id && $db.notification.rule_key == $input.rule_key && $db.notification.trigger_event_id == $input.trigger_event_id && $db.notification.recipient_user_id == $input.recipient_user_id
      return = {type: "count"}
    } as $same_count

    var $is_duplicate {
      value = ($opened == false) && ($same_count > 0)
    }

    var $failed {
      value = ($opened == false) && ($same_count == 0)
    }

    // Two flat ternaries, not a nested one (CLAUDE.md: a nested ternary can come back null).
    var $not_opened_reason {
      value = $is_duplicate ? "R-08" : "failed"
    }

    var $reason {
      value = $opened ? $input.trace_reason : $not_opened_reason
    }

    conditional {
      if ($failed) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "match.failed"
            outcome       : "failure"
            severity      : "error"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "work_task"
            entity_id     : $input.work_task_id
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-040"
            message       : "A notification could not be written."
            metadata      : {rule_key: $input.rule_key, trigger_event_id: $input.trigger_event_id, recipient_user_id: $input.recipient_user_id}
          }
        } as $_failed_logged
      }
    }

    db.add notification_trace {
      data = {
        account_id       : $input.account_id
        trigger_event_id : $input.trigger_event_id
        trigger          : $input.trigger
        work_item_id     : $input.work_item_id
        work_task_id     : $input.work_task_id
        stage_key        : $input.stage_key
        rule_key         : $input.rule_key
        recipient_user_id: $input.recipient_user_id
        reason           : $reason
        notification_id  : $notification_id
        detail           : ""
      }
    } as $_trace

    // COMM-1 story 06 - hand the new notification to delivery (in-app always; outside pipes where the person
    // has an address). A failure here never fails the matcher: the notification row already exists, and the
    // in-app list reads it directly.
    conditional {
      if ($opened) {
        try_catch {
          try {
            group {
              stack {
                function.run "communication/deliver" {
                  input = {notification_id: $notification_id, correlation_id: $input.correlation_id}
                } as $_delivered
              }
            }
          }

          catch {
            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : "delivery.failed"
                outcome       : "failure"
                severity      : "error"
                user_id       : $input.actor_user_id
                account_id    : $input.account_id
                entity_type   : "notification"
                entity_id     : $notification_id
                correlation_id: $input.correlation_id
                message       : "Delivery raised an error. The notification itself is saved."
              }
            }
          }
        }
      }
    }

    conditional {
      if ($opened) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "notification.opened"
            outcome       : "success"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "notification"
            entity_id     : $notification_id
            correlation_id: $input.correlation_id
            message       : "Notification opened."
            metadata      : {rule_key: $input.rule_key, trigger: $input.trigger, recipient_user_id: $input.recipient_user_id, no_owner: $input.no_owner}
          }
        } as $_opened_logged
      }
    }
  }

  response = {opened: $opened, notification_id: $notification_id, reason: $reason}
}
