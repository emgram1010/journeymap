// COMM-1 story 06 - the pipes and their state, for the Channels page. Admin only.
query "communication/channels" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/channels_state" {
      input = {account_id: $who.account_id}
    } as $state
  }

  response = $state
}
