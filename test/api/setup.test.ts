import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../packages/api/src/errors.ts';
import { prepare } from '../../packages/api/src/prepare.ts';
import { createEngine } from '../../packages/api/src/engine.ts';
import { PLAN, accountOptions, planWith } from '../../src/player/plan.ts';
import { planOverrides } from '../../packages/api/src/target.ts';
import { archiveOf, kitOf, loadValuationKnowledge } from '../../src/player/values.ts';

// SLOW GROUP (the last four tests): child processes boot the real game. `engine.setupFor` gives an app the account's settings
// before a run (docs/api/inputs.md#the-setup-before-a-run): the same item archive, build plan and run boosts the runner
// gives the game. The owner's account (test/fixtures/api/profile-owner.json) has 7 archive slots, one Amulet Coin in
// its bag and Abra (63) in its League, not Mewtwo.

const game = await prepare({ gameDir: 'mirror', cacheDir: 'data/game-knowledge' });
const k = loadValuationKnowledge(game.build, game.knowledgeDir);
const owner = JSON.parse(readFileSync(new URL('../fixtures/api/profile-owner.json', import.meta.url), 'utf8')).profile;
const code = (c: string) => (e: unknown) => e instanceof ApiError && e.code === c;
const ABRA = { game, pokemon: 63, map: 'forest', tier: 2, account: owner };
// A target for Abra: moves of its line, and five items the account can find that the plan's archive would take first.
const KEEP = archiveOf('stack-2', k, kitOf(k, 63), k.items.size).filter((key) => !k.items.get(key)!.shop).slice(0, 5);
const TARGET = { species: 63, build: { moves: [{ k: 'barrier', lv: 5 }, { k: 'twin-beam', lv: 3 }], items: Object.fromEntries(KEEP.map((key) => [key, 1])) } };
// Every item but the Stardust-shop ones the account has not bought: a stand-in for the game's pool in the fast tests.
const FINDABLE = [...k.items.keys()].filter((key) => !k.items.get(key)!.shop || owner.itemsOwned.includes(key));

test('without a target: the plan\'s archive within the account\'s slots, of items it can find, and only the boosts its bag holds', () => {
  const s = createEngine(ABRA).setupFor({ findable: FINDABLE });
  const slots = 5 * owner.lab.archive + owner.itemsOwned.length;
  assert.equal(slots, 7);
  assert.deepEqual(s.itemsOff, archiveOf(PLAN.account.archive, k, kitOf(k, 63), slots, new Set(FINDABLE)));
  assert.ok(s.itemsOff!.length > 0 && s.itemsOff!.length <= slots);
  assert.ok(s.itemsOff!.every((key) => FINDABLE.includes(key)), 'nothing the account cannot find is archived');
  assert.equal(s.buildPlan === null, accountOptions(63).buildPlan === undefined, 'a build plan only for a Pokémon the plan has a build for');
  assert.deepEqual(s.boosts, ['amulet-coin']);
});

test('with a target: nothing the target holds is archived, and the build plan is the target\'s, filed under Abra\'s family', () => {
  const s = createEngine({ ...ABRA, target: TARGET }).setupFor({ findable: FINDABLE });
  assert.equal(s.itemsOff!.length, 7);
  assert.deepEqual(s.itemsOff!.filter((key) => KEEP.includes(key)), []);
  assert.ok(s.buildPlan, 'a target gives a build plan for any Pokémon');
  assert.equal(s.buildPlan!.family, 63);
  const plan = planWith(planOverrides(createEngine({ ...ABRA, target: TARGET }).target!));
  assert.deepEqual(s.buildPlan!.favourites, plan.builds[63].favourites.map((key) => k.moves.get(key)!.id));
});

test('an item the game does not count in the pool is never archived; an unknown key is ignored', () => {
  const few = FINDABLE.slice(0, 3);
  const s = createEngine(ABRA).setupFor({ findable: [...few, 'no-such-item'] });
  assert.ok(s.itemsOff!.every((key) => few.includes(key)));
});

