// COMM-1 story 06 - "topic T on pipe P goes to destination D" (for example the topic stock goes to a stock
// channel). NEW table. A pipe may use the destination to choose where a notice lands; a topic with no route
// goes to the person's own address. Unique per (account, channel_kind, topic). A route can be removed (logged).
table comm_topic_route {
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
    text topic?
    text destination?
    int updated_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "account_id", op: "asc"}, {name: "channel_kind", op: "asc"}, {name: "topic", op: "asc"}]}
  ]
}
