import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEnvironment } from '../../src/environment/index.ts';
import type { Observation } from '../../src/environment/index.ts';
import { PLAN, accountOptions, planWith } from '../../src/player/plan.ts';
import { playerPolicy } from '../../src/player/policy.ts';
import { ApiError } from '../../packages/api/src/errors.ts';
import { API_VERSION } from '../../packages/api/src/version.ts';
import { prepare } from '../../packages/api/src/prepare.ts';
import { createEngine, measuredFor } from '../../packages/api/src/engine.ts';

// SLOW GROUP: one game, played 300 s by the player while the engine is asked the same question at every step.

const game = await prepare({ gameDir: 'mirror', cacheDir: 'data/game-knowledge' });
const owner = JSON.parse(readFileSync(new URL('../fixtures/api/profile-owner.json', import.meta.url), 'utf8')).profile;
const env = createEnvironment({ species: 150, map: 'forest', tier: 2, maxGameTime: 300, ...accountOptions(150) });
after(async () => { await env.close(); });
const code = (c: string) => (e: unknown) => e instanceof ApiError && e.code === c;
const MEWTWO = { game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' as const };

test('the engine plays as the player does: at every step of 300 s of seed 1, the same action', async () => {
  const route = (x: number, z: number) => env.planRoute(x, z);
  const policy = playerPolicy({ planRoute: route, build: game.build });
  const engine = createEngine({ ...MEWTWO, route });
  let obs = await env.reset({ seed: 1 });
  policy.reset(1); engine.reset(1);
  let steps = 0, choices = 0;
  for (;;) {
    const want = policy.act(obs);
    const got = engine.decide(obs);
    assert.deepEqual(got.action, want, `step ${obs.step} (${obs.phase})`);
    assert.equal(typeof got.reason, 'string');
    if (obs.phase === 'choice') { choices++; assert.ok(got.reason.length > 0, 'a dialog\'s answer has its reason'); }
    // Asked again with the same observation (an app retrying): the same answer, and the player's memory not moved.
    if (steps % 97 === 0) assert.deepEqual(engine.decide(obs), got);
    steps++;
    const r = await env.step(want);
    obs = r.observation;
    if (r.terminated || r.truncated) break;
  }
  assert.ok(steps > 1000 && choices > 10, `${steps} steps, ${choices} dialogs`);
  // After the end: an observation of a finished run is RUN_OVER, not a crash from inside the player.
  assert.throws(() => engine.decide({ ...obs, phase: 'over' } as Observation), code('RUN_OVER'));
});

test('the engine refuses an observation out of the game\'s order, and a different one at the same step', async () => {
  const engine = createEngine(MEWTWO);
  let obs = await env.reset({ seed: 2 });
  engine.reset(2);
  const first = obs;
  engine.decide(first);
  const policy = playerPolicy({ build: game.build });
  policy.reset(2);
  const r = await env.step(policy.act(first));
  obs = r.observation;
  engine.decide(obs);
  assert.throws(() => engine.decide(first), code('OBSERVATION_OUT_OF_ORDER'), 'an older step');
  const changed = structuredClone(obs) as Observation;
  (changed.snapshot as { t: number }).t += 1;
  assert.throws(() => engine.decide(changed), code('OBSERVATION_OUT_OF_ORDER'), 'the same step, another observation');
  engine.reset(3);
  assert.doesNotThrow(() => engine.decide(first), 'reset starts a new run');
});

test('the engine\'s options: an unknown mode, an account without the Pokémon, a target for another one', () => {
  assert.throws(() => createEngine({ ...MEWTWO, mode: 'speedrun' as never }), (e: unknown) => code('OPTION_INVALID')(e) && (e as ApiError).field === 'mode');
  assert.throws(() => createEngine({ ...MEWTWO, account: owner }), (e: unknown) => code('PROFILE_INVALID')(e) && (e as ApiError).field === 'league');
  assert.doesNotThrow(() => createEngine({ ...MEWTWO, pokemon: 63, account: owner }));
  const nidoking = JSON.parse(readFileSync(new URL('../fixtures/leaderboard/nidoking-coast-30m.json', import.meta.url), 'utf8'));
  assert.throws(() => createEngine({ ...MEWTWO, target: nidoking }), code('TARGET_INVALID'));
});

test('meta: the package, the plan, the game build, the mode, and what of the setup was measured', () => {
  const e = createEngine(MEWTWO);
  assert.deepEqual({ ...e.meta, measured: undefined }, { api: API_VERSION, plan: PLAN.version, gameBuild: 'mx2447m2', mode: 'ranked-kos', measured: undefined });
  assert.equal(e.meta.measured.route, false, 'an engine plays with the app\'s route or none, not the game\'s');
  assert.equal(createEngine({ ...MEWTWO, route: () => null }).meta.measured.route, false);
  const setup = { archive: PLAN.account.archive, buildPlan: PLAN.account.buildPlan, boosts: [...PLAN.account.boosts] };
  const measured = { pokemon: 150, map: 'forest', tier: 2, gameBuild: 'mx2447m2', account: 'preset' as const, setup, target: false, route: 'game' as const };
  assert.deepEqual(measuredFor(measured), { pokemon: true, map: true, tier: true, gameBuild: true, account: true, target: true, route: true });
  assert.equal(measuredFor({ ...measured, pokemon: 34 }).pokemon, false);
  assert.equal(measuredFor({ ...measured, route: 'app' }).route, false);
  assert.equal(measuredFor({ ...measured, route: 'none' }).route, false);
  assert.equal(measuredFor({ ...measured, account: 'given' }).account, false, 'a player\'s own account');
  assert.equal(measuredFor({ ...measured, setup: { ...setup, boosts: ['amulet-coin'] } }).account, false, 'the preset with fewer boosts');
  assert.equal(measuredFor({ ...measured, gameBuild: 'mwsewi0r' }).gameBuild, false, 'plan-12 has no figures on the build before');
  assert.equal(measuredFor({ ...measured, target: true }).target, false);
  // The rule reads the plan's data: a plan measured on another map says so itself.
  assert.equal(measuredFor(measured, planWith({ measured: { ...PLAN.measured, maps: ['coast'] } })).map, false);
});
