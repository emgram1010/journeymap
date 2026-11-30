// COMM-1 story 07 - Connect (or Replace) Slack for one account. An admin either pastes a bot key, or presses
// "use the key saved on the server" (the SLACK_BOT_TOKEN variable, so the key never has to be pasted again).
// The key is checked with Slack first (auth.test); a key Slack refuses is refused here in plain words
// (E-COMM-021) and nothing is stored. An accepted key is SEALED (copilot/login_seal) and stored in
// comm_channel_secret; the pipe's channel row is switched on. Replacing an existing key overwrites the sealed
// value in the same save, so the old key does not survive (security rule S-1). The key is never returned, never
// logged, never put in an event: events carry the workspace name and "replaced" only.
// Never run this inside a `trace: true` run.
function "communication/pipe/slack/connect" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    text key? {
      sensitive = true
    }
    bool use_server_key?
    text correlation_id?
  }

  stack {
    var $candidate {
      value = ($input.key ?? "")|trim
    }

    var $from_server {
      value = ($input.use_server_key == true)
    }

    conditional {
      if ($from_server) {
        var.update $candidate {
          value = ($env.SLACK_BOT_TOKEN ?? "")|trim
        }
      }
    }

    var $looks_right {
      value = (($candidate|substr:0:5) == "xoxb-") && (($candidate|strlen) > 20)
    }

    var $refuse_text {
      value = "Slack did not accept that key. Paste the Bot User OAuth Token (it starts with xoxb-) from your Slack app. (E-COMM-" ~ "021)"
    }

    var $missing_text {
      value = "Slack is not set up on the server yet. Paste the Bot User OAuth Token instead. (E-COMM-" ~ "021)"
    }

    precondition ($from_server == false || $candidate != "") {
      error_type = "inputerror"
      error = $missing_text
    }

    precondition ($looks_right) {
      error_type = "inputerror"
      error = $refuse_text
    }

    // Check the key with Slack BEFORE storing anything.
    var $auth_header {
      value = "Authorization: Bearer " ~ $candidate
    }

    var $headers {
      value = []|push:$auth_header|push:"Content-Type: application/json; charset=utf-8"
    }

    var $slack_ok {
      value = false
    }

    var $team {
      value = ""
    }

    var $bot_user {
      value = ""
    }

    try_catch {
      try {
        api.request {
          url = "https://slack.com/api/auth.test"
          method = "POST"
          params = {}
          headers = $headers
        } as $who

        var $w {
          value = $who.response.result
        }

        var.update $slack_ok {
          value = ($w.ok == true)
        }

        var.update $team {
          value = $w.team ?? ""
        }

        var.update $bot_user {
          value = $w.user_id ?? ""
        }
      }

      catch {
        var.update $slack_ok {
          value = false
        }
      }
    }

    conditional {
      if ($slack_ok == false) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "channel.connect_refused"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "comm_channel"
            entity_id     : 0
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-021"
            message       : "Slack did not accept the key that was given."
          }
        } as $_refused_logged
      }
    }

    precondition ($slack_ok) {
      error_type = "inputerror"
      error = $refuse_text
    }

    function.run "copilot/login_seal" {
      input = {value: $candidate}
    } as $sealed

    var $seal_text {
      value = "Slack could not be connected: the server's sealing key is missing. Tell support. (E-COMM-" ~ "021)"
    }

    precondition ($sealed.ok) {
      error_type = "inputerror"
      error = $seal_text
    }

    db.query comm_channel_secret {
      where = $db.comm_channel_secret.account_id == $input.account_id && $db.comm_channel_secret.channel_kind == "slack"
      return = {type: "single"}
      output = ["id", "team_name"]
    } as $existing

    var $old_team {
      value = ($existing|get:"team_name":"") ?? ""
    }

    // Replacing with a key for ANOTHER workspace: people's Slack ids and channel routes belong to the old one.
    var $workspace_changed {
      value = ($old_team != "") && ($old_team != $team)
    }

    var $existing_id {
      value = ($existing|get:"id":0) ?? 0
    }

    var $replaced {
      value = ($existing_id > 0)
    }

    var $now_ms {
      value = now|to_int
    }

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == "slack"
      return = {type: "single"}
      output = ["id"]
    } as $chan

    var $chan_id {
      value = ($chan|get:"id":0) ?? 0
    }

    db.transaction {
      stack {
        conditional {
          if ($replaced) {
            db.patch comm_channel_secret {
              field_name = "id"
              field_value = $existing_id
              data = {sealed_key: $sealed.sealed, team_name: $team, bot_user_id: $bot_user, updated_at: $now_ms, created_by_user_id: $input.user_id}
            } as $_replaced
          }

          else {
            db.add comm_channel_secret {
              data = {account_id: $input.account_id, channel_kind: "slack", sealed_key: $sealed.sealed, team_name: $team, bot_user_id: $bot_user, created_by_user_id: $input.user_id}
            } as $_stored
          }
        }

        conditional {
          if ($chan_id > 0) {
            db.patch comm_channel {
              field_name = "id"
              field_value = $chan_id
              data = {enabled: true, updated_at: $now_ms, updated_by_user_id: $input.user_id}
            } as $_on
          }

          else {
            db.add comm_channel {
              data = {account_id: $input.account_id, channel_kind: "slack", enabled: true, updated_by_user_id: $input.user_id}
            } as $_chan_added
          }
        }
      }
    }

    var $event_step {
      value = $replaced ? "channel.key_replaced" : "channel.connected"
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : $event_step
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "comm_channel"
        entity_id     : $chan_id
        correlation_id: $input.correlation_id
        message       : "Slack was connected."
        metadata      : {channel_kind: "slack", workspace: $team, replaced: $replaced, from_server_key: $from_server, workspace_changed: $workspace_changed}
      }
    } as $_logged
  }

  response = {connected: true, workspace: $team, replaced: $replaced, workspace_changed: $workspace_changed}
}
