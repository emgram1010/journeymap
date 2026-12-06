// LINK-1 (US-LINK-1-01) — Which maps branch off each cell of a map.
//
// THE ONE PLACE THIS IS READ. get_map and get_slice (and later the app) call
// it, so no two readers can disagree about which links a cell has.
//
// Returns:
//   by_cell : {"c:<cell id>": [link, ...]} — EVERY cell of the map has a key,
//             an empty array when it has no link (a lookup never has to guess).
//   counts  : {total, exception, anti_journey, sub_journey}
//   linked_from : (only with include_incoming) the cell links that point AT this map,
//             oldest first, at most 50: link_id, link_type, label, source_map_id,
//             source_map_title, source_stage_key / label, source_lens_key / label,
//             source_cell_id, source_missing (the source map or cell is gone),
//             source_not_visible (another account: titles and labels are blank).
//   linked_from_total / linked_from_truncated: the real count and whether it was cut at 50.
//
// Each link: link_id, link_type, label, target_map_id, target_map_title,
// target_map_status, target_has_published_version, managed.
//   target_map_status: the map's own status word (draft / active / archived),
//     "missing" when the target row is gone (or soft-deleted), "not_visible" when
//     it belongs to another account (the title is then empty).
//   target_has_published_version: the target has at least one published version.
//   managed: a sub_journey link on an Items cell. The Items cell rewrites these
//     itself on every save, so story 03 refuses outside edits to them.
//
// ONE VISIBILITY RULE FOR LINKED MAPS (story 08 finding 9; the same rule journey/link_walk uses for
// get_link_tree): a linked map is shown only when it is in the SAME ACCOUNT as the map being read (the
// caller's own account: every reader gates the source map to the caller first) and the account is not 0 and
// the map is not soft-deleted (journey/deleted_map_ids, same marker visible_map_ids reads). The map's owner
// does not matter: a teammate's map in the same account is shown. A map in another account never gives a
// title: "not_visible", blank title. A soft-deleted map reads as "missing".
//
// One query for the map's cells, lenses, links, target maps and target versions.
// Nothing runs a query inside the per-link loop. Read-only.
//
// XanoScript rules kept (CLAUDE.md): lookups use prefixed keys and `?? null`
// fallbacks (a `|get` default is ignored with a variable key); every object
// value is a plain var; no conditional reads a var updated in the same loop.
function "journey/map_links" {
  input {
    int journey_map_id filters=min:1

    // Story 02: also return the links that point AT this map (get_map asks; get_slice does not).
    bool include_incoming?
  }

  stack {
    db.get journey_map {
      field_name = "id"
      field_value = $input.journey_map_id
    } as $source

    var $src_account {
      value = $source.account_id ?? 0
    }

    function.run "journey/deleted_map_ids" as $deleted

    var $deleted_ids {
      value = $deleted.ids
    }

    array.push $deleted_ids {
      value = -1
    }

    db.query journey_lens {
      where = $db.journey_lens.journey_map == $input.journey_map_id
      output = ["id", "template_key"]
      return = {type: "list"}
    } as $lenses

    db.query journey_cell {
      where = $db.journey_cell.journey_map == $input.journey_map_id
      output = ["id", "lens"]
      return = {type: "list"}
    } as $cells

    db.query journey_link {
      where = $db.journey_link.source_map == $input.journey_map_id
      sort = {id: "asc"}
      return = {type: "list"}
    } as $links

    var $items_lens {
      value = {}
    }

    foreach ($lenses) {
      each as $lens_row {
        var $lens_key {
          value = "l:" ~ ($lens_row.id|to_text)
        }

        var $lens_template {
          value = $lens_row.template_key ?? ""
        }

        var $lens_is_items {
          value = $lens_template == "items-v1"
        }

        var.update $items_lens {
          value = $items_lens|set:$lens_key:$lens_is_items
        }
      }
    }

    var $by_cell {
      value = {}
    }

    var $cell_is_items {
      value = {}
    }

    foreach ($cells) {
      each as $cell_row {
        var $cell_key {
          value = "c:" ~ ($cell_row.id|to_text)
        }

        var $cell_lens_key {
          value = "l:" ~ ($cell_row.lens|to_text)
        }

        var $this_is_items {
          value = ($items_lens|get:$cell_lens_key:null) ?? false
        }

        var.update $by_cell {
          value = $by_cell|set:$cell_key:[]
        }

        var.update $cell_is_items {
          value = $cell_is_items|set:$cell_key:$this_is_items
        }
      }
    }

    var $target_ids {
      value = [-1]
    }

    foreach ($links) {
      each as $t_link {
        array.push $target_ids {
          value = $t_link.target_map
        }
      }
    }

    db.query journey_map {
      where = ($db.journey_map.id in $target_ids) && ($db.journey_map.id not in $deleted_ids)
      output = ["id", "title", "status", "account_id"]
      return = {type: "list"}
    } as $target_maps

    db.query journey_map_version {
      where = $db.journey_map_version.journey_map_id in $target_ids
      output = ["id", "journey_map_id"]
      return = {type: "list"}
    } as $target_versions

    var $target_info {
      value = {}
    }

    foreach ($target_maps) {
      each as $tm {
        var $tm_key {
          value = "m:" ~ ($tm.id|to_text)
        }

        var $tm_title {
          value = $tm.title ?? ""
        }

        var $tm_status {
          value = $tm.status ?? ""
        }

        var $tm_account {
          value = $tm.account_id ?? 0
        }

        var $tm_id {
          value = $tm.id
        }

        var $tm_info {
          value = {id: $tm_id, title: $tm_title, status: $tm_status, account_id: $tm_account}
        }

        var.update $target_info {
          value = $target_info|set:$tm_key:$tm_info
        }
      }
    }

    var $has_version {
      value = {}
    }

    foreach ($target_versions) {
      each as $tv {
        var $tv_key {
          value = "m:" ~ ($tv.journey_map_id|to_text)
        }

        var.update $has_version {
          value = $has_version|set:$tv_key:true
        }
      }
    }

    // ── LINK-1 (US-LINK-1-02): INCOMING links — which maps call THIS map ──────────
    // Only when the caller asks (include_incoming): get_slice does not. When it
    // is false the query matches nothing, so it stays cheap. Cell links only:
    // a child map's parent_map_id and a row's agent manual map are not links.
    db.query journey_link {
      where = ($input.include_incoming == true) && $db.journey_link.target_map == $input.journey_map_id
      sort = {id: "asc"}
      return = {type: "list"}
    } as $in_links

    var $linked_from_total {
      value = $in_links|count
    }

    var $linked_from_truncated {
      value = $linked_from_total > 50
    }

    // The cap (50) lives here and nowhere else.
    var $in_links_cut {
      value = $in_links|slice:0:50
    }

    var $in_map_ids {
      value = [-1]
    }

    var $in_cell_ids {
      value = [-1]
    }

    foreach ($in_links_cut) {
      each as $in_a {
        array.push $in_map_ids {
          value = $in_a.source_map
        }

        array.push $in_cell_ids {
          value = $in_a.source_cell
        }
      }
    }

    db.query journey_map {
      where = ($db.journey_map.id in $in_map_ids) && ($db.journey_map.id not in $deleted_ids)
      output = ["id", "title", "account_id"]
      return = {type: "list"}
    } as $in_maps

    db.query journey_cell {
      where = $db.journey_cell.id in $in_cell_ids
      output = ["id", "stage", "lens"]
      return = {type: "list"}
    } as $in_cells

    var $in_stage_ids {
      value = [-1]
    }

    var $in_lens_ids {
      value = [-1]
    }

    foreach ($in_cells) {
      each as $in_b {
        array.push $in_stage_ids {
          value = $in_b.stage
        }

        array.push $in_lens_ids {
          value = $in_b.lens
        }
      }
    }

    db.query journey_stage {
      where = $db.journey_stage.id in $in_stage_ids
      output = ["id", "key", "label"]
      return = {type: "list"}
    } as $in_stages

    db.query journey_lens {
      where = $db.journey_lens.id in $in_lens_ids
      output = ["id", "key", "label"]
      return = {type: "list"}
    } as $in_lenses

    var $in_map_info {
      value = {}
    }

    foreach ($in_maps) {
      each as $in_m {
        var $in_m_key {
          value = "m:" ~ ($in_m.id|to_text)
        }

        var $in_m_title {
          value = $in_m.title ?? ""
        }

        var $in_m_account {
          value = $in_m.account_id ?? 0
        }

        var $in_m_id {
          value = $in_m.id
        }

        var $in_m_obj {
          value = {id: $in_m_id, title: $in_m_title, account_id: $in_m_account}
        }

        var.update $in_map_info {
          value = $in_map_info|set:$in_m_key:$in_m_obj
        }
      }
    }

    var $in_cell_info {
      value = {}
    }

    foreach ($in_cells) {
      each as $in_c {
        var $in_c_key {
          value = "k:" ~ ($in_c.id|to_text)
        }

        var $in_c_stage {
          value = $in_c.stage ?? 0
        }

        var $in_c_lens {
          value = $in_c.lens ?? 0
        }

        var $in_c_obj {
          value = {stage: $in_c_stage, lens: $in_c_lens}
        }

        var.update $in_cell_info {
          value = $in_cell_info|set:$in_c_key:$in_c_obj
        }
      }
    }

    var $in_stage_info {
      value = {}
    }

    foreach ($in_stages) {
      each as $in_s {
        var $in_s_key {
          value = "s:" ~ ($in_s.id|to_text)
        }

        var $in_s_k {
          value = $in_s.key ?? ""
        }

        var $in_s_label {
          value = $in_s.label ?? ""
        }

        var $in_s_obj {
          value = {key: $in_s_k, label: $in_s_label}
        }

        var.update $in_stage_info {
          value = $in_stage_info|set:$in_s_key:$in_s_obj
        }
      }
    }

    var $in_lens_info {
      value = {}
    }

    foreach ($in_lenses) {
      each as $in_l {
        var $in_l_key {
          value = "x:" ~ ($in_l.id|to_text)
        }

        var $in_l_k {
          value = $in_l.key ?? ""
        }

        var $in_l_label {
          value = $in_l.label ?? ""
        }

        var $in_l_obj {
          value = {key: $in_l_k, label: $in_l_label}
        }

        var.update $in_lens_info {
          value = $in_lens_info|set:$in_l_key:$in_l_obj
        }
      }
    }

    var $linked_from {
      value = []
    }

    foreach ($in_links_cut) {
      each as $in_link {
        var $i_mk {
          value = "m:" ~ ($in_link.source_map|to_text)
        }

        var $i_ck {
          value = "k:" ~ ($in_link.source_cell|to_text)
        }

        var $i_map {
          value = ($in_map_info|get:$i_mk:null) ?? {}
        }

        var $i_cell {
          value = ($in_cell_info|get:$i_ck:null) ?? {}
        }

        var $i_stage_id {
          value = $i_cell|get:"stage":0
        }

        var $i_lens_id {
          value = $i_cell|get:"lens":0
        }

        var $i_sk {
          value = "s:" ~ ($i_stage_id|to_text)
        }

        var $i_xk {
          value = "x:" ~ ($i_lens_id|to_text)
        }

        var $i_stage {
          value = ($in_stage_info|get:$i_sk:null) ?? {}
        }

        var $i_lens {
          value = ($in_lens_info|get:$i_xk:null) ?? {}
        }

        var $i_map_missing {
          value = ($i_map|get:"id":0) == 0
        }

        var $i_cell_missing {
          value = $i_stage_id == 0
        }

        var $i_source_missing {
          value = $i_map_missing || $i_cell_missing
        }

        var $i_hidden {
          value = ($i_map_missing == false) && (($src_account == 0) || (($i_map|get:"account_id":0) != $src_account))
        }

        var $i_title {
          value = $i_hidden ? "" : ($i_map|get:"title":"")
        }

        var $i_stage_key {
          value = $i_hidden ? "" : ($i_stage|get:"key":"")
        }

        var $i_stage_label {
          value = $i_hidden ? "" : ($i_stage|get:"label":"")
        }

        var $i_lens_key {
          value = $i_hidden ? "" : ($i_lens|get:"key":"")
        }

        var $i_lens_label {
          value = $i_hidden ? "" : ($i_lens|get:"label":"")
        }

        var $i_type {
          value = $in_link.link_type ?? ""
        }

        var $i_label {
          value = $in_link.label ?? ""
        }

        var $i_obj {
          value = {
            link_id           : $in_link.id
            link_type         : $i_type
            label             : $i_label
            source_map_id     : $in_link.source_map
            source_map_title  : $i_title
            source_stage_key  : $i_stage_key
            source_stage_label: $i_stage_label
            source_lens_key   : $i_lens_key
            source_lens_label : $i_lens_label
            source_cell_id    : $in_link.source_cell
            source_missing    : $i_source_missing
            source_not_visible: $i_hidden
          }
        }

        array.push $linked_from {
          value = $i_obj
        }
      }
    }

    var $n_total {
      value = 0
    }

    var $n_exception {
      value = 0
    }

    var $n_anti {
      value = 0
    }

    var $n_sub {
      value = 0
    }

    foreach ($links) {
      each as $link {
        var $l_cell_key {
          value = "c:" ~ ($link.source_cell|to_text)
        }

        var $l_target_key {
          value = "m:" ~ ($link.target_map|to_text)
        }

        var $l_type {
          value = $link.link_type ?? ""
        }

        var $l_label {
          value = $link.label ?? ""
        }

        var $l_info {
          value = ($target_info|get:$l_target_key:null) ?? {}
        }

        var $l_target_id {
          value = $link.target_map ?? 0
        }

        var $l_found_id {
          value = $l_info|get:"id":0
        }

        var $l_is_missing {
          value = $l_found_id == 0
        }

        var $l_account {
          value = $l_info|get:"account_id":0
        }

        var $l_is_hidden {
          value = ($l_is_missing == false) && (($src_account == 0) || ($l_account != $src_account))
        }

        var $l_raw_title {
          value = $l_info|get:"title":""
        }

        var $l_raw_status {
          value = $l_info|get:"status":""
        }

        var $l_status {
          value = $l_is_missing ? "missing" : ($l_is_hidden ? "not_visible" : $l_raw_status)
        }

        var $l_title {
          value = $l_is_hidden ? "" : $l_raw_title
        }

        var $l_published {
          value = ($has_version|get:$l_target_key:null) ?? false
        }

        var $l_cell_is_items {
          value = ($cell_is_items|get:$l_cell_key:null) ?? false
        }

        var $l_managed {
          value = ($l_type == "sub_journey") && $l_cell_is_items
        }

        var $l_obj {
          value = {
            link_id                     : $link.id
            link_type                   : $l_type
            label                       : $l_label
            target_map_id               : $l_target_id
            target_map_title            : $l_title
            target_map_status           : $l_status
            target_has_published_version: $l_published
            managed                     : $l_managed
          }
        }

        var $l_current {
          value = ($by_cell|get:$l_cell_key:null) ?? []
        }

        var $l_next {
          value = $l_current|append:$l_obj
        }

        var.update $by_cell {
          value = $by_cell|set:$l_cell_key:$l_next
        }

        var.update $n_total {
          value = $n_total + 1
        }

        var.update $n_exception {
          value = $n_exception + (($l_type == "exception")|to_int)
        }

        var.update $n_anti {
          value = $n_anti + (($l_type == "anti_journey")|to_int)
        }

        var.update $n_sub {
          value = $n_sub + (($l_type == "sub_journey")|to_int)
        }
      }
    }

    var $counts {
      value = {total: $n_total, exception: $n_exception, anti_journey: $n_anti, sub_journey: $n_sub}
    }
  }

  response = {by_cell: $by_cell, counts: $counts, linked_from: $linked_from, linked_from_total: $linked_from_total, linked_from_truncated: $linked_from_truncated}
}
