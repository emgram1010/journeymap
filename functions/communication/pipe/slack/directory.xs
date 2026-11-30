// COMM-1 story 07 - the pick-lists for the Channels page: the people and the channels the connected Slack can
// see, so an admin PICKS a person (their stable Slack id is stored, never the display name) and a channel for a
// topic route. Read-only. Returns ids, display names and handles: no key, nothing sensitive. Needs the pipe
// connected. A person shown as name + handle so two people with one name can be told apart. Capped at 200 each.
function "communication/pipe/slack/directory" {
  input {
    int account_id filters=min:1
    text correlation_id?
  }

  stack {
    function.run "communication/pipe/slack/call" {
      input = {account_id: $input.account_id, method: "users.list", body: {}, query: "limit=200", http: "GET", correlation_id: $input.correlation_id}
    } as $users

    function.run "communication/pipe/slack/call" {
      input = {account_id: $input.account_id, method: "conversations.list", body: {}, query: "types=public_channel,private_channel&exclude_archived=true&limit=200", http: "GET", correlation_id: $input.correlation_id}
    } as $convs

    var $people {
      value = []
    }

    foreach (($users.result|get:"members":[])) {
      each as $u {
        var $is_person {
          value = ($u.is_bot == false) && ($u.deleted == false) && ($u.id != "USLACKBOT")
        }

        var $display {
          value = (($u.real_name ?? "") != "") ? $u.real_name : $u.name
        }

        conditional {
          if ($is_person) {
            array.push $people {
              value = {}|set:"id":$u.id|set:"name":$display|set:"handle":$u.name
            }
          }
        }
      }
    }

    var $channels {
      value = []
    }

    foreach (($convs.result|get:"channels":[])) {
      each as $c {
        array.push $channels {
          value = {}|set:"id":$c.id|set:"name":$c.name|set:"is_private":$c.is_private|set:"is_member":$c.is_member
        }
      }
    }

    var $users_problem {
      value = ($users.error != "") ? $users.error : "none"
    }

    var $first_problem {
      value = ($users.ok == false) ? $users_problem : $convs.error
    }

    var $both_ok {
      value = $users.ok && $convs.ok
    }

    var $problem {
      value = $both_ok ? "" : $first_problem
    }
  }

  response = {ok: ($problem == ""), error: $problem, people: $people, channels: $channels}
}
