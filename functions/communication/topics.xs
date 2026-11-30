// COMM-1 story 04 - the account's topic list, read by anyone on the account (map owners pick one on a
// rule), written only through communication/add_topic, archive_topic and delete_topic (admin-only at the
// endpoint). Archived topics stay in the list when include_archived is true so old versions still read.
function "communication/topics" {
  input {
    int account_id filters=min:1
    bool include_archived
  }

  stack {
    db.query comm_topic {
      where = $db.comm_topic.account_id == $input.account_id
      sort = {key: "asc"}
      return = {type: "list"}
    } as $all

    var $shown {
      value = []
    }

    foreach ($all) {
      each as $t {
        conditional {
          if ($input.include_archived || ($t.archived != true)) {
            array.push $shown {
              value = {id: $t.id, key: $t.key, label: $t.label, archived: ($t.archived == true)}
            }
          }
        }
      }
    }
  }

  response = {topics: $shown}
}
