// COMM-1 story 06 - the account's topic routes. Admin only.
query "communication/topic-routes" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/routes_state" {
      input = {account_id: $who.account_id}
    } as $state
  }

  response = $state
}
