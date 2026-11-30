// COMM-1 story 07 - Connect or Replace Slack. Admin only (E-COMM-012). The key is checked with Slack, sealed and
// stored; it is never returned. "use_server_key" uses the key saved on the server (SLACK_BOT_TOKEN), so nothing is
// pasted. Never call this over a request log that records bodies.
query "communication/slack/connect" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    text key? {
      sensitive = true
    }
    bool use_server_key?
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/pipe/slack/connect" {
      input = {account_id: $who.account_id, user_id: $auth.id, key: $input.key, use_server_key: $input.use_server_key, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
