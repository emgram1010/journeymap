// TEAM-1 story 01 - a team: a named group of people and AI members in one account (Customer service, Inventory).
// NEW table. Never deleted: archived = true takes it off the active list but it stays readable so old traces keep
// their meaning. The key is fixed at creation (rules store it); only the label can change. Unique per (account, key).
table team {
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

    text key? {
      description = "Short lowercase id a rule stores, for example inventory. Never changes."
    }

    text label? {
      description = "What people see. Can be renamed."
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
