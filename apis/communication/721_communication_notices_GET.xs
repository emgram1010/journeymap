// COMM-1 story 06 - MY notices: the in-app list. READ: my own list only (any signed-in person). The recipient is the caller's own login ($auth.id), never a
// value sent in the request, so nobody can read another person's list. Open notices always; include_closed=true
// adds what closed in the last 7 days. `count` (open) is the badge. This is the bare path with a query filter:
// no dynamic route sits beside it (a static segment next to a dynamic one is silently shadowed).
query "communication/notices" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
    bool include_closed?
    bool count_only?
  }

  stack {
    function.run "communication/notices_for" {
      input = {user_id: $auth.id, include_closed: $input.include_closed, count_only: $input.count_only}
    } as $mine
  }

  response = $mine
}
