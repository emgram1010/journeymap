// TEAM-1 story 01 - everything the Teams page needs, for ONE account: every team (archived ones too, marked) with its
// members, and everyone in the account who can be put in a team. Members and candidates carry their name, role and an
// is_ai mark (a login with an AIM-1 member profile or an AI identity), so nobody mistakes an AI member for a person.
// Each team also carries its destinations (one per pipe kind, story 02). Read-only, scoped by account. Names no pipe.
function "team/state" {
  input {
    int account_id filters=min:1
  }

  stack {
    db.query user {
      where = $db.user.account_id == $input.account_id
      sort = {id: "asc"}
      return = {type: "list"}
      output = ["id", "name", "role"]
    } as $users

    db.query ai_member_profile {
      where = $db.ai_member_profile.account_id == $input.account_id
      return = {type: "list"}
      output = ["user_id"]
    } as $profiles

    db.query ai_identity {
      where = $db.ai_identity.account_id == $input.account_id
      return = {type: "list"}
      output = ["user_id"]
    } as $identities

    var $ai_ids {
      value = []
    }

    foreach ($profiles) {
      each as $p {
        array.push $ai_ids {
          value = $p.user_id
        }
      }
    }

    foreach ($identities) {
      each as $i {
        array.push $ai_ids {
          value = $i.user_id
        }
      }
    }

    var $ai_list {
      value = "," ~ ($ai_ids|join:",") ~ ","
    }

    var $by_user {
      value = {}
    }

    var $everyone {
      value = []
    }

    foreach ($users) {
      each as $u {
        var $needle {
          value = "," ~ ($u.id|to_text) ~ ","
        }

        var $is_ai {
          value = $ai_list|contains:$needle
        }

        var $person {
          value = {}|set:"user_id":$u.id|set:"name":($u.name ?? "")|set:"role":($u.role ?? "")|set:"is_ai":$is_ai
        }

        var $u_key {
          value = "u:" ~ ($u.id|to_text)
        }

        var.update $by_user {
          value = $by_user|set:$u_key:$person
        }

        array.push $everyone {
          value = $person
        }
      }
    }

    db.query team {
      where = $db.team.account_id == $input.account_id
      sort = {team.id: "asc"}
      return = {type: "list"}
    } as $teams

    db.query team_member {
      where = $db.team_member.account_id == $input.account_id
      sort = {team_member.id: "asc"}
      return = {type: "list"}
    } as $members

    db.query team_destination {
      where = $db.team_destination.account_id == $input.account_id
      sort = {team_destination.id: "asc"}
      return = {type: "list"}
    } as $destinations

    var $out {
      value = []
    }

    foreach ($teams) {
      each as $t {
        var $mine {
          value = []
        }

        var $dests {
          value = []
        }

        foreach ($destinations) {
          each as $d {
            var $dest_row {
              value = {}|set:"channel_kind":$d.channel_kind|set:"destination":$d.destination
            }

            var $is_this_dest {
              value = ($d.team_id == $t.id)
            }

            conditional {
              if ($is_this_dest) {
                array.push $dests {
                  value = $dest_row
                }
              }
            }
          }
        }

        foreach ($members) {
          each as $m {
            var $m_key {
              value = "u:" ~ ($m.user_id|to_text)
            }

            var $found {
              value = ($by_user|get:$m_key:null) ?? {}
            }

            var $is_this_team {
              value = ($m.team_id == $t.id)
            }

            var $known {
              value = ((($found|get:"user_id":0) ?? 0) > 0)
            }

            conditional {
              if ($is_this_team && $known) {
                array.push $mine {
                  value = $found
                }
              }
            }
          }
        }

        array.push $out {
          value = {}|set:"id":$t.id|set:"key":$t.key|set:"label":$t.label|set:"archived":$t.archived|set:"members":$mine|set:"destinations":$dests
        }
      }
    }
  }

  response = {teams: $out, people: $everyone}
}
