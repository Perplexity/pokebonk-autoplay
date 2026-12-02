/**
 * Record docs/api/examples/ from real play (spec §5). One process, one game:
 *
 *   node scripts/api-examples.ts          the examples npm test replays (the first 1800 s of the run), a run result, inputs, errors
 *   node scripts/api-examples.ts --late   the dialogs met later in the same run (to 4300 s: the sanctuary, Overtime), checked at
 *                                         release by test/api/examples-late.release.ts (replaying them takes about half an hour)
 *
 * - Step examples (`<name>.json`): the engine plays seed 1 with the plan's measured setup, asked at every step as an
 *   app would ask it; the first play tick after step 100 and the first dialog of each kind met before the cap are kept
 *   as { name, seed, step, setup, request: the observation, response: the engine's Decision }.
 * - `run-result.json`: a runner run (seed 1, 120 s) and its RunResult.
 * - `run-record.json`, `target-build.json`: the Mewtwo leaderboard record and the TargetBuild it gives.
 * - `profile.json`: the owner's account (test/fixtures/api/profile-owner.json).
 * - `error-<code>.json`: a request that raises each error the package can be asked into without a broken game copy.
 *
 * test/api/examples.test.ts replays all of them. Re-record after any change to play or to a response's shape.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEnvironment } from '../src/environment/index.ts';
import type { Observation } from '../src/environment/index.ts';
import { accountOptions } from '../src/player/plan.ts';
import { loadValuationKnowledge } from '../src/player/values.ts';
import { prepare } from '../packages/api/src/prepare.ts';
import { createEngine } from '../packages/api/src/engine.ts';
import { routeMapFeed } from '../packages/api/src/route-map.ts';
import { createRunner } from '../packages/api/src/runner.ts';
import { parseTarget } from '../packages/api/src/target.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(REPO, 'docs/api/examples');
/** Seconds of the run's clock the step examples are looked for in: past the sanctuary and into Overtime. */
export const CAP = 1800;
/** The late examples: the same run, to here. */
export const CAP_LATE = 4300;
export const SEED = 1;
/** The dialogs first met after `CAP` on seed 1: recorded by `--late`, checked at release. */
export const LATE_EXAMPLES = ['trade', 'sanctuaryPath', 'leaveSanctuary', 'overtimeStart', 'overtimeOffer'];
/** Whether a pass re-records an example file: the early pass its own files, the late pass (`--late`) the ones checked at release. */
export const replacedBy = (late: boolean, example: Record<string, unknown>): boolean => (example.checkedAt === 'release') === late;
export const SETUP = { pokemon: 150, map: 'forest', tier: 2, account: 'preset' as const };

/** The Mewtwo leaderboard record with the moves its own source note names (the fixture as given has no build.moves). */
export function mewtwoRecord(): Record<string, any> {
  const r = JSON.parse(readFileSync(join(REPO, 'test/fixtures/leaderboard/mewtwo-coast-29m.json'), 'utf8'));
  r.build.moves = [
    { k: 'trick-room', lv: 10 }, { k: 'future-sight', lv: 10 }, { k: 'fu-150', p: ['psycho-boost', 'psystrike'], lv: 6 },
    { k: 'perish-song', lv: 10 }, { k: 'mist', lv: 10 }, { k: 'encore', lv: 10 },
  ];
  return r;
}

