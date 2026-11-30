// TEAM-1 story 01 - one person or AI member in one team. NEW table. A person can be in many teams. Unique per
// (team, user): adding the same person twice is a no-op. account_id is stored on the row so every read can be
// scoped by the account without a join. Removing deletes the row (the team.member_removed event keeps the history).
table team_member {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    int account_id? {
      table = "account"
    }

    int team_id? {
      table = "team"
    }

    int user_id? {
      table = "user"
    }

    int added_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "team_id", op: "asc"}, {name: "user_id", op: "asc"}]}
    {type: "btree", field: [{name: "account_id", op: "asc"}, {name: "user_id", op: "asc"}]}
  ]
}
