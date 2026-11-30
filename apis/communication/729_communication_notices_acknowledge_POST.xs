// COMM-1 story 08 - "Got it" on one of MY notices. MINE: the person is the caller's own login ($auth.id); a
// notice that is not theirs is "not found" (E-COMM-030). A static path beside the notice list, no dynamic route.
query "communication/notices/acknowledge" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    int notification_id filters=min:1
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/acknowledge" {
      input = {notification_id: $input.notification_id, user_id: $auth.id, correlation_id: $input.correlation_id}
    } as $done
  }

  response = $done
}
