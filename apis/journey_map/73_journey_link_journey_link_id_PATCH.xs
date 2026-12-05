// Partially update a Journey Link (authenticated, account-scoped).
// Only link_type and label are patchable.
// source_cell and target_map are immutable — delete and recreate to change them.
//
// LINK-1 story 03 (2026-12-05): the rules moved to journey/link_update, which the
// update_link AI tool also calls, so the app and the AI cannot disagree. Same inputs,
// same answer (the updated link row). Three behaviour changes, all on purpose:
// - ownership is the source map's ACCOUNT (as every other journey-map write since SEC-1),
//   not link.owner_user, which is 0 on some rows;
// - a link an Items cell owns is refused (E-LINK-003): the cell would undo it on its next save;
// - a label sent as "" now clears it (before, it was silently kept). A label left out is kept.
query "journey_link/{journey_link_id}" verb=PATCH {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_link_id? filters=min:1
  
    // Only these two fields can be patched.
    enum link_type? {
      values = ["exception", "anti_journey", "sub_journey"]
    }
  
    text label? filters=trim
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    util.get_raw_input {
      encoding = "json"
      exclude_middleware = true
    } as $raw_input

    var $has_label {
      value = ($raw_input|has:"label")
    }

    var $has_link_type {
      value = ($raw_input|has:"link_type")
    }

    var $caller_account {
      value = $actor.account_id ?? 0
    }

    function.run "journey/link_update" {
      input = {link_id: $input.journey_link_id, account_id: $caller_account, user_id: $auth.id, has_label: $has_label, new_label: $input.label, has_link_type: $has_link_type, new_link_type: $input.link_type, via: "app"}
    } as $r
  }

  response = $r.link
}
