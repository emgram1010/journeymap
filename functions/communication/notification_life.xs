// COMM-1 story 09 - ONE notification's life, by its Reference (the notification id): the notice itself (ids,
// state, urgency, times), every decision recorded about it (trace lines, oldest first, with the reason in plain
// words) and every send attempt (pipe, attempt number, ok or failed, the pipe's own plain reason). Read-only.
// Scoped by account: a notification of another account answers "not found" (E-COMM-030). No message text and no
// address is returned: this is what support reads, and what the bundle is built from.
function "communication/notification_life" {
  input {
    int account_id filters=min:1
    int notification_id filters=min:1
  }

  stack {
    db.query notification {
      where = $db.notification.id == $input.notification_id && $db.notification.account_id == $input.account_id
      return = {type: "single"}
    } as $n

    var $found {
      value = (($n|get:"id":0) ?? 0) > 0
    }

    var $not_found_msg {
      value = "That notification was not found. (E-COMM-" ~ "030)"
    }

    precondition ($found) {
      error_type = "notfound"
      error = $not_found_msg
    }

    function.run "communication/reason_catalog" {
      input = {}
    } as $cat

    var $unknown {
      value = {plain: "Unknown reason.", who: "", fix: ""}
    }

    db.query notification_trace {
      where = $db.notification_trace.account_id == $input.account_id && $db.notification_trace.notification_id == $input.notification_id
      sort = {notification_trace.id: "asc"}
      return = {type: "list"}
    } as $trace_rows

    var $states {
      value = []
    }

    foreach ($trace_rows) {
      each as $t {
        var $reason_key {
          value = $t.reason ?? ""
        }

        var $entry {
          value = (($cat.catalog|get:$reason_key:null) ?? $unknown)
        }

        var $detail {
          value = $t.detail ?? ""
        }

        var $plain {
          value = ($detail != "") ? ($entry.plain ~ " (" ~ $detail ~ ")") : $entry.plain
        }

        array.push $states {
          value = {}|set:"id":$t.id|set:"at":$t.created_at|set:"reason":$reason_key|set:"plain":$plain|set:"who":$entry.who|set:"fix":$entry.fix
        }
      }
    }

    db.query notification_delivery {
      where = $db.notification_delivery.account_id == $input.account_id && $db.notification_delivery.notification_id == $input.notification_id
      sort = {notification_delivery.id: "asc"}
      return = {type: "list"}
    } as $delivery_rows

    var $attempts {
      value = []
    }

    foreach ($delivery_rows) {
      each as $d {
        array.push $attempts {
          value = {}|set:"id":$d.id|set:"at":$d.created_at|set:"channel_kind":$d.channel_kind|set:"attempt":$d.attempt|set:"result":$d.result|set:"reason":$d.reason
        }
      }
    }

    var $notice {
      value = {}|set:"id":$n.id|set:"state":$n.state|set:"urgency":$n.urgency|set:"topic":$n.topic|set:"rule_key":$n.rule_key|set:"trigger":$n.trigger|set:"stage_key":$n.stage_key|set:"work_item_id":$n.work_item_id|set:"work_task_id":$n.work_task_id|set:"recipient_user_id":$n.recipient_user_id|set:"opened_at":$n.opened_at|set:"deadline_at":$n.deadline_at|set:"closed_at":$n.closed_at|set:"escalation_level":$n.escalation_level|set:"escalated_from":$n.escalated_from|set:"nobody_acted":$n.nobody_acted|set:"deadline_extended":$n.deadline_extended
    }
  }

  response = {notice: $notice, states: $states, attempts: $attempts}
}
