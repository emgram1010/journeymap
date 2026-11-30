// COMM-1 story 06 - set or change a topic route. Admin only.
query "communication/topic-routes" verb=PUT {
  api_group = "journey-map"
  auth = "user"

  input {
    text channel_kind filters=trim|lower
    text topic filters=trim|lower
    text destination?
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/set_route" {
      input = {
        account_id    : $who.account_id
        actor_user_id : $auth.id
        channel_kind  : $input.channel_kind
        topic         : $input.topic
        destination   : $input.destination
        correlation_id: $input.correlation_id
      }
    } as $done
  }

  response = $done
}
