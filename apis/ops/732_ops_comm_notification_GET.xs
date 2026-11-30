// COMM-1 story 09 - one notification's life by its Reference: states and send attempts in order. Platform admin
// only (E-OBS-001), checked before any read; scoped to the given account (E-COMM-030 if it is not that account's).
query "ops/comm/notification" verb=GET {
  api_group = "Ops"
  auth = "user"

  input {
    int account_id filters=min:1
    int notification_id filters=min:1
  }

  stack {
    function.run "ops/require_platform_admin" {
      input = {user_id: $auth.id}
    } as $_admin_check

    function.run "communication/notification_life" {
      input = {account_id: $input.account_id, notification_id: $input.notification_id}
    } as $life
  }

  response = $life
}
