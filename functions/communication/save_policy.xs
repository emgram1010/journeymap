// COMM-1 story 04 - saves the account's communication settings. The ONLY writer of comm_setting.
// Steps: read what is stored (policy_for) -> validate the merged result (validate_policy, first error wins)
// -> check the fallback person is a real member of THIS account -> write only the keys the caller sent
// -> log who, when, and the before and after of each change.
// An omitted key is never written, so a save can never overwrite a stored value with 0 or "". The account
// time zone is written only when the caller sends it, so "never set" stays visible (the page warns).
// Two admins saving at once: the unique index on account_id makes the second FIRST-save fail cleanly;
// otherwise last save wins and both are in the change record (event_log).
// Deadlines already running are NOT rewritten: they are stamped on the notification when it opens.
function "communication/save_policy" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    json patch
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/policy_for" {
      input = {account_id: $input.account_id}
    } as $current

    function.run "communication/validate_policy" {
      input = {current: $current, patch: $input.patch}
    } as $checked

    conditional {
      if ($checked.ok == false) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "setting.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "account"
            entity_id     : $input.account_id
            correlation_id: $input.correlation_id
            error_code    : $checked.code
            message       : $checked.message
          }
        } as $_rejected_logged
      }
    }

    precondition ($checked.ok) {
      error_type = "inputerror"
      error = $checked.message
    }

    // The fallback person must be on this account (never another account's user).
    var $sent_fallback {
      value = ($input.patch|has:"fallback_user_id") && ($checked.merged.fallback_user_id > 0)
    }

    var $fallback_found {
      value = true
    }

    conditional {
      if ($sent_fallback) {
        db.query user {
          where = $db.user.id == $checked.merged.fallback_user_id && $db.user.account_id == $input.account_id
          return = {type: "count"}
        } as $fallback_count

        var.update $fallback_found {
          value = ($fallback_count > 0)
        }
      }
    }

    conditional {
      if ($fallback_found == false) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "setting.rejected"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "account"
            entity_id     : $input.account_id
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-011"
            message       : "Settings save refused: the fallback person is not on this account."
          }
        } as $_fallback_logged
      }
    }

    var $fallback_msg {
      value = "Choose who is told when nobody else can be: that person is not on this team. (" ~ "E-COMM-011)"
    }

    precondition ($fallback_found) {
      error_type = "inputerror"
      error = $fallback_msg
    }

    var $now_ms {
      value = now|to_int
    }

    db.query comm_setting {
      where = $db.comm_setting.account_id == $input.account_id
      return = {type: "single"}
    } as $stored

    var $stored_id {
      value = $stored|get:"id":0
    }

    // Only the keys the caller sent change. For every other column the STORED value is written back as it
    // is (0 or "" if never set), so a save can never overwrite a value it did not mean to touch. These are
    // plain vars, not ternaries inside the data object (an object literal drops keys after a ternary).

    var $w_enabled {
      value = (($input.patch|has:"enabled") ? $checked.merged.enabled : ($stored|get:"enabled":false))
    }

    var $w_fallback_user_id {
      value = (($input.patch|has:"fallback_user_id") ? $checked.merged.fallback_user_id : ($stored|get:"fallback_user_id":0))
    }

    var $w_limit_now_minutes {
      value = (($input.patch|has:"limit_now_minutes") ? $checked.merged.limit_now_minutes : ($stored|get:"limit_now_minutes":0))
    }

    var $w_limit_today_minutes {
      value = (($input.patch|has:"limit_today_minutes") ? $checked.merged.limit_today_minutes : ($stored|get:"limit_today_minutes":0))
    }

    var $w_limit_week_minutes {
      value = (($input.patch|has:"limit_week_minutes") ? $checked.merged.limit_week_minutes : ($stored|get:"limit_week_minutes":0))
    }

    var $w_quiet_from {
      value = (($input.patch|has:"quiet_from") ? $checked.merged.quiet_from : ($stored|get:"quiet_from":""))
    }

    var $w_quiet_to {
      value = (($input.patch|has:"quiet_to") ? $checked.merged.quiet_to : ($stored|get:"quiet_to":""))
    }

    var $w_timezone {
      value = (($input.patch|has:"timezone") ? $checked.merged.timezone : ($stored|get:"timezone":""))
    }

    var $w_hourly_cap {
      value = (($input.patch|has:"hourly_cap") ? $checked.merged.hourly_cap : ($stored|get:"hourly_cap":0))
    }

    conditional {
      if ($stored_id > 0) {
        db.patch comm_setting {
          field_name = "id"
          field_value = $stored_id
          data = {
            updated_at        : "now"
            updated_by_user_id: $input.user_id
            enabled           : $w_enabled
            fallback_user_id  : $w_fallback_user_id
            limit_now_minutes : $w_limit_now_minutes
            limit_today_minutes: $w_limit_today_minutes
            limit_week_minutes: $w_limit_week_minutes
            quiet_from        : $w_quiet_from
            quiet_to          : $w_quiet_to
            timezone          : $w_timezone
            hourly_cap        : $w_hourly_cap
          }
        } as $_patched
      }

      else {
        db.add comm_setting {
          data = {
            updated_at         : "now"
            updated_by_user_id : $input.user_id
            account_id         : $input.account_id
            enabled            : $w_enabled
            fallback_user_id   : $w_fallback_user_id
            limit_now_minutes  : $w_limit_now_minutes
            limit_today_minutes: $w_limit_today_minutes
            limit_week_minutes : $w_limit_week_minutes
            quiet_from         : $w_quiet_from
            quiet_to           : $w_quiet_to
            timezone           : $w_timezone
            hourly_cap         : $w_hourly_cap
          }
        } as $_added
      }
    }

    // One event per save: who (user_id), when (the event time), and the before and after of each change.
    // No secrets live in these settings.
    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : "setting.changed"
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "account"
        entity_id     : $input.account_id
        correlation_id: $input.correlation_id
        message       : "Communication settings saved."
        metadata      : {changes: $checked.changes}
      }
    } as $_changed_logged

    function.run "communication/policy_for" {
      input = {account_id: $input.account_id}
    } as $after
  }

  response = {policy: $after, changes: $checked.changes}
}
