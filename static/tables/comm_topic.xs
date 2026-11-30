// COMM-1 story 04 - the topics a rule may carry ("stock", "schedule"). NEW table. Topics are never
// deleted: one used by a published rule can only be archived (archived = true), and an archived topic
// stays readable so old versions still make sense. Unique per (account, key).
table comm_topic {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    int account_id? {
      table = "account"
    }

    text key? {
      description = "Short lowercase name a rule stores, for example stock."
    }

    text label? {
      description = "What people see."
    }

    bool archived?
    int created_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "account_id", op: "asc"}, {name: "key", op: "asc"}]}
  ]
}
