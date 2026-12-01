import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEnvironment } from '../../src/environment/index.ts';
import { runEpisode } from '../../src/runner/episode.ts';
import { accountOptions } from '../../src/player/plan.ts';
import { playerPolicy } from '../../src/player/policy.ts';
import { ApiError } from '../../packages/api/src/errors.ts';
import { prepare } from '../../packages/api/src/prepare.ts';
import { createRunner } from '../../packages/api/src/runner.ts';
import type { DecisionEvent, StepEvent } from '../../packages/api/src/runner.ts';

// SLOW GROUP: the runner plays in child processes; the batch runner's own episode loop plays the same seed here.

const game = await prepare({ gameDir: 'mirror', cacheDir: 'data/game-knowledge' });
const owner = JSON.parse(readFileSync(new URL('../fixtures/api/profile-owner.json', import.meta.url), 'utf8')).profile;
const MEWTWO = { game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' as const };
const ABRA = { game, pokemon: 63, map: 'forest', tier: 2, account: owner };
const abraRecord = { species: 63, build: { vits: [{ k: 'calcium', lv: 10 }], items: { 'choice-specs': 5, 'wise-glasses': 1 }, moves: [
  { k: 'fu-t-psychic', p: ['confusion', 'psychic'], lv: 5 }, { k: 'fu-63', p: ['psybeam', 'future-sight'], lv: 5 }, { k: 'hypnosis', lv: 8 }, { k: 'calm-mind', lv: 8 },
] } };

test('the runner plays a run as the batch runner does: the same ranked KOs, level and dialogs on seed 1 to 300 s', async () => {
  const env = createEnvironment({ species: 150, map: 'forest', tier: 2, maxGameTime: 300, ...accountOptions(150) });
  let want;
  try { want = await runEpisode(env, playerPolicy({ planRoute: (x, z) => env.planRoute(x, z), build: game.build }), { seed: 1 }); } finally { await env.close(); }
  const runner = createRunner(MEWTWO);
  after(() => runner.close());
  const steps: StepEvent[] = [], decisions: DecisionEvent[] = [];
  runner.on('step', (s) => steps.push(s)).on('decision', (d) => decisions.push(d));
  const got = await runner.play({ seed: 1, maxGameTime: 300 });
  assert.equal(got.kos, want.kills);
  assert.equal(got.rankedKos, want.kills + (want.overtime.cashed ? want.overtime.bonus : 0));
  assert.equal(got.level, want.level);
  assert.equal(got.gameTime, want.gameTime);
  assert.equal(got.endCause, want.endCause);
  assert.equal(decisions.length, want.decisions.length, 'one decision event per dialog');
  assert.deepEqual(decisions.map((d) => d.kind), want.decisions.map((d) => d.kind));
  assert.equal(steps.length, want.steps, 'one step event per decision of the player');
  assert.ok(decisions.every((d) => typeof d.reason === 'string' && d.options.every((o) => typeof o.id === 'string')));
  assert.deepEqual(got.meta.measured, { pokemon: true, map: true, tier: true, gameBuild: true, account: true, target: true, route: true }, 'the measured setup');
});

test('the owner\'s account: Abra plays, untested; with a target for Abra, the target\'s build plan reaches the game', async () => {
  const plain = createRunner(ABRA), aimed = createRunner({ ...ABRA, target: abraRecord });
  after(() => { plain.close(); aimed.close(); });
  const [a, b] = await Promise.all([plain.play({ seed: 1, maxGameTime: 20 }), aimed.play({ seed: 1, maxGameTime: 20 })]);
  assert.equal(a.meta.measured.pokemon, false);
  assert.equal(a.meta.measured.account, false);
  assert.ok(a.gameTime >= 19);
  // The environment checks at every run start that the game holds the build plan's favourites and moves off.
  assert.equal(b.meta.measured.target, false);
  assert.ok(b.gameTime >= 19);
  assert.deepEqual(aimed.target?.kit, ['hypnosis', 'calm-mind']);
});

test('the runner stepped one decision at a time, and after the end', async () => {
  const runner = createRunner(MEWTWO);
  after(() => runner.close());
  await assert.rejects(runner.step(), (e: unknown) => e instanceof ApiError && e.code === 'OPTION_INVALID', 'step() before start()');
  await runner.start({ seed: 3, maxGameTime: 5 });
  let n = 0, s: StepEvent | null;
  while ((s = await runner.step())) { n++; assert.equal(s.observation.step, n - 1); }
  assert.ok(n > 50);
  assert.equal(await runner.step(), null, 'after the end');
  assert.ok(runner.result && runner.result.gameTime >= 5);
});

test('a game process that dies is RUN_CRASHED, naming how it ended', async () => {
  const runner = createRunner(MEWTWO);
  after(() => runner.close());
  let killed = false;
  runner.on('step', () => { if (!killed && runner.pid) { killed = true; process.kill(runner.pid, 'SIGKILL'); } });
  await assert.rejects(runner.play({ seed: 1, maxGameTime: 300 }), (e: unknown) => e instanceof ApiError && e.code === 'RUN_CRASHED' && /SIGKILL/.test(e.message));
});

test('the runner\'s options are checked before any game starts', () => {
  assert.throws(() => createRunner({ ...MEWTWO, account: owner }), (e: unknown) => e instanceof ApiError && e.code === 'PROFILE_INVALID');
  assert.throws(() => createRunner({ ...MEWTWO, mode: 'speedrun' as never }), (e: unknown) => e instanceof ApiError && e.code === 'OPTION_INVALID');
});

test('close() during a run ends it: play rejects RUN_CRASHED saying the run was closed, not that the game died', async () => {
  // Closed at the run's first step (not after a timer: the first test of this file plays a game in this process, and
  // the game's browser stand-in replaces the global timers with its virtual clock).
  const runner = createRunner(MEWTWO);
  const first = new Promise<void>((r) => { runner.on('step', () => r()); });
  const playing = runner.play({ seed: 1, maxGameTime: 300 });
  await first;
  await runner.close();
  await assert.rejects(playing, (e: unknown) => e instanceof ApiError && e.code === 'RUN_CRASHED' && /closed by close\(\)/.test(e.message));
  assert.equal(runner.pid, null);
});

test('after close() during a run, the next run on the same runner is its own: its process, its steps, its end', async () => {
  // The closed run's process ends after close() is called; its end must not reach the run started next.
  const runner = createRunner(MEWTWO);
  after(() => runner.close());
  await runner.start({ seed: 3, maxGameTime: 5 });
  assert.ok(await runner.step(), 'the first run steps');
  const firstPid = runner.pid;
  await runner.close();
  await runner.start({ seed: 3, maxGameTime: 5 });
  const pid = runner.pid;
  assert.ok(pid !== null && pid !== firstPid, 'the second run has a process of its own');
  let n = 0;
  while (await runner.step()) n++;
  assert.ok(n > 50, `the second run plays to its end (${n} steps)`);
  assert.ok(runner.result && runner.result.gameTime >= 5);
});

test('a second run on a runner with one open is refused the same way by play() and start(): a rejected promise, OPTION_INVALID', async () => {
  const runner = createRunner(MEWTWO);
  after(() => runner.close());
  await runner.start({ seed: 3, maxGameTime: 5 });
  const refused = (e: unknown) => e instanceof ApiError && e.code === 'OPTION_INVALID' && /already open/.test(e.message);
  let played: unknown;
  assert.doesNotThrow(() => { played = runner.play({ seed: 1, maxGameTime: 5 }); }, 'play() does not throw');
  await assert.rejects(played as Promise<unknown>, refused);
  await assert.rejects(runner.start({ seed: 1, maxGameTime: 5 }), refused);
  await runner.close();
});
