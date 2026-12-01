// Regression (2026-12-01): Settings > Channels said "Saved" but nothing changed, so Communication could not be
// switched on. The endpoint read its body with util.get_raw_input exclude_middleware = false; in the journey-map
// group the module-access middleware hands back only DECLARED inputs, so every setting was dropped.
// Rule: an endpoint whose raw body carries UNDECLARED fields must read it with exclude_middleware = true.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');

test('UT-COMM-RAW-1: the settings save reads the whole body, not the middleware copy', () => {
  const src = fs.readFileSync(path.join(ROOT, 'apis/communication/716_communication_settings_PUT.xs'), 'utf8');
  assert.match(src, /exclude_middleware = true/);
  assert.doesNotMatch(src, /exclude_middleware = false/);
});

test('UT-COMM-RAW-2: no communication or team endpoint reads the middleware copy of the body', () => {
  const offenders: string[] = [];
  for (const dir of ['apis/communication', 'apis/team']) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs)) {
      if (fs.readFileSync(path.join(abs, f), 'utf8').includes('exclude_middleware = false')) offenders.push(`${dir}/${f}`);
    }
  }
  assert.deepEqual(offenders, []);
});
