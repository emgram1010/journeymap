// COMM-1 story 08 - what a step event on a notice's own step does to it. Pure. THE ONE closing table.
//   acted      the record shows the action the rule asked for (by anyone: closing is by event, not by person)
//   cancelled  the event that caused the notice was undone
//   ""         nothing (acted wins when one event is both)
// Twin: webapp/protype-2/src/communication/closeRules.ts (closeDecision); closeFixtures.json is the table.
// Lists are comma-wrapped strings tested with a substring check (|contains is a string filter; it does NOT
// work on arrays, CLAUDE.md). Map keys are prefixed "k:" so a lookup key can never be empty.
function "communication/close_decision" {
  input {
    text expected_action?
    text trigger?
    text event_type?
  }

  stack {
    var $acted_map {
      value = {}|set:"k:resolve_block":",unblocked,completed,skipped,"|set:"k:start_step":",started,completed,skipped,"|set:"k:decide_exception":",unblocked,completed,skipped,"|set:"k:review":","|set:"k:acknowledge":","
    }

    var $cancel_map {
      value = {}|set:"k:step.blocked":",unblocked,completed,skipped,"|set:"k:step.completed":",reopened,"|set:"k:step.skipped":",reopened,"|set:"k:step.reopened":",completed,skipped,"|set:"k:step.not_started_by_due":",started,completed,skipped,"|set:"k:step.running_long":",completed,skipped,"|set:"k:exception.raised":","
    }

    var $action_key {
      value = "k:" ~ ($input.expected_action ?? "")
    }

    var $trigger_key {
      value = "k:" ~ ($input.trigger ?? "")
    }

    var $acted_list {
      value = ($acted_map|get:$action_key:null) ?? ","
    }

    var $cancel_list {
      value = ($cancel_map|get:$trigger_key:null) ?? ","
    }

    var $needle {
      value = "," ~ ($input.event_type ?? "") ~ ","
    }

    var $has_event {
      value = ($input.event_type ?? "") != ""
    }

    var $is_acted {
      value = $acted_list|contains:$needle
    }

    var $is_cancelled {
      value = $cancel_list|contains:$needle
    }

    var $acted_hit {
      value = $has_event && $is_acted
    }

    var $cancel_hit {
      value = $has_event && $is_cancelled
    }

    var $outcome {
      value = $acted_hit ? "acted" : ""
    }

    conditional {
      if ($acted_hit == false && $cancel_hit) {
        var.update $outcome {
          value = "cancelled"
        }
      }
    }
  }

  response = {outcome: $outcome}
}
