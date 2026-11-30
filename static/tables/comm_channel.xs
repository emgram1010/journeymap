// COMM-1 story 06 - one outside pipe switched on for one account. NEW table. Holds NO secret (the sealed key
// lives in comm_channel_secret, story 07). The in-app notice is not a row here: it is always on. A pipe with
// any delivery is switched off (enabled = false), never deleted, so its history keeps its meaning.
// Unique per (account, channel_kind). channel_kind is a value from communication/pipe_kinds; the screen and
// the pipe folder are the only places that name a kind.
table comm_channel {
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

    text channel_kind?
    bool enabled?
    int updated_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "account_id", op: "asc"}, {name: "channel_kind", op: "asc"}]}
  ]
}
