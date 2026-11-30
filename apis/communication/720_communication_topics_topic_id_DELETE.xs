// COMM-1 story 04 - delete a topic nothing has used. Refused (E-COMM-019) when a published rule uses it:
// archive it instead. Admin only.
query "communication/topics/{topic_id}" verb=DELETE {
  api_group = "journey-map"
  auth = "user"

  input {
    int topic_id filters=min:1
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/archive_topic" {
      input = {
        account_id    : $who.account_id
        user_id       : $auth.id
        topic_id      : $input.topic_id
        delete        : true
        correlation_id: $input.correlation_id
      }
    } as $done
  }

  response = $done
}
