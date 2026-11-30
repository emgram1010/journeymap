// COMM-1 story 05 - one need to tell one recipient something about one step. NEW table.
// Written ONLY by communication/open_notification. THE UNIQUE INDEX on (work_task_id, rule_key,
// trigger_event_id, recipient_user_id) is the only guard against doubles: a transaction does not stop
// two overlapping requests (CLAUDE.md), the index does, and the loser is traced R-08.
// trigger_event_id names what caused it: "log:<activity_log id>", "exc:<work_item_exception id>",
// "due:<work_task id>" or "long:<work_task id>" (timer rules fire once per step per rule).
// Append-only apart from state and its timestamps (story 08 moves state). Never deleted by a user; a task
// removes rows older than 90 days and logs its count.
table notification {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    int account_id? {
      table = "account"
    }

    int work_item_id? {
      table = "work_item"
    }

    int work_task_id? {
      table = "work_task"
    }

    text stage_key?
    int journey_map_version_id? {
      table = "journey_map_version"
      description = "The version the job is pinned to; the rule came from here."
    }

    text rule_key?
    text trigger?
    text trigger_event_id? {
      description = "log:<id>, exc:<id>, due:<task id> or long:<task id>."
    }

    int recipient_user_id? {
      table = "user"
    }

    bool no_owner? {
      description = "True when nobody was on the step and the fallback person was told (R-05)."
    }

    int actor_user_id? {
      table = "user"
      description = "Who caused the event (0 for timer rules)."
    }

    text expected_action?
    text urgency?
    text topic?
    text message? {
      description = "The rule's message template, placeholders not yet filled (pipes fill them)."
    }

    enum state?=open {
      values = ["open", "acted", "acknowledged", "escalated", "expired", "cancelled"]
    }

    timestamp opened_at?
    timestamp deadline_at? {
      description = "opened_at + the policy's limit for the urgency, stamped once. A later policy change never moves it."
    }

    timestamp closed_at?
    int closed_by_user_id? {
      table = "user"
      description = "Who did the thing that closed it (acted / cancelled / acknowledged). 0 = the system."
    }

    timestamp acknowledged_at? {
      description = "When the recipient pressed Got it."
    }

    bool deadline_extended? {
      description = "Got it on an action notice extends the deadline once; true after that."
    }

    int escalated_from? {
      description = "Story 08: on an escalation row, the ROOT notification of the chain. 0 on a root."
    }

    int escalation_level? {
      description = "0 = the first person told; 1 = plan admins; 2 = the fallback person."
    }

    int escalated_to_user_id? {
      table = "user"
      description = "On a notice that escalated: the first person told next (shown as 'escalated to [name]')."
    }

    bool nobody_acted? {
      description = "The top of the chain passed its deadline: listed under Nobody acted on the Health page."
    }
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree|unique", field: [{name: "work_task_id", op: "asc"}, {name: "rule_key", op: "asc"}, {name: "trigger_event_id", op: "asc"}, {name: "recipient_user_id", op: "asc"}]}
    {type: "btree", field: [{name: "recipient_user_id", op: "asc"}, {name: "state", op: "asc"}]}
    {type: "btree", field: [{name: "account_id", op: "asc"}, {name: "state", op: "asc"}]}
    {type: "btree", field: [{name: "state", op: "asc"}, {name: "deadline_at", op: "asc"}]}
    {type: "btree", field: [{name: "trigger_event_id", op: "asc"}, {name: "rule_key", op: "asc"}]}
    {type: "btree", field: [{name: "escalated_from", op: "asc"}]}
  ]
}
