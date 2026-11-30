// COMM-1 story 04 - read the account's communication settings (defaults filled in). Admin only: the
// account comes from the caller's own login, never from the request.
query "communication/settings" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/policy_for" {
      input = {account_id: $who.account_id}
    } as $policy
  }

  response = {policy: $policy}
}
