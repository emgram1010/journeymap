// COMM-1 story 06 - the account's topic routes for the Channels page. Read-only. Admin-only at the endpoint.
function "communication/routes_state" {
  input {
    int account_id filters=min:1
  }

  stack {
    db.query comm_topic_route {
      where = $db.comm_topic_route.account_id == $input.account_id
      sort = {id: "asc"}
      return = {type: "list"}
    } as $rows

    var $routes {
      value = []
    }

    foreach ($rows) {
      each as $r {
        array.push $routes {
          value = {channel_kind: $r.channel_kind, topic: $r.topic, destination: $r.destination}
        }
      }
    }
  }

  response = {routes: $routes}
}
