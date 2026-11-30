// COMM-1 story 04 - save the account's communication settings. Admin only. The body holds only the
// fields to change; anything left out keeps its stored value. util.get_raw_input is what tells "left out"
// from "sent as 0 or empty" (CLAUDE.md), so the body goes to communication/save_policy untouched.
query "communication/settings" verb=PUT {
  api_group = "journey-map"
  auth = "user"

  input {
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    util.get_raw_input {
      encoding = "json"
      exclude_middleware = false
    } as $raw_input

    function.run "communication/save_policy" {
      input = {
        account_id    : $who.account_id
        user_id       : $auth.id
        patch         : $raw_input
        correlation_id: $input.correlation_id
      }
    } as $saved
  }

  response = $saved
}
