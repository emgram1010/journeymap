// COMM-1 story 06 - remove one person's address on one outside pipe. Admin only.
query "communication/address/remove" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int user_id filters=min:1
    text channel_kind filters=trim|lower
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/remove_address" {
      input = {
        account_id    : $who.account_id
        actor_user_id : $auth.id
        user_id       : $input.user_id
        channel_kind  : $input.channel_kind
        correlation_id: $input.correlation_id
      }
    } as $done
  }

  response = $done
}
