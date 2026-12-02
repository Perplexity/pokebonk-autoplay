import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createEnvironment } from '../../src/environment/index.ts';
import { accountOptions } from '../../src/player/plan.ts';
import { playerPolicy } from '../../src/player/policy.ts';
import { freshRouteMap } from './fresh-route-map.ts';

// SLOW GROUP: one game on the coast, a map with water (a sea at about −0.45 m), played 240 s by the player.

const env = createEnvironment({ species: 150, map: 'coast', tier: 2, maxGameTime: 240, ...accountOptions(150) });
after(async () => { await env.close(); });

test('the route map routeMap() keeps is the one a fresh read of the game gives, on a map with water, all through 240 s of play', async () => {
  const policy = playerPolicy({ planRoute: (x, z) => env.planRoute(x, z), build: 'mx2447m2' });
  let obs = await env.reset({ seed: 1 });
  policy.reset(1);
  let checked = 0, wet = 0, steps = 0;
  for (;;) {
    if (steps % 40 === 0) {
      const kept = env.routeMap(), fresh = freshRouteMap(env);
      assert.deepEqual(kept, fresh, `step ${obs.step} (${obs.snapshot.t} s)`);
      checked++;
      if (kept && kept.blocked.some((b, i) => b === 1 && Math.abs(i % kept.size * kept.cell - kept.half) < kept.limit && Math.abs(Math.floor(i / kept.size) * kept.cell - kept.half) < kept.limit)) wet++;
    }
    const r = await env.step(policy.act(obs));
    obs = r.observation; steps++;
    if (r.terminated || r.truncated) break;
  }
  assert.ok(checked > 100, `${checked} checks`);
  // The coast's own map has water inside the square; a rift's map (it has its own terrain) has none.
  assert.ok(wet > checked / 2, `water inside the square at ${wet} of ${checked} checks: the test is about water`);
});
