// LINK-1 story 06 — THE ONE RULE for an orphan link: a journey_link row whose source map, target map or source cell no longer exists. Read-only. Used by the nightly integrity audit (ops/audit_integrity, which puts the count on the Health page) and by the one-time cleanup (ops/clean_link_orphans), so the two can never disagree about which rows are orphans. A link with source_cell 0 has no cell to check and is not counted as missing one. A fourth case (finding 13): the source cell exists but belongs to a DIFFERENT map than the link's source_map (cell_on_other_map). That one is REPORT ONLY: ops/clean_link_orphans never deletes it, a person decides.
function "ops/link_orphans" {
  input {
  }

  stack {
    db.query journey_link {
      return = {type: "list"}
    } as $links

    var $map_ids {
      value = [-1]
    }

    var $cell_ids {
      value = [-1]
    }

    foreach ($links) {
      each as $l {
        array.push $map_ids {
          value = $l.source_map
        }

        array.push $map_ids {
          value = $l.target_map
        }

        array.push $cell_ids {
          value = $l.source_cell
        }
      }
    }

    db.query journey_map {
      where = $db.journey_map.id in $map_ids
      return = {type: "list"}
    } as $maps

    db.query journey_cell {
      where = $db.journey_cell.id in $cell_ids
      return = {type: "list"}
    } as $cells

    var $map_set {
      value = {}
    }

    foreach ($maps) {
      each as $m {
        var $m_key {
          value = "m:" ~ ($m.id|to_text)
        }

        var.update $map_set {
          value = $map_set|set:$m_key:true
        }
      }
    }

    var $cell_set {
      value = {}
    }

    foreach ($cells) {
      each as $c {
        var $c_key {
          value = "c:" ~ ($c.id|to_text)
        }

        var.update $cell_set {
          value = $cell_set|set:$c_key:true
        }
      }
    }

    var $cell_maps {
      value = {}
    }

    foreach ($cells) {
      each as $cm {
        var $cm_key {
          value = "c:" ~ ($cm.id|to_text)
        }

        var $cm_map {
          value = $cm.journey_map
        }

        var.update $cell_maps {
          value = $cell_maps|set:$cm_key:$cm_map
        }
      }
    }

    var $orphans {
      value = []
    }

    var $missing_source_map {
      value = 0
    }

    var $missing_target_map {
      value = 0
    }

    var $missing_source_cell {
      value = 0
    }

    var $cell_on_other_map_count {
      value = 0
    }

    foreach ($links) {
      each as $lk {
        var $src_key {
          value = "m:" ~ ($lk.source_map|to_text)
        }

        var $tgt_key {
          value = "m:" ~ ($lk.target_map|to_text)
        }

        var $cell_key {
          value = "c:" ~ ($lk.source_cell|to_text)
        }

        var $src_hit {
          value = $map_set|get:$src_key:null
        }

        var $tgt_hit {
          value = $map_set|get:$tgt_key:null
        }

        var $cell_hit {
          value = $cell_set|get:$cell_key:null
        }

        var $no_src {
          value = $src_hit == null
        }

        var $no_tgt {
          value = $tgt_hit == null
        }

        var $no_cell {
          value = $lk.source_cell != 0 && $cell_hit == null
        }

        var $cell_map_id {
          value = $cell_maps|get:$cell_key:null
        }

        var $has_cell_map {
          value = $cell_map_id != null
        }

        var $wrong_map {
          value = $cell_map_id != $lk.source_map
        }

        var $on_other_map {
          value = ($no_src == false) && ($no_cell == false) && ($has_cell_map == true) && ($wrong_map == true)
        }

        conditional {
          if ($no_src || $no_tgt || $no_cell || $on_other_map) {
            array.push $orphans {
              value = {link_id: $lk.id, journey_architecture: $lk.journey_architecture, source_map: $lk.source_map, target_map: $lk.target_map, source_cell: $lk.source_cell, link_type: $lk.link_type, missing_source_map: $no_src, missing_target_map: $no_tgt, missing_source_cell: $no_cell, cell_on_other_map: $on_other_map}
            }
          }
        }

        var.update $missing_source_map {
          value = $missing_source_map + ($no_src|to_int)
        }

        var.update $missing_target_map {
          value = $missing_target_map + ($no_tgt|to_int)
        }

        var.update $missing_source_cell {
          value = $missing_source_cell + ($no_cell|to_int)
        }

        var.update $cell_on_other_map_count {
          value = $cell_on_other_map_count + ($on_other_map|to_int)
        }
      }
    }
  }

  response = {
    links_checked      : $links|count
    orphan_count       : $orphans|count
    orphans            : $orphans
    missing_source_map : $missing_source_map
    missing_target_map : $missing_target_map
    missing_source_cell: $missing_source_cell
    cell_on_other_map  : $cell_on_other_map_count
  }
}
