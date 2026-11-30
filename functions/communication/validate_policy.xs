// COMM-1 story 04 - merges a settings save onto what is stored, then checks the result. First error wins,
// in this order: each limit's range (5 minutes to 14 days, whole numbers), quiet times (HH:MM), time zone,
// hourly cap (1 to 100), now <= today <= week, then "on needs a fallback person" (principle P-3).
// `patch` holds ONLY the keys the caller sent: an optional number arrives as 0 and text as "" when omitted
// (CLAUDE.md), so presence is read with |has on the raw body, never from $input. An omitted key keeps its
// stored value. `current` is the output of communication/policy_for. Returns the merged settings and the
// list of real changes (before and after).
// Twin: webapp/protype-2/src/communication/policyRules.ts (validatePolicyPatch); both run policyFixtures.json.
function "communication/validate_policy" {
  input {
    json current
    json patch
  }

  stack {
    var $m_enabled {
      value = (($input.patch|has:"enabled") ? ($input.patch|get:"enabled":false) : $input.current.enabled)
    }

    var $m_fallback {
      value = (($input.patch|has:"fallback_user_id") ? ($input.patch|get:"fallback_user_id":0) : $input.current.fallback_user_id)
    }

    var $m_now {
      value = (($input.patch|has:"limit_now_minutes") ? ($input.patch|get:"limit_now_minutes":0) : $input.current.limit_now_minutes)
    }

    var $m_today {
      value = (($input.patch|has:"limit_today_minutes") ? ($input.patch|get:"limit_today_minutes":0) : $input.current.limit_today_minutes)
    }

    var $m_week {
      value = (($input.patch|has:"limit_week_minutes") ? ($input.patch|get:"limit_week_minutes":0) : $input.current.limit_week_minutes)
    }

    var $m_from {
      value = (($input.patch|has:"quiet_from") ? ($input.patch|get:"quiet_from":"") : $input.current.quiet_from)
    }

    var $m_to {
      value = (($input.patch|has:"quiet_to") ? ($input.patch|get:"quiet_to":"") : $input.current.quiet_to)
    }

    var $m_tz {
      value = (($input.patch|has:"timezone") ? ($input.patch|get:"timezone":"") : $input.current.timezone)
    }

    var $m_cap {
      value = (($input.patch|has:"hourly_cap") ? ($input.patch|get:"hourly_cap":0) : $input.current.hourly_cap)
    }

    var $now_int {
      value = $m_now|to_int
    }

    var $today_int {
      value = $m_today|to_int
    }

    var $week_int {
      value = $m_week|to_int
    }

    var $cap_int {
      value = $m_cap|to_int
    }

    var $fallback_int {
      value = $m_fallback|to_int
    }

    var $now_bad {
      value = ($now_int != $m_now) || ($now_int < 5) || ($now_int > 20160)
    }

    var $today_bad {
      value = ($today_int != $m_today) || ($today_int < 5) || ($today_int > 20160)
    }

    var $week_bad {
      value = ($week_int != $m_week) || ($week_int < 5) || ($week_int > 20160)
    }

    var $cap_bad {
      value = ($cap_int != $m_cap) || ($cap_int < 1) || ($cap_int > 100)
    }

    var $from_ok {
      value = "/^([01][0-9]|2[0-3]):[0-5][0-9]$/"|regex_matches:$m_from
    }

    var $to_ok {
      value = "/^([01][0-9]|2[0-3]):[0-5][0-9]$/"|regex_matches:$m_to
    }

    // A time zone is valid when it is on the supported list (the page offers the same list). The time zone
    // database does NOT refuse an invented name (checked live: "Mars/Base" formats as UTC), so membership is
    // tested against the list. Comma-separated because a pipe inside a string breaks the parser.
    var $tz_list {
      value = ",UTC,America/New_York,America/Chicago,America/Denver,America/Phoenix,America/Los_Angeles,America/Anchorage,Pacific/Honolulu,America/Toronto,America/Vancouver,America/Mexico_City,America/Bogota,America/Lima,America/Sao_Paulo,America/Argentina/Buenos_Aires,America/Santiago,Europe/London,Europe/Dublin,Europe/Lisbon,Europe/Madrid,Europe/Paris,Europe/Berlin,Europe/Rome,Europe/Amsterdam,Europe/Zurich,Europe/Stockholm,Europe/Athens,Europe/Helsinki,Europe/Istanbul,Europe/Moscow,Africa/Cairo,Africa/Lagos,Africa/Johannesburg,Africa/Nairobi,Asia/Dubai,Asia/Karachi,Asia/Kolkata,Asia/Dhaka,Asia/Bangkok,Asia/Jakarta,Asia/Singapore,Asia/Hong_Kong,Asia/Shanghai,Asia/Manila,Asia/Tokyo,Asia/Seoul,Australia/Perth,Australia/Sydney,Australia/Melbourne,Pacific/Auckland,"
    }

    var $tz_needle {
      value = "," ~ $m_tz ~ ","
    }

    var $tz_ok {
      value = $tz_list|contains:$tz_needle
    }

    var $err_code {
      value = ""
    }

    var $err_field {
      value = ""
    }

    var $err_text {
      value = ""
    }

    conditional {
      if ($err_code == "" && $now_bad) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "limit_now_minutes"
        }

        var.update $err_text {
          value = "The \"now\" time limit must be a whole number of minutes between 5 minutes and 14 days (20160 minutes)."
        }
      }
    }

    conditional {
      if ($err_code == "" && $today_bad) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "limit_today_minutes"
        }

        var.update $err_text {
          value = "The \"today\" time limit must be a whole number of minutes between 5 minutes and 14 days (20160 minutes)."
        }
      }
    }

    conditional {
      if ($err_code == "" && $week_bad) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "limit_week_minutes"
        }

        var.update $err_text {
          value = "The \"this week\" time limit must be a whole number of minutes between 5 minutes and 14 days (20160 minutes)."
        }
      }
    }

    conditional {
      if ($err_code == "" && $from_ok == false) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "quiet_from"
        }

        var.update $err_text {
          value = "The quiet hours start must be a time like 21:00."
        }
      }
    }

    conditional {
      if ($err_code == "" && $to_ok == false) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "quiet_to"
        }

        var.update $err_text {
          value = "The quiet hours end must be a time like 07:00."
        }
      }
    }

    conditional {
      if ($err_code == "" && $tz_ok == false) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "timezone"
        }

        var.update $err_text {
          value = "That time zone is not one we know. Pick one from the list."
        }
      }
    }

    conditional {
      if ($err_code == "" && $cap_bad) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "hourly_cap"
        }

        var.update $err_text {
          value = "The hourly limit must be a whole number between 1 and 100."
        }
      }
    }

    conditional {
      if ($err_code == "" && $now_int > $today_int) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "limit_now_minutes"
        }

        var.update $err_text {
          value = "The \"now\" limit cannot be longer than the \"today\" limit."
        }
      }
    }

    conditional {
      if ($err_code == "" && $today_int > $week_int) {
        var.update $err_code {
          value = "E-COMM-018"
        }

        var.update $err_field {
          value = "limit_today_minutes"
        }

        var.update $err_text {
          value = "The \"today\" limit cannot be longer than the \"this week\" limit."
        }
      }
    }

    var $on_needs_fallback {
      value = ($m_enabled == true) && ($fallback_int < 1)
    }

    conditional {
      if ($err_code == "" && $on_needs_fallback) {
        var.update $err_code {
          value = "E-COMM-011"
        }

        var.update $err_field {
          value = "fallback_user_id"
        }

        var.update $err_text {
          value = "Choose who is told when nobody else can be."
        }
      }
    }

    var $ok {
      value = ($err_code == "")
    }

    var $err_message {
      value = $ok ? "" : ($err_text ~ " (" ~ $err_code ~ ")")
    }

    // The real changes, for the change record: only keys the caller sent whose value differs.
    var $changes {
      value = []
    }

    var $c_enabled {
      value = ($input.patch|has:"enabled") && ($m_enabled != $input.current.enabled)
    }

    conditional {
      if ($c_enabled) {
        var $ce_before {
          value = $input.current.enabled
        }

        array.push $changes {
          value = {field: "enabled", before: $ce_before, after: $m_enabled}
        }
      }
    }

    var $c_fallback {
      value = ($input.patch|has:"fallback_user_id") && ($fallback_int != $input.current.fallback_user_id)
    }

    conditional {
      if ($c_fallback) {
        var $cf_before {
          value = $input.current.fallback_user_id
        }

        array.push $changes {
          value = {field: "fallback_user_id", before: $cf_before, after: $fallback_int}
        }
      }
    }

    var $c_now {
      value = ($input.patch|has:"limit_now_minutes") && ($now_int != $input.current.limit_now_minutes)
    }

    conditional {
      if ($c_now) {
        var $cn_before {
          value = $input.current.limit_now_minutes
        }

        array.push $changes {
          value = {field: "limit_now_minutes", before: $cn_before, after: $now_int}
        }
      }
    }

    var $c_today {
      value = ($input.patch|has:"limit_today_minutes") && ($today_int != $input.current.limit_today_minutes)
    }

    conditional {
      if ($c_today) {
        var $ct_before {
          value = $input.current.limit_today_minutes
        }

        array.push $changes {
          value = {field: "limit_today_minutes", before: $ct_before, after: $today_int}
        }
      }
    }

    var $c_week {
      value = ($input.patch|has:"limit_week_minutes") && ($week_int != $input.current.limit_week_minutes)
    }

    conditional {
      if ($c_week) {
        var $cw_before {
          value = $input.current.limit_week_minutes
        }

        array.push $changes {
          value = {field: "limit_week_minutes", before: $cw_before, after: $week_int}
        }
      }
    }

    var $c_from {
      value = ($input.patch|has:"quiet_from") && ($m_from != $input.current.quiet_from)
    }

    conditional {
      if ($c_from) {
        var $cq_before {
          value = $input.current.quiet_from
        }

        array.push $changes {
          value = {field: "quiet_from", before: $cq_before, after: $m_from}
        }
      }
    }

    var $c_to {
      value = ($input.patch|has:"quiet_to") && ($m_to != $input.current.quiet_to)
    }

    conditional {
      if ($c_to) {
        var $cr_before {
          value = $input.current.quiet_to
        }

        array.push $changes {
          value = {field: "quiet_to", before: $cr_before, after: $m_to}
        }
      }
    }

    var $c_tz {
      value = ($input.patch|has:"timezone") && ($m_tz != $input.current.timezone)
    }

    conditional {
      if ($c_tz) {
        var $cz_before {
          value = $input.current.timezone
        }

        array.push $changes {
          value = {field: "timezone", before: $cz_before, after: $m_tz}
        }
      }
    }

    var $c_cap {
      value = ($input.patch|has:"hourly_cap") && ($cap_int != $input.current.hourly_cap)
    }

    conditional {
      if ($c_cap) {
        var $cc_before {
          value = $input.current.hourly_cap
        }

        array.push $changes {
          value = {field: "hourly_cap", before: $cc_before, after: $cap_int}
        }
      }
    }

    var $tz_default_after {
      value = ($input.patch|has:"timezone") ? false : $input.current.timezone_is_default
    }
  }

  response = {
    ok     : $ok
    code   : $err_code
    field  : $err_field
    message: $err_message
    changes: $changes
    merged : {enabled: $m_enabled, fallback_user_id: $fallback_int, limit_now_minutes: $now_int, limit_today_minutes: $today_int, limit_week_minutes: $week_int, quiet_from: $m_from, quiet_to: $m_to, timezone: $m_tz, hourly_cap: $cap_int, timezone_is_default: $tz_default_after}
  }
}
