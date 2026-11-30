// COMM-1 story 04 - the account's topics. READ: any member of the account may call this (map owners pick a
// topic on a rule); only the write endpoints are admin-only. The account comes from the caller's login.
query "communication/topics" verb=GET {
  api_group = "journey-map"
  auth = "user"

  input {
    bool include_archived?
  }

  stack {
    db.get user {
      field_name = "id"
      field_value = $auth.id
    } as $me

    precondition ($me != null) {
      error_type = "accessdenied"
      error = "Access denied"
    }

    function.run "communication/topics" {
      input = {account_id: $me.account_id, include_archived: $input.include_archived}
    } as $list
  }

  response = $list
}
