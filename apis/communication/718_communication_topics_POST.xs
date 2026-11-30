// COMM-1 story 04 - add a topic. Admin only.
query "communication/topics" verb=POST {
  api_group = "journey-map"
  auth = "user"

  input {
    text key filters=trim|lower
    text label filters=trim
    text correlation_id? filters=trim
  }

  stack {
    function.run "communication/assert_admin" {
      input = {user_id: $auth.id}
    } as $who

    function.run "communication/add_topic" {
      input = {
        account_id    : $who.account_id
        user_id       : $auth.id
        key           : $input.key
        label         : $input.label
        correlation_id: $input.correlation_id
      }
    } as $added
  }

  response = $added
}
