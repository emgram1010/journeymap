// COMM-1 story 05 - one decision the matcher made, INCLUDING the decision to do nothing. NEW table.
// This is what answers "why didn't I get a message?" (story 09). Append-only, never edited. NOT pruned
// with event_log; a task removes rows older than 90 days and logs its count.
// reason: "matched" or a reason code R-01 .. R-13 (SUPPORT.md lists them all).
table notification_trace {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    int account_id? {
      table = "account"
    }

    text trigger_event_id?
    text trigger?
    int work_item_id? {
      table = "work_item"
    }

    int work_task_id? {
      table = "work_task"
    }

    text stage_key?
    text rule_key?
    int recipient_user_id? {
      table = "user"
    }

    text reason?
    int notification_id? {
      table = "notification"
    }

    text detail?
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree", field: [{name: "work_task_id", op: "asc"}, {name: "created_at", op: "desc"}]}
    {type: "btree", field: [{name: "account_id", op: "asc"}, {name: "created_at", op: "desc"}]}
    {type: "btree", field: [{name: "trigger_event_id", op: "asc"}]}
  ]
}
