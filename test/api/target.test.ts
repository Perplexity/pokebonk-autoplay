import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ApiError } from '../../packages/api/src/errors.ts';
import { parseTarget, planOverrides } from '../../packages/api/src/target.ts';
import { BUILD_CODE_PREFIX } from '../../src/knowledge/buildcode.ts';
import { buildPlanOf } from '../../src/player/kit.ts';
import { PLAN, planWith } from '../../src/player/plan.ts';
import { loadValuationKnowledge } from '../../src/player/values.ts';

// A target build (spec §4.6): a leaderboard run record, or the game's build code, as the build the player aims for.

const k = loadValuationKnowledge('mx2447m2');
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/leaderboard/${name}.json`, import.meta.url), 'utf8'));
// The Mewtwo record as given has no `moves`; its source note names them: "trick-room 10, future-sight 10, fu-150
// (psycho-boost + psystrike) 6, perish-song 10, mist 10, encore 10". They are put back here, in that order.
const mewtwo = fixture('mewtwo-coast-29m');
mewtwo.build.moves = [
  { k: 'trick-room', lv: 10 }, { k: 'future-sight', lv: 10 }, { k: 'fu-150', p: ['psycho-boost', 'psystrike'], lv: 6 },
  { k: 'perish-song', lv: 10 }, { k: 'mist', lv: 10 }, { k: 'encore', lv: 10 },
];
const nidoking = fixture('nidoking-coast-30m');
const code = (json: unknown) => ({ buildCode: BUILD_CODE_PREFIX + Buffer.from(JSON.stringify(json), 'utf8').toString('base64url') });
const fails = (f: () => unknown, codeName: string, re: RegExp) => assert.throws(f, (e: unknown) => e instanceof ApiError && e.code === codeName && re.test(e.message), `${codeName} ${re}`);

test('a run record: the fusion, the moves held besides it, the first four as favourites, the vitamins, items and relics', () => {
  const t = parseTarget(mewtwo, 150, k);
  assert.deepEqual(t.fuse, ['psystrike', 'psycho-boost'], 'the fusion\'s ingredients, in the game\'s own order');
  assert.deepEqual(t.kit, ['trick-room', 'future-sight', 'perish-song', 'mist', 'encore'], 'the moves held besides the fusion, in the record\'s order');
  assert.deepEqual(t.favourites, ['trick-room', 'future-sight', 'perish-song', 'mist']);
  assert.deepEqual(t.vitamins, ['super-lure', 'calcium', 'poke-radar', 'hp-up', 'stardust']);
  assert.equal(t.items['assault-vest'], 10);
  assert.equal(Object.keys(t.items).length, Object.keys(mewtwo.build.items).length);
  assert.deepEqual(t.relics, ['l-abyss', 'l-chalice', 'l-star']);
  assert.equal(t.pokemon, 150);
  assert.equal(t.source, 'run-record');
});

test('planOverrides: the target takes the place of the plan\'s own build and final vitamins, and its build plan can be made', () => {
  const t = parseTarget(mewtwo, 150, k);
  const over = planOverrides(t);
  assert.deepEqual(over, { builds: { ...PLAN.builds, 150: { fuse: t.fuse!, kit: t.kit, favourites: t.favourites } }, vitaminsFinal: t.vitamins });
  const plan = planWith(over);
  assert.deepEqual(plan.builds[150].kit, t.kit);
  assert.ok(buildPlanOf('kit-1', 150, k, plan.builds).favs.length === 4);
});

test('a target for another Pokémon, a move the Pokémon cannot hold, or a record with no moves, is refused by name', () => {
  fails(() => parseTarget(nidoking, 150, k), 'TARGET_INVALID', /32[\s\S]*150/);
  const alien = structuredClone(mewtwo);
  alien.build.moves[0] = { k: 'sandsear-storm', lv: 10 };
  fails(() => parseTarget(alien, 150, k), 'TARGET_MOVE_NOT_IN_KIT', /sandsear-storm/);
  const unknown = structuredClone(mewtwo);
  unknown.build.moves[0] = { k: 'not-a-move', lv: 10 };
  fails(() => parseTarget(unknown, 150, k), 'TARGET_MOVE_NOT_IN_KIT', /not-a-move/);
  fails(() => parseTarget(fixture('mewtwo-coast-29m'), 150, k), 'TARGET_INVALID', /moves/);
  fails(() => parseTarget('a record' as never, 150, k), 'TARGET_INVALID', /run record/);
  fails(() => parseTarget({ species: 150 }, 150, k), 'TARGET_INVALID', /build/);
});

test('an evolving Pokémon\'s moves of its evolved forms are its own (Abra: Hypnosis and Calm Mind, learnt as Kadabra)', () => {
  const abra = { species: 63, build: { vits: [{ k: 'calcium', lv: 10 }], items: { 'choice-specs': 5 }, moves: [
    { k: 'fu-t-psychic', p: ['confusion', 'psychic'], lv: 5 }, { k: 'fu-63', p: ['psybeam', 'future-sight'], lv: 5 }, { k: 'hypnosis', lv: 8 }, { k: 'calm-mind', lv: 8 },
  ] } };
  const t = parseTarget(abra, 63, k);
  assert.deepEqual(t.fuse, ['psybeam', 'future-sight'], 'its own signature fusion first');
  assert.deepEqual(t.kit, ['hypnosis', 'calm-mind'], 'the moves of its own four are not part of the build plan\'s kit');
  assert.ok(buildPlanOf('kit-1', 63, k, planWith(planOverrides(t)).builds).favs.length === 2, 'and the game\'s build plan takes them');
});

test('a build code: read with the package\'s reader; broken or for another Pokémon, refused', () => {
  const id = (m: string) => k.moves.get(m)!.id;
  const t = parseTarget(code({ m: 150, p: [[id('psystrike'), id('psycho-boost'), id('trick-room'), id('mist')], ['calcium', 'hp-up'], ['fu-150'], ['assault-vest'], [id('mist')]], r: ['l-star'], o: [], a: 'Someone', f: 'acct-1' }), 150, k);
  assert.deepEqual(t, { pokemon: 150, fuse: ['psystrike', 'psycho-boost'], kit: ['trick-room', 'mist'], favourites: ['mist'], vitamins: ['calcium', 'hp-up'], items: { 'assault-vest': 1 }, relics: ['l-star'], source: 'build-code' });
  fails(() => parseTarget({ buildCode: 'PBB1.!!!' }, 150, k), 'BUILD_CODE_INVALID', /build code/);
  fails(() => parseTarget(code({ m: 63, p: [[], [], [], [], []] }), 150, k), 'TARGET_INVALID', /63[\s\S]*150/);
});
