/**
 * Route planner check: the route `GameEnvironment.planRoute` gives against another planner's, on the same live game.
 * Not a baseline; nothing is stored.
 *
 * The player plays a run, planning on the environment. At every route it asks for, and at 4 random goals every 25
 * steps, the route is also asked of the other planner, and the two must be equal (as JSON):
 *   --old=<file>   a snapshot extractor that still plans routes itself (`extractSnapshot.call(run, x, z).nav`), e.g.
 *                  src/observations/extract.ts of a checkout before the planner moved to src/observations/route.ts
 *                  (`git worktree add /tmp/old 1fbd23f`); the check #31 ran (0 differences in 34,924 routes on forest,
 *                  5,482 on the coast);
 *   (no --old)     a fresh read of the route map, nothing kept (`extractRouteGround` + `extractRouteProps`, then
 *                  `routeOn`): checks the environment's map cache on a map, a seed and a game build.
 *
 *   node scripts/probes/route-equivalence.ts [--old=<extract.ts>] [--seed=1] [--to=600] [--map=forest] [--species=150]
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createEnvironment } from '../../src/environment/index.ts';
import { accountOptions } from '../../src/player/plan.ts';
import { playerPolicy } from '../../src/player/policy.ts';
import { extractRouteGround, extractRouteProps } from '../../src/observations/extract.ts';
import { routeMapId, routeOn } from '../../src/observations/route.ts';
import type { Nav } from '../../src/observations/snapshot.ts';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const seed = Number(arg('seed', '1')), to = Number(arg('to', '600')), map = arg('map', 'forest'), species = Number(arg('species', '150')), old = arg('old', '');
const out = (s: string) => process.stderr.write(`${s}\n`);

const env = createEnvironment({ species, map, tier: 2, maxGameTime: to, ...accountOptions(species) });
const run = () => (env as unknown as { run: { player: { pos: { x: number; z: number } } } }).run;
const other: (x: number, z: number) => Nav | null = old
  ? await (async () => { const m = await import(pathToFileURL(resolve(old)).href); return (x: number, z: number) => (m.extractSnapshot.call(run(), x, z) as { nav?: Nav | null } | null)?.nav ?? null; })()
  : (x, z) => {
      const read = extractRouteGround.call(run());
      if (!read) return null;
      const { raw: _, ...ground } = read, props = extractRouteProps.call(run());
      return routeOn({ id: routeMapId(ground, props), ...ground, props }, run().player.pos.x, run().player.pos.z, x, z);
    };

let calls = 0, diffs = 0;
const route = (x: number, z: number) => {
  const a = env.planRoute(x, z), b = other(x, z);
  calls++;
  if (JSON.stringify(a) !== JSON.stringify(b)) { diffs++; if (diffs <= 5) out(`difference at goal (${x.toFixed(1)}, ${z.toFixed(1)}): ${JSON.stringify(a)} against ${JSON.stringify(b)}`); }
  return a;
};
let obs = await env.reset({ seed });
const policy = playerPolicy({ planRoute: route, build: env.getMetadata().game.build });
policy.reset(seed);
let rnd = seed * 9301 + 49297;
const R = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
for (let steps = 0; ; steps++) {
  if (steps % 25 === 0) for (let k = 0; k < 4; k++) route((R() * 2 - 1) * 175, (R() * 2 - 1) * 175);
  const r = await env.step(policy.act(obs));
  obs = r.observation;
  if (r.terminated || r.truncated) break;
}
out(`${map}, seed ${seed}, to ${to} s, against ${old || 'a fresh read'}: ${calls} routes, ${diffs} differences`);
await env.close();
process.exit(diffs ? 1 : 0);
