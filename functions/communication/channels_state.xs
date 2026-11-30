// COMM-1 story 06 - every pipe the product knows and its state for ONE account, for the Channels page.
// The pipes come from communication/pipe_kinds; a pipe is "connected" when it is always on (in-app) or the
// account has an enabled comm_channel row for it. has_history says whether it has ever delivered, so a pipe
// with history is only ever switched off, never deleted (story 07 builds the switch).
function "communication/channels_state" {
  input {
    int account_id filters=min:1
  }

  stack {
    function.run "communication/pipe_kinds" {
      input = {}
    } as $registry

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id
      return = {type: "list"}
    } as $rows

    var $enabled_by_kind {
      value = {}
    }

    foreach ($rows) {
      each as $row {
        var $row_key {
          value = "k:" ~ $row.channel_kind
        }

        var $row_enabled {
          value = ($row.enabled == true)
        }

        var.update $enabled_by_kind {
          value = $enabled_by_kind|set:$row_key:$row_enabled
        }
      }
    }

    var $channels {
      value = []
    }

    foreach ($registry.kinds) {
      each as $k {
        var $kind_key {
          value = "k:" ~ $k.kind
        }

        var $stored_enabled {
          value = ($enabled_by_kind|get:$kind_key:null) ?? false
        }

        var $connected {
          value = ($k.always_on == true) || $stored_enabled

        }

        // Story 07: a pipe that holds a sealed key but is switched off needs reconnecting (the key was refused
        // or an admin has not switched it back on). Only the plain facts are read: the key itself never is.
        db.query comm_channel_secret {
          where = $db.comm_channel_secret.account_id == $input.account_id && $db.comm_channel_secret.channel_kind == $k.kind
          return = {type: "single"}
          output = ["id", "team_name"]
        } as $secret_row

        var $has_secret {
          value = ((($secret_row|get:"id":0) ?? 0) > 0)
        }

        var $workspace {
          value = ($secret_row|get:"team_name":"") ?? ""
        }

        var $needs_reconnect {
          value = $has_secret && ($connected == false)
        }

        db.query notification_delivery {
          where = $db.notification_delivery.account_id == $input.account_id && $db.notification_delivery.channel_kind == $k.kind
          return = {type: "count"}
        } as $delivery_count

        var $has_history {
          value = ($delivery_count > 0)
        }

        array.push $channels {
          value = {kind: $k.kind, label: $k.label, always_on: $k.always_on, outside: $k.outside, connected: $connected, has_history: $has_history, deliveries: $delivery_count, needs_reconnect: $needs_reconnect, workspace: $workspace}
        }
      }
    }
  }

  response = {channels: $channels}
}
