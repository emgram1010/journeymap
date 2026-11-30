// TEAM-1 story 01 - take a person or AI member out of a team. Admin only (E-COMM-012, checked first); the account is the admin's own, never an input.
query "team/member/remove" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int team_id filters=min:1
    int user_id filters=min:1
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "team/remove_member" {
      input = {account_id: $who.account_id, actor_user_id: $auth.id, team_id: $input.team_id, user_id: $input.user_id, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
