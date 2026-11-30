// COMM-1 story 02 (US-COMM-1-02) - THE ONE PLACE the choices for a communication rule are listed.
//
// Pure. No database. Used by communication/validate_rule and communication/validate_cell_rules, and
// read by the app's twin (webapp/protype-2/src/communication/ruleCatalog.ts). A test reads this file
// and fails if the two differ, the same way the error catalog is kept in step.
//
// Nothing here names a channel or a vendor. A rule never holds a channel: it holds a trigger, an
// audience written relative to the step, an expected action and an urgency. The person comes from the
// plan when the event happens. The AI-manager audience is not listed: agents are parked (D-3).
//
// Numbers are taken from variables, never typed inside the object literal below (CLAUDE.md: a bare
// number in a multi-line object literal turns into null).
function "communication/rule_catalog" {
  input {
  }

  stack {
    var $kinds {
      value = ["push", "fyi"]
    }

    var $triggers {
      value = ["step.blocked", "step.completed", "step.skipped", "step.reopened", "step.not_started_by_due", "step.running_long", "exception.raised"]
    }

    var $audiences {
      value = ["step_performer", "next_step_performer", "previous_step_performer", "plan_admins"]
    }

    var $actions {
      value = ["resolve_block", "start_step", "decide_exception", "review", "acknowledge"]
    }

    var $urgencies {
      value = ["now", "today", "this_week"]
    }

    var $reason_codes {
      value = ["waiting_on_someone", "missing_information", "something_went_wrong", "other"]
    }

    var $placeholders {
      value = ["{job}", "{step}", "{item_count}", "{reason}", "{link}"]
    }

    var $message_limit {
      value = 280
    }

    var $per_stage_limit {
      value = 10
    }

    var $per_map_limit {
      value = 100
    }

    var $topic_limit {
      value = 40
    }
  }

  response = {
    kinds        : $kinds
    triggers     : $triggers
    audiences    : $audiences
    actions      : $actions
    urgencies    : $urgencies
    reason_codes : $reason_codes
    placeholders : $placeholders
    message_limit: $message_limit
    per_stage_limit: $per_stage_limit
    per_map_limit: $per_map_limit
    topic_limit  : $topic_limit
  }
}
