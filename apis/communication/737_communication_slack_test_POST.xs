// COMM-1 story 07 - Send test: one message to the admin's OWN Slack address only. Admin only (E-COMM-012).
query "communication/slack/test" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/pipe/slack/test" {
      input = {account_id: $who.account_id, user_id: $auth.id, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
