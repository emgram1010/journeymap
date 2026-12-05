// LINK-1 story 03 — THE one rule for "an Items cell owns this link". A link is managed when it is a sub_journey and its source cell sits on the Items row (journey_lens.template_key "items-v1"): exactly the set endpoint 605 rewrites from the cell's method on every Items save. An outside change to such a link would be silently undone on the next save, so link_update and link_remove refuse it. Pass the link type the link has (or will have after a retype). journey/map_links computes the same flag in bulk for reads. Never throws: a missing cell or lens answers managed false.
function "journey/link_is_managed" {
  input {
    int source_cell_id
    text link_type? filters=trim
  }

  stack {
    db.query journey_cell {
      where = $db.journey_cell.id == $input.source_cell_id
      return = {type: "single"}
    } as $cell

    var $lens_id {
      value = $cell|get:"lens":0
    }

    db.query journey_lens {
      where = $db.journey_lens.id == $lens_id
      return = {type: "single"}
    } as $lens

    var $template_key {
      value = $lens|get:"template_key":""
    }

    var $on_items_row {
      value = ($template_key == "items-v1") && ($lens_id != 0)
    }

    var $managed {
      value = $on_items_row && ($input.link_type == "sub_journey")
    }
  }

  response = {managed: $managed, on_items_row: $on_items_row}
}
