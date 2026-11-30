// COMM-1 story 07 - the sealed key of one outside pipe for one account. NEW table. Holds the Slack bot key (or any
// later pipe's key) ONLY as sealed text (the same JWE pattern as copilot/login_seal, key COPILOT_SECRET_KEY): never
// the key itself. Written only by communication/pipe/slack/connect; destroyed (row deleted) by disconnect and
// replaced in one save by Replace (security rule S-1). Never returned by any endpoint, never logged, never in the
// diagnostic bundle. Unique per (account, channel_kind). team_name and bot_user_id are the plain facts auth.test
// returned when the key was accepted, so the page can say "Connected to [workspace]" without ever opening the key.
table comm_channel_secret {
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
    text sealed_key? {
      sensitive = true
    }

    text team_name?
    text bot_user_id?
    int created_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "account_id", op: "asc"}, {name: "channel_kind", op: "asc"}]}
  ]
}
