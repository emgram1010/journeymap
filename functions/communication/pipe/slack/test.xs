// COMM-1 story 07 - "Send test": ONE message to the admin's own Slack address (and nobody else), with the result
// in plain words. Needs the pipe connected (E-COMM-020) and the admin's own address set (E-COMM-022). The test
// text says plainly it is a test. Logs comm.channel.test_sent (no key, no address).
function "communication/pipe/slack/test" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    text correlation_id?
  }

  stack {
    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.channel_kind == "slack" && $db.comm_channel.enabled == true
      return = {type: "count"}
    } as $on_count

    var $not_connected_text {
      value = "Slack is not connected for this account. (E-COMM-" ~ "020)"
    }

    precondition ($on_count > 0) {
      error_type = "inputerror"
      error = $not_connected_text
    }

    db.query comm_address {
      where = $db.comm_address.account_id == $input.account_id && $db.comm_address.user_id == $input.user_id && $db.comm_address.channel_kind == "slack"
      return = {type: "single"}
      output = ["address"]
    } as $addr_row

    var $addr {
      value = ($addr_row|get:"address":"") ?? ""
    }

    var $no_address_text {
      value = "Set your own Slack address first (Settings > Channels > People), then press Send test. (E-COMM-" ~ "022)"
    }

    precondition ($addr != "") {
      error_type = "inputerror"
      error = $no_address_text
    }

    var $envelope {
      value = {}|set:"notification_id":0|set:"title":"Emgram test"|set:"body":"This is a test message from Emgram. Slack is connected. Nothing to do."|set:"destination":""|set:"expected_action":""|set:"deadline_at":0
    }

    function.run "communication/pipe/slack/send" {
      input = {account_id: $input.account_id, envelope: $envelope, address: $addr, correlation_id: $input.correlation_id}
    } as $sent

    var $result_word {
      value = $sent.ok ? "success" : "failure"
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "channel.test_sent"
        outcome       : $result_word
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "comm_channel"
        entity_id     : 0
        correlation_id: $input.correlation_id
        message       : "A Slack test message was sent to the admin."
        metadata      : {channel_kind: "slack", ok: $sent.ok}
      }
    } as $_logged

    var $words {
      value = $sent.ok ? "Sent. Check your Slack." : $sent.reason
    }
  }

  response = {ok: $sent.ok, message: $words}
}
