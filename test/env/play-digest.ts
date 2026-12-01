/**
 * Helper of test/env/game-dir.test.ts (not a test file itself): plays one episode in this process and prints a
 * digest over every environment step, the action played included, so two configurations can be compared decision
 * for decision. One game per process (the browser shims are global), hence a child process per configuration.
 *
 *   node test/env/play-digest.ts '{"seed":1,"maxTime":300,"env":{…GameEnvironmentOptions},"player":{"knowledgeDir":"…"}}'
 *
 * Prints `@@RESULT@@{"digest","steps","time","kills"}` or `@@ERROR@@{"stage","message"}`.
 */
import { createHash } from 'node:crypto';
import { createEnvironment } from '../../src/environment/index.ts';
import type { GameEnvironmentOptions, StepResult } from '../../src/environment/index.ts';
import { playerPolicy } from '../../src/player/policy.ts';

const cfg = JSON.parse(process.argv[2]) as { seed: number; maxTime: number; env: GameEnvironmentOptions; player: { knowledgeDir?: string } };
const write = (s: string) => new Promise<void>((done) => { process.stdout.write(s + '\n', () => done()); });
let stage = 'create';
try {
  const env = createEnvironment({ ...cfg.env, maxGameTime: cfg.maxTime });
  const policy = playerPolicy({ planRoute: (x, z) => env.planRoute(x, z), build: () => env.getMetadata().game.build, ...cfg.player });
  stage = 'reset';
  let obs = await env.reset({ seed: cfg.seed });
  policy.reset(cfg.seed);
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
  await write('@@RESULT@@' + JSON.stringify({ digest: hash.digest('hex'), steps: obs.step, time: obs.snapshot.t, kills: obs.snapshot.kills }));
  await env.close();
} catch (e) {
  await write('@@ERROR@@' + JSON.stringify({ stage, message: (e as Error)?.message ?? String(e) }));
}
process.exit(0);
