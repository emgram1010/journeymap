// COMM-1 story 04 - is this moment inside the account's quiet hours? The ONE place that does time-of-day
// maths for communication, always in the account's time zone (Epic-27 F-8: "today" is tomorrow in UTC).
// Start is inclusive, end is exclusive. A window that crosses midnight (21:00 to 07:00) works. "now"
// urgency is never held. from == to means no quiet hours. The daylight-saving shifts come from the time
// zone database through format_timestamp, never from an offset typed here.
// Twin: webapp/protype-2/src/communication/policyRules.ts (isQuiet); both run policyFixtures.json.
function "communication/is_quiet" {
  input {
    int now_ms
    text tz
    text from_time
    text to_time
    text urgency
  }

  stack {
    var $local {
      value = $input.now_ms|format_timestamp:"H:i":$input.tz
    }

    var $lh {
      value = $local|substr:0:2
    }

    var $lm {
      value = $local|substr:3:2
    }

    var $fh {
      value = $input.from_time|substr:0:2
    }

    var $fm {
      value = $input.from_time|substr:3:2
    }

    var $th {
      value = $input.to_time|substr:0:2
    }

    var $tm {
      value = $input.to_time|substr:3:2
    }

    var $local_min {
      value = ($lh|to_int) * 60 + ($lm|to_int)
    }

    var $from_min {
      value = ($fh|to_int) * 60 + ($fm|to_int)
    }

    var $to_min {
      value = ($th|to_int) * 60 + ($tm|to_int)
    }

    var $is_now {
      value = ($input.urgency == "now")
    }

    var $same {
      value = ($from_min == $to_min)
    }

    var $plain_window {
      value = ($from_min < $to_min)
    }

    var $in_plain {
      value = ($local_min >= $from_min) && ($local_min < $to_min)
    }

    var $in_wrapped {
      value = ($local_min >= $from_min) || ($local_min < $to_min)
    }

    var $inside {
      value = $plain_window ? $in_plain : $in_wrapped
    }

    var $quiet {
      value = ($is_now == false) && ($same == false) && $inside
    }
  }

  response = {quiet: $quiet, local_minutes: $local_min}
}
