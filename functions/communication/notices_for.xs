// COMM-1 story 06 - the in-app notice list for ONE person. Only notifications where that person is the
// recipient: the caller passes their own login id (the endpoint takes it from $auth.id, never from the
// request), so nobody can read another person's list. Open notices always; with include_closed also the ones
// opened in the last 7 days (acted, acknowledged, expired, cancelled), so a person can see what just closed.
// `count` is the number of OPEN (or escalated: still waiting on someone) notices: the badge. Each item comes from communication/notice_view (the one
// place that turns a notification into words). Soonest deadline first is the app's job (noticesModel).
// count_only = true skips the item views entirely (about six queries each): the badge polls this way, and the
// full list is fetched only when someone opens it.
function "communication/notices_for" {
  input {
    int user_id filters=min:1
    bool include_closed?
    bool count_only?
  }

  stack {
    var $now_ms {
      value = now|to_int
    }

    var $cutoff {
      value = $now_ms - 604800000
    }

    var $closed_too {
      value = ($input.include_closed == true)
    }

    db.query notification {
      where = $db.notification.recipient_user_id == $input.user_id && (($db.notification.state == "open") || ($db.notification.state == "escalated") || ($closed_too && ($db.notification.opened_at >= $cutoff)))
      sort = {id: "desc"}
      return = {type: "list"}
      output = ["id"]
    } as $rows

    db.query notification {
      where = $db.notification.recipient_user_id == $input.user_id && ($db.notification.state == "open" || $db.notification.state == "escalated")
      return = {type: "count"}
    } as $open_count

    var $items {
      value = []
    }

    conditional {
      if ($input.count_only != true) {
        foreach ($rows) {
          each as $r {
            function.run "communication/notice_view" {
              input = {notification_id: $r.id}
            } as $view

            array.push $items {
              value = $view
            }
          }
        }
      }
    }
  }

  response = {count: $open_count, items: $items}
}
