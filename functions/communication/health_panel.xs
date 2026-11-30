// COMM-1 story 09 - the Health page's Communication panel. Read-only and logs NOTHING (the page polls it; the
// OBS-1 heartbeat lesson). Platform-wide: the endpoint is platform-admin only, like every ops/* panel.
//   last_run_at   the newest worker.heartbeat event (0 = never). The page shows red after 10 minutes.
//   accounts_on   how many accounts have communication switched on
//   pipes         each pipe's kind, how many accounts switched it on, and its failed sends in 24 hours
//   counts_24h    opened / acted / acknowledged / escalated notices and failed_sends in the last 24 hours
//   failed_list   sends that failed, were not made good by a later ok attempt, and whose notice is still live
//   past_deadline notices still open or escalated after their deadline
//   nobody_acted  notices that went to the top of the chain and nobody acted
// Lists carry ids, states and times only: no message text, no address, no name. Every list is capped at 50.
// Times are epoch ms in plain variables (a where clause cannot call filters, CLAUDE.md).
function "communication/health_panel" {
  input {
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $since_24h {
      value = $now_ms - 86400000
    }

    var $since_7d {
      value = $now_ms - 604800000
    }

    var $list_cap {
      value = 50
    }

    // ── the worker's heartbeat ───────────────────────────────────────────────
    db.query event_log {
      where = $db.event_log.feature == "comm" && $db.event_log.step == "worker.heartbeat"
      sort = {event_log.id: "desc"}
      return = {type: "single"}
    } as $beat

    var $last_run_at {
      value = ($beat|get:"created_at":0) ?? 0
    }

    var $last_outcome {
      value = ($beat|get:"outcome":"") ?? ""
    }

    // ── switched on / off ────────────────────────────────────────────────────
    db.query comm_setting {
      where = $db.comm_setting.enabled == true
      return = {type: "count"}
    } as $accounts_on

    // ── the pipes ────────────────────────────────────────────────────────────
    function.run "communication/pipe_kinds" {
      input = {}
    } as $kinds

    var $pipes {
      value = []
    }

    foreach ($kinds.kinds) {
      each as $k {
        db.query comm_channel {
          where = $db.comm_channel.channel_kind == $k.kind && $db.comm_channel.enabled == true
          return = {type: "count"}
        } as $on_count

        db.query notification_delivery {
          where = $db.notification_delivery.channel_kind == $k.kind && $db.notification_delivery.result == "failed" && $db.notification_delivery.created_at >= $since_24h
          return = {type: "count"}
        } as $failed_24h

        array.push $pipes {
          value = {}|set:"kind":$k.kind|set:"label":$k.label|set:"always_on":$k.always_on|set:"accounts_on":$on_count|set:"failed_24h":$failed_24h
        }
      }
    }

    // ── 24-hour counts ───────────────────────────────────────────────────────
    db.query notification {
      where = $db.notification.created_at >= $since_24h
      return = {type: "count"}
    } as $opened

    db.query notification {
      where = $db.notification.state == "acted" && $db.notification.closed_at >= $since_24h
      return = {type: "count"}
    } as $acted

    db.query notification {
      where = $db.notification.state == "acknowledged" && $db.notification.closed_at >= $since_24h
      return = {type: "count"}
    } as $acknowledged

    db.query notification {
      where = $db.notification.escalation_level > 0 && $db.notification.created_at >= $since_24h
      return = {type: "count"}
    } as $escalated

    db.query notification_delivery {
      where = $db.notification_delivery.result == "failed" && $db.notification_delivery.created_at >= $since_24h
      return = {type: "count"}
    } as $failed_sends

    // ── failed sends nobody has made good (Try again works on these) ─────────
    db.query notification_delivery {
      where = $db.notification_delivery.result == "failed" && $db.notification_delivery.created_at >= $since_7d
      sort = {notification_delivery.id: "desc"}
      return = {type: "list"}
    } as $failed_rows

    var $failed_list {
      value = []
    }

    foreach ($failed_rows) {
      each as $f {
        db.query notification_delivery {
          where = $db.notification_delivery.notification_id == $f.notification_id && $db.notification_delivery.channel_kind == $f.channel_kind && $db.notification_delivery.id > $f.id && $db.notification_delivery.result == "ok"
          return = {type: "count"}
        } as $later_ok

        // Only sends whose notice is still open or escalated: Try again refuses a closed notice (E-COMM-031),
        // so listing those would offer a button that can only fail (Opus review).
        db.query notification {
          where = $db.notification.id == $f.notification_id && ($db.notification.state == "open" || $db.notification.state == "escalated")
          return = {type: "count"}
        } as $notice_live

        var $still_failed {
          value = ($later_ok == 0) && ($notice_live > 0)
        }

        conditional {
          if ($still_failed) {
            array.push $failed_list {
              value = {}|set:"notification_id":$f.notification_id|set:"account_id":$f.account_id|set:"channel_kind":$f.channel_kind|set:"attempt":$f.attempt|set:"at":$f.created_at|set:"reason":$f.reason
            }
          }
        }
      }
    }

    // ── open past deadline, and nobody acted ─────────────────────────────────
    db.query notification {
      where = ($db.notification.state == "open" || $db.notification.state == "escalated") && $db.notification.deadline_at > 0 && $db.notification.deadline_at < $now_ms
      sort = {notification.id: "desc"}
      return = {type: "list"}
    } as $late_rows

    var $past_deadline {
      value = []
    }

    foreach ($late_rows) {
      each as $p {
        conditional {
          if (($past_deadline|count) < $list_cap) {
            array.push $past_deadline {
              value = {}|set:"notification_id":$p.id|set:"account_id":$p.account_id|set:"work_item_id":$p.work_item_id|set:"recipient_user_id":$p.recipient_user_id|set:"state":$p.state|set:"urgency":$p.urgency|set:"deadline_at":$p.deadline_at
            }
          }
        }
      }
    }

    db.query notification {
      where = $db.notification.nobody_acted == true && $db.notification.state == "escalated"
      sort = {notification.id: "desc"}
      return = {type: "list"}
    } as $nobody_rows

    var $nobody_acted {
      value = []
    }

    foreach ($nobody_rows) {
      each as $q {
        conditional {
          if (($nobody_acted|count) < $list_cap) {
            array.push $nobody_acted {
              value = {}|set:"notification_id":$q.id|set:"account_id":$q.account_id|set:"work_item_id":$q.work_item_id|set:"recipient_user_id":$q.recipient_user_id|set:"urgency":$q.urgency|set:"deadline_at":$q.deadline_at
            }
          }
        }
      }
    }

    var $counts {
      value = {}|set:"opened":$opened|set:"acted":$acted|set:"acknowledged":$acknowledged|set:"escalated":$escalated|set:"failed_sends":$failed_sends
    }

    var $failed_shown {
      value = $failed_list|slice:0:$list_cap
    }
  }

  response = {
    now_at       : $now_ms
    last_run_at  : $last_run_at
    last_outcome : $last_outcome
    accounts_on  : $accounts_on
    pipes        : $pipes
    counts_24h   : $counts
    failed_list  : $failed_shown
    past_deadline: $past_deadline
    nobody_acted : $nobody_acted
  }
}
