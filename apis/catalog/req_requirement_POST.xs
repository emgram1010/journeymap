// REQ-1 story 01 / AIREQ-1 story 01 — Add a requirement to the account's list. Admin only (an account admin or owner). The whole rule (name checks, same-name and near-match answers, the 200 limit, the write, the events) lives in the function req/add_requirement, which the AI tool requirement_add calls too; this endpoint proves the caller is an admin, calls it, and raises its refusal. Answers outcome created, exists or similar.
query "requirement" verb=POST {
  api_group = "catalog"
  auth = "user"

  input {
    text name? filters=trim
    text description? filters=trim
    bool confirm_similar?
    text correlation_id? filters=trim
  }

  stack {
    function.run "catalog/resolve_actor" {
      input = {user_id: $auth.id}
    } as $actor

    function.run "usr/assert_team_admin" {
      input = {actor_user_id: $auth.id, step: "requirement/create", entity_id: 0, correlation_id: $input.correlation_id}
    } as $_admin

    function.run "req/add_requirement" {
      input = {account_id: $actor.account_id, user_id: $actor.user_id, name: $input.name, description: $input.description, confirm_similar: $input.confirm_similar, correlation_id: $input.correlation_id}
    } as $added

    var $reject_msg {
      value = $added.reject_msg
    }

    precondition ($added.reject_code == "") {
      error_type = "inputerror"
      error = $reject_msg
    }
  }

  response = {outcome: $added.outcome, requirement: $added.requirement, matches: $added.matches}
}