const write = (name: string, v: unknown) => writeFileSync(join(OUT, `${name}.json`), JSON.stringify(v, null, 1) + '\n');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const game = await prepare({ gameDir: join(REPO, 'mirror'), cacheDir: join(REPO, 'data/game-knowledge') });
  const late = process.argv.includes('--late');
  mkdirSync(OUT, { recursive: true });
  // Each pass replaces only its own files: the early pass keeps the late examples, the late pass the early ones.
  for (const f of readdirSync(OUT)) if (f.endsWith('.json') && replacedBy(late, JSON.parse(readFileSync(join(OUT, f), 'utf8')))) rmSync(join(OUT, f));
  const early = new Set(readdirSync(OUT).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

  // ---- step examples: the engine on a live game, as an app runs it ----
  const env = createEnvironment({ gameDir: game.dir, knowledgeDir: game.knowledgeDir, species: SETUP.pokemon, map: SETUP.map, tier: SETUP.tier, maxGameTime: late ? CAP_LATE : CAP, ...accountOptions(SETUP.pokemon) });
  // The route maps go into the observations as an app sends them (docs/api/observation.md#the-route-map).
  const engine = createEngine({ game, ...SETUP }), feed = routeMapFeed(() => env.routeMap());
  let obs: Observation = feed(await env.reset({ seed: SEED }));
  engine.reset(SEED);
  const kept = new Set<string>();
  for (;;) {
    const d = engine.decide(obs);
    const name = obs.phase === 'choice' ? obs.decision!.kind : obs.step >= 100 ? 'play-tick' : null;
    if (name && !kept.has(name) && !(late && early.has(name))) {
      kept.add(name);
      write(name, { name, seed: SEED, step: obs.step, ...(late ? { checkedAt: 'release' } : {}), setup: { ...SETUP, route: 'the package\'s planner, on the route maps in the observations', env: accountOptions(SETUP.pokemon) }, request: obs, response: d });
      process.stdout.write(`  ${name} at step ${obs.step} (${obs.snapshot.t.toFixed(0)} s)\n`);
    }
    const r = await env.step(d.action);
    obs = feed(r.observation);
    if (r.terminated || r.truncated) break;
  }
  await env.close();
  if (late) {
    const missing = LATE_EXAMPLES.filter((name) => !kept.has(name));
    if (missing.length) { process.stderr.write(`no example of ${missing.join(', ')} by ${CAP_LATE} s: the run no longer meets them; update LATE_EXAMPLES and the pages that link them\n`); process.exit(1); }
    process.stdout.write(`recorded ${kept.size} late examples (${[...kept].join(', ')}) in ${OUT}\n`); process.exit(0);
  }

  // ---- a runner run ----
  const runner = createRunner({ game, ...SETUP });
  write('run-result', { seed: SEED, maxGameTime: 120, setup: SETUP, result: await runner.play({ seed: SEED, maxGameTime: 120 }) });

  // ---- inputs ----
  const record = mewtwoRecord();
  write('run-record', record);
  write('target-build', parseTarget(record, 150, loadValuationKnowledge(game.build, game.knowledgeDir)));
  write('profile', JSON.parse(readFileSync(join(REPO, 'test/fixtures/api/profile-owner.json'), 'utf8')));

  // ---- errors: `game` stands for prepare({ gameDir }) of the local copy ----
  const owner = '<examples/profile.json: profile>';
  const errors: Record<string, unknown> = {
    GAME_NOT_FOUND: { call: 'prepare', args: { gameDir: '/no/game/here' } },
    PROFILE_INVALID: { call: 'createEngine', args: { game: '<game>', pokemon: 150, map: 'forest', tier: 2, account: owner } },
    TARGET_INVALID: { call: 'createEngine', args: { game: '<game>', pokemon: 150, map: 'forest', tier: 2, account: 'preset', target: { species: 32, build: { moves: [{ k: 'poison-jab', lv: 10 }] } } } },
    TARGET_MOVE_NOT_IN_KIT: { call: 'createEngine', args: { game: '<game>', pokemon: 150, map: 'forest', tier: 2, account: 'preset', target: { species: 150, build: { moves: [{ k: 'sandsear-storm', lv: 10 }] } } } },
    BUILD_CODE_INVALID: { call: 'createEngine', args: { game: '<game>', pokemon: 150, map: 'forest', tier: 2, account: 'preset', target: { buildCode: 'PBB1.not-a-build' } } },
    OPTION_INVALID: { call: 'createEngine', args: { game: '<game>', pokemon: 150, map: 'forest', tier: 2, account: 'preset', mode: 'speedrun' } },
    RUN_OVER: { call: 'engine.decide', args: { observation: { phase: 'over', step: 0 } } },
    MAP_INVALID: { call: 'engine.decide', args: { observation: { phase: 'play', step: 0, map: { id: '321-not-sent' } } } },
  };
  for (const [code, request] of Object.entries(errors)) write(`error-${code}`, { code, request });
  process.stdout.write(`recorded ${kept.size} step examples (${[...kept].join(', ')}), a run result, inputs and ${Object.keys(errors).length} errors in ${OUT}\n`);
  process.exit(0);
}
