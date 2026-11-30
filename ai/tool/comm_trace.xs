// COMM-1 story 09 - read-only "why didn't [person] get a message about [job]?" for an AI doing support. Follows the
// knowledge map "Support - a message did not arrive". It runs the SAME lookup as the Why not? screen
// (communication/explain), so the answer is identical: one line per decision, newest first, with the reason code,
// who fixes it and the fix. Ids and reason codes only: no message text, no address. It never writes.
// The account is the CALLER's, taken from the gate (the tool has no account input), and the caller must be an
// admin of that account or the account's own AI login (E-COMM-012). A person or a job in another
// account simply has no lines.
tool comm_trace {
  instructions = "Why did or didn't a person get a communication notice about a job or step? Give a person (user_id) and/or a job (work_item_id) or step (work_task_id). Returns one line per decision, newest first: the reason code (R-01 to R-14, or matched / acted / acknowledged / escalated), the reason in plain words, who can fix it, and the fix. 'No event was recorded' means the step event itself is missing: check Execution, not communication. Read-only; it shows ids and codes, never message text."

  input {
    int user_id? {
      description = "The person who should have been told. Leave 0 to look at the whole job."
    }

    int work_item_id? {
      description = "The job. Leave 0 if you give a person or a step."
    }

    int work_task_id? {
      description = "One step of a job. Leave 0 if you give a person or a job."
    }

    text stage_key? filters=trim {
      description = "Optional: only this stage of the map, for example s2."
    }

    text ticket? filters=trim {
      description = "COP-1 run ticket from your context. If you were given one, pass it on every tool call exactly as given. Otherwise leave it empty."
    }
  }

  stack {
    function.run "journey/tool_gate" {
      input = {journey_map_id: 0, ticket: $input.ticket, tool: "comm_trace", kind: "read"}
    } as $cop1_gate

    var $caller_account {
      value = $cop1_gate.account_id ?? 0
    }

    var $caller_user {
      value = $cop1_gate.user_id ?? 0
    }

    var $no_caller_msg {
      value = "That call could not be identified."
    }

    precondition ($caller_account != 0 && $caller_user != 0) {
      error_type = "accessdenied"
      error = $no_caller_msg
    }

    // Who may look: an owner or admin of the account, or the account's own AI login (the copilot runs as
    // its own member-level identity, so an admin-only check refused it every time). A plain member is
    // refused (E-COMM-012). The answer is ids and reason codes only.
    function.run "usr/account_rank" {
      input = {user_id: $caller_user}
    } as $rank

    var $same_account {
      value = ($rank.account_id == $caller_account)
    }

    var $may_look {
      value = $rank.found && $same_account && ($rank.is_owner || $rank.is_admin || $rank.is_ai)
    }

    var $refused_msg {
      value = "Only an admin, or this account's copilot, can look up why a message was or was not sent. (E-COMM-" ~ "012)"
    }

    precondition ($may_look) {
      error_type = "accessdenied"
      error = $refused_msg
    }

    function.run "communication/explain" {
      input = {
        account_id    : $caller_account
        user_id       : $input.user_id
        work_item_id  : $input.work_item_id
        work_task_id  : $input.work_task_id
        stage_key     : $input.stage_key
        from_ms       : 0
        to_ms         : 0
        viewer_user_id: $caller_user
        correlation_id: ""
      }
    } as $answer
  }

  response = $answer
}
