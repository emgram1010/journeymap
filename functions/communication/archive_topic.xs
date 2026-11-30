// COMM-1 story 04 - archives a topic, or deletes it when nothing has ever used it.
// delete = false: archive (always allowed, safe to repeat). Archived topics stay readable.
// delete = true : refused E-COMM-019 when any PUBLISHED version of any map on this account carries a rule
//                 with this topic (the frozen rule would point at a topic that no longer exists). Rules in
//                 draft cells do not block: they are re-checked when published.
// The topic must belong to the caller's account (a topic id from another account is "not found").
function "communication/archive_topic" {
  input {
    int account_id filters=min:1
    int user_id filters=min:1
    int topic_id filters=min:1
    bool delete
    text correlation_id? filters=trim
  }

  stack {
    db.query comm_topic {
      where = $db.comm_topic.id == $input.topic_id && $db.comm_topic.account_id == $input.account_id
      return = {type: "single"}
    } as $topic

    var $topic_found {
      value = ($topic|get:"id":0) > 0
    }

    precondition ($topic_found) {
      error_type = "notfound"
      error = "Topic not found."
    }

    var $topic_key {
      value = $topic|get:"key":""
    }

    db.query journey_map {
      where = $db.journey_map.account_id == $input.account_id
      return = {type: "list"}
      output = ["id"]
    } as $maps

    var $map_ids {
      value = [-1]
    }

    foreach ($maps) {
      each as $m {
        array.push $map_ids {
          value = $m.id
        }
      }
    }

    var $used_count {
      value = 0
    }

    conditional {
      if ($input.delete) {
        db.query journey_map_version {
          where = $db.journey_map_version.journey_map_id in $map_ids
          return = {type: "list"}
        } as $versions

        foreach ($versions) {
          each as $v {
            var $rules {
              value = $v.snapshot|get:"communication":[]
            }

            foreach ($rules) {
              each as $r {
                var $rule_topic {
                  value = $r|get:"topic":""
                }

                conditional {
                  if ($rule_topic == $topic_key) {
                    var.update $used_count {
                      value = $used_count + 1
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    conditional {
      if ($input.delete && $used_count > 0) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "topic.delete_refused"
            outcome       : "rejected"
            severity      : "info"
            user_id       : $input.user_id
            account_id    : $input.account_id
            entity_type   : "comm_topic"
            entity_id     : $input.topic_id
            correlation_id: $input.correlation_id
            error_code    : "E-COMM-019"
            message       : "Topic delete refused: a published rule uses it."
          }
        } as $_refused_logged
      }
    }

    precondition ($input.delete == false || $used_count == 0) {
      error_type = "inputerror"
      error = "This topic is used by a published rule, so it cannot be deleted. Archive it instead. (E-COMM-019)"
    }

    conditional {
      if ($input.delete) {
        db.del comm_topic {
          field_name = "id"
          field_value = $input.topic_id
        }
      }

      else {
        db.patch comm_topic {
          field_name = "id"
          field_value = $input.topic_id
          data = {archived: true}
        } as $_archived
      }
    }

    var $step_name {
      value = $input.delete ? "topic.deleted" : "topic.archived"
    }

    function.run "ops/log_event" {
      input = {
        feature       : "comm"
        step          : $step_name
        outcome       : "success"
        severity      : "info"
        user_id       : $input.user_id
        account_id    : $input.account_id
        entity_type   : "comm_topic"
        entity_id     : $input.topic_id
        correlation_id: $input.correlation_id
        message       : "Topic changed."
      }
    } as $_done_logged
  }

  response = {topic_id: $input.topic_id, deleted: $input.delete}
}
