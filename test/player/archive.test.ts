import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveFromBuild, archiveOf, kitOf, loadValuationKnowledge } from '../../src/player/values.ts';
import { PLAN, planWith } from '../../src/player/plan.ts';
import { buildPlanOf } from '../../src/player/kit.ts';

// The item archive and the build plan on an account that is not the unlocked preset (docs/environment.md): only
// items the account can find are archived, never more than its slots, and a target's build reaches the build plan.

const k = loadValuationKnowledge('mx2447m2');
const kit = kitOf(k, 150);
const ALL = new Set(k.items.keys());
/** Every item, least valued first: today's ranking (stack-2 keeps nothing in). */
const RANKED = archiveOf('stack-2', k, kit, ALL.size);

test('archiveOf with no pool, or with every item as the pool, is today\'s archive', () => {
  const today = archiveOf('stack-7', k, kit, 105);
  assert.ok(today.length > 50);
  assert.deepEqual(archiveOf('stack-7', k, kit, 105, ALL), today);
  assert.equal(RANKED.length, ALL.size);
});

test('archiveOf with a pool archives only items of the pool, ranked as today', () => {
  const pool = new Set(RANKED.filter((_, i) => i % 7 === 0));
  const got = archiveOf('stack-7', k, kit, 10, pool);
  assert.ok(got.length > 0 && got.length <= 10);
  assert.ok(got.every((x) => pool.has(x)), 'nothing outside the pool');
  const ranked = RANKED.filter((x) => pool.has(x)).slice(0, 10).filter((x) => got.includes(x));
  assert.deepEqual(got, ranked, 'the least valued of the pool, in today\'s order, less the items the archive keeps');
});

test('archiveFromBuild: every item of the pool the build does not hold, least valued first, cut to the slots', () => {
  const pool = new Set(RANKED.slice(0, 60));
  const keep = [RANKED[0], RANKED[3], RANKED[10], 'not-an-item'];
  const all = archiveFromBuild(k, kit, 1000, pool, keep);
  assert.deepEqual(new Set(all), new Set([...pool].filter((x) => !keep.includes(x))), 'everything else the account can find');
  const seven = archiveFromBuild(k, kit, 7, pool, keep);
  assert.equal(seven.length, 7);
  assert.deepEqual(seven, RANKED.filter((x) => pool.has(x) && !keep.includes(x)).slice(0, 7), 'the seven least valued');
  assert.deepEqual(archiveFromBuild(k, kit, 0, pool, keep), []);
});

test('buildPlanOf: the build plan is made from the builds given, for a Pokémon the plan has no build for', () => {
  assert.equal(PLAN.builds[63], undefined, 'the plan has no build for Abra');
  const abra = { fuse: [], kit: ['barrier', 'yawn', 'twin-beam'], favourites: ['barrier', 'twin-beam'] };
  const plan = buildPlanOf('kit-1', 63, k, { 63: abra });
  assert.deepEqual(plan.favs, abra.favourites.map((m) => k.moves.get(m)!.id));
  assert.deepEqual(plan.moves, abra.kit.map((m) => k.moves.get(m)!.id));
  assert.ok(plan.movesOff.length > 0 && plan.movesOff.every((m) => !abra.kit.includes(m)));
  assert.throws(() => buildPlanOf('kit-1', 63, k), /nothing for species 63/, 'without the builds, as before');
  // Mewtwo with the plan's own builds, and with them given explicitly: the same as today.
  assert.deepEqual(buildPlanOf('kit-1', 150, k, PLAN.builds), buildPlanOf('kit-1', 150, k));
  assert.deepEqual(buildPlanOf('kit-1', 63, k, planWith({ builds: { ...PLAN.builds, 63: abra } }).builds), plan);
});

test('learnableFamily: an evolution line\'s pool, the moves of its evolved forms included; for Mewtwo the same as learnable', () => {
  assert.deepEqual(k.learnableFamily(150), k.learnable(150), 'one form: nothing changes for the plan\'s Pokémon');
  assert.deepEqual(k.learnable(63).line, [], 'Abra\'s own form has no level-up moves in the export');
  assert.ok(['hypnosis', 'calm-mind'].every((m) => k.learnableFamily(63).line.includes(m)), 'Kadabra\'s are its line\'s');
  assert.deepEqual(k.fusions.get('fu-150'), { key: 'fu-150', member: 150, ingredients: ['psystrike', 'psycho-boost'] });
  assert.equal(k.fusions.get('fu-t-psychic')?.ingredients, null, 'a type fusion has no fixed ingredients');
});
