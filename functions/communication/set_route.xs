// COMM-1 story 06 - "topic T on pipe P goes to destination D". The ONLY writer of comm_topic_route for a set.
// Checks, first problem wins: the pipe must be connected (E-COMM-020), the topic must be one of the account's
// topics (E-COMM-025, the same code topic problems use), the destination must be usable (E-COMM-022: the same
// "an id on the pipe, not a link" rule as an address). Upserts on the unique (account, pipe, topic).
function "communication/set_route" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    text channel_kind filters=trim|lower
    text topic filters=trim|lower
    text destination?
    text correlation_id?
  }

  stack {
    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == $input.channel_kind && $db.comm_channel.enabled == true
      return = {type: "count"}
    } as $connected_count

    var $outside {
      value = ($input.channel_kind != "in_app")
    }

    var $connected {
      value = ($connected_count > 0) && $outside
    }

    db.query comm_topic {
      where = $db.comm_topic.account_id == $input.account_id && $db.comm_topic.key == $input.topic
      return = {type: "count"}
    } as $topic_count

    function.run "communication/validate_address" {
      input = {address: $input.destination}
    } as $checked

    var $err_code {
      value = ""
    }

    var $err_text {
      value = ""
    }

    conditional {
      if ($connected == false) {
        var.update $err_code {
          value = "E-COMM-020"
        }

        var.update $err_text {
          value = "That pipe is not connected for this account."
        }
      }

      elseif ($topic_count == 0) {
        var.update $err_code {
          value = "E-COMM-025"
        }

        var.update $err_text {
          value = "Pick a topic from the list."
        }
      }

      elseif ($checked.ok == false) {
        var.update $err_code {
          value = "E-COMM-022"
        }

        var.update $err_text {
          value = $checked.friendly
        }
      }
    }

    conditional {
      if ($err_code != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "route.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "account"
            entity_id     : $input.account_id
            correlation_id: $input.correlation_id
            error_code    : $err_code
            message       : "A topic route change was refused."
          }
        } as $_rejected_logged
      }
    }

    var $err_message {
      value = ($err_code == "") ? "" : ($err_text ~ " (" ~ $err_code ~ ")")
    }

    precondition ($err_code == "") {
      error_type = "inputerror"
      error = $err_message
    }

    db.query comm_topic_route {
      where = $db.comm_topic_route.account_id == $input.account_id && $db.comm_topic_route.channel_kind == $input.channel_kind && $db.comm_topic_route.topic == $input.topic
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    conditional {
      if ($existing_id > 0) {
        db.patch comm_topic_route {
          field_name = "id"
          field_value = $existing_id
          data = {updated_at: "now", destination: $checked.address, updated_by_user_id: $input.actor_user_id}
        } as $_patched
      }

      else {
        db.add comm_topic_route {
          data = {updated_at: "now", account_id: $input.account_id, channel_kind: $input.channel_kind, topic: $input.topic, destination: $checked.address, updated_by_user_id: $input.actor_user_id}
        } as $_added
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "route.set"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.actor_user_id
        account_id    : $input.account_id
        entity_type   : "account"
        entity_id     : $input.account_id
        correlation_id: $input.correlation_id
        message       : "A topic route was set."
        metadata      : {channel_kind: $input.channel_kind, topic: $input.topic}
      }
    } as $_set_logged
  }

  response = {channel_kind: $input.channel_kind, topic: $input.topic, destination: $checked.address}
}
