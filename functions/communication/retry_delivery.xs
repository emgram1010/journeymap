// COMM-1 story 09 - Try again on ONE failed send. Makes exactly one new attempt on that pipe and records it as a
// new notification_delivery row with the next attempt number (the notification itself is never edited). Pressing
// it twice never sends twice: the unique index on (notification, pipe, attempt) refuses a second row with the same
// number, and a send that already has a later ok attempt is refused (E-COMM-031). The address and the pipe's own
// destination are read here from the account's records; the caller supplies neither. Scoped by account (a
// notification of another account is "not found", E-COMM-030). Logs delivery.retry_requested.
// Opus review fixes:
//   - The attempt is CLAIMED before anything is sent: the new row is added first (result "sending") and the unique
//     index refuses a second press with the same number BEFORE it reaches the pipe. Adding the row after the send
//     (the first version) let two quick presses both send, the index only refusing the second record.
//   - A closed notice (acted, acknowledged, cancelled, expired) is never sent again (E-COMM-031): a late
//     "Needs you" for work already done is worse than none.
//   - The pipe must still be switched on for the account and the person must still have an address on it, the
//     same rule communication/deliver uses for a first send (E-COMM-032 otherwise).
function "communication/retry_delivery" {
  input {
    int account_id filters=min:1
    int notification_id filters=min:1
    text channel_kind filters=trim
    int viewer_user_id?
    text correlation_id?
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

    var $is_live {
      value = ($n.state == "open") || ($n.state == "escalated")
    }

    var $closed_msg {
      value = "This notice is already closed, so it is not sent again. (E-COMM-" ~ "031)"
    }

    precondition ($is_live) {
      error_type = "inputerror"
      error = $closed_msg
    }

    var $is_in_app {
      value = ($input.channel_kind == "in_app")
    }

    var $in_app_msg {
      value = "The in-app notice is always delivered; there is nothing to send again. (E-COMM-" ~ "032)"
    }

    precondition ($is_in_app == false) {
      error_type = "inputerror"
      error = $in_app_msg
    }

    db.query notification_delivery {
      where = $db.notification_delivery.notification_id == $input.notification_id && $db.notification_delivery.channel_kind == $input.channel_kind
      sort = {notification_delivery.id: "desc"}
      return = {type: "single"}
    } as $last

    var $last_attempt {
      value = ($last|get:"attempt":0) ?? 0
    }

    var $last_result {
      value = ($last|get:"result":"") ?? ""
    }

    var $already_msg {
      value = "That send is not failed any more, so there is nothing to try again. (E-COMM-" ~ "032)"
    }

    // A held send (quiet hours) is released the same way as a failed one is tried again.
    precondition ($last_result == "failed" || $last_result == "held") {
      error_type = "inputerror"
      error = $already_msg
    }

    var $next_attempt {
      value = $last_attempt + 1
    }

    db.query comm_address {
      where = $db.comm_address.account_id == $input.account_id && $db.comm_address.user_id == $n.recipient_user_id && $db.comm_address.channel_kind == $input.channel_kind
      return = {type: "single"}
    } as $addr_row

    var $addr {
      value = ($addr_row|get:"address":"") ?? ""
    }

    db.query comm_topic_route {
      where = $db.comm_topic_route.account_id == $input.account_id && $db.comm_topic_route.channel_kind == $input.channel_kind && $db.comm_topic_route.topic == $n.topic
      return = {type: "single"}
    } as $route_row

    var $route_destination {
      value = ($route_row|get:"destination":"") ?? ""
    }

    // TEAM-1 story 03: the same order as communication/deliver (a test keeps the two in step): the team's own place
    // when the rule named a team, then the topic route, then the person's own address.
    function.run "team/place_for_notification" {
      input = {notification_id: $input.notification_id}
    } as $team_place

    var $team_place_id {
      value = $team_place.team_id
    }

    db.query team_destination {
      where = $db.team_destination.team_id == $team_place_id && $db.team_destination.channel_kind == $input.channel_kind
      return = {type: "single"}
    } as $team_dest_row

    var $team_destination {
      value = ($team_dest_row|get:"destination":"") ?? ""
    }

    var $destination {
      value = ($team_destination != "") ? $team_destination : $route_destination
    }

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == $input.channel_kind && $db.comm_channel.enabled == true
      return = {type: "count"}
    } as $pipe_on

    var $can_send {
      value = ($pipe_on > 0) && (($addr != "") || ($destination != ""))
    }

    var $recorded_to {
      value = ($destination != "") ? $destination : $addr
    }

    var $cannot_msg {
      value = "That pipe is switched off for this account, or this person has no address on it now. Fix it in Settings > Channels, then try again. (E-COMM-" ~ "032)"
    }

    precondition ($can_send) {
      error_type = "inputerror"
      error = $cannot_msg
    }

    // Claim the attempt number BEFORE sending: a second press with the same number is refused by the unique index
    // here, so it never reaches the pipe.
    var $claimed {
      value = false
    }

    var $claim_id {
      value = 0
    }

    try_catch {
      try {
        group {
          stack {
            db.add notification_delivery {
              data = {
                account_id     : $input.account_id
                notification_id: $input.notification_id
                channel_kind   : $input.channel_kind
                address        : $recorded_to
                attempt        : $next_attempt
                result         : "sending"
                external_id    : ""
                reason         : ""
              }
            } as $claim_row

            var.update $claimed {
              value = true
            }

            var.update $claim_id {
              value = $claim_row.id
            }
          }
        }
      }

      catch {
        var.update $claimed {
          value = false
        }
      }
    }

    var $twice_msg {
      value = "Try again was already pressed for this send; it was sent once. (E-COMM-" ~ "032)"
    }

    precondition ($claimed) {
      error_type = "inputerror"
      error = $twice_msg
    }

    function.run "communication/notice_view" {
      input = {notification_id: $input.notification_id}
    } as $v

    var $title {
      value = "Needs you: " ~ $v.job_title
    }

    var $actions {
      value = ["acknowledge"]
    }

    var $envelope {
      value = {}|set:"notification_id":$v.id|set:"title":$title|set:"body":$v.message|set:"link":$v.link|set:"reply_options":$actions|set:"topic":$v.topic|set:"urgency":$v.urgency|set:"expected_action":$v.expected_action|set:"deadline_at":$v.deadline_at|set:"destination":$destination
    }

    var $answer {
      value = {ok: false, message_id: "", reason: "The pipe did not answer."}
    }

    try_catch {
      try {
        group {
          stack {
            function.run "communication/pipe/dispatch" {
              input = {kind: $input.channel_kind, envelope: $envelope, address: $addr, account_id: $input.account_id}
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

    db.patch notification_delivery {
      field_name = "id"
      field_value = $claim_id
      data = {result: $result, external_id: $answer.message_id, reason: $answer.reason}
    } as $_row

    var $log_outcome {
      value = ($result == "ok") ? "success" : "failure"
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "delivery.retry_requested"
        outcome       : $log_outcome
        severity      : "info"
        user_id       : $input.viewer_user_id
        account_id    : $input.account_id
        entity_type   : "notification"
        entity_id     : $input.notification_id
        correlation_id: $input.correlation_id
        message       : "An admin pressed Try again on a failed send."
        metadata      : {channel_kind: $input.channel_kind, attempt: $next_attempt, result: $result}
      }
    } as $_logged
  }

  response = {notification_id: $input.notification_id, channel_kind: $input.channel_kind, attempt: $next_attempt, result: $result}
}
