// COMM-1 story 04 - the ONE reader of comm_setting. Returns the settings with defaults filled in. A number
// that was never set is 0 and text is "" in the database, so both mean "not set" and give the default
// (limits are validated >= 5 on save, so a real 0 can never be stored). Nothing else reads the table.
// Twin: webapp/protype-2/src/communication/policyRules.ts (policyFor).
function "communication/policy_for" {
  input {
    int account_id
  }

  stack {
    db.query comm_setting {
      where = $db.comm_setting.account_id == $input.account_id
      return = {type: "single"}
    } as $row

    var $r {
      value = ($row == null) ? {} : $row
    }

    var $now_in {
      value = $r|get:"limit_now_minutes":0
    }

    var $today_in {
      value = $r|get:"limit_today_minutes":0
    }

    var $week_in {
      value = $r|get:"limit_week_minutes":0
    }

    var $cap_in {
      value = $r|get:"hourly_cap":0
    }

    var $from_in {
      value = $r|get:"quiet_from":""
    }

    var $to_in {
      value = $r|get:"quiet_to":""
    }

    var $tz_in {
      value = $r|get:"timezone":""
    }

    var $limit_now {
      value = ($now_in != 0) ? $now_in : 15
    }

    var $limit_today {
      value = ($today_in != 0) ? $today_in : 240
    }

    var $limit_week {
      value = ($week_in != 0) ? $week_in : 2880
    }

    var $cap {
      value = ($cap_in != 0) ? $cap_in : 12
    }

    var $quiet_from {
      value = ($from_in != "") ? $from_in : "21:00"
    }

    var $quiet_to {
      value = ($to_in != "") ? $to_in : "07:00"
    }

    var $tz_is_default {
      value = ($tz_in == "")
    }

    var $tz {
      value = $tz_is_default ? "UTC" : $tz_in
    }

    var $enabled {
      value = ($r|get:"enabled":false) == true
    }

    var $fallback {
      value = $r|get:"fallback_user_id":0
    }
  }

  response = {
    enabled            : $enabled
    fallback_user_id   : $fallback
    limit_now_minutes  : $limit_now
    limit_today_minutes: $limit_today
    limit_week_minutes : $limit_week
    quiet_from         : $quiet_from
    quiet_to           : $quiet_to
    timezone           : $tz
    hourly_cap         : $cap
    timezone_is_default: $tz_is_default
  }
}
