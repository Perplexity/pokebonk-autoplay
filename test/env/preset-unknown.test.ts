import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEnvironment } from '../../src/environment/index.ts';

test('preset unlocked-v4: an unknown archive name is refused before anything is loaded', () => {
  assert.throws(() => createEnvironment({ species: 150, archive: 'everything' }), /unknown archive "everything": use one of stack-2/);
});

test('preset unlocked-v5: an unknown build plan, or one for the starter account, is refused before anything is loaded', () => {
  assert.throws(() => createEnvironment({ species: 150, buildPlan: 'kit-0' }), /unknown build plan "kit-0": use one of kit-1/);
  assert.throws(() => createEnvironment({ species: 150, buildPlan: 'kit-1', profile: 'starter' }), /a build plan needs the unlocked profile/);
});

test('preset unlocked-v6: run boosts for the starter account are refused before anything is loaded; an unknown boost, by name, when the game\'s list is read', async () => {
  assert.throws(() => createEnvironment({ species: 150, boosts: ['lucky-egg'], profile: 'starter' }), /run boosts need the unlocked profile/);
  // The list of boosts is the game's own, so the name is checked once the game is loaded.
  const env = createEnvironment({ species: 150, map: 'forest', tier: 2, boosts: ['lucky-egg', 'lucky-leg'], maxGameTime: 5 });
  try { await assert.rejects(env.reset({ seed: 1 }), /unknown run boost "lucky-leg": the game has .*lucky-egg/); } finally { await env.close(); }
});
