// COMM-1 story 04 - the one admin check every settings endpoint calls first. An admin is the account
// owner or a member whose role is admin (usr/account_rank, the one place that answers it). Anyone else is
// refused E-COMM-012, and the refusal is logged. Returns the caller's account id, so no endpoint trusts an
// account id sent by the browser.
function "communication/assert_admin" {
  input {
    int user_id
  }

  stack {
    function.run "usr/account_rank" {
      input = {user_id: $input.user_id}
    } as $rank

    var $allowed {
      value = $rank.found && ($rank.is_owner || $rank.is_admin)
    }

    conditional {
      if ($allowed == false) {
        function.run "ops/log_event" {
          input = {
            feature       : "comm"
            step          : "setting.refused"
            outcome       : "rejected"
            severity      : "warn"
            user_id       : $input.user_id
            account_id    : $rank.account_id
            entity_type   : "user"
            entity_id     : $input.user_id
            correlation_id: ""
            error_code    : "E-COMM-012"
            message       : "Communication settings call refused: the caller is not an admin."
          }
        } as $_refused_logged
      }
    }

    precondition ($allowed) {
      error_type = "accessdenied"
      error = "Only an admin can change communication settings. (E-COMM-012)"
    }
  }

  response = {account_id: $rank.account_id, rank: $rank.rank}
}
