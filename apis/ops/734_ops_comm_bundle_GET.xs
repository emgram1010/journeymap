// COMM-1 story 09 - the redacted diagnostic bundle for one notification (settings state, trace, deliveries: ids,
// codes and times only). Platform admin only (E-OBS-001), checked before any read.
query "ops/comm/bundle" verb=GET {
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

    function.run "communication/comm_bundle" {
      input = {account_id: $input.account_id, notification_id: $input.notification_id}
    } as $bundle
  }

  response = $bundle
}
