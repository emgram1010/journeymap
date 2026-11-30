// COMM-1 story 06 - fills a rule's message template. THE ONLY copy on the backend (the app twin is
// webapp/protype-2/src/communication/noticesModel.ts renderMessage; both run noticeFixtures.json).
// Placeholders: {job} {step} {item_count} {reason} {link}. An unknown placeholder is left exactly as written.
// A value that itself contains a brace is escaped first and restored at the end, so a value that looks like
// a placeholder is never filled a second time. The reason is shown as plain words (missing_information ->
// "missing information"). Every input that may be "" is optional: a required text input refuses "".
function "communication/render_message" {
  input {
    text template?
    text job?
    text step?
    int item_count?
    text reason?
    text link?
  }

  stack {
    var $e_job {
      value = ($input.job ?? "")|replace:"{":"~~lb~~"|replace:"}":"~~rb~~"
    }

    var $e_step {
      value = ($input.step ?? "")|replace:"{":"~~lb~~"|replace:"}":"~~rb~~"
    }

    var $e_link {
      value = ($input.link ?? "")|replace:"{":"~~lb~~"|replace:"}":"~~rb~~"
    }

    var $e_reason {
      value = ($input.reason ?? "")|replace:"_":" "
    }

    var $e_count {
      value = ($input.item_count ?? 0)|to_text
    }

    var $tpl {
      value = $input.template ?? ""
    }

    var $filled {
      value = $tpl|replace:"{job}":$e_job|replace:"{step}":$e_step|replace:"{item_count}":$e_count|replace:"{reason}":$e_reason|replace:"{link}":$e_link
    }

    var $out {
      value = $filled|replace:"~~lb~~":"{"|replace:"~~rb~~":"}"
    }
  }

  response = {message: $out}
}
