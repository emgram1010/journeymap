// COMM-1 story 06 - remove a topic route. Admin only.
query "communication/topic-routes/remove" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    text channel_kind filters=trim|lower
    text topic filters=trim|lower
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/remove_route" {
      input = {
        account_id    : $who.account_id
        actor_user_id : $auth.id
        channel_kind  : $input.channel_kind
        topic         : $input.topic
        correlation_id: $input.correlation_id
      }
    } as $done
  }

  response = $done
}
