// COMM-1 story 07 - posts ONE notification to Slack. It decides nothing: communication/deliver chose the pipe,
// the person's address and (if the topic has a route) the destination; this only turns the generic envelope into a
// Slack message and posts it.
//   destination  envelope.destination = a Slack channel id (from a topic route). Empty = a direct message to the
//                person's address (a Slack user id): conversations.open, then post in that conversation.
//   mention      in a channel the recipient is mentioned (<@id>) when the person has an address.
//   thread       the latest earlier Slack message for the SAME JOB in the SAME destination, if any, is the thread:
//                the new message is a reply to it. One thread per job per destination.
//   body         built from the envelope only (title, the rendered message, what to do, the deadline, the link):
//                ids and plain words; nothing else is read, so no customer detail can be added here.
// Returns {ok, message_id, reason}. message_id = "slack:<channel>:<message ts>:<thread ts>" (story 12 needs it for
// replies). A failure's reason is plain words; Slack's own error code is not a secret and is shown after "Slack said:".
function "communication/pipe/slack/send" {
  input {
    int account_id filters=min:1
    json envelope
    text address?
    text correlation_id?
  }

  stack {
    var $notification_id {
      value = $input.envelope|get:"notification_id":0
    }

    var $destination {
      value = ($input.envelope|get:"destination":"") ?? ""
    }

    var $person {
      value = ($input.address ?? "")
    }

    var $title {
      value = ($input.envelope|get:"title":"") ?? ""
    }

    var $message {
      value = ($input.envelope|get:"body":"") ?? ""
    }

    var $link {
      value = ($input.envelope|get:"link":"") ?? ""
    }

    var $action {
      value = ($input.envelope|get:"expected_action":"") ?? ""
    }

    var $deadline_ms {
      value = ($input.envelope|get:"deadline_at":0) ?? 0
    }

    var $answer {
      value = {ok: false, message_id: "", reason: "Slack did not answer."}
    }

    // ── where does it go: a routed channel, else the person's own conversation ──
    var $channel {
      value = $destination
    }

    var $fail {
      value = ""
    }

    var $reconnect {
      value = false
    }

    conditional {
      if ($destination == "" && $person == "") {
        var.update $fail {
          value = "no_target"
        }
      }

      elseif ($destination == "") {
        var $open_body {
          value = {}|set:"users":$person
        }

        function.run "communication/pipe/slack/call" {
          input = {account_id: $input.account_id, method: "conversations.open", body: $open_body, query: "", http: "POST", correlation_id: $input.correlation_id}
        } as $opened

        var $opened_channel {
          value = ($opened.result|get:"channel":{})
        }

        var $dm_id {
          value = ($opened_channel|get:"id":"") ?? ""
        }

        conditional {
          if ($opened.ok && $dm_id != "") {
            var.update $channel {
              value = $dm_id
            }
          }

          else {
            var.update $fail {
              value = ($opened.error != "") ? $opened.error : "dm_failed"
            }

            var.update $reconnect {
              value = $opened.needs_reconnect
            }
          }
        }
      }
    }

    // ── the thread: the latest earlier Slack message for this job in this channel ──
    var $thread_ts {
      value = ""
    }

    var $job_id {
      value = 0
    }

    conditional {
      if ($notification_id > 0 && $fail == "") {
        db.query notification {
          where = $db.notification.id == $notification_id
          return = {type: "single"}
          output = ["id", "work_item_id"]
        } as $this_notice

        var.update $job_id {
          value = ($this_notice|get:"work_item_id":0) ?? 0
        }
      }
    }

    conditional {
      if ($job_id > 0) {
        db.query notification {
          where = $db.notification.work_item_id == $job_id && $db.notification.id != $notification_id
          sort = {notification.id: "desc"}
          return = {type: "list"}
          output = ["id"]
        } as $job_notices

        var $job_notice_ids {
          value = [-1]
        }

        foreach ($job_notices) {
          each as $jn {
            conditional {
              if (($job_notice_ids|count) < 60) {
                array.push $job_notice_ids {
                  value = $jn.id
                }
              }
            }
          }
        }

        db.query notification_delivery {
          where = $db.notification_delivery.notification_id in $job_notice_ids && $db.notification_delivery.channel_kind == "slack" && $db.notification_delivery.result == "ok"
          sort = {notification_delivery.id: "desc"}
          return = {type: "list"}
          output = ["id", "external_id"]
        } as $earlier

        var $prefix {
          value = "slack:" ~ $channel ~ ":"
        }

        var $prefix_len {
          value = $prefix|strlen
        }

        foreach ($earlier) {
          each as $e {
            var $ext {
              value = $e.external_id ?? ""
            }

            var $head {
              value = $ext|substr:0:$prefix_len
            }

            var $same_place {
              value = ($head == $prefix)
            }

            // Every message of one job in one channel shares the same thread root, so any match gives it
            // (the condition reads only values built from the loop item).
            var $tail {
              value = $ext|substr:$prefix_len:200
            }

            var $parts {
              value = $tail|split:":"
            }

            var $parent_ts {
              value = $parts|last
            }

            conditional {
              if ($same_place) {
                var.update $thread_ts {
                  value = $parent_ts
                }
              }
            }
          }
        }
      }
    }

    // ── the words ──────────────────────────────────────────────────────────────
    var $mention {
      value = ($destination != "" && $person != "") ? ("<@" ~ $person ~ "> ") : ""
    }

    var $deadline_line {
      value = ""
    }

    conditional {
      if ($deadline_ms > 0) {
        var $deadline_text {
          value = $deadline_ms|format_timestamp:"Y-m-d H:i":"UTC"
        }

        var.update $deadline_line {
          value = "\nBy: " ~ $deadline_text ~ " UTC"
        }
      }
    }

    var $action_line {
      value = ($action != "") ? ("\nTo do: " ~ ($action|replace:"_":" ")) : ""
    }

    // The notice's link is relative (S-2: no token). Slack needs a full address: APP_BASE_URL (the live app's
    // address, an environment variable) is put in front when it is set; without it no extra line is added.
    var $app_base {
      value = ($env.APP_BASE_URL ?? "")|trim
    }

    var $is_relative {
      value = ($link|substr:0:1) == "/"
    }

    var $open_line {
      value = (($app_base != "") && $is_relative) ? ("\nOpen: " ~ $app_base ~ $link) : ""
    }

    var $text {
      value = $mention ~ "*" ~ $title ~ "*\n" ~ $message ~ $action_line ~ $deadline_line ~ $open_line
    }

    // ── post ───────────────────────────────────────────────────────────────────
    var $post_error {
      value = ""
    }

    var $posted_ts {
      value = ""
    }

    conditional {
      if ($fail == "") {
        var $post_body {
          value = {}|set:"channel":$channel|set:"text":$text|set:"unfurl_links":false
        }

        conditional {
          if ($thread_ts != "") {
            var.update $post_body {
              value = $post_body|set:"thread_ts":$thread_ts
            }
          }
        }

        function.run "communication/pipe/slack/call" {
          input = {account_id: $input.account_id, method: "chat.postMessage", body: $post_body, query: "", http: "POST", correlation_id: $input.correlation_id}
        } as $posted

        var.update $posted_ts {
          value = ($posted.result|get:"ts":"") ?? ""
        }

        var.update $post_error {
          value = $posted.error
        }

        var.update $reconnect {
          value = $posted.needs_reconnect
        }

        var $post_failed {
          value = ($posted.ok == false) || ($posted_ts == "")
        }

        conditional {
          if ($post_failed && $post_error == "") {
            var.update $post_error {
              value = "no_message_id"
            }
          }
        }
      }
    }

    var $problem {
      value = ($fail != "") ? $fail : $post_error
    }

    var $thread_for_id {
      value = ($thread_ts != "") ? $thread_ts : $posted_ts
    }

    var $new_message_id {
      value = "slack:" ~ $channel ~ ":" ~ $posted_ts ~ ":" ~ $thread_for_id
    }

    var $plain {
      value = ""
    }

    conditional {
      if ($problem == "") {
        var.update $plain {
          value = ""
        }
      }

      elseif ($problem == "not_connected") {
        var.update $plain {
          value = "Slack is not connected for this account."
        }
      }

      elseif ($problem == "no_target") {
        var.update $plain {
          value = "This person has no Slack address and the topic has no channel route."
        }
      }

      elseif ($reconnect) {
        var.update $plain {
          value = "Slack refused the saved key. An admin needs to reconnect Slack."
        }
      }

      elseif ($problem == "not_in_channel" || $problem == "channel_not_found") {
        var.update $plain {
          value = "The Emgram app is not in that channel. Invite it with /invite @Emgram, then try again."
        }
      }

      elseif ($problem == "users_not_found" || $problem == "user_not_found" || $problem == "cannot_dm_bot") {
        var.update $plain {
          value = "Slack could not find this person. Check their Slack address."
        }
      }

      elseif ($problem == "ratelimited") {
        var.update $plain {
          value = "Slack asked us to slow down. It will be tried again."
        }
      }

      elseif ($problem == "slack_unreachable") {
        var.update $plain {
          value = "Slack could not be reached."
        }
      }

      else {
        var.update $plain {
          value = "Slack said: " ~ $problem
        }
      }
    }

    var $ok {
      value = ($problem == "")
    }

    var $out_id {
      value = $ok ? $new_message_id : ""
    }
  }

  response = {ok: $ok, message_id: $out_id, reason: $plain}
}
