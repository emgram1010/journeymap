// TEAM-1 story 02 - set where a team is reached on one pipe. Admin only (E-COMM-012, checked first); the account is the admin's own, never an input.
query "team/destination" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int team_id filters=min:1
    text channel_kind filters=trim|lower
    text destination?
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "team/set_destination" {
      input = {account_id: $who.account_id, actor_user_id: $auth.id, team_id: $input.team_id, channel_kind: $input.channel_kind, destination: $input.destination, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
