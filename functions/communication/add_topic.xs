// COMM-1 story 04 - adds a topic ("stock", "schedule"). Key: lowercase letters, numbers and hyphens, 1 to
// 30 characters. Label: 1 to 40 characters. The same key twice on one account is refused (E-COMM-025); the
// unique index on (account, key) backs this up if two admins add it at once.
function "communication/add_topic" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    text key filters=trim|lower
    text label filters=trim
    text correlation_id? filters=trim
  }

  stack {
    var $key_len {
      value = $input.key|strlen
    }

    var $label_len {
      value = $input.label|strlen
    }

    var $key_ok {
      value = ($key_len >= 1) && ($key_len <= 30) && ("/^[a-z0-9][a-z0-9-]*$/"|regex_matches:$input.key)
    }

    var $label_ok {
      value = ($label_len >= 1) && ($label_len <= 40)
    }

    db.query comm_topic {
      where = $db.comm_topic.account_id == $input.account_id && $db.comm_topic.key == $input.key
      return = {type: "count"}
    } as $same_count

    var $err {
      value = ""
    }

    conditional {
      if ($key_ok == false) {
        var.update $err {
          value = "A topic id uses lowercase letters, numbers and hyphens, up to 30 characters."
        }
      }

      elseif ($label_ok == false) {
        var.update $err {
          value = "Give the topic a name of up to 40 characters."
        }
      }

      elseif ($same_count > 0) {
        var.update $err {
          value = "That topic already exists."
        }
      }
    }

    conditional {
      if ($err != "") {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "topic.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "account"
            entity_id     : $input.account_id
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-025"
            message       : $err
          }
        } as $_rejected_logged
      }
    }

    var $err_msg {
      value = $err ~ " (E-COMM-025)"
    }

    precondition ($err == "") {
      error_type = "inputerror"
      error = $err_msg
    }

    db.add comm_topic {
      data = {
        account_id        : $input.account_id
        key               : $input.key
        label             : $input.label
        archived          : false
        created_by_user_id: $input.user_id
      }
    } as $topic

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "topic.added"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "comm_topic"
        entity_id     : $topic.id
        correlation_id: $input.correlation_id
        message       : "Topic added."
      }
    } as $_added_logged
  }

  response = {topic: {id: $topic.id, key: $topic.key, label: $topic.label, archived: false}}
}
