// TEAM-1 story 01 - the teams and their members, plus everyone who can be added. Admin only (E-COMM-012, checked first); the account is the admin's own, never an input.
query "team" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "team/state" {
      input = {account_id: $who.account_id}
    } as $done
  }

  response = $done
}
