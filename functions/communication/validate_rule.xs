// COMM-1 story 02 (US-COMM-1-02) - Checks ONE communication rule. Pure: no database, no logging; the
// caller (communication/validate_cell_rules, and the publish check in story 03) logs.
//
// The lists come from communication/rule_catalog (twin: ruleCatalog.ts). The golden cases both twins
// must agree on are in webapp/protype-2/src/communication/ruleFixtures.json.
//
// FIRST ERROR WINS, in this order: kind, trigger, reason, audience, action, urgency, topic, message.
// There is no early return in XanoScript, so each check is guarded by "no error yet". These guards sit
// OUTSIDE any foreach on purpose (a condition that reads a variable updated earlier in the SAME loop
// iteration silently discards its writes, CLAUDE.md).
//
// Why a message is built from a plain text plus the code: the error-code guard test compares every
// literal message with the catalog. Several different sentences share one code here, so each is
// joined to its code at runtime instead.
//
// Things this file must not contain, because the parser breaks on them: a pipe character inside a
// string literal (so no regex alternation, no "a|b" text), and a number typed inside an object
// literal. The web-address test therefore uses plain substring checks.
function "communication/validate_rule" {
  input {
    json rule
  }

  stack {
    var $raw {
      value = $input.rule
    }

    var $rule_key {
      value = ""
    }

    var $kind {
      value = ""
    }

    var $trigger {
      value = ""
    }

    var $reason_code {
      value = ""
    }

    var $audience {
      value = ""
    }

    var $action {
      value = ""
    }

    var $urgency {
      value = ""
    }

    var $topic {
      value = ""
    }

    var $message {
      value = ""
    }

    // A rule that is not an object at all (a string, a number) leaves every field empty and fails the
    // first check, instead of throwing.
    try_catch {
      try {
        group {
          stack {
            var.update $rule_key {
              value = (($raw|get:"rule_key":"") ?? "")|to_text|trim
            }

            var.update $kind {
              value = (($raw|get:"kind":"") ?? "")|to_text|trim
            }

            var.update $trigger {
              value = (($raw|get:"trigger":"") ?? "")|to_text|trim
            }

            var.update $reason_code {
              value = (($raw|get:"reason_code":"") ?? "")|to_text|trim
            }

            var.update $audience {
              value = (($raw|get:"audience":"") ?? "")|to_text|trim
            }

            var.update $action {
              value = (($raw|get:"expected_action":"") ?? "")|to_text|trim
            }

            var.update $urgency {
              value = (($raw|get:"urgency":"") ?? "")|to_text|trim
            }

            var.update $topic {
              value = (($raw|get:"topic":"") ?? "")|to_text|trim|lower
            }

            var.update $message {
              value = (($raw|get:"message":"") ?? "")|to_text|trim
            }
          }
        }
      }

      catch {
      }
    }

    var $kind_ok {
      value = ($kind == "push" || $kind == "fyi")
    }

    var $trigger_ok {
      value = ($trigger == "step.blocked" || $trigger == "step.completed" || $trigger == "step.skipped" || $trigger == "step.reopened" || $trigger == "step.not_started_by_due" || $trigger == "step.running_long" || $trigger == "exception.raised")
    }

    var $reason_ok {
      value = ($trigger == "exception.raised" && ($reason_code == "waiting_on_someone" || $reason_code == "missing_information" || $reason_code == "something_went_wrong" || $reason_code == "other"))
    }

    // TEAM-1 story 03: or a team, written team:<key> (the team's fixed id). Only the SHAPE is checked here;
    // whether the team exists and is active is the publish check's job (gate_findings) and the matcher's.
    var $audience_is_team {
      value = ("/^team:[a-z0-9][a-z0-9-]{0,29}$/"|regex_matches:$audience)
    }

    var $audience_ok {
      value = ($audience == "step_performer" || $audience == "next_step_performer" || $audience == "previous_step_performer" || $audience == "plan_admins" || $audience_is_team)
    }

    var $action_ok {
      value = ($action == "resolve_block" || $action == "start_step" || $action == "decide_exception" || $action == "review" || $action == "acknowledge")
    }

    var $urgency_ok {
      value = ($urgency == "now" || $urgency == "today" || $urgency == "this_week")
    }

    var $topic_len {
      value = $topic|strlen
    }

    var $topic_shape_ok {
      value = ("/^[a-z0-9][a-z0-9-]*$/"|regex_matches:$topic)
    }

    var $topic_ok {
      value = ($topic == "" || ($topic_len <= 40 && $topic_shape_ok))
    }

    var $is_push {
      value = ($kind == "push")
    }

    var $code {
      value = ""
    }

    var $field {
      value = ""
    }

    var $friendly {
      value = ""
    }

    // 1. kind
    conditional {
      if ($code == "" && $kind_ok == false) {
        var.update $code {
          value = "E-COMM-013"
        }

        var.update $field {
          value = "kind"
        }

        var.update $friendly {
          value = "Pick Push or FYI for the kind."
        }
      }
    }

    // 2. trigger
    conditional {
      if ($code == "" && $trigger_ok == false) {
        var.update $code {
          value = "E-COMM-002"
        }

        var.update $field {
          value = "trigger"
        }

        var.update $friendly {
          value = "Pick what should start this rule."
        }
      }
    }

    // 3. reason filter: only an exception takes one, from the fixed list
    conditional {
      if ($code == "" && $reason_code != "" && $reason_ok == false) {
        var.update $code {
          value = "E-COMM-013"
        }

        var.update $field {
          value = "reason_code"
        }

        var.update $friendly {
          value = "A reason can only be chosen for an exception, from the list."
        }
      }
    }

    // 4. audience (push only)
    conditional {
      if ($code == "" && $is_push && $audience_ok == false) {
        var.update $code {
          value = "E-COMM-003"
        }

        var.update $field {
          value = "audience"
        }

        var.update $friendly {
          value = "Pick who should be told."
        }
      }
    }

    // 5. expected action (push only): empty is E-COMM-001 (principle P-1), unknown is a list error
    conditional {
      if ($code == "" && $is_push && $action == "") {
        var.update $code {
          value = "E-COMM-001"
        }

        var.update $field {
          value = "expected_action"
        }

        var.update $friendly {
          value = "Say what the person should do, or make this an FYI."
        }
      }
    }

    conditional {
      if ($code == "" && $is_push && $action_ok == false) {
        var.update $code {
          value = "E-COMM-013"
        }

        var.update $field {
          value = "expected_action"
        }

        var.update $friendly {
          value = "Pick what the person should do from the list."
        }
      }
    }

    // 6. urgency (push only)
    conditional {
      if ($code == "" && $is_push && $urgency_ok == false) {
        var.update $code {
          value = "E-COMM-013"
        }

        var.update $field {
          value = "urgency"
        }

        var.update $friendly {
          value = "Pick how urgent this is."
        }
      }
    }

    // 7. topic. Story 04 adds the account's own topic list; until then a topic is a short id.
    conditional {
      if ($code == "" && $topic_ok == false) {
        var.update $code {
          value = "E-COMM-013"
        }

        var.update $field {
          value = "topic"
        }

        var.update $friendly {
          value = "Use a short topic id with letters, numbers and hyphens, or leave it empty."
        }
      }
    }

    // 8. message. Empty is only an error on a push rule.
    var $message_len {
      value = $message|strlen
    }

    var $leftover {
      value = $message|replace:"{job}":""|replace:"{step}":""|replace:"{item_count}":""|replace:"{reason}":""|replace:"{link}":""
    }

    var $has_open_brace {
      value = ($leftover|contains:"{")
    }

    var $has_close_brace {
      value = ($leftover|contains:"}")
    }

    var $lower_message {
      value = $message|lower
    }

    var $has_hash {
      value = ($message|contains:"#")
    }

    var $has_at {
      value = ($message|contains:"@")
    }

    var $has_scheme {
      value = ($lower_message|contains:"://")
    }

    var $has_www {
      value = ($lower_message|contains:"www.")
    }

    var $has_com {
      value = ($lower_message|contains:".com")
    }

    var $has_net {
      value = ($lower_message|contains:".net")
    }

    var $has_org {
      value = ($lower_message|contains:".org")
    }

    var $has_io {
      value = ($lower_message|contains:".io")
    }

    var $has_app {
      value = ($lower_message|contains:".app")
    }

    var $has_dev {
      value = ($lower_message|contains:".dev")
    }

    var $has_biz {
      value = ($lower_message|contains:".biz")
    }

    var $has_info {
      value = ($lower_message|contains:".info")
    }

    var $has_html {
      value = ("/<[a-zA-Z][^>]*>/"|regex_matches:$message)
    }

    var $has_address {
      value = ($has_hash || $has_at || $has_scheme || $has_www || $has_com || $has_net || $has_org || $has_io || $has_app || $has_dev || $has_biz || $has_info || $has_html)
    }

    conditional {
      if ($code == "" && $is_push && $message == "") {
        var.update $code {
          value = "E-COMM-004"
        }

        var.update $field {
          value = "message"
        }

        var.update $friendly {
          value = "Write the message people will see."
        }
      }
    }

    conditional {
      if ($code == "" && $message_len > 280) {
        var.update $code {
          value = "E-COMM-004"
        }

        var.update $field {
          value = "message"
        }

        var.update $friendly {
          value = "Keep the message to 280 characters or fewer."
        }
      }
    }

    conditional {
      if ($code == "" && ($has_open_brace || $has_close_brace)) {
        var.update $code {
          value = "E-COMM-004"
        }

        var.update $field {
          value = "message"
        }

        var.update $friendly {
          value = "Use only these placeholders: {job}, {step}, {item_count}, {reason}, {link}."
        }
      }
    }

    conditional {
      if ($code == "" && $has_address) {
        var.update $code {
          value = "E-COMM-014"
        }

        var.update $field {
          value = "message"
        }

        var.update $friendly {
          value = "Leave out web addresses, @mentions, channel names and formatting. The link is added for you."
        }
      }
    }

    // The normalised rule. An FYI never tells anyone and asks for nothing, so its audience, action and
    // urgency are dropped here rather than refused. Every value is a plain variable (a ternary inside an
    // object literal drops later keys, CLAUDE.md).
    var $out_audience {
      value = $audience
    }

    var $out_action {
      value = $action
    }

    var $out_urgency {
      value = $urgency
    }

    conditional {
      if ($is_push == false) {
        var.update $out_audience {
          value = ""
        }

        var.update $out_action {
          value = ""
        }

        var.update $out_urgency {
          value = ""
        }
      }
    }

    var $ok {
      value = ($code == "")
    }

    var $message_out {
      value = ($code == "") ? "" : ($friendly ~ " (" ~ $code ~ ")")
    }

    var $rule_out {
      value = null
    }

    conditional {
      if ($ok) {
        var.update $rule_out {
          value = {
            rule_key       : $rule_key
            kind           : $kind
            trigger        : $trigger
            reason_code    : $reason_code
            audience       : $out_audience
            expected_action: $out_action
            urgency        : $out_urgency
            topic          : $topic
            message        : $message
          }
        }
      }
    }
  }

  response = {
    ok     : $ok
    code   : $code
    field  : $field
    message: $message_out
    rule   : $rule_out
  }
}
