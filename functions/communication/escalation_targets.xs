// COMM-1 story 08 - who is told next when a notice passes its deadline. Pure. THE ONE escalation rule.
// Levels are fixed: 1 = the plan's admins (account owner + admins), 2 = the fallback person. Anyone already told
// in this chain (the original recipient included) is skipped. No admins left goes straight to level 2. Nobody
// left, or level 2 already passed, = "nobody acted": no further message is sent.
// Twin: closeRules.ts (escalationTargets); closeFixtures.json escalation_cases.
function "communication/escalation_targets" {
  input {
    int level
    int[] admins
    int fallback
    int[] told
  }

  stack {
    var $told_map {
      value = {}
    }

    foreach ($input.told) {
      each as $t {
        var $tk {
          value = "u:" ~ ($t|to_text)
        }

        var.update $told_map {
          value = $told_map|set:$tk:true
        }
      }
    }

    var $people {
      value = []
    }

    var $added {
      value = {}
    }

    conditional {
      if ($input.level <= 0) {
        foreach ($input.admins) {
          each as $a {
            var $ak {
              value = "u:" ~ ($a|to_text)
            }

            var $a_told {
              value = ($told_map|get:$ak:null) ?? false
            }

            var $a_added {
              value = ($added|get:$ak:null) ?? false
            }

            var $a_new {
              value = ($a > 0) && ($a_told == false) && ($a_added == false)
            }

            conditional {
              if ($a_new) {
                array.push $people {
                  value = $a
                }

                var.update $added {
                  value = $added|set:$ak:true
                }
              }
            }
          }
        }
      }
    }

    var $admin_count {
      value = $people|count
    }

    var $fallback_key {
      value = "u:" ~ ($input.fallback|to_text)
    }

    var $fallback_told {
      value = ($told_map|get:$fallback_key:null) ?? false
    }

    var $fallback_ok {
      value = ($input.level <= 1) && ($input.fallback > 0) && ($fallback_told == false)
    }

    var $next_level {
      value = $input.level
    }

    var $nobody {
      value = false
    }

    conditional {
      if ($admin_count > 0) {
        var.update $next_level {
          value = 1
        }
      }

      elseif ($fallback_ok) {
        var.update $next_level {
          value = 2
        }

        var.update $people {
          value = [$input.fallback]
        }
      }

      else {
        var.update $nobody {
          value = true
        }
      }
    }
  }

  response = {next_level: $next_level, people: $people, nobody_acted: $nobody}
}
