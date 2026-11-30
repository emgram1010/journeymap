// COMM-1 story 06 - one person's address on one outside pipe (for example their user id on that pipe). NEW
// table. Hangs on the lasting login (user_id), NOT the per-plan member row, so an address is set once even
// when the person is in several plans. Unique per (account, user, channel_kind). An address can be removed
// (logged). An address is an id on the pipe, never a web link (checked on save).
table comm_address {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    timestamp updated_at?

    int account_id? {
      table = "account"
    }

    int user_id? {
      table = "user"
    }

    text channel_kind?
    text address?
    int updated_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "account_id", op: "asc"}, {name: "user_id", op: "asc"}, {name: "channel_kind", op: "asc"}]}
  ]
}
