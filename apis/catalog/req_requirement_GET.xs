// REQ-1 story 01 / AIREQ-1 story 01 — The account's list of requirements with how many places use each. Any account member may read; archived ones are left out unless include_archived is true. The rule lives in the function req/list_requirements, which the AI tool requirement_list calls too; this endpoint resolves the caller's account and calls it.
query "requirement" verb=GET {
  api_group = "catalog"
  auth = "user"

  input {
    bool include_archived?
  }

  stack {
    function.run "catalog/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    function.run "req/list_requirements" {
      input = {account_id: $actor.account_id, include_archived: $input.include_archived}
    } as $listed
  }

  response = $listed
}
