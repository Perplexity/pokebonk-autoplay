import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replayInChild, stepExamples } from './replay-examples.ts';

// RUN AT RELEASE (scripts/api-release.ts), not by npm test: the dialogs of docs/api/examples/ met late in the run
// (`checkedAt: "release"`: the sanctuary, Overtime) are replayed. Replaying to them takes about half an hour of one
// game process. Re-record them with `node scripts/api-examples.ts --late` after a change to play.

test('the late step examples: replaying their run, each observation and the engine\'s response are as recorded', async () => {
  assert.ok(stepExamples(true).length >= 4, 'the sanctuary\'s and Overtime\'s dialogs');
  assert.equal(await replayInChild(true), stepExamples(true).length);
});
