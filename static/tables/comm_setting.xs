// COMM-1 story 04 - one row per account: the switch that turns communication on, the fallback person,
// the three time limits, quiet hours, the account time zone and the hourly cap. NEW table; no existing
// table is changed. NOT PUSHED until the founder says yes. Read ONLY through communication/policy_for
// (it fills defaults and treats 0 and "" as "not set"); written ONLY through communication/save_policy.
// Settings are never deleted. Limits are whole minutes. Times are "HH:MM" local to `timezone`.
table comm_setting {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    timestamp updated_at?

    int account_id? {
      table = "account"
      description = "The account. One row per account."
    }

    bool enabled?
    int fallback_user_id? {
      table = "user"
      description = "Who is told when nobody else can be. 0 = not chosen."
    }

    int limit_now_minutes? {
      description = "Time limit for urgency now. 0 = not set (default 15)."
    }

    int limit_today_minutes? {
      description = "Time limit for urgency today. 0 = not set (default 240)."
    }

    int limit_week_minutes? {
      description = "Time limit for urgency this week. 0 = not set (default 2880)."
    }

    text quiet_from? {
      description = "Quiet hours start, HH:MM local. Empty = default 21:00."
    }

    text quiet_to? {
      description = "Quiet hours end, HH:MM local. Empty = default 07:00."
    }

    text timezone? {
      description = "IANA zone, for example America/Chicago. Empty = UTC and the page warns."
    }

    int hourly_cap? {
      description = "Most pushes one person gets an hour on outside pipes. 0 = not set (default 12)."
    }

    int updated_by_user_id? {
      table = "user"
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "account_id", op: "asc"}]}
  ]
}
