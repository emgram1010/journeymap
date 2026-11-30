// COMM-1 story 06 - the in-app pipe's adapter, the one every pipe's adapter copies the shape of.
// THE ADAPTER CONTRACT (the same for every pipe): input = a generic envelope + an address; output =
//   ok          true / false
//   message_id  the pipe's own id for what it sent ("" when it failed)
//   reason      plain words when it failed ("" when ok)
// The envelope is generic (title, body, link, reply_options, topic, urgency, expected_action, deadline_at,
// notification_id). A pipe may draw a button for reply_options or ignore it (principle P-5).
// In-app needs no outside service: the notice is the notification row itself, read by the notice list, so
// "sending" only records that it is there. It never fails.
function "communication/pipe/in_app/send" {
  input {
    json envelope
    text address?
  }

  stack {
    var $id_text {
      value = ($input.envelope|get:"notification_id":0)|to_text
    }

    var $message_id {
      value = "in-app:" ~ $id_text
    }
  }

  response = {ok: true, message_id: $message_id, reason: ""}
}
