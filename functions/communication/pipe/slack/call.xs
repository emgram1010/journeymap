// COMM-1 story 07 - the ONE place the Slack key is opened and used. Opens the account's sealed key
// (comm_channel_secret, JWE, same pattern as copilot/login_open), calls one Slack Web API method, and hands back
// Slack's answer. The key is never returned, never logged, never put in the answer: it lives in a header only.
//   http "POST" sends `body` as JSON (chat.postMessage, conversations.open); "GET" appends `query` to the address
//   (conversations.list, users.list). Slack answers HTTP 200 with {ok: true|false, error: "..."}: the answer's
//   `ok` is Slack's own ok.
// A key Slack refuses (invalid_auth, token_revoked, account_inactive, not_authed, token_expired) means the pipe
// needs reconnecting: the channel row is switched off in the same call (sends stop at once), ONE
// comm.channel.needs_reconnect event is written (not one per message: only when the pipe was still on), and the
// answer says needs_reconnect: true.
// Never call this inside a `trace: true` run: a trace prints variable values, including the header.
function "communication/pipe/slack/call" {
  input {
    int account_id filters=min:1
    text method filters=trim
    json body?
    text query?
    text http?
    text correlation_id?
  }

  stack {
    db.query comm_channel_secret {
      where = $db.comm_channel_secret.account_id == $input.account_id && $db.comm_channel_secret.channel_kind == "slack"
      return = {type: "single"}
      output = ["id", "sealed_key"]
    } as $row

    var $sealed {
      value = ($row|get:"sealed_key":"") ?? ""
    }

    var $seal_key {
      value = $env.COPILOT_SECRET_KEY ?? ""
    }

    var $seal_key_ok {
      value = ($seal_key|strlen) >= 32
    }

    var $token {
      value = ""
    }

    var $open_error {
      value = ""
    }

    conditional {
      if ($sealed == "") {
        var.update $open_error {
          value = "not_connected"
        }
      }

      elseif ($seal_key_ok == false) {
        var.update $open_error {
          value = "seal_key_missing"
        }
      }

      else {
        try_catch {
          try {
            var.update $token {
              value = $sealed|jwe_decode:{}:$seal_key:"A256KW":"A256GCM"
            }
          }

          catch {
            var.update $open_error {
              value = "key_unreadable"
            }
          }
        }
      }
    }

    var $answer {
      value = {ok: false, error: $open_error, needs_reconnect: false, result: {}}
    }

    var $can_call {
      value = ($open_error == "") && (($token ?? "") != "")
    }

    conditional {
      if ($can_call) {
        var $auth_header {
          value = "Authorization: Bearer " ~ $token
        }

        var $verb {
          value = ($input.http == "GET") ? "GET" : "POST"
        }

        var $base {
          value = "https://slack.com/api/" ~ $input.method
        }

        var $url {
          value = (($input.query ?? "") != "") ? ($base ~ "?" ~ $input.query) : $base
        }

        var $headers {
          value = []|push:$auth_header|push:"Content-Type: application/json; charset=utf-8"
        }

        var $payload {
          value = $input.body ?? {}
        }

        try_catch {
          try {
            api.request {
              url = $url
              method = $verb
              params = $payload
              headers = $headers
            } as $reply

            var $res {
              value = $reply.response.result
            }

            var $res_ok {
              value = ($res.ok == true)
            }

            var $res_err {
              value = $res.error ?? ""
            }

            var.update $answer {
              value = {ok: $res_ok, error: $res_err, needs_reconnect: false, result: $res}
            }
          }

          catch {
            var.update $answer {
              value = {ok: false, error: "slack_unreachable", needs_reconnect: false, result: {}}
            }
          }
        }
      }
    }

    var $err_now {
      value = $answer.error
    }

    var $refused_list {
      value = ",invalid_auth,token_revoked,account_inactive,not_authed,token_expired,"
    }

    var $needle {
      value = "," ~ $err_now ~ ","
    }

    var $refused {
      value = $refused_list|contains:$needle
    }

    var $is_refused {
      value = ($err_now != "") && $refused
    }

    var $gone {
      value = ($open_error == "key_unreadable")
    }

    var $needs_reconnect {
      value = $is_refused || $gone
    }

    conditional {
      if ($needs_reconnect) {
        db.query comm_channel {
          where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == "slack" && $db.comm_channel.enabled == true
          return = {type: "single"}
          output = ["id"]
        } as $chan

        var $chan_id {
          value = ($chan|get:"id":0) ?? 0
        }

        conditional {
          if ($chan_id > 0) {
            db.patch comm_channel {
              field_name = "id"
              field_value = $chan_id
              data = {enabled: false}
            } as $_off

            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : "channel.needs_reconnect"
                outcome       : "failure"
                severity      : "error"
                account_id    : $input.account_id
                entity_type   : "comm_channel"
                entity_id     : $chan_id
                correlation_id: $input.correlation_id
                error_code    : "E-COMM-026"
                message       : "Slack refused the saved key. The pipe is switched off until an admin reconnects it."
                metadata      : {channel_kind: "slack", slack_error: $err_now}
              }
            } as $_needs
          }
        }
      }
    }

    var $out_result {
      value = ($needs_reconnect == false) ? $answer.result : {}
    }
  }

  response = {ok: $answer.ok, error: $answer.error, needs_reconnect: $needs_reconnect, result: $out_result}
}
