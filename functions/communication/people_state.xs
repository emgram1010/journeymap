// COMM-1 story 06 - the team and each person's address on each CONNECTED outside pipe, for the Channels
// page's People list. A person is flagged when an outside pipe is connected and they have an address on none
// of them (they get the in-app notice only: R-06). Addresses hang on the lasting login (user id). No password,
// token or other private field of a user is returned. With no outside pipe connected nobody is flagged.
// Twin of the flag rule: noticesModel.ts flaggedNoOutsideAddress (noticeFixtures.json people_cases).
function "communication/people_state" {
  input {
    int account_id filters=min:1
  }

  stack {
    db.query user {
      where = $db.user.account_id == $input.account_id
      sort = {id: "asc"}
      return = {type: "list"}
      output = ["id", "name", "email", "role"]
    } as $users

    db.query comm_channel {
      where = $db.comm_channel.account_id == $input.account_id && $db.comm_channel.enabled == true
      sort = {id: "asc"}
      return = {type: "list"}
    } as $channel_rows

    var $outside_kinds {
      value = []
    }

    foreach ($channel_rows) {
      each as $c {
        conditional {
          if ($c.channel_kind != "in_app") {
            array.push $outside_kinds {
              value = $c.channel_kind
            }
          }
        }
      }
    }

    db.query comm_address {
      where = $db.comm_address.account_id == $input.account_id
      return = {type: "list"}
    } as $address_rows

    var $addr_by_key {
      value = {}
    }

    foreach ($address_rows) {
      each as $a {
        var $a_key {
          value = "u:" ~ ($a.user_id|to_text) ~ ":" ~ $a.channel_kind
        }

        var.update $addr_by_key {
          value = $addr_by_key|set:$a_key:$a.address
        }
      }
    }

    var $outside_count {
      value = $outside_kinds|count
    }

    var $people {
      value = []
    }

    foreach ($users) {
      each as $u {
        var $addresses {
          value = {}
        }

        var $addressed {
          value = 0
        }

        foreach ($outside_kinds) {
          each as $kind {
            var $lookup {
              value = "u:" ~ ($u.id|to_text) ~ ":" ~ $kind
            }

            var $found {
              value = ($addr_by_key|get:$lookup:null) ?? ""
            }

            var $has_one {
              value = ($found != "")
            }

            var.update $addressed {
              value = $addressed + ($has_one|to_int)
            }

            var.update $addresses {
              value = $addresses|set:$kind:$found
            }
          }
        }

        var $flagged {
          value = ($outside_count > 0) && ($addressed == 0)
        }

        array.push $people {
          value = {user_id: $u.id, name: $u.name, email: $u.email, role: $u.role, addresses: $addresses, flagged: $flagged}
        }
      }
    }
  }

  response = {connected_outside_kinds: $outside_kinds, people: $people}
}
