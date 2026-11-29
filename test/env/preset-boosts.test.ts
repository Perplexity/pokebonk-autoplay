import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEnvironment } from '../../src/environment/index.ts';

const BOOSTS = ['lucky-egg', 'amulet-coin', 'clover-sweet'];
/** The run's own bonuses that a boost puts in (`run.tempMods`), as `stat:mul` or `stat:+add`. */
const fromBoosts = (run: any): string[] => (run.tempMods as { stat: string; mul?: number; add?: number }[]).map((m) => (m.mul !== undefined ? `${m.stat}:${m.mul}` : `${m.stat}:+${m.add}`)).sort();

test('preset unlocked-v6: a run starts with the run boosts given, the game applies them, and the next run has them again', async () => {
  const env = createEnvironment({ species: 150, map: 'forest', tier: 2, archive: 'stack-2', buildPlan: 'kit-1', boosts: BOOSTS, maxGameTime: 5 });
  try {
    const check = () => {
      const run: any = env.debug.sim!.run;
      assert.deepEqual([...run.boosts].sort(), [...BOOSTS].sort(), 'the game started the run with the three boosts');
      // What the game itself does with each: experience ×1.25, Pokédollars ×1.5 and +20 luck for the whole run.
      assert.deepEqual(fromBoosts(run), ['gold:1.5', 'luck:+20', 'xpGain:1.25']);
      // The game took one of each out of the bag when the run began.
      assert.deepEqual(run.meta.profile.bag, {});
    };
    await env.reset({ seed: 1 });
    check();
    assert.equal(env.getMetadata().profile.preset, 'unlocked-v6:stack-2:kit-1:amulet-coin+clover-sweet+lucky-egg');
    assert.ok(env.getMetadata().instrumentation.some((line) => line.startsWith('run boosts amulet-coin, clover-sweet, lucky-egg')));
    // The bag is part of the preset, not of an episode: a second run in the same process finds it full again.
    await env.reset({ seed: 2 });
    check();
  } finally { await env.close(); }
});
