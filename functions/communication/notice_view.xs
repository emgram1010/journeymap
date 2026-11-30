// COMM-1 story 06 - ONE notification as a person reads it: what happened, which job and step, what to do,
// and by when. The one place that turns a notification row into words, used by the in-app list AND by
// communication/deliver (so an outside pipe says exactly what the app says). Internal: it reads by id and
// does no tenancy check; every caller either filters by the recipient (the notice list) or is the matcher.
// The reason is not stored on the notification: it is read from the event that caused it (log:<activity id>
// or exc:<exception id>); timer rules have none. The link is a plain relative address with no token (S-2):
// opening it needs a login, and the app checks the person may see that job.
function "communication/notice_view" {
  input {
    int notification_id filters=min:1
  }

  stack {
    db.get notification {
      field_name = "id"
      field_value = $input.notification_id
    } as $n

    precondition ($n != null) {
      error_type = "notfound"
      error = "Notification not found"
    }

    db.get work_item {
      field_name = "id"
      field_value = $n.work_item_id
    } as $job

    var $job_title {
      value = ($job != null) ? $job.title : ""
    }

    db.query work_item_line {
      where = $db.work_item_line.work_item_id == $n.work_item_id
      return = {type: "count"}
    } as $line_count

    // The stage's label comes from the version the job is pinned to (the rule came from there too).
    var $stage_label {
      value = $n.stage_key
    }

    db.get journey_map_version {
      field_name = "id"
      field_value = $n.journey_map_version_id
    } as $ver

    var $stages {
      value = ($ver != null) ? ($ver.snapshot|get:"stages":[]) : []
    }

    foreach ($stages) {
      each as $st {
        conditional {
          if ($st.key == $n.stage_key) {
            var.update $stage_label {
              value = $st.label ?? $n.stage_key
            }
          }
        }
      }
    }

    // The reason, from the event that caused it.
    var $ref {
      value = $n.trigger_event_id ?? ""
    }

    var $ref_prefix {
      value = $ref|substr:0:4
    }

    var $ref_num {
      value = $ref|substr:4:20
    }

    var $ref_id {
      value = $ref_num|to_int
    }

    var $is_log {
      value = ($ref_prefix == "log:") && ($ref_id > 0)
    }

    var $is_exc {
      value = ($ref_prefix == "exc:") && ($ref_id > 0)
    }

    var $reason_code {
      value = ""
    }

    conditional {
      if ($is_log) {
        db.get activity_log {
          field_name = "id"
          field_value = $ref_id
        } as $log_row

        var.update $reason_code {
          value = ($log_row != null) ? ($log_row.reason_code ?? "") : ""
        }
      }

      elseif ($is_exc) {
        db.get work_item_exception {
          field_name = "id"
          field_value = $ref_id
        } as $exc_row

        var.update $reason_code {
          value = ($exc_row != null) ? ($exc_row.reason_code ?? "") : ""
        }
      }
    }

    var $link {
      value = "/perform?job=" ~ ($n.work_item_id|to_text)
    }

    // Story 08 - who it escalated to, and who closed it (names only; no other user field leaves here).
    db.get user {
      field_name = "id"
      field_value = $n.escalated_to_user_id
    } as $esc_user

    var $escalated_to_name {
      value = ($esc_user != null) ? ($esc_user.name ?? "") : ""
    }

    db.get user {
      field_name = "id"
      field_value = $n.closed_by_user_id
    } as $closer

    var $closed_by_name {
      value = ($closer != null) ? ($closer.name ?? "") : ""
    }

    var $template {
      value = ((($n.message ?? "") != "") ? $n.message : "{job}: {step}")
    }

    function.run "communication/render_message" {
      input = {template: $template, job: $job_title, step: $stage_label, item_count: $line_count, reason: $reason_code, link: $link}
    } as $rendered
  }

  response = {
    id             : $n.id
    state          : $n.state
    message        : $rendered.message
    job_id         : $n.work_item_id
    job_title      : $job_title
    work_task_id   : $n.work_task_id
    stage_key      : $n.stage_key
    stage_label    : $stage_label
    expected_action: $n.expected_action
    urgency        : $n.urgency
    topic          : $n.topic
    deadline_at    : $n.deadline_at
    opened_at      : $n.opened_at
    no_owner       : $n.no_owner
    link           : $link
    reason_code    : $reason_code
    recipient_user_id: $n.recipient_user_id
    account_id     : $n.account_id
    rule_key       : $n.rule_key
    acknowledged_at: $n.acknowledged_at
    deadline_extended: $n.deadline_extended
    escalation_level: $n.escalation_level
    escalated_to_name: $escalated_to_name
    closed_by_name : $closed_by_name
    nobody_acted   : $n.nobody_acted
  }
}
