// COMM-1 story 07 - the people and channels the connected Slack can see (pick-lists). Admin only (E-COMM-012).
// Read-only; ids, names and handles only.
query "communication/slack/directory" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/pipe/slack/directory" {
      input = {account_id: $who.account_id, correlation_id: ""}
    } as $list
  }

  response = $list
}
