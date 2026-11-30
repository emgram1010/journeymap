/**
 * COMM-1 story 03 - the `communication` block of a version snapshot. App twin of the block that
 * functions/pub/build_map_snapshot.xs builds.
 *
 * Rules are emitted stage by stage in the map's order, then by rule_key, so the same rules always give the
 * same bytes whatever order they were saved in. Each rule is COPIED field by field in a fixed order, so a
 * later draft edit can never reach the frozen copy.
 *
 * NO RULES = NO BLOCK (undefined, never an empty list): that is what keeps the hash of every map without
 * rules byte-for-byte what it was before this story.
 */
import type {FrozenRule} from './gateFindings';

export function buildCommunicationBlock(stageKeys: readonly string[], rules: readonly FrozenRule[]): FrozenRule[] | undefined {
  const out: FrozenRule[] = [];
  for (const stageKey of stageKeys) {
    const onStage = rules
      .filter((r) => r.stage_key === stageKey)
      .slice()
      .sort((a, b) => (a.rule_key < b.rule_key ? -1 : a.rule_key > b.rule_key ? 1 : 0));
    for (const r of onStage) {
      out.push({
        stage_key: r.stage_key,
        rule_key: r.rule_key,
        kind: r.kind,
        trigger: r.trigger,
        reason_code: r.reason_code,
        audience: r.audience,
        expected_action: r.expected_action,
        urgency: r.urgency,
        topic: r.topic,
        message: r.message,
      });
    }
  }
  return out.length > 0 ? out : undefined;
}
