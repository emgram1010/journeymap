// COMM-1 story 06 - removes one person's address on one outside pipe. Safe to repeat (nothing there = nothing
// removed). Logged: who removed whose address on which pipe. The person must be on the caller's account.
function "communication/remove_address" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    int user_id filters=min:1
    text channel_kind filters=trim|lower
    text correlation_id?
  }

  stack {
    db.query comm_address {
      where = $db.comm_address.account_id == $input.account_id && $db.comm_address.user_id == $input.user_id && $db.comm_address.channel_kind == $input.channel_kind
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
        db.del comm_address {
          field_name = "id"
          field_value = $existing_id
        }

        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "address.removed"
            outcome       : "success"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "user"
            entity_id     : $input.user_id
            correlation_id: $input.correlation_id
            message       : "A person's address on a pipe was removed."
            metadata      : {channel_kind: $input.channel_kind}
          }
        } as $_removed_logged
      }
    }
  }

  response = {user_id: $input.user_id, channel_kind: $input.channel_kind, removed: $removed}
}
