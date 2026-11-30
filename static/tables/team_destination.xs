// TEAM-1 story 02 - where a team is reached on one pipe (a channel or group id on that pipe). NEW table. One row per
// (team, pipe kind): a team can have a place on every connected pipe, and no pipe has its own column. Unique per
// (team, channel_kind). A destination is an id on the pipe, never a web link (checked on save). Removing deletes the
// row (the team.destination_removed event keeps the history). Archiving a team leaves its rows alone.
table team_destination {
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

    int team_id? {
      table = "team"
    }

    text channel_kind?
    text destination?
    int updated_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "team_id", op: "asc"}, {name: "channel_kind", op: "asc"}]}
    {type: "btree", field: [{name: "account_id", op: "asc"}]}
  ]
}
