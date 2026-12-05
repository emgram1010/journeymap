// Delete a Journey Link by ID (authenticated, account-scoped).
//
// LINK-1 story 03 (2026-12-05): the rules moved to journey/link_remove, which the
// unlink_map AI tool also calls. Same input, same answer. Ownership is now the source
// map's account (not link.owner_user), and a link an Items cell owns is refused (E-LINK-003).
// Only the link row is deleted; no map, cell or published version is touched.
query "journey_link/{journey_link_id}" verb=DELETE {
  api_group = "journey-map"
  auth = "user"

  input {
    int journey_link_id? filters=min:1
  }

  stack {
    function.run "planner/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    var $caller_account {
      value = $actor.account_id ?? 0
    }

    function.run "journey/link_remove" {
      input = {link_id: $input.journey_link_id, account_id: $caller_account, user_id: $auth.id, via: "app"}
    } as $r
  }

  response = {deleted: true, id: $input.journey_link_id}
}
