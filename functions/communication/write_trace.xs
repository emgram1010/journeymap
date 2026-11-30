// COMM-1 story 05 (Opus review fix) - writes one "nothing sent" or report trace line, ONCE per decision.
// The matcher can run more than once for the same event (a worker retry, a repeated match), and without
// this every run added another copy of the R-01 / R-02 / R-03 / R-04 / R-05 / R-12 / R-13 / R-14 lines,
// inflating FYI counts and showing support N copies. A line with the same trigger event, rule, reason and
// recipient is written once. Notification lines (matched / R-05 opened / R-08) are written by
// communication/open_notification, which keeps one R-08 line per losing attempt on purpose (the spec asks
// for it). All inputs that may be "" or 0 are optional: a required text input refuses "".
function "communication/write_trace" {
  input {
    int account_id
    text trigger_event_id
    text trigger?
    int work_item_id?
    int work_task_id?
    text stage_key?
    text rule_key?
    int recipient_user_id?
    text reason
    int notification_id?
    text detail?
  }

  stack {
    db.query notification_trace {
      where = $db.notification_trace.trigger_event_id == $input.trigger_event_id && $db.notification_trace.rule_key == $input.rule_key && $db.notification_trace.reason == $input.reason && $db.notification_trace.recipient_user_id == $input.recipient_user_id
      return = {type: "count"}
    } as $same

    var $written {
      value = false
    }

    conditional {
      if ($same == 0) {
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
            reason           : $input.reason
            notification_id  : $input.notification_id
            detail           : $input.detail
          }
        } as $_row

        var.update $written {
          value = true
        }
      }
    }
  }

  response = {written: $written}
}
