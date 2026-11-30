// COMM-1 story 07 - Disconnect Slack at once: the sealed key is destroyed, sends stop, addresses and routes stay.
// Admin only (E-COMM-012).
query "communication/slack/disconnect" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/pipe/slack/disconnect" {
      input = {account_id: $who.account_id, user_id: $auth.id, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
