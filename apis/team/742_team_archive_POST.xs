// TEAM-1 story 01 - archive a team or bring it back (never deleted). Admin only (E-COMM-012, checked first); the account is the admin's own, never an input.
query "team/archive" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int team_id filters=min:1
    bool archived
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "team/archive" {
      input = {account_id: $who.account_id, user_id: $auth.id, team_id: $input.team_id, archived: $input.archived, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
