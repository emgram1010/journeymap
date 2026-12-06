// LINK-1 (US-LINK-1-04) — THE walk down a map's cell links: the maps they lead to, those maps' links, and so on.
//
// get_link_tree calls it. Read-only. Cell links only (journey_link): a child map's parent_map_id and a row's
// agent manual map are NOT links and are not followed (the exporter, endpoint 76, has its own walk that
// also follows those; this one is deliberately separate and stays untouched by this story).
//
// Walks LEVEL BY LEVEL: one query for all the links that start in the current level's maps, one query for the
// maps they reach that are not listed yet. So a deep tree costs a few queries, not one per map.
//
// Answer is FLAT (decision L-3): maps[] (map_id, title, status, depth; 0 = the map asked for) and links[]
// (link_id, link_type, label, source_map_id, source_stage_key / label, source_cell_id, target_map_id,
// target_listed, cycle, shared_target). Plus cut_by_depth, cut_by_size, links_not_followed, max_depth_used, max_depth_clamped.
//   cycle: true when the target is the link's own source map (a self-link) or sits on the path the walk took
//          to reach the source (the chain of "first listed from" maps up to the root). A loop back to an ancestor.
//          The target is not walked a second time. Path = the walk's own discovery path; if a source can be
//          reached by two routes, only the route that listed it counts as its path.
//   shared_target: true when the target is listed, is NOT a cycle, and this link is not the one that put it in
//          maps[]. Exactly one link per listed map (the highest link id among the links that first reached it)
//          has shared_target false; every other link into it is flagged: a diamond (two parents, one child),
//          a shortcut, or two cells of one map linking the same target. Listed once, not walked again.
//   target_listed: false when the target is not in maps[] (the target row is gone or soft-deleted, it sits in
//          another account or architecture, or the 100-map cap cut it). A map in another account is never
//          listed and its title is never read (ONE visibility rule, shared with journey/map_links: same account
//          as the map the walk starts from, account not 0, not soft-deleted).
//   links_not_followed: links that start in a map at the last level (depth = max_depth) and lead to a map that
//          is not listed, so a bigger max_depth could show something new; each such link counted once. Links
//          from that level back to maps already listed are not counted.
//
// Caps, all here and nowhere else: depth 1..5 (the caller's value is moved to the nearest allowed one and the
// answer says which was used), 100 maps (max_maps may only lower it; used by the tests).
//
// XanoScript rules kept (CLAUDE.md): "already listed" is decided by the database (`not in $visited_ids`), never
// by |contains on an array (always false); depth lookups use prefixed keys and `?? null`; no conditional
// reads a var that a loop updates; every object value is a plain var; the query where-clauses only use plain vars.
function "journey/link_walk" {
  input {
    int root_map_id filters=min:1

    // The caller applies its default (3). Moved to 1..5 here.
    int max_depth?

    // 0 or omitted = 100. Only ever lowers the 100-map cap.
    int max_maps?
  }

  stack {
    db.get journey_map {
      field_name = "id"
      field_value = $input.root_map_id
    } as $root

    precondition ($root != null) {
      error_type = "notfound"
      error = "Journey map not found"
    }

    var $arch_id {
      value = $root.journey_architecture ?? 0
    }

    // The ONE visibility rule for linked maps (see journey/map_links): the root's own account, never 0, not soft-deleted.
    var $root_account {
      value = $root.account_id ?? 0
    }

    var $account_ok {
      value = $root_account != 0
    }

    function.run "journey/deleted_map_ids" as $deleted

    var $deleted_ids {
      value = $deleted.ids
    }

    array.push $deleted_ids {
      value = -1
    }

    var $d_req {
      value = $input.max_depth
    }

    var $d_low {
      value = ($d_req < 1) ? 1 : $d_req
    }

    var $d {
      value = ($d_low > 5) ? 5 : $d_low
    }

    var $d_clamped {
      value = $d != $d_req
    }

    var $cap_in {
      value = $input.max_maps
    }

    var $cap_pos {
      value = ($cap_in > 0) ? $cap_in : 100
    }

    var $cap {
      value = ($cap_pos > 100) ? 100 : $cap_pos
    }

    var $zero {
      value = 0
    }

    var $root_title {
      value = $root.title ?? ""
    }

    var $root_status {
      value = $root.status ?? ""
    }

    var $root_obj {
      value = {map_id: $input.root_map_id, title: $root_title, status: $root_status, depth: $zero}
    }

    var $maps_out {
      value = [$root_obj]
    }

    var $visited_ids {
      value = [-1, $input.root_map_id]
    }

    var $root_key {
      value = "m:" ~ ($input.root_map_id|to_text)
    }

    var $depth_of {
      value = {}
    }

    var.update $depth_of {
      value = $depth_of|set:$root_key:$zero
    }

    var $frontier {
      value = [$input.root_map_id]
    }

    var $listed_count {
      value = 1
    }

    var $level {
      value = 0
    }

    var $status {
      value = "running"
    }

    var $all_links {
      value = []
    }

    // Which map each listed map was first reached from (m:<id> -> source map id). Only set for NEW maps.
    var $parent_of {
      value = {}
    }

    // Which link put each listed map in maps[] (m:<id> -> link id). Only set for NEW maps.
    var $disc_link_of {
      value = {}
    }

    var $unfollowed {
      value = 0
    }

    var $cut_size {
      value = false
    }

    while ($status == "running") {
      each {
        // Links are followed only while the level is shallower than the depth; at the last level they are only counted.
        var $follow {
          value = $level < $d
        }

        var $not_follow {
          value = $level >= $d
        }

        db.query journey_link {
          where = ($follow == true) && ($db.journey_link.journey_architecture == $arch_id) && ($db.journey_link.source_map in $frontier)
          sort = {id: "asc"}
          return = {type: "list"}
        } as $lvl_links

        db.query journey_link {
          where = ($not_follow == true) && ($db.journey_link.journey_architecture == $arch_id) && ($db.journey_link.source_map in $frontier) && ($db.journey_link.target_map not in $visited_ids)
          return = {type: "count"}
        } as $lvl_unfollowed

        var.update $unfollowed {
          value = $unfollowed + $lvl_unfollowed
        }

        var $targets {
          value = [-1]
        }

        var $lvl_src {
          value = {}
        }

        var $lvl_lnk {
          value = {}
        }

        foreach ($lvl_links) {
          each as $lk {
            var $lk_tk {
              value = "m:" ~ ($lk.target_map|to_text)
            }

            var $lk_src {
              value = $lk.source_map
            }

            var.update $lvl_src {
              value = $lvl_src|set:$lk_tk:$lk_src
            }

            var $lk_id {
              value = $lk.id
            }

            var.update $lvl_lnk {
              value = $lvl_lnk|set:$lk_tk:$lk_id
            }

            array.push $all_links {
              value = $lk
            }

            array.push $targets {
              value = $lk.target_map
            }
          }
        }

        db.query journey_map {
          where = ($account_ok == true) && ($db.journey_map.id in $targets) && ($db.journey_map.journey_architecture == $arch_id) && ($db.journey_map.account_id == $root_account) && ($db.journey_map.id not in $visited_ids) && ($db.journey_map.id not in $deleted_ids)
          sort = {id: "asc"}
          output = ["id", "title", "status"]
          return = {type: "list"}
        } as $new_maps

        var $room_raw {
          value = $cap - $listed_count
        }

        var $room {
          value = ($room_raw > 0) ? $room_raw : 0
        }

        var $new_total {
          value = $new_maps|count
        }

        var $new_cut {
          value = $new_maps|slice:0:$room
        }

        var.update $cut_size {
          value = $cut_size || ($new_total > $room)
        }

        var $next_level {
          value = $level + 1
        }

        var $next_frontier {
          value = []
        }

        foreach ($new_cut) {
          each as $nm {
            var $nm_key {
              value = "m:" ~ ($nm.id|to_text)
            }

            var $nm_title {
              value = $nm.title ?? ""
            }

            var $nm_status {
              value = $nm.status ?? ""
            }

            var $nm_id {
              value = $nm.id
            }

            var $nm_src {
              value = ($lvl_src|get:$nm_key:null) ?? 0
            }

            var.update $parent_of {
              value = $parent_of|set:$nm_key:$nm_src
            }

            var $nm_lnk {
              value = ($lvl_lnk|get:$nm_key:null) ?? 0
            }

            var.update $disc_link_of {
              value = $disc_link_of|set:$nm_key:$nm_lnk
            }

            var $nm_obj {
              value = {map_id: $nm_id, title: $nm_title, status: $nm_status, depth: $next_level}
            }

            array.push $maps_out {
              value = $nm_obj
            }

            array.push $visited_ids {
              value = $nm_id
            }

            array.push $next_frontier {
              value = $nm_id
            }

            var.update $depth_of {
              value = $depth_of|set:$nm_key:$next_level
            }
          }
        }

        var $nf_count {
          value = $next_frontier|count
        }

        var.update $listed_count {
          value = $listed_count + $nf_count
        }

        var.update $frontier {
          value = $next_frontier
        }

        var.update $level {
          value = $next_level
        }

        // A hard stop that can never be reached (depth is at most 5); the walk ends when nothing new is found.
        var $done {
          value = ($nf_count == 0) || ($next_level > 7)
        }

        var.update $status {
          value = $done ? "complete" : "running"
        }
      }
    }

    // ── Stage of each link's source cell: one query for the cells, one for the stages ──
    var $cell_ids {
      value = [-1]
    }

    foreach ($all_links) {
      each as $c1 {
        array.push $cell_ids {
          value = $c1.source_cell
        }
      }
    }

    db.query journey_cell {
      where = $db.journey_cell.id in $cell_ids
      output = ["id", "stage"]
      return = {type: "list"}
    } as $cells

    var $stage_ids {
      value = [-1]
    }

    var $cell_stage {
      value = {}
    }

    foreach ($cells) {
      each as $c2 {
        var $c2_key {
          value = "k:" ~ ($c2.id|to_text)
        }

        var $c2_stage {
          value = $c2.stage ?? 0
        }

        array.push $stage_ids {
          value = $c2_stage
        }

        var.update $cell_stage {
          value = $cell_stage|set:$c2_key:$c2_stage
        }
      }
    }

    db.query journey_stage {
      where = $db.journey_stage.id in $stage_ids
      output = ["id", "key", "label"]
      return = {type: "list"}
    } as $stages

    var $stage_info {
      value = {}
    }

    foreach ($stages) {
      each as $s1 {
        var $s1_key {
          value = "s:" ~ ($s1.id|to_text)
        }

        var $s1_k {
          value = $s1.key ?? ""
        }

        var $s1_label {
          value = $s1.label ?? ""
        }

        var $s1_obj {
          value = {key: $s1_k, label: $s1_label}
        }

        var.update $stage_info {
          value = $stage_info|set:$s1_key:$s1_obj
        }
      }
    }

    var $links_out {
      value = []
    }

    foreach ($all_links) {
      each as $lnk {
        var $l_ck {
          value = "k:" ~ ($lnk.source_cell|to_text)
        }

        var $l_stage_id {
          value = ($cell_stage|get:$l_ck:null) ?? 0
        }

        var $l_sk {
          value = "s:" ~ ($l_stage_id|to_text)
        }

        var $l_stage {
          value = ($stage_info|get:$l_sk:null) ?? {}
        }

        var $l_stage_key {
          value = $l_stage|get:"key":""
        }

        var $l_stage_label {
          value = $l_stage|get:"label":""
        }

        var $l_src_k {
          value = "m:" ~ ($lnk.source_map|to_text)
        }

        var $l_tgt_k {
          value = "m:" ~ ($lnk.target_map|to_text)
        }

        var $l_sd {
          value = ($depth_of|get:$l_src_k:null) ?? 0
        }

        var $l_td {
          value = ($depth_of|get:$l_tgt_k:null) ?? 9999
        }

        var $l_listed {
          value = $l_td != 9999
        }

        // Walk up the path from the source (at most 5 steps: the depth cap) and see whether the target is on it.
        var $l_p1 {
          value = ($parent_of|get:$l_src_k:null) ?? 0
        }

        var $l_p1k {
          value = "m:" ~ ($l_p1|to_text)
        }

        var $l_p2 {
          value = ($parent_of|get:$l_p1k:null) ?? 0
        }

        var $l_p2k {
          value = "m:" ~ ($l_p2|to_text)
        }

        var $l_p3 {
          value = ($parent_of|get:$l_p2k:null) ?? 0
        }

        var $l_p3k {
          value = "m:" ~ ($l_p3|to_text)
        }

        var $l_p4 {
          value = ($parent_of|get:$l_p3k:null) ?? 0
        }

        var $l_p4k {
          value = "m:" ~ ($l_p4|to_text)
        }

        var $l_p5 {
          value = ($parent_of|get:$l_p4k:null) ?? 0
        }

        var $l_tgt {
          value = $lnk.target_map
        }

        var $l_above {
          value = ($l_p1 == $l_tgt) || ($l_p2 == $l_tgt) || ($l_p3 == $l_tgt) || ($l_p4 == $l_tgt) || ($l_p5 == $l_tgt)
        }

        var $l_self {
          value = $lnk.source_map == $l_tgt
        }

        var $l_cycle {
          value = $l_listed && ($l_above || $l_self)
        }

        var $l_disc {
          value = ($disc_link_of|get:$l_tgt_k:null) ?? 0
        }

        var $l_is_disc {
          value = $l_disc == $lnk.id
        }

        var $l_shared {
          value = $l_listed && ($l_cycle == false) && ($l_is_disc == false)
        }

        var $l_type {
          value = $lnk.link_type ?? ""
        }

        var $l_label {
          value = $lnk.label ?? ""
        }

        var $l_obj {
          value = {link_id: $lnk.id, link_type: $l_type, label: $l_label, source_map_id: $lnk.source_map, source_stage_key: $l_stage_key, source_stage_label: $l_stage_label, source_cell_id: $lnk.source_cell, target_map_id: $lnk.target_map, target_listed: $l_listed, cycle: $l_cycle, shared_target: $l_shared}
        }

        array.push $links_out {
          value = $l_obj
        }
      }
    }

    var $cut_by_depth {
      value = $unfollowed > 0
    }
  }

  response = {
    root_map_id       : $input.root_map_id
    architecture_id   : $arch_id
    max_depth_used    : $d
    max_depth_clamped : $d_clamped
    maps              : $maps_out
    links             : $links_out
    cut_by_depth      : $cut_by_depth
    cut_by_size       : $cut_size
    links_not_followed: $unfollowed
  }
}
