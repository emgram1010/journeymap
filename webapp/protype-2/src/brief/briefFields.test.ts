// BRIEF-1 story 02 — which map fields travel to the Planner and Execution.
// Written before the code (CLAUDE.md build protocol).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {ACTOR_TEMPLATES} from '../constants';
import {
  BRIEF_FIELD_AUDIENCE,
  PRIVATE_FIELD_KEYS,
  briefAudience,
  briefFieldPairs,
  briefFieldsFor,
  briefMarkLabel,
  canUncheck,
  isLocked,
  LOCKED_FIELD_KEYS,
  normalizeHidden,
  showsIn,
  toggleHidden,
  travels,
} from './briefFields';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_FILE = path.resolve(HERE, '../../../../functions/pub/brief_fields.xs');

test('UT-BRIEF-1-01: a working field travels', () => {
  assert.equal(briefAudience('internal', 'tools_systems'), 'execution');
  assert.equal(briefAudience('internal', 'handoff_dependencies'), 'both');
  assert.equal(travels('internal', 'tools_systems', []), true);
});

test('UT-BRIEF-1-02: a private field never travels, on any actor type (D-3)', () => {
  for (const template of ACTOR_TEMPLATES) {
    for (const key of PRIVATE_FIELD_KEYS) {
      assert.equal(briefAudience(template.actorType, key), 'none', `${template.actorType}.${key}`);
      assert.equal(travels(template.actorType, key, []), false);
      assert.equal(canUncheck(template.actorType, key), false, 'a private field offers no checkbox');
    }
  }
  // The four the founder named.
  for (const key of ['pain_points', 'friction_points', 'assumptions', 'employee_constraints']) {
    assert.ok(PRIVATE_FIELD_KEYS.includes(key), key);
  }
});

test('UT-BRIEF-1-03: a field with no audience set does not travel (missing means none)', () => {
  assert.equal(briefAudience('internal', 'a_field_added_next_year'), 'none');
  assert.equal(briefAudience('an_actor_type_added_next_year', 'task_objective'), 'none');
  assert.equal(briefAudience('', ''), 'none');
  assert.equal(travels('metrics', 'csat_score', []), false);
});

test('UT-BRIEF-1-04: no private key is ever listed with an audience', () => {
  for (const [actor, fields] of Object.entries(BRIEF_FIELD_AUDIENCE)) {
    for (const key of Object.keys(fields)) {
      assert.ok(!PRIVATE_FIELD_KEYS.includes(key), `${actor}.${key} is private and must not be listed`);
    }
  }
});

test('UT-BRIEF-1-05: every listed field exists on its actor template (no typos)', () => {
  for (const [actor, fields] of Object.entries(BRIEF_FIELD_AUDIENCE)) {
    if (actor.startsWith('_')) continue; // row-level entries: free text, stage goal
    const template = ACTOR_TEMPLATES.find((t) => t.actorType === actor);
    assert.ok(template, `unknown actor type ${actor}`);
    const known = new Set((template.cellFields ?? []).map((f) => f.key));
    for (const key of Object.keys(fields)) assert.ok(known.has(key), `${actor}.${key} is not a real field`);
  }
});

test('UT-BRIEF-1-06: the task line and its done-when already travel today and stay on', () => {
  assert.equal(briefAudience('internal', 'task_objective'), 'both');
  assert.equal(briefAudience('internal', 'success_criteria'), 'both');
});

test('UT-BRIEF-1-07: free text, the Description row and the stage goal travel by default (D-2, D-4)', () => {
  assert.equal(briefAudience('_cell', 'content'), 'both');
  assert.equal(briefAudience('_description', 'content'), 'both');
  assert.equal(briefAudience('_description', 'stage_goal'), 'both');
  // The stage goal's checkbox lives on the Description row (S-7).
  assert.deepEqual(toggleHidden('_description', [], 'stage_goal', false), ['stage_goal']);
  assert.equal(travels('_description', 'content', ['stage_goal']), true);
});

test('UT-BRIEF-1-08: audience filter — the Planner and Execution each get their own fields', () => {
  assert.equal(showsIn('both', 'plan'), true);
  assert.equal(showsIn('both', 'execution'), true);
  assert.equal(showsIn('plan', 'plan'), true);
  assert.equal(showsIn('plan', 'execution'), false);
  assert.equal(showsIn('execution', 'plan'), false);
  assert.equal(showsIn('execution', 'execution'), true);
  assert.equal(showsIn('none', 'plan'), false);
  assert.equal(showsIn('none', 'execution'), false);
});

test('UT-BRIEF-1-09: default checked rule — nothing stored means every working field is on', () => {
  const fields = briefFieldsFor('internal');
  assert.ok(fields.length >= 6);
  for (const f of fields) assert.equal(travels('internal', f.key, []), true, f.key);
  for (const f of fields) assert.equal(travels('internal', f.key, null), true, f.key);
});

