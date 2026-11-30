// TEAM-1 story 01 - rename a team (the id never changes). Admin only (E-COMM-012, checked first); the account is the admin's own, never an input.
query "team/rename" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int team_id filters=min:1
    text label filters=trim
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "team/rename" {
      input = {account_id: $who.account_id, user_id: $auth.id, team_id: $input.team_id, label: $input.label, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
