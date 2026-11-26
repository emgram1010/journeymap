// BRIEF-1 (US-BRIEF-1-02) — The one list of which map fields travel to
// the Planner and Execution, and to whom. A field travels ONLY if it is
// listed here; a missing field does not travel, so a field nobody has
// classified can never leak. private_keys never travel on any row and
// are refused by the checkbox endpoint (founder decision D-3).
// Keys are "actor_type::field_key", so a key is never empty. Values are
// plan, execution or both. Callers look a key up with a hoisted var and
// treat null as "none" (a variable key ignores the default argument).
// locked_keys (the task line and its done-when) always travel and offer
// no checkbox: tasks are built from them, so an uncheck would change how
// many tasks a version produces. On a row that plans work they already
// travel as cells[].task / done_when, so the brief does not repeat them.
// Twin of webapp/protype-2/src/brief/briefFields.ts; the unit test
// UT-BRIEF-1-15 reads this file and fails if the two lists differ.
function "pub/brief_fields" {
  input {
  }

  stack {
    var $audiences {
      value = {}
    }

    // internal
    var.update $audiences {
      value = $audiences|set:"internal::task_objective":"both"|set:"internal::entry_trigger":"both"|set:"internal::tools_systems":"execution"|set:"internal::information_needs":"execution"
    }

    var.update $audiences {
      value = $audiences|set:"internal::decisions_required":"execution"|set:"internal::handoff_dependencies":"both"|set:"internal::success_criteria":"both"|set:"internal::output_deliverable":"both"
    }

    // ai_agent
    var.update $audiences {
      value = $audiences|set:"ai_agent::ai_model_agent":"both"|set:"ai_agent::input_data":"execution"|set:"ai_agent::decision_output":"both"
    }

    var.update $audiences {
      value = $audiences|set:"ai_agent::confidence_threshold":"execution"|set:"ai_agent::escalation_logic":"both"|set:"ai_agent::model_owner":"plan"
    }

    // handoff
    var.update $audiences {
      value = $audiences|set:"handoff::trigger_event":"both"|set:"handoff::prerequisite_data":"execution"|set:"handoff::upstream_dependencies":"both"
    }

    var.update $audiences {
      value = $audiences|set:"handoff::handoff_output":"both"|set:"handoff::handoff_timing":"both"|set:"handoff::downstream_actor":"both"
    }

    // vendor
    var.update $audiences {
      value = $audiences|set:"vendor::role_at_step":"both"|set:"vendor::engagement_trigger":"both"|set:"vendor::information_needs":"execution"
    }

    var.update $audiences {
      value = $audiences|set:"vendor::information_returned":"execution"|set:"vendor::dependency_on_internal":"both"
    }

    // row-level pieces: a cell's free text, then the Description row. The
    // stage goal is a field OF the Description row (Epic-28 S-7): one
    // uncheck there hides stage goals for the whole map.
    var.update $audiences {
      value = $audiences|set:"_cell::content":"both"|set:"_description::content":"both"|set:"_description::stage_goal":"both"
    }
  }

  response = {
    audiences: $audiences,
    private_keys: ["pain_points", "friction_points", "assumptions", "employee_constraints"],
    locked_keys: ["task_objective", "success_criteria"],
    actor_types: ["internal", "ai_agent", "handoff", "vendor"]
  }
}
