// COMM-1 story 07 - worker part: an outside send that FAILED is tried again after 1, then 5, then 15 minutes (the
// 1st, 2nd and 3rd retry), and after the 3rd retry fails it is marked "gave up" (comm.delivery.gave_up, once). Only
// pipes whose registry entry says auto_retry (communication/pipe_kinds) are retried; the core names no pipe.
// Each retry is the same single-attempt function an admin's Try again uses (communication/retry_delivery): it
// claims the next attempt number BEFORE sending, so two workers racing never send twice, and it refuses a notice
// that is already closed. The in-app notice is never touched. At most 20 sends are retried per run.
// Only the NEWEST attempt of a send can be retried (a failed attempt with a later attempt is history).
function "communication/worker_retry_sends" {
  input {
    text correlation_id?
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $since {
      value = $now_ms - 7200000
    }

    var $per_run {
      value = 20
    }

    var $zero {
      value = 0
    }

    function.run "communication/pipe_kinds" {
      input = {}
    } as $registry

    var $retry_kinds {
      value = ["-"]
    }

    foreach ($registry.kinds) {
      each as $rk {
        conditional {
          if ($rk.auto_retry == true) {
            array.push $retry_kinds {
              value = $rk.kind
            }
          }
        }
      }
    }

    // Held sends (quiet hours): released for any outside pipe once quiet hours are over for that account.
    var $since_held {
      value = $now_ms - 172800000
    }

    db.query notification_delivery {
      where = $db.notification_delivery.channel_kind != "in_app" && $db.notification_delivery.result == "held" && $db.notification_delivery.created_at >= $since_held
      sort = {notification_delivery.id: "asc"}
      return = {type: "list"}
    } as $held

    var $released {
      value = 0
    }

    foreach ($held) {
      each as $h {
        db.query notification_delivery {
          where = $db.notification_delivery.notification_id == $h.notification_id && $db.notification_delivery.channel_kind == $h.channel_kind && $db.notification_delivery.id > $h.id
          return = {type: "count"}
        } as $held_newer

        db.query notification {
          where = $db.notification.id == $h.notification_id
          return = {type: "single"}
          output = ["id", "urgency"]
        } as $hn

        var $h_urgency {
          value = ($hn|get:"urgency":"") ?? ""
        }

        function.run "communication/policy_for" {
          input = {account_id: $h.account_id}
        } as $h_policy

        function.run "communication/is_quiet" {
          input = {now_ms: $now_ms, tz: $h_policy.timezone, from_time: $h_policy.quiet_from, to_time: $h_policy.quiet_to, urgency: $h_urgency}
        } as $h_quiet

        var $release {
          value = ($held_newer == 0) && ($h_quiet.quiet == false) && ($released < $per_run)
        }

        conditional {
          if ($release) {
            try_catch {
              try {
                group {
                  stack {
                    function.run "communication/retry_delivery" {
                      input = {account_id: $h.account_id, notification_id: $h.notification_id, channel_kind: $h.channel_kind, viewer_user_id: $zero, correlation_id: $input.correlation_id}
                    } as $_sent_held
                  }
                }
              }

              catch {
                var $_held_ignored {
                  value = 0
                }
              }
            }
          }
        }

        var.update $released {
          value = $released + ($release|to_int)
        }
      }
    }

    db.query notification_delivery {
      where = $db.notification_delivery.channel_kind in $retry_kinds && $db.notification_delivery.result == "failed" && $db.notification_delivery.created_at >= $since
      sort = {notification_delivery.id: "asc"}
      return = {type: "list"}
    } as $failed

    var $retried {
      value = 0
    }

    var $gave_up {
      value = 0
    }

    foreach ($failed) {
      each as $f {
        db.query notification_delivery {
          where = $db.notification_delivery.notification_id == $f.notification_id && $db.notification_delivery.channel_kind == $f.channel_kind && $db.notification_delivery.id > $f.id
          return = {type: "count"}
        } as $newer

        var $is_latest {
          value = ($newer == 0)
        }

        var $a {
          value = $f.attempt
        }

        var $age_ms {
          value = $now_ms - $f.created_at
        }

        var $is1 {
          value = ($a == 1)|to_int
        }

        var $is2 {
          value = ($a == 2)|to_int
        }

        var $is3 {
          value = ($a == 3)|to_int
        }

        var $wait_ms {
          value = ($is1 * 60000) + ($is2 * 300000) + ($is3 * 900000)
        }

        var $retryable {
          value = $is_latest && (($is1 + $is2 + $is3) > 0)
        }

        var $due {
          value = $retryable && ($age_ms >= $wait_ms) && ($retried < $per_run)
        }

        var $exhausted {
          value = $is_latest && ($a >= 4)
        }

        conditional {
          if ($due) {
            try_catch {
              try {
                group {
                  stack {
                    function.run "communication/retry_delivery" {
                      input = {account_id: $f.account_id, notification_id: $f.notification_id, channel_kind: $f.channel_kind, viewer_user_id: $zero, correlation_id: $input.correlation_id}
                    } as $_again
                  }
                }
              }

              catch {
                var $_ignored {
                  value = 0
                }
              }
            }
          }
        }

        var.update $retried {
          value = $retried + ($due|to_int)
        }

        conditional {
          if ($exhausted) {
            db.query event_log {
              where = $db.event_log.feature == "comm" && $db.event_log.step == "delivery.gave_up" && $db.event_log.entity_type == "notification" && $db.event_log.entity_id == $f.notification_id
              return = {type: "count"}
            } as $already_logged

            conditional {
              if ($already_logged == 0) {
                function.run "ops/log_event" {
                  input = {
                    feature       : "comm"
                    step          : "delivery.gave_up"
                    outcome       : "failure"
                    severity      : "warn"
                    account_id    : $f.account_id
                    entity_type   : "notification"
                    entity_id     : $f.notification_id
                    correlation_id: $input.correlation_id
                    message       : "A pipe could not deliver after the automatic retries. An admin can press Try again on the Health page."
                    metadata      : {channel_kind: $f.channel_kind, attempts: $a}
                  }
                } as $_gave_up_logged

                var.update $gave_up {
                  value = $gave_up + 1
                }
              }
            }
          }
        }
      }
    }
  }

  response = {retried: $retried, gave_up: $gave_up, released: $released}
}
