// COMM-1 story 07 - Disconnect Slack at once (security rule S-1). The sealed key row is DELETED (not blanked),
// the channel row is switched off (sends stop immediately), and people's addresses and topic routes are kept so a
// reconnect later needs no re-entry. The in-app notice is unaffected. Logs comm.channel.revoked (no key, no
// workspace secret). Safe to press twice: the second time there is nothing to destroy.
function "communication/pipe/slack/disconnect" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    text correlation_id?
  }

  stack {
    db.query comm_channel_secret {
      where = $db.comm_channel_secret.account_id == $input.account_id && $db.comm_channel_secret.channel_kind == "slack"
      return = {type: "single"}
      output = ["id"]
    } as $secret

    var $secret_id {
      value = ($secret|get:"id":0) ?? 0
    }

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == "slack"
      return = {type: "single"}
      output = ["id", "enabled"]
    } as $chan

    var $chan_id {
      value = ($chan|get:"id":0) ?? 0
    }

    var $now_ms {
      value = now|to_int
    }

    var $was_on {
      value = (($chan|get:"enabled":false) ?? false)
    }

    var $had_something {
      value = ($secret_id > 0) || $was_on
    }

    db.transaction {
      stack {
        conditional {
          if ($secret_id > 0) {
            db.del comm_channel_secret {
              field_name = "id"
              field_value = $secret_id
            }
          }
        }

        conditional {
          if ($chan_id > 0) {
            db.patch comm_channel {
              field_name = "id"
              field_value = $chan_id
              data = {enabled: false, updated_at: $now_ms, updated_by_user_id: $input.user_id}
            } as $_off
          }
        }
      }
    }

    conditional {
      if ($had_something) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "channel.revoked"
            outcome       : "success"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "comm_channel"
            entity_id     : $chan_id
            correlation_id: $input.correlation_id
            message       : "Slack was disconnected and its saved key destroyed."
            metadata      : {channel_kind: "slack", key_destroyed: ($secret_id > 0)}
          }
        } as $_logged
      }
    }
  }

  response = {disconnected: true, key_destroyed: ($secret_id > 0)}
}