test('UT-BRIEF-1-10: unchecking a field hides it; checking it again brings it back', () => {
  let hidden: string[] = [];
  hidden = toggleHidden('internal', hidden, 'tools_systems', false);
  assert.deepEqual(hidden, ['tools_systems']);
  assert.equal(travels('internal', 'tools_systems', hidden), false);
  assert.equal(travels('internal', 'information_needs', hidden), true, 'other fields are untouched');
  hidden = toggleHidden('internal', hidden, 'tools_systems', true);
  assert.deepEqual(hidden, []);
  assert.equal(travels('internal', 'tools_systems', hidden), true);
});

test('UT-BRIEF-1-11: the unchecked list is cleaned — no duplicates, no unknown keys, no private keys, sorted', () => {
  const cleaned = normalizeHidden('internal', [
    'tools_systems',
    'tools_systems',
    'pain_points',
    'not_a_field',
    'entry_trigger',
    '',
  ]);
  assert.deepEqual(cleaned, ['entry_trigger', 'tools_systems']);
  assert.deepEqual(normalizeHidden('internal', null), []);
  assert.deepEqual(normalizeHidden('internal', 'oops' as unknown as string[]), []);
});

test('UT-BRIEF-1-12: a private field cannot be checked on, whatever is sent', () => {
  const hidden = toggleHidden('internal', ['tools_systems'], 'pain_points', true);
  assert.deepEqual(hidden, ['tools_systems']);
  assert.equal(travels('internal', 'pain_points', []), false);
});

test('UT-BRIEF-1-13: the mark says where a field shows, in words', () => {
  assert.equal(briefMarkLabel('both'), 'Shows in Plan and Execution');
  assert.equal(briefMarkLabel('plan'), 'Shows in Plan');
  assert.equal(briefMarkLabel('execution'), 'Shows in Execution');
  assert.equal(briefMarkLabel('none'), '');
});

test('UT-BRIEF-1-14: fields come back in the order the architect sees them on the map', () => {
  const template = ACTOR_TEMPLATES.find((t) => t.actorType === 'internal');
  assert.ok(template);
  const mapOrder = (template.cellFields ?? []).map((f) => f.key);
  const briefOrder = briefFieldsFor('internal').map((f) => f.key);
  assert.deepEqual(briefOrder, mapOrder.filter((k) => briefOrder.includes(k)));
  for (const f of briefFieldsFor('internal')) assert.ok(f.label.length > 0);
});

test('UT-BRIEF-1-17: the task line and done-when always travel and offer no checkbox', () => {
  for (const key of ['task_objective', 'success_criteria']) {
    assert.equal(isLocked('internal', key), true, key);
    assert.equal(canUncheck('internal', key), false, key);
    assert.equal(travels('internal', key, [key]), true, 'a stored uncheck is ignored');
    assert.deepEqual(toggleHidden('internal', [], key, false), [], 'an uncheck is refused');
  }
  // Not locked where the actor type does not list the field at all.
  assert.equal(isLocked('customer', 'task_objective'), false);
  assert.equal(isLocked('internal', 'tools_systems'), false);
  const locked = briefFieldsFor('internal').filter((f) => f.locked).map((f) => f.key);
  assert.deepEqual(locked, ['task_objective', 'success_criteria']);
});

test('UT-BRIEF-1-15: the server holds the SAME list (one rule, pinned on both sides)', () => {
  assert.ok(fs.existsSync(SERVER_FILE), `missing ${SERVER_FILE}`);
  const source = fs.readFileSync(SERVER_FILE, 'utf8');
  const serverPairs = [...source.matchAll(/"([a-z_]+::[a-z_]+)"\s*:\s*"(plan|execution|both)"/g)]
    .map((m) => `${m[1]}::${m[2]}`)
    .sort();
  assert.deepEqual(serverPairs, briefFieldPairs());
  const privateBlock = source.match(/private_keys:\s*\[([^\]]*)\]/);
  assert.ok(privateBlock, 'the server file lists the private keys');
  const serverPrivate = [...privateBlock[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(serverPrivate, [...PRIVATE_FIELD_KEYS].sort());
  const lockedBlock = source.match(/locked_keys:\s*\[([^\]]*)\]/);
  assert.ok(lockedBlock, 'the server file lists the locked keys');
  const serverLocked = [...lockedBlock[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(serverLocked, [...LOCKED_FIELD_KEYS].sort());
  const actorBlock = source.match(/actor_types:\s*\[([^\]]*)\]/);
  assert.ok(actorBlock, 'the server file lists the actor types that have fields');
  const serverActors = [...actorBlock[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort();
  const appActors = Object.keys(BRIEF_FIELD_AUDIENCE).filter((k) => !k.startsWith('_')).sort();
  assert.deepEqual(serverActors, appActors);
});

test('UT-BRIEF-1-16: the server file avoids the known XanoScript traps', () => {
  const source = fs.readFileSync(SERVER_FILE, 'utf8');
  const withoutComments = source.replace(/^\s*\/\/.*$/gm, '');
  // Literals are read left to right, so `"a"|set:"b"` is two clean literals, not one holding a pipe.
  const literals = [...withoutComments.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]);
  assert.ok(literals.length > 0);
  for (const literal of literals) assert.ok(!literal.includes('|'), `pipe inside the string literal "${literal}"`);
  assert.ok(!/description\s*=/.test(source), 'comment only — never a description statement too');
  assert.ok(/input\s*\{/.test(source), 'an input block is required even when empty');
});
