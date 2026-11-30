// COMM-1 story 09 - the diagnostic bundle for ONE notification: the settings state, the notice, its trace and its
// send attempts, for support to hand to an engineer or an AI. Built from an ALLOW-LIST of fields, field by field,
// never "everything minus a few": no key, no address, no message text, no pipe destination and no person's name
// can get in, because nothing that holds them is ever read into it. People are ids only. Read-only. Scoped by
// account (a notification of another account is "not found", E-COMM-030, from notification_life).
function "communication/comm_bundle" {
  input {
    int account_id filters=min:1
    int notification_id filters=min:1
  }

  stack {
    function.run "communication/notification_life" {
      input = {account_id: $input.account_id, notification_id: $input.notification_id}
    } as $life

    db.query comm_setting {
      where = $db.comm_setting.account_id == $input.account_id
      return = {type: "single"}
    } as $setting

    var $fallback_id {
      value = ($setting|get:"fallback_user_id":0) ?? 0
    }

    var $s_enabled {
      value = ($setting|get:"enabled":false) ?? false
    }

    var $s_now {
      value = ($setting|get:"limit_now_minutes":0) ?? 0
    }

    var $s_today {
      value = ($setting|get:"limit_today_minutes":0) ?? 0
    }

    var $s_week {
      value = ($setting|get:"limit_week_minutes":0) ?? 0
    }

    var $s_cap {
      value = ($setting|get:"hourly_cap":0) ?? 0
    }

    var $s_zone {
      value = ($setting|get:"timezone":"") ?? ""
    }

    var $fallback_chosen {
      value = ($fallback_id > 0)
    }

    var $zone_set {
      value = ($s_zone != "")
    }

    var $settings_state {
      value = {}|set:"enabled":$s_enabled|set:"fallback_chosen":$fallback_chosen|set:"limit_now_minutes":$s_now|set:"limit_today_minutes":$s_today|set:"limit_week_minutes":$s_week|set:"hourly_cap":$s_cap|set:"timezone_set":$zone_set
    }

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id
      sort = {comm_channel.id: "asc"}
      return = {type: "list"}
    } as $channel_rows

    var $channels {
      value = []
    }

    foreach ($channel_rows) {
      each as $c {
        array.push $channels {
          value = {}|set:"channel_kind":$c.channel_kind|set:"enabled":$c.enabled
        }
      }
    }

    var $trace {
      value = []
    }

    foreach ($life.states) {
      each as $s {
        array.push $trace {
          value = {}|set:"id":$s.id|set:"at":$s.at|set:"reason":$s.reason
        }
      }
    }

    var $deliveries {
      value = []
    }

    foreach ($life.attempts) {
      each as $a {
        array.push $deliveries {
          value = {}|set:"id":$a.id|set:"at":$a.at|set:"channel_kind":$a.channel_kind|set:"attempt":$a.attempt|set:"result":$a.result
        }
      }
    }

    var $n {
      value = $life.notice
    }

    var $notice {
      value = {}|set:"id":$n.id|set:"state":$n.state|set:"urgency":$n.urgency|set:"topic":$n.topic|set:"rule_key":$n.rule_key|set:"trigger":$n.trigger|set:"stage_key":$n.stage_key|set:"work_item_id":$n.work_item_id|set:"work_task_id":$n.work_task_id|set:"recipient_user_id":$n.recipient_user_id|set:"opened_at":$n.opened_at|set:"deadline_at":$n.deadline_at|set:"closed_at":$n.closed_at|set:"escalation_level":$n.escalation_level
    }
  }

  response = {account_id: $input.account_id, notice: $notice, settings: $settings_state, channels: $channels, trace: $trace, deliveries: $deliveries}
}
