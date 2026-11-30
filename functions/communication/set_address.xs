// COMM-1 story 06 - sets (or changes) one person's address on one outside pipe. The ONLY writer of
// comm_address for a set. Checks, first problem wins: the pipe must be connected for this account (E-COMM-020),
// the person must be on this account, the address must be usable (E-COMM-022, communication/validate_address).
// Upserts on the unique (account, person, pipe). The address itself is not written to the event log (it is a
// personal id); the event says who changed whose and whether it replaced one.
function "communication/set_address" {
  input {
    int account_id filters=min:1
    int actor_user_id filters=min:1
    int user_id filters=min:1
    text channel_kind filters=trim|lower
    text address?
    text correlation_id?
  }

  stack {
    var $zero {
      value = 0
    }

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

    db.query user {
      where = $db.user.id == $input.user_id && $db.user.account_id == $input.account_id
      return = {type: "count"}
    } as $person_count

    function.run "communication/validate_address" {
      input = {address: $input.address}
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

      elseif ($person_count == 0) {
        var.update $err_code {
          value = "E-COMM-022"
        }

        var.update $err_text {
          value = "That person is not on this team."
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
            step          : "address.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.actor_user_id
            account_id    : $input.account_id
            entity_type   : "user"
            entity_id     : $input.user_id
            correlation_id: $input.correlation_id
            error_code    : $err_code
            message       : "An address change was refused."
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

    db.query comm_address {
      where = $db.comm_address.account_id == $input.account_id && $db.comm_address.user_id == $input.user_id && $db.comm_address.channel_kind == $input.channel_kind
      return = {type: "single"}
    } as $existing

    var $existing_id {
      value = $existing|get:"id":0
    }

    var $replaced {
      value = ($existing_id > 0)
    }

    conditional {
      if ($replaced) {
        db.patch comm_address {
          field_name = "id"
          field_value = $existing_id
          data = {updated_at: "now", address: $checked.address, updated_by_user_id: $input.actor_user_id}
        } as $_patched
      }

      else {
        db.add comm_address {
          data = {updated_at: "now", account_id: $input.account_id, user_id: $input.user_id, channel_kind: $input.channel_kind, address: $checked.address, updated_by_user_id: $input.actor_user_id}
        } as $_added
      }
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "address.set"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.actor_user_id
        account_id    : $input.account_id
        entity_type   : "user"
        entity_id     : $input.user_id
        correlation_id: $input.correlation_id
        message       : "A person's address on a pipe was set."
        metadata      : {channel_kind: $input.channel_kind, replaced: $replaced}
      }
    } as $_set_logged
  }

  response = {user_id: $input.user_id, channel_kind: $input.channel_kind, replaced: $replaced}
}
