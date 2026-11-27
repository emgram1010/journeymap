// Fills expected_canonical and expected_hash of a version-hash golden file
// from the TypeScript serialiser. Run only when a golden is first created:
//   node --import tsx scripts/fill-golden.ts src/fixtures/<file>.json
// The server side must then be checked against the same numbers.
import fs from 'node:fs';
import {canonicalizeSnapshot, hashSnapshot} from '../src/versionHash';

const file = process.argv[2];
const golden = JSON.parse(fs.readFileSync(file, 'utf8'));
golden.expected_canonical = canonicalizeSnapshot(golden.snapshot);
golden.expected_hash = await hashSnapshot(golden.snapshot);
fs.writeFileSync(file, JSON.stringify(golden, null, 2) + '\n');
console.log(golden.expected_canonical);
console.log(golden.expected_hash);
