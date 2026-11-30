// COMM-1 story 04 - archive a topic (never deletes). Admin only.
query "communication/topics/{topic_id}/archive" verb=POST {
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
        delete        : false
        correlation_id: $input.correlation_id
      }
    } as $done
  }

  response = $done
}
