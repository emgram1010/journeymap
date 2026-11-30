// COMM-1 story 08 - worker part: a notice whose job has closed (completed or cancelled) expires. Checks every
// open or escalated notice; patches by id; a trace line and an event per notice. Safe to run any number of
// times: an expired notice is no longer open. (Undoing the event itself is handled by close_for_event.)
function "communication/worker_expire" {
  input {
    text correlation_id?
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $zero {
      value = 0
    }

    db.query notification {
      where = $db.notification.state == "open" || $db.notification.state == "escalated"
      sort = {id: "asc"}
      return = {type: "list"}
    } as $live

    var $expired_count {
      value = 0
    }

    foreach ($live) {
      each as $n {
        db.get work_item {
          field_name = "id"
          field_value = $n.work_item_id
        } as $job

        var $job_status {
          value = ($job != null) ? $job.status : "cancelled"
        }

        var $closed_job {
          value = ($job_status == "completed") || ($job_status == "cancelled")
        }

        var.update $expired_count {
          value = $expired_count + ($closed_job|to_int)
        }

        conditional {
          if ($closed_job) {
            db.patch notification {
              field_name = "id"
              field_value = $n.id
              data = {state: "expired", closed_at: $now_ms}
            } as $_expired

            var $ref {
              value = "job:" ~ ($n.work_item_id|to_text)
            }

            function.run "communication/write_trace" {
              input = {
                account_id       : $n.account_id
                trigger_event_id : $ref
                trigger          : $n.trigger
                work_item_id     : $n.work_item_id
                work_task_id     : $n.work_task_id
                stage_key        : $n.stage_key
                rule_key         : $n.rule_key
                recipient_user_id: $n.recipient_user_id
                reason           : "expired"
                notification_id  : $n.id
                detail           : $job_status
              }
            } as $_t

            function.run "ops/log_event" {
              input = {
                feature       : "comm"
                step          : "notification.expired"
                outcome       : "success"
                severity      : "info"
                user_id       : $zero
                account_id    : $n.account_id
                entity_type   : "notification"
                entity_id     : $n.id
                correlation_id: $input.correlation_id
                message       : "The job closed, so its open notice expired."
                metadata      : {job_status: $job_status}
              }
            } as $_logged
          }
        }
      }
    }
  }

  response = {expired: $expired_count}
}
