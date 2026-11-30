/**
 * COMM-1 story 03 - the publish check on communication rules. App twin of
 * functions/communication/gate_findings.xs. The SERVER gate is the real one (Publish version and
 * check_publish_ready both run it); this lets the checklist show the same findings at once, and lets the
 * rule be unit-tested. gateFixtures.json holds the golden cases both twins must agree on.
 *
 * Order of blockers: per rule in block order (stage gone, then the story 02 checker, then an audience
 * that cannot resolve), then repeated keys, then the row checks. Warnings: stage order, then audience order.
 */
import {AUDIENCES, audienceLabel, isTeamAudience, teamKeyOf} from './ruleCatalog';
import {validateRule, type CommRule} from './ruleValidation';

/** A rule as it is frozen into a version: the story 02 rule plus the stage it sits on. */
export interface FrozenRule extends CommRule {
  stage_key: string;
}

export interface CommBlocker {
  code: string;
  error_code: string;
  stage_key: string | null;
  lens_key: 'communication';
  rule_key: string;
  message: string;
}

export interface CommWarning {
  code: 'COMM_NOISY_STAGE';
  stage_key: string;
  lens_key: 'communication';
  audience: string;
  count: number;
  message: string;
}

/** Four or more push rules to one audience on one stage is noise (the team said so). */
export const NOISY_THRESHOLD = 4;

export function communicationFindings(input: {
  stages: ReadonlyArray<{key: string}>;
  rules: readonly FrozenRule[];
  /** How many Communication rows the map has (a database fact the server passes in). */
  communicationRowCount: number;
  kind: string;
  /** TEAM-1 story 03: the account's ACTIVE team keys (a database fact the server passes in). Absent = not checked. */
  teamKeys?: readonly string[];
}): {blockers: CommBlocker[]; warnings: CommWarning[]} {
  const blockers: CommBlocker[] = [];
  const position = new Map<string, number>();
  input.stages.forEach((s, i) => position.set(s.key, i + 1)); // 1-based: 0 must never mean "found"
  const lastPosition = input.stages.length;

  const block = (code: string, errorCode: string, stageKey: string | null, ruleKey: string, text: string): void => {
    blockers.push({code, error_code: errorCode, stage_key: stageKey, lens_key: 'communication', rule_key: ruleKey, message: `${text} (${errorCode})`});
  };

  for (const rule of input.rules) {
    const pos = position.get(rule.stage_key);
    if (pos === undefined) {
      block('COMM_RULE_NO_STAGE', 'E-COMM-016', rule.stage_key, rule.rule_key, "This rule's stage no longer exists. Remove the rule.");
      continue;
    }
    const checked = validateRule(rule);
    if (!checked.ok) {
      blockers.push({
        code: 'COMM_RULE_INVALID',
        error_code: checked.code,
        stage_key: rule.stage_key,
        lens_key: 'communication',
        rule_key: rule.rule_key,
        message: checked.message,
      });
      continue;
    }
    if (rule.kind === 'push' && rule.audience === 'next_step_performer' && pos === lastPosition) {
      block('COMM_NO_NEXT_STEP', 'E-COMM-016', rule.stage_key, rule.rule_key, 'There is no next step after this one. Pick another person to tell.');
    } else if (rule.kind === 'push' && rule.audience === 'previous_step_performer' && pos === 1) {
      block('COMM_NO_PREVIOUS_STEP', 'E-COMM-016', rule.stage_key, rule.rule_key, 'There is no step before this one. Pick another person to tell.');
    } else if (rule.kind === 'push' && input.teamKeys && isTeamAudience(rule.audience) && !input.teamKeys.includes(teamKeyOf(rule.audience))) {
      block('COMM_TEAM_UNKNOWN', 'E-TEAM-005', rule.stage_key, rule.rule_key, 'This rule names a team that does not exist or is archived. Pick another team, or bring it back in Settings > Teams.');
    }
  }

  const seen = new Set<string>();
  for (const rule of input.rules) {
    if (rule.rule_key === '') continue;
    if (seen.has(rule.rule_key)) {
      block('COMM_RULE_KEY_REPEATED', 'E-COMM-005', rule.stage_key, rule.rule_key, 'Two rules share one key. Open the Communication row and save it again.');
    }
    seen.add(rule.rule_key);
  }

  if (input.communicationRowCount > 1) {
    block('COMM_ROW_TWICE', 'E-COMM-008', null, '', 'This map has two Communication rows. Remove one before publishing.');
  }
  if (input.kind === 'knowledge' && input.communicationRowCount > 0) {
    block('COMM_ON_KNOWLEDGE_MAP', 'E-COMM-017', null, '', "A knowledge map can't hold a Communication row: it has no steps to tell anyone about.");
  }

  const counts = new Map<string, number>();
  for (const rule of input.rules) {
    if (rule.kind !== 'push') continue;
    const k = `${rule.stage_key}::${rule.audience}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const warnings: CommWarning[] = [];
  for (const s of input.stages) {
    for (const a of AUDIENCES) {
      const n = counts.get(`${s.key}::${a}`) ?? 0;
      if (n >= NOISY_THRESHOLD) {
        warnings.push({
          code: 'COMM_NOISY_STAGE',
          stage_key: s.key,
          lens_key: 'communication',
          audience: a,
          count: n,
          message: `This stage tells ${audienceLabel(a)} about ${n} things. Too many messages get ignored.`,
        });
      }
    }
  }

  return {blockers, warnings};
}
