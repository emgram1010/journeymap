// COMM-1 story 09 - "Why not?": the trace lines for a person and/or a job or step in one account, newest first.
// Platform admin only (E-OBS-001), checked before any read. The account is a parameter because support looks
// across accounts; every query inside is scoped to it. A GET has no body, so every optional number is an int
// (arrives as 0 when left out) and the optional step key is text.
query "ops/comm/explain" verb=GET {
  api_group = "Ops"
  auth = "user"

  input {
    int account_id filters=min:1
    int user_id?
    int work_item_id?
    int work_task_id?
    text stage_key? filters=trim
    int from_ms?
    int to_ms?
    text correlation_id? filters=trim
  }

  stack {
    function.run "ops/require_platform_admin" {
      input = {user_id: $auth.id}
    } as $_admin_check

    function.run "communication/explain" {
      input = {
        account_id    : $input.account_id
        user_id       : $input.user_id
        work_item_id  : $input.work_item_id
        work_task_id  : $input.work_task_id
        stage_key     : $input.stage_key
        from_ms       : $input.from_ms
        to_ms         : $input.to_ms
        viewer_user_id: $auth.id
        correlation_id: $input.correlation_id
      }
    } as $answer
  }

  response = $answer
}
