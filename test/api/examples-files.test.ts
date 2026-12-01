import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CAP, LATE_EXAMPLES, replacedBy } from '../../scripts/api-examples.ts';
import { EXAMPLES, readExample } from './replay-examples.ts';

// Fast: which example files each pass of scripts/api-examples.ts re-records, and that the late ones are all there
// (npm test replays only the early ones; the release script replays the late ones).

test('a pass of the example recorder replaces only its own files: the early pass keeps the late examples', () => {
  const early = { name: 'levelup', step: 120 }, late = { name: 'trade', step: 66417, checkedAt: 'release' };
  assert.deepEqual([replacedBy(false, early), replacedBy(false, late)], [true, false], 'node scripts/api-examples.ts');
  assert.deepEqual([replacedBy(true, early), replacedBy(true, late)], [false, true], 'node scripts/api-examples.ts --late');
});

test('every late example is in docs/api/examples/, marked to be checked at release', () => {
  assert.ok(LATE_EXAMPLES.length >= 5);
  for (const name of LATE_EXAMPLES) {
    assert.ok(existsSync(join(EXAMPLES, `${name}.json`)), `${name}.json: run node scripts/api-examples.ts --late`);
    assert.equal(readExample(`${name}.json`).checkedAt, 'release', `${name}.json is not marked to be checked at release: if the run now meets it in the first ${CAP} s, remove it from LATE_EXAMPLES; else run node scripts/api-examples.ts --late`);
  }
});