test('setupFor is refused for the preset and for a findable that is not a list of item keys', () => {
  assert.throws(() => createEngine({ game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' }).setupFor({ findable: FINDABLE }), code('OPTION_INVALID'));
  assert.throws(() => createEngine(ABRA).setupFor({ findable: 'all' as unknown as string[] }), code('OPTION_INVALID'));
  assert.throws(() => createEngine(ABRA).setupFor({ findable: [1, 2] as unknown as string[] }), code('OPTION_INVALID'));
});

// ---- the same as the game: what the runner's environment makes the game hold, for the same account and target

const CHILD = fileURLToPath(new URL('../env/play-digest.ts', import.meta.url));
type Out = { findable?: string[]; itemsOff?: string[]; favs?: number[]; movesOff?: string[]; boosts?: string[]; family?: number; stage?: string; message?: string };
function play(cfg: Record<string, unknown>, stops = false): Promise<Out> {
  return new Promise((done, fail) => {
    const c = spawn(process.execPath, [CHILD, JSON.stringify({ seed: 1, maxTime: 5, player: {}, ...cfg })], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (exit) => {
      const m = /@@(RESULT|ERROR)@@(.*)/.exec(out);
      if (!m) return fail(new Error(`play-digest gave nothing (exit ${exit})\n${err.slice(-2000)}`));
      const o = JSON.parse(m[2]) as Out;
      if (o.message && !stops) return fail(new Error(`${o.stage}: ${o.message}`));
      if (!o.message && stops) return fail(new Error('the run was expected to stop at its start'));
      done(o);
    });
  });
}

test('setupFor gives what the runner makes the game hold: archive, favourites, moves off and boosts, with and without a target', async () => {
  // The pool as the game sees it for this account (with nothing archived, as the environment reads it).
  const { findable, family } = await play({ env: { species: 63, map: 'forest', tier: 2, account: { ...owner, itemsOff: [] } }, dumpFindable: true });
  assert.ok(findable!.length > 0 && findable!.length < k.items.size);
  assert.equal(family, 63);
  for (const target of [undefined, TARGET]) {
    const engine = createEngine({ ...ABRA, ...(target ? { target } : {}) });
    const s = engine.setupFor({ findable: findable! });
    // The runner's options for this run (packages/api/src/runner-child.ts).
    const plan = engine.target ? planWith(planOverrides(engine.target)) : PLAN;
    const env = { species: 63, map: 'forest', tier: 2, account: owner, ...accountOptions(63, {}, plan), ...(engine.target ? { builds: plan.builds, archiveBuild: Object.keys(engine.target.items) } : {}) };
    const out = await play({ env });
    const what = `target: ${!!target}`;
    assert.deepEqual(s.itemsOff ?? owner.itemsOff, out.itemsOff, `the item archive (${what})`);
    assert.deepEqual(s.boosts, out.boosts, `the run boosts (${what})`);
    assert.equal(!!s.buildPlan, !!target || accountOptions(63).buildPlan !== undefined, `a build plan (${what})`);
    if (s.buildPlan) {
      assert.equal(s.buildPlan.family, out.family, `the family the build plan is filed under (${what})`);
      assert.deepEqual(s.buildPlan.favourites, out.favs, `the favourites (${what})`);
      assert.deepEqual(s.buildPlan.movesOff, out.movesOff, `the moves off (${what})`);
    }
  }
});

test('the family a build plan is filed under is the game\'s own, also where it is not the Pokémon\'s number', async () => {
  // Clefairy (35), a League member of the owner's whose family is Cleffa's (173), and Abra (63), whose family is its
  // own number: setupFor's family equals the game's meta.family, the one the runner files build plans under.
  for (const pokemon of [35, 63]) {
    const { family, findable } = await play({ env: { species: pokemon, map: 'forest', tier: 2, account: { ...owner, itemsOff: [] } }, dumpFindable: true });
    const line = k.learnableFamily(pokemon).line.slice(0, 2);
    const target = { species: pokemon, build: { moves: line.map((key, i) => ({ k: key, lv: 5 - i })), items: {} } };
    const s = createEngine({ ...ABRA, pokemon, target }).setupFor({ findable: findable! });
    assert.equal(s.buildPlan!.family, family, `${pokemon}`);
  }
});

// The docs' example (docs/api/inputs.md#setting-the-account-up-in-an-app), with the pool the game gives the owner's account.
const DOC_TARGET = { species: 63, build: { moves: [{ k: 'barrier', lv: 5 }, { k: 'twin-beam', lv: 3 }], items: { 'twisted-spoon': 6, 'wise-glasses': 5 } } };
const DOC_ARCHIVE = ['choice-band', 'muscle-band', 'toxic-orb', 'flame-orb', 'potion', 'smoke-ball', 'lax-incense'];

test('the docs\' example: the owner\'s account with Abra, without a target and with the docs\' target', async () => {
  const { findable } = await play({ env: { species: 63, map: 'forest', tier: 2, account: { ...owner, itemsOff: [] } }, dumpFindable: true });
  assert.equal(findable!.length, 69);
  assert.deepEqual(createEngine(ABRA).setupFor({ findable: findable! }), { itemsOff: DOC_ARCHIVE, buildPlan: null, boosts: ['amulet-coin'] });
  const s = createEngine({ ...ABRA, target: DOC_TARGET }).setupFor({ findable: findable! });
  assert.deepEqual(s.itemsOff, DOC_ARCHIVE);
  assert.deepEqual({ ...s.buildPlan!, movesOff: s.buildPlan!.movesOff.length }, { family: 63, moves: [112, 888], favourites: [112, 888], movesOff: 24 });
});

// Two limits of the game the docs state, measured: in both, the runner's environment stops the run at its start
// because the game does not hold the build plan it was given (src/environment/GameEnvironment.ts, "the run does not
// have the favourites and the moves off of the build plan").
test('limits of the game: three favourites for Abra on the owner\'s account, and a build plan for Clefairy (family 173)', async () => {
  // [Pokémon, target, favourites the game keeps, moves off it keeps (null: as many as given)]
  const cases: [number, { species: number; build: { moves: { k: string; lv: number }[]; items: Record<string, number> } }, number, number | null][] = [
    [63, { species: 63, build: { moves: [{ k: 'barrier', lv: 5 }, { k: 'yawn', lv: 4 }, { k: 'twin-beam', lv: 3 }], items: {} } }, 2, null],
    [35, { species: 35, build: { moves: k.learnableFamily(35).line.slice(0, 2).map((key, i) => ({ k: key, lv: 5 - i })), items: {} } }, 0, 0],
  ];
  for (const [pokemon, target, keptFavs, keptOff] of cases) {
    const engine = createEngine({ ...ABRA, pokemon, target });
    const plan = planWith(planOverrides(engine.target!));
    const env = { species: pokemon, map: 'forest', tier: 2, account: owner, ...accountOptions(pokemon, {}, plan), builds: plan.builds, archiveBuild: Object.keys(engine.target!.items) };
    const out = await play({ env }, true);
    assert.equal(out.stage, 'reset', `${pokemon}`);
    assert.match(out.message!, /the run does not have the favourites and the moves off of the build plan/, `${pokemon}`);
    // The message carries what was given (want) and what the game's run holds (got).
    const { want, got } = JSON.parse(out.message!.slice(out.message!.indexOf('\n') + 1)) as { want: { favs: number[]; movesOff: string[] }; got: { favs: number[]; off: string[] } };
    assert.deepEqual(want.favs, createEngine({ ...ABRA, pokemon, target }).setupFor({ findable: [] }).buildPlan!.favourites, `${pokemon}: setupFor's favourites are the ones given`);
    assert.equal(want.favs.length, pokemon === 63 ? 3 : 2);
    assert.equal(got.favs.length, keptFavs, `${pokemon}: favourites the game keeps`);
    assert.deepEqual(got.favs, want.favs.slice(0, keptFavs), `${pokemon}: the first ones given`);
    assert.equal(got.off.length, keptOff ?? want.movesOff.length, `${pokemon}: moves off the game keeps`);
  }
});
