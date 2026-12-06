/**
 * Helper of test/env/game-dir.test.ts (not a test file itself): plays one episode in this process and prints a
 * digest over every environment step, the action played included, so two configurations can be compared decision
 * for decision. One game per process (the browser shims are global), hence a child process per configuration.
 *
 *   node test/env/play-digest.ts '{"seed":1,"maxTime":300,"env":{…GameEnvironmentOptions},"player":{"knowledgeDir":"…"}}'
 *
 * Prints `@@RESULT@@{"digest","steps","time","kills","preset","summary","itemsOff","boosts","favs","movesOff","family"}` or
 * `@@ERROR@@{"stage","message"}`. With `"dumpProfile": true` it prints `@@RESULT@@{"profile"}` after the reset instead:
 * the account the game holds (without its per-episode hunt counters). With `"dumpFindable": true` it prints
 * `@@RESULT@@{"findable","family"}` after the reset: the game's own `meta.family` of the species, and the item keys of the build's tables the game counts in the account's pool
 * (`meta.itemInPool`).
 */
import { createHash } from 'node:crypto';
import { createEnvironment } from '../../src/environment/index.ts';
import type { GameEnvironmentOptions, StepResult } from '../../src/environment/index.ts';
import { playerPolicy } from '../../src/player/policy.ts';
import { loadValuationKnowledge } from '../../src/player/values.ts';

const cfg = JSON.parse(process.argv[2]) as { seed: number; maxTime: number; env: GameEnvironmentOptions; player: { knowledgeDir?: string; plan?: Record<string, unknown> }; dumpProfile?: boolean; dumpFindable?: boolean };
const write = (s: string) => new Promise<void>((done) => { process.stdout.write(s + '\n', () => done()); });
let stage = 'create';
try {
  const env = createEnvironment({ ...cfg.env, maxGameTime: cfg.maxTime });
  const policy = playerPolicy({ planRoute: (x, z) => env.planRoute(x, z), build: () => env.getMetadata().game.build, ...cfg.player });
  stage = 'reset';
  let obs = await env.reset({ seed: cfg.seed });
  policy.reset(cfg.seed);
  const app: any = env.debug.sim!.app;
  if (cfg.dumpProfile) {
    const { hunt: _hunt, ...profile } = structuredClone(app.meta.profile);
    await write('@@RESULT@@' + JSON.stringify({ profile }));
    process.exit(0);
  }
  if (cfg.dumpFindable) {
    const k = loadValuationKnowledge(env.getMetadata().game.build, cfg.env.knowledgeDir);
    await write('@@RESULT@@' + JSON.stringify({ family: Number(app.meta.family(cfg.env.species)), findable: [...k.items.keys()].filter((key) => app.meta.itemInPool(key) === true) }));
    process.exit(0);
  }
  const run0: any = env.debug.sim!.run;
  const boosts = [...run0.boosts].sort();
  // The favourites and the moves off the game itself reports for the first run.
  const favs = (run0.favs ?? []).map((f: any) => Number(f.id)), movesOff = [...(run0.movesOff ?? [])];
  stage = 'play';
  const hash = createHash('sha256');
  let res: StepResult | null = null;
  for (;;) {
    const s = obs.snapshot, p = s.player;
    if (res?.terminated || res?.truncated) break;
    const action = policy.act(obs);
    hash.update(JSON.stringify([obs.step, obs.simStep, s.t, p.x, p.y, p.z, p.hp, p.level, s.kills, s.enemies.count, obs.phase, obs.decision ? [obs.decision.kind, obs.decision.options.map((o) => o.id)] : null, action]));
    res = await env.step(action);
    obs = res.observation;
  }
  await write('@@RESULT@@' + JSON.stringify({ digest: hash.digest('hex'), steps: obs.step, time: obs.snapshot.t, kills: obs.snapshot.kills, preset: env.getMetadata().profile.preset, summary: env.getMetadata().profile.summary, itemsOff: [...app.meta.profile.itemsOff], boosts, favs, movesOff, family: Number(app.meta.family(cfg.env.species)) }));
  await env.close();
} catch (e) {
  await write('@@ERROR@@' + JSON.stringify({ stage, message: (e as Error)?.message ?? String(e) }));
}
process.exit(0);
