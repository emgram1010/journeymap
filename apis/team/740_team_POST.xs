// TEAM-1 story 01 - create a team. Admin only (E-COMM-012, checked first); the account is the admin's own, never an input.
query "team" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    text key filters=trim|lower
    text label filters=trim
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "team/create" {
      input = {account_id: $who.account_id, user_id: $auth.id, key: $input.key, label: $input.label, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
