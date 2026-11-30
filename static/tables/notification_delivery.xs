// COMM-1 story 06 - one send attempt of one notification on one pipe. NEW table, append-only: a retry is a
// new row with the next attempt number. result: ok | failed. external_id is the pipe's own message id (for
// in-app it is "in-app:<notification id>"). Unique per (notification, channel_kind, attempt).
table notification_delivery {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    int account_id? {
      table = "account"
    }

    int notification_id? {
      table = "notification"
    }

    text channel_kind?
    text address?
    int attempt?
    text result?
    text external_id?
    text reason? {
      description = "Plain words from the pipe when it failed; empty when ok."
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "notification_id", op: "asc"}, {name: "channel_kind", op: "asc"}, {name: "attempt", op: "asc"}]}
    {type: "btree", field: [{name: "account_id", op: "asc"}, {name: "created_at", op: "desc"}]}
  ]
}
