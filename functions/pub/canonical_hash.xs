// PUB-1 (US-PUB-1-03/04) — Canonical serialisation + content hash for a
// version snapshot. The backend half of webapp/protype-2/src/versionHash.ts;
// the two MUST produce byte-identical strings, and the golden test in
// versionHash.test.ts pins the exact bytes both sides have to reproduce.
//
// WHY NOT json_encode: key order, whitespace and unicode escaping differ
// between encoders, so hashing encoded JSON would silently diverge from
// the frontend. The string is built field by field, in a fixed order, by
// plain concatenation instead.
//
// The escape chain (backslash first, then pipe, then CR, then LF) is
// repeated inline rather than factored into a helper function on purpose:
// a helper would mean one function.run per field — hundreds of calls for
// a real map.
//
// This is a pure function of the snapshot it is given, INCLUDING its
// array order. That is what makes verify_version meaningful: re-running
// it over a stored snapshot must reproduce the stored hash.
function "pub/canonical_hash" {
  description = "Canonical string + sha256 for a version snapshot. Pure; must match versionHash.ts byte for byte."

  input {
    json snapshot {
      description = "{schema_version, title, stages[], lenses[], cells[], links[]}, plus scaling[] and rates[] when schema_version >= 2"
    }
  }

  stack {
    var $schema_version {
      value = $input.snapshot.schema_version ?? 1
    }

    var $title {
      value = ($input.snapshot.title ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
    }

    var $out {
      value = "v" ~ ($schema_version|to_text) ~ "\n" ~ "title|" ~ $title ~ "\n"
    }

    var $stages {
      value = $input.snapshot.stages ?? []
    }

    foreach ($stages) {
      each as $stage {
        var $s_key {
          value = ($stage.key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $s_label {
          value = ($stage.label ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $s_owner {
          value = ($stage.owner_lens_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var.update $out {
          value = $out ~ "stage|" ~ $s_key ~ "|" ~ $s_label ~ "|" ~ $s_owner ~ "\n"
        }
      }
    }

    var $lenses {
      value = $input.snapshot.lenses ?? []
    }

    foreach ($lenses) {
      each as $lens {
        var $l_key {
          value = ($lens.key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $l_label {
          value = ($lens.label ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $l_actor {
          value = ($lens.actor_type ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $l_work {
          value = "0"
        }

        // Same `??` guard as duration below: a missing key must not throw.
        var $l_works_raw {
          value = $lens.does_planned_work ?? false
        }

        conditional {
          if ($l_works_raw == true) {
            var.update $l_work {
              value = "1"
            }
          }
        }

        var.update $out {
          value = $out ~ "lens|" ~ $l_key ~ "|" ~ $l_label ~ "|" ~ $l_actor ~ "|" ~ $l_work ~ "\n"
        }
      }
    }

    var $cells {
      value = $input.snapshot.cells ?? []
    }

    foreach ($cells) {
      each as $cell {
        var $c_stage {
          value = ($cell.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $c_lens {
          value = ($cell.lens_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $c_task {
          value = ($cell.task ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $c_done {
          value = ($cell.done_when ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $c_minutes {
          value = ""
        }

        // RATE-1: read through `??` first. A bare `$cell.duration_minutes`
        // in a condition THROWS when the key is absent ("Unable to locate
        // var"), which made version 5 (a hand-built PUB-1 fixture whose
        // cells have no duration key) unverifiable. Output is unchanged for
        // every cell that has the key; an absent key renders "" exactly as
        // versionHash.ts does for undefined.
        var $c_duration_raw {
          value = $cell.duration_minutes ?? null
        }

        conditional {
          if ($c_duration_raw != null) {
            var.update $c_minutes {
              value = $c_duration_raw|to_text
            }
          }
        }

        var.update $out {
          value = $out ~ "cell|" ~ $c_stage ~ "|" ~ $c_lens ~ "|" ~ $c_task ~ "|" ~ $c_done ~ "|" ~ $c_minutes ~ "\n"
        }
      }
    }

    var $links {
      value = $input.snapshot.links ?? []
    }

    foreach ($links) {
      each as $link {
        var $k_stage {
          value = ($link.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $k_lens {
          value = ($link.lens_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $k_type {
          value = ($link.link_type ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $k_target {
          value = ($link.target_map_id ?? 0)|to_text
        }

        var.update $out {
          value = $out ~ "link|" ~ $k_stage ~ "|" ~ $k_lens ~ "|" ~ $k_type ~ "|" ~ $k_target ~ "\n"
        }
      }
    }

    // ── RATE-1 (US-RATE-1-03) — schema v2: scaling + rates ─────────────
    // Gated on the snapshot's OWN schema_version (read before any loop),
    // so a stored v1 snapshot re-serialises to exactly its old bytes.
    // Minutes are always fixed 2 decimals via number_format, which is
    // identical to JS toFixed(2) for every value with at most 2 decimals —
    // all a snapshot can hold (E-ITM-004 + build_map_snapshot's rounding).
    var $scaling {
      value = $input.snapshot.scaling ?? []
    }

    var $rates {
      value = $input.snapshot.rates ?? []
    }

    conditional {
      if ($schema_version >= 2) {
        foreach ($scaling) {
          each as $sc {
            var $sc_stage {
              value = ($sc.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var $sc_with {
              value = ($sc.scales_with ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var.update $out {
              value = $out ~ "scale|" ~ $sc_stage ~ "|" ~ $sc_with ~ "\n"
            }
          }
        }

        foreach ($rates) {
          each as $rt {
            var $rt_stage {
              value = ($rt.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var $rt_qty {
              value = ($rt.quantity_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var $rt_method {
              value = ($rt.method_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var $rt_minutes {
              value = ($rt.minutes_per_unit ?? 0)|number_format:2:".":""
            }

            var $rt_source {
              value = ($rt.source ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var.update $out {
              value = $out ~ "rate|" ~ $rt_stage ~ "|" ~ $rt_qty ~ "|" ~ $rt_method ~ "|" ~ $rt_minutes ~ "|" ~ $rt_source ~ "\n"
            }
          }
        }
      }
    }

    // ── BRIEF-1 (US-BRIEF-1-03) — the task brief ───────────────────────
    // Gated on PRESENCE, not on schema_version: every reader treats
    // schema_version >= 2 as "has an Items row", so the brief must not bump
    // it (Epic-28 S-9). An old snapshot has no brief arrays, so the loops
    // below run zero times and it re-serialises to exactly its old bytes.
    // No conditional is needed. Every key is read through `??` so a
    // hand-built or partial row renders "" instead of throwing.
    var $stage_briefs {
      value = $input.snapshot.stage_briefs ?? []
    }

    foreach ($stage_briefs) {
      each as $sb {
        var $sb_stage {
          value = ($sb.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $sb_goal {
          value = ($sb.goal ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $sb_description {
          value = ($sb.description ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var.update $out {
          value = $out ~ "sbrief|" ~ $sb_stage ~ "|" ~ $sb_goal ~ "|" ~ $sb_description ~ "\n"
        }
      }
    }

    var $cell_briefs {
      value = $input.snapshot.cell_briefs ?? []
    }

    foreach ($cell_briefs) {
      each as $cb {
        var $cb_stage {
          value = ($cb.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cb_lens {
          value = ($cb.lens_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cb_note {
          value = ($cb.note ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var.update $out {
          value = $out ~ "cbrief|" ~ $cb_stage ~ "|" ~ $cb_lens ~ "|" ~ $cb_note ~ "\n"
        }

        var $cb_fields {
          value = $cb.fields ?? []
        }

        foreach ($cb_fields) {
          each as $bf {
            var $bf_key {
              value = ($bf.key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var $bf_audience {
              value = ($bf.audience ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var $bf_value {
              value = ($bf.value ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
            }

            var.update $out {
              value = $out ~ "bfield|" ~ $cb_stage ~ "|" ~ $cb_lens ~ "|" ~ $bf_key ~ "|" ~ $bf_audience ~ "|" ~ $bf_value ~ "\n"
            }
          }
        }
      }
    }

    // ── MAPKIND-1 (US-MAPKIND-1-03) — a knowledge map's full text ───────
    // Presence-gated like the brief: only a knowledge map's snapshot has
    // knowledge_text, so every action version re-serialises unchanged.
    // Twin: versionHash.ts, golden version-hash-golden-knowledge.json.
    var $knowledge_text {
      value = $input.snapshot.knowledge_text ?? []
    }

    foreach ($knowledge_text) {
      each as $kt {
        var $kt_stage {
          value = ($kt.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $kt_lens {
          value = ($kt.lens_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $kt_text {
          value = ($kt.text ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var.update $out {
          value = $out ~ "ktext|" ~ $kt_stage ~ "|" ~ $kt_lens ~ "|" ~ $kt_text ~ "\n"
        }
      }
    }

    // ── COMM-1 story 03 - the communication rules frozen with the version ───────
    // Presence-gated like the brief: only a snapshot of a map WITH rules has the block, so every other
    // version re-serialises to exactly its old bytes. Field order is fixed (twin: versionHash.ts).
    var $communication {
      value = $input.snapshot.communication ?? []
    }

    foreach ($communication) {
      each as $cm {
        var $cr_stage_key {
          value = ($cm.stage_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_rule_key {
          value = ($cm.rule_key ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_kind {
          value = ($cm.kind ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_trigger {
          value = ($cm.trigger ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_reason_code {
          value = ($cm.reason_code ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_audience {
          value = ($cm.audience ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_expected_action {
          value = ($cm.expected_action ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_urgency {
          value = ($cm.urgency ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_topic {
          value = ($cm.topic ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var $cr_message {
          value = ($cm.message ?? "")|replace:"\\":"\\\\"|replace:"|":"\\p"|replace:"\r":""|replace:"\n":"\\n"
        }

        var.update $out {
          value = $out ~ "crule|" ~ $cr_stage_key ~ "|" ~ $cr_rule_key ~ "|" ~ $cr_kind ~ "|" ~ $cr_trigger ~ "|" ~ $cr_reason_code ~ "|" ~ $cr_audience ~ "|" ~ $cr_expected_action ~ "|" ~ $cr_urgency ~ "|" ~ $cr_topic ~ "|" ~ $cr_message ~ "\n"
        }
      }
    }

    var $hash {
      value = $out|sha256
    }
  }

  response = {canonical: $out, hash: $hash}
}
