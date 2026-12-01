import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadValuationKnowledge } from '../../src/player/values.ts';
import { ApiError } from '../../packages/api/src/errors.ts';
import { prepare } from '../../packages/api/src/prepare.ts';
import { createEngine } from '../../packages/api/src/engine.ts';
import { createRunner } from '../../packages/api/src/runner.ts';
import { parseTarget } from '../../packages/api/src/target.ts';
import { exampleFiles, noApi, plain, readExample, replayInChild, stepExamples } from './replay-examples.ts';

// SLOW GROUP (one game at a time): docs/api/examples/ are replayed and every response must be what the package gives
// now, field for field, except meta.api (the package version, which every release changes). After a change to play or
// to a response's shape: node scripts/api-examples.ts, then review the diff of docs/api/.

if (!existsSync(join(resolve('mirror'), 'index.html'))) throw new Error('no local game copy at mirror/: the owner makes it with "npm run mirror".');
const read = readExample;
const files = exampleFiles();
const game = await prepare({ gameDir: 'mirror', cacheDir: 'data/game-knowledge' });

test('the step examples: replaying their run, each observation and the engine\'s response are as recorded', async () => {
  assert.ok(stepExamples(false).length >= 5, 'a play tick and dialogs');
  assert.equal(await replayInChild(false), stepExamples(false).length);
});

test('the run result example: the same run gives the same result', async () => {
  const ex = read('run-result.json');
  const runner = createRunner({ game, ...ex.setup });
  after(() => runner.close());
  const got = await runner.play({ seed: ex.seed, maxGameTime: ex.maxGameTime });
  assert.deepEqual(noApi(plain(got)), noApi(ex.result));
});

test('the input examples: the run record gives the target build shown', () => {
  assert.deepEqual(plain(parseTarget(read('run-record.json'), 150, loadValuationKnowledge(game.build, game.knowledgeDir))), read('target-build.json'));
  assert.ok(Array.isArray(read('profile.json').profile.league));
});

test('the error examples: each request raises its code', async () => {
  const profile = read('profile.json').profile;
  const fill = (v: unknown): any => (v === '<game>' ? game : v === '<examples/profile.json: profile>' ? profile : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v);
  const errors = files.filter((f) => f.startsWith('error-')).map(read);
  assert.ok(errors.length >= 7);
  for (const ex of errors) {
    const args = fill(ex.request.args);
    const run = async () => {
      if (ex.request.call === 'prepare') return prepare(args);
      if (ex.request.call === 'createEngine') return createEngine(args);
      if (ex.request.call === 'engine.decide') return createEngine({ game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' }).decide(args.observation);
      throw new Error(`unknown call ${ex.request.call}`);
    };
    await assert.rejects(run(), (e: unknown) => e instanceof ApiError && e.code === ex.code, ex.code);
  }
});
