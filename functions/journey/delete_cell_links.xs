// LINK-1 story 06 — THE ONE PLACE a cell's links are removed when the cell goes. Called by journey/remove_stage and journey/remove_lens (there is no live single-cell delete endpoint), each just before the cell row is deleted, so no journey_link row is ever left pointing at a cell that is gone. Deletes each link by its own id (db.del on a field only removes the first match). Writes no log, so it is safe inside the caller's db.transaction: the caller logs one event afterwards with the count. Returns the links it removed.
function "journey/delete_cell_links" {
  input {
    int journey_cell_id
  }

  stack {
    db.query journey_link {
      where = $db.journey_link.source_cell == $input.journey_cell_id
      return = {type: "list"}
    } as $links

    var $removed {
      value = []
    }

    foreach ($links) {
      each as $l {
        db.del journey_link {
          field_name = "id"
          field_value = $l.id
        }

        array.push $removed {
          value = {link_id: $l.id, target_map_id: $l.target_map, link_type: $l.link_type}
        }
      }
    }
  }

  response = {removed_count: $links|count, removed: $removed}
}
