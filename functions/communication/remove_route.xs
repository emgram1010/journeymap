// COMM-1 story 06 - removes one topic route. Safe to repeat. Logged. Scoped to the caller's account.
function "communication/remove_route" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    text channel_kind filters=trim|lower
    text topic filters=trim|lower
    text correlation_id?
  }

  stack {
    db.query comm_topic_route {
      where = $db.comm_topic_route.account_id == $input.account_id && $db.comm_topic_route.channel_kind == $input.channel_kind && $db.comm_topic_route.topic == $input.topic
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    var $removed {
      value = ($existing_id > 0)
    }

    conditional {
      if ($removed) {
        db.del comm_topic_route {
          field_name = "id"
          field_value = $existing_id
        }

        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "route.removed"
            outcome       : "success"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "account"
            entity_id     : $input.account_id
            correlation_id: $input.correlation_id
            message       : "A topic route was removed."
            metadata      : {channel_kind: $input.channel_kind, topic: $input.topic}
          }
        } as $_removed_logged
      }
    }
  }

  response = {channel_kind: $input.channel_kind, topic: $input.topic, removed: $removed}
}
