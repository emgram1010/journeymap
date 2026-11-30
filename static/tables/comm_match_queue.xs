// COMM-1 story 05 - one step event still to be matched. NEW table. Written INSIDE the event's own
// db.transaction by log/record_task_event (event and queue row succeed or fail together), so a crash
// between recording and matching loses nothing. Deleted once matched; a row that stays means the matcher
// failed and the worker (story 08) retries it. No unique index on purpose: the insert must never collide,
// because a failed insert would roll back the step event itself.
table comm_match_queue {
  auth = false

  schema {
    int id

    timestamp created_at?=now {
      visibility = "private"
    }

    int activity_log_id? {
      table = "activity_log"
    }

    int account_id? {
      table = "account"
    }

    int work_task_id? {
      table = "work_task"
    }

    int attempts?
  }

  index = [
    {type: "primary", field: [{name: "id"}]}
    {type: "btree", field: [{name: "activity_log_id", op: "asc"}]}
  ]
}
