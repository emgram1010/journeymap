// COMM-1 story 06 - the team and each person's address on each connected outside pipe, flagged when someone has
// none. Admin only.
query "communication/people" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/people_state" {
      input = {account_id: $who.account_id}
    } as $state
  }

  response = $state
}
