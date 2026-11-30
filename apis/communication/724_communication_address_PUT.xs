// COMM-1 story 06 - set or change one person's address on one outside pipe. Admin only.
query "communication/address" verb=PUT {
  api_group = "journey-map"
  auth = "user"

  input {
    int user_id filters=min:1
    text channel_kind filters=trim|lower
    text address?
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/set_address" {
      input = {
        account_id    : $who.account_id
        actor_user_id : $auth.id
        user_id       : $input.user_id
        channel_kind  : $input.channel_kind
        address       : $input.address
        correlation_id: $input.correlation_id
      }
    } as $done
  }

  response = $done
}
