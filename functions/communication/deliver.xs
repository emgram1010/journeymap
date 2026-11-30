// COMM-1 story 06 - delivers ONE notification. In-app first, always: the notice is the notification row, so
// the person has it whatever else happens. Then each outside pipe the account has switched on where this
// person has an address. Every attempt on every pipe writes a notification_delivery row (pipe, address used,
// result, the pipe's own message id). Outside failures never touch the in-app notice.
//
// Decisions are traced (written once each, communication/write_trace):
//   R-06  an outside pipe is connected and this person has an address on none of them: in-app notice only
//   R-09  a pipe refused or failed: in-app notice still delivered
// A topic with a route on a pipe (comm_topic_route) sends that pipe's `destination` in the envelope; the pipe
// decides what to do with it. Pipes are called ONLY through communication/pipe/dispatch, with the kind as
// plain data, so this file never names one (T-COMM-06-8).
// TEAM-1 story 03: when the rule named a team (team/place_for_notification), the team's own place on a pipe
// (team_destination) is used first, then the topic route, then the person's own address. The person's address,
// when there is one, still only mentions them in that place.
// Called by communication/open_notification inside try_catch: a failure here never fails the matcher.
// Story 07 review: the account's policy now applies to OUTSIDE pipes (never to the in-app notice):
//   quiet hours  urgency today / this week inside quiet hours: the send is HELD (row result "held", trace R-07);
//                the worker sends it when quiet hours end (communication/worker_retry_sends). Urgency now: never held.
//   hourly cap   the person already got the cap of outside sends in the last hour: not sent outside (row "capped",
//                trace R-11); it is waiting in their in-app list. Urgency now is exempt.
function "communication/deliver" {
  input {
    int notification_id filters=min:1
    text correlation_id?
  }

  stack {
    var $zero {
      value = 0
    }

    function.run "communication/notice_view" {
      input = {notification_id: $input.notification_id}
    } as $v

    var $actions {
      value = ["acknowledge"]
    }

    var $title {
      value = "Needs you: " ~ $v.job_title
    }

    var $trace_ref {
      value = "notification:" ~ ($v.id|to_text)
    }

    var $envelope {
      value = {}|set:"notification_id":$v.id|set:"title":$title|set:"body":$v.message|set:"link":$v.link|set:"reply_options":$actions|set:"topic":$v.topic|set:"urgency":$v.urgency|set:"expected_action":$v.expected_action|set:"deadline_at":$v.deadline_at|set:"destination":""
    }

    // TEAM-1 story 03: which team the rule named, if any (0 when none, or for an escalation).
    function.run "team/place_for_notification" {
      input = {notification_id: $v.id}
    } as $team_place

    var $team_place_id {
      value = $team_place.team_id
    }

    // ── in-app: always ───────────────────────────────────────────────────────
    db.query notification_delivery {
      where = $db.notification_delivery.notification_id == $v.id && $db.notification_delivery.channel_kind == "in_app"
      return = {type: "count"}
    } as $in_app_prior

    var $in_app_attempt {
      value = $in_app_prior + 1
    }

    function.run "communication/pipe/dispatch" {
      input = {kind: "in_app", envelope: $envelope, address: "", account_id: $v.account_id}
    } as $in_app_answer

    var $in_app_result {
      value = $in_app_answer.ok ? "ok" : "failed"
    }

    db.add notification_delivery {
      data = {
        account_id     : $v.account_id
        notification_id: $v.id
        channel_kind   : "in_app"
        address        : ""
        attempt        : $in_app_attempt
        result         : $in_app_result
        external_id    : $in_app_answer.message_id
        reason         : $in_app_answer.reason
      }
    } as $_in_app_row

    // ── outside pipes the account switched on ────────────────────────────────
    db.query comm_channel {
      where = $db.comm_channel.account_id == $v.account_id && $db.comm_channel.enabled == true
      sort = {id: "asc"}
      return = {type: "list"}
    } as $channels

    // ── the account's policy, once: quiet hours and the hourly cap (outside pipes only) ──
    function.run "communication/policy_for" {
      input = {account_id: $v.account_id}
    } as $policy

    var $now_ms {
      value = now|to_int
    }

    function.run "communication/is_quiet" {
      input = {now_ms: $now_ms, tz: $policy.timezone, from_time: $policy.quiet_from, to_time: $policy.quiet_to, urgency: $v.urgency}
    } as $quiet

    var $hour_ago {
      value = $now_ms - 3600000
    }

    db.query notification {
      where = $db.notification.recipient_user_id == $v.recipient_user_id && $db.notification.account_id == $v.account_id && $db.notification.created_at >= $hour_ago
      return = {type: "list"}
      output = ["id"]
    } as $recent_notices

    var $recent_ids {
      value = [-1]
    }

    foreach ($recent_notices) {
      each as $rn {
        array.push $recent_ids {
          value = $rn.id
        }
      }
    }

    db.query notification_delivery {
      where = $db.notification_delivery.notification_id in $recent_ids && $db.notification_delivery.channel_kind != "in_app" && $db.notification_delivery.result == "ok" && $db.notification_delivery.created_at >= $hour_ago
      return = {type: "count"}
    } as $sent_last_hour

    var $is_now {
      value = ($v.urgency == "now")
    }

    var $hold_all {
      value = ($quiet.quiet == true) && ($is_now == false)
    }

    var $cap_all {
      value = ($hold_all == false) && ($is_now == false) && ($sent_last_hour >= $policy.hourly_cap)
    }

    var $outside_count {
      value = 0
    }

    var $addressed_count {
      value = 0
    }

    var $sent_ok_count {
      value = 0
    }

    var $failed_count {
      value = 0
    }

    foreach ($channels) {
      each as $ch {
        var $is_outside {
          value = ($ch.channel_kind != "in_app")
        }

        var.update $outside_count {
          value = $outside_count + ($is_outside|to_int)
        }

        db.query comm_address {
          where = $db.comm_address.account_id == $v.account_id && $db.comm_address.user_id == $v.recipient_user_id && $db.comm_address.channel_kind == $ch.channel_kind
          return = {type: "single"}
        } as $addr_row

        var $addr {
          value = $addr_row|get:"address":""
        }

        // A route for this topic on this pipe names a destination. Story 07 (carried over from story 06's
        // review): a routed topic is sent to its destination WITH OR WITHOUT a personal address (the address, when
        // there is one, only mentions the person); the delivery row records the destination actually used; the
        // person's own address is used only when the topic has no route.
        db.query comm_topic_route {
          where = $db.comm_topic_route.account_id == $v.account_id && $db.comm_topic_route.channel_kind == $ch.channel_kind && $db.comm_topic_route.topic == $v.topic
          return = {type: "single"}
        } as $route_row

        var $route_destination {
          value = ($route_row|get:"destination":"") ?? ""
        }

        db.query team_destination {
          where = $db.team_destination.team_id == $team_place_id && $db.team_destination.channel_kind == $ch.channel_kind
          return = {type: "single"}
        } as $team_dest_row

        var $team_destination {
          value = ($team_dest_row|get:"destination":"") ?? ""
        }

        var $destination {
          value = ($team_destination != "") ? $team_destination : $route_destination
        }

        var $has_target {
          value = $is_outside && (($addr != "") || ($destination != ""))
        }

        var $recorded_to {
          value = ($destination != "") ? $destination : $addr
        }

        var.update $addressed_count {
          value = $addressed_count + ($has_target|to_int)
        }

        var $send_now {
          value = $has_target && ($hold_all == false) && ($cap_all == false)
        }

        var $hold_here {
          value = $has_target && $hold_all
        }

        var $cap_here {
          value = $has_target && $cap_all
        }

        conditional {
          if ($hold_here || $cap_here) {
            db.query notification_delivery {
              where = $db.notification_delivery.notification_id == $v.id && $db.notification_delivery.channel_kind == $ch.channel_kind
              return = {type: "count"}
            } as $prior_kept

            var $kept_attempt {
              value = $prior_kept + 1
            }

            var $kept_result {
              value = $hold_here ? "held" : "capped"
            }

            var $kept_reason {
              value = $hold_here ? "Held for quiet hours. It is sent when they end." : "The hourly limit was reached. It is waiting in the in-app list."
            }

            var $kept_code {
              value = $hold_here ? "R-07" : "R-11"
            }

            db.add notification_delivery {
              data = {
                account_id     : $v.account_id
                notification_id: $v.id
                channel_kind   : $ch.channel_kind
                address        : $recorded_to
                attempt        : $kept_attempt
                result         : $kept_result
                external_id    : ""
                reason         : $kept_reason
              }
            } as $_kept_row

            var $kept_trace_ref {
              value = $trace_ref ~ ":" ~ $ch.channel_kind
            }

            function.run "communication/write_trace" {
              input = {
                account_id       : $v.account_id
                trigger_event_id : $kept_trace_ref
                trigger          : ""
                work_item_id     : $v.job_id
                work_task_id     : $v.work_task_id
                stage_key        : $v.stage_key
                rule_key         : $v.rule_key
                recipient_user_id: $v.recipient_user_id
                reason           : $kept_code
                notification_id  : $v.id
                detail           : $ch.channel_kind
              }
            } as $_t_kept
          }
        }

        conditional {
          if ($send_now) {
            var $ch_envelope {
              value = $envelope|set:"destination":$destination
            }

            db.query notification_delivery {
              where = $db.notification_delivery.notification_id == $v.id && $db.notification_delivery.channel_kind == $ch.channel_kind
              return = {type: "count"}
            } as $prior

            var $attempt {
              value = $prior + 1
            }

            var $answer {
              value = {ok: false, message_id: "", reason: "The pipe did not answer."}
            }

            try_catch {
              try {
                group {
                  stack {
                    function.run "communication/pipe/dispatch" {
                      input = {kind: $ch.channel_kind, envelope: $ch_envelope, address: $addr, account_id: $v.account_id}
                    } as $dispatched

                    var.update $answer {
                      value = $dispatched
                    }
                  }
                }
              }

              catch {
                var.update $answer {
                  value = {ok: false, message_id: "", reason: "The pipe raised an error."}
                }
              }
            }

            var $result {
              value = $answer.ok ? "ok" : "failed"
            }

            db.add notification_delivery {
              data = {
                account_id     : $v.account_id
                notification_id: $v.id
                channel_kind   : $ch.channel_kind
                address        : $recorded_to
                attempt        : $attempt
                result         : $result
                external_id    : $answer.message_id
                reason         : $answer.reason
              }
            } as $_row

            var $did_ok {
              value = ($answer.ok == true)
            }

            var $did_fail {
              value = ($answer.ok == false)
            }

            // One R-09 line PER PIPE (write_trace dedups on event + rule + reason + person, so the pipe is in
            // the event key): a second failing pipe is named too (Opus review).
            var $pipe_trace_ref {
              value = $trace_ref ~ ":" ~ $ch.channel_kind
            }

            var.update $sent_ok_count {
              value = $sent_ok_count + ($did_ok|to_int)
            }

            var.update $failed_count {
              value = $failed_count + ($did_fail|to_int)
            }

            conditional {
              if ($did_fail) {
                function.run "communication/write_trace" {
                  input = {
                    account_id       : $v.account_id
                    trigger_event_id : $pipe_trace_ref
                    trigger          : ""
                    work_item_id     : $v.job_id
                    work_task_id     : $v.work_task_id
                    stage_key        : $v.stage_key
                    rule_key         : $v.rule_key
                    recipient_user_id: $v.recipient_user_id
                    reason           : "R-09"
                    notification_id  : $v.id
                    detail           : $ch.channel_kind
                  }
                } as $_t_failed

                function.run "ops/log_event" {
                  input = {
                    feature       : "comm"
                    step          : "delivery.failed"
                    outcome       : "failure"
                    severity      : "warn"
                    user_id       : $zero
                    account_id    : $v.account_id
                    entity_type   : "notification"
                    entity_id     : $v.id
                    correlation_id: $input.correlation_id
                    message       : "A pipe could not deliver. The in-app notice is unaffected."
                    metadata      : {channel_kind: $ch.channel_kind, attempt: $attempt, reason: $answer.reason}
                  }
                } as $_failed_logged
              }

              else {
                function.run "ops/log_event" {
                  input = {
                    feature       : "comm"
                    step          : "delivery.sent"
                    outcome       : "success"
                    severity      : "info"
                    user_id       : $zero
                    account_id    : $v.account_id
                    entity_type   : "notification"
                    entity_id     : $v.id
                    correlation_id: $input.correlation_id
                    message       : "Notification delivered on a pipe."
                    metadata      : {channel_kind: $ch.channel_kind, attempt: $attempt}
                  }
                } as $_sent_logged
              }
            }
          }
        }
      }
    }

    // R-06: an outside pipe is connected but this person has an address on none of them.
    var $no_address {
      value = ($outside_count > 0) && ($addressed_count == 0)
    }

    conditional {
      if ($no_address) {
        function.run "communication/write_trace" {
          input = {
            account_id       : $v.account_id
            trigger_event_id : $trace_ref
            trigger          : ""
            work_item_id     : $v.job_id
            work_task_id     : $v.work_task_id
            stage_key        : $v.stage_key
            rule_key         : $v.rule_key
            recipient_user_id: $v.recipient_user_id
            reason           : "R-06"
            notification_id  : $v.id
            detail           : "no address on any outside pipe"
          }
        } as $_t_no_address
      }
    }
  }

  response = {in_app: $in_app_result, outside_connected: $outside_count, addressed: $addressed_count, sent_ok: $sent_ok_count, failed: $failed_count, no_address: $no_address, held: $hold_all, capped: $cap_all}
}
