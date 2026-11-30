// COMM-1 story 09 - Try again on one failed send (one new attempt, recorded). Platform admin only (E-OBS-001),
// checked before anything is sent. Pressing it twice never sends twice (communication/retry_delivery).
query "ops/comm/retry" verb=POST {
  api_group = "Ops"
  auth = "user"

  input {
    int account_id filters=min:1
    int notification_id filters=min:1
    text channel_kind filters=trim
    text correlation_id? filters=trim
  }

  stack {
    function.run "ops/require_platform_admin" {
      input = {user_id: $auth.id}
    } as $_admin_check

    function.run "communication/retry_delivery" {
      input = {account_id: $input.account_id, notification_id: $input.notification_id, channel_kind: $input.channel_kind, viewer_user_id: $auth.id, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
