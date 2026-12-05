import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import type { Snapshot } from '../../src/observations/snapshot.ts';
import { choose, directionNow, scoreLevelUp, vitaminPhase, worthNow, godrollDue, godrollLive, godrollTarget, slotsAll, swapDue, swapWaiting } from '../../src/player/chooser.ts';
import type { ChooserContext } from '../../src/player/chooser.ts';
import { accountOptions, boostsGiven, PLAN, PLANS, planWith } from '../../src/player/plan.ts';
import { directiveFor, errandFor, hordeHit, newLife, riftOrder, spawnEstimate, dojoOrder, hordeLife, noteKos, altarsDue } from '../../src/player/policy.ts';
import type { World } from '../../src/player/policy.ts';
import { ARCHIVE_NAMES, archiveOf, DIRECTION, DIRECTION_LATE, itemWorth, kitOf, loadValuationKnowledge, relicRank, textMultiplier, vitaminWorth } from '../../src/player/values.ts';
import type { StatMod } from '../../src/player/values.ts';
import { BUILD_PLAN_NAMES } from '../../src/player/kit.ts';
import { DEFAULT_TUNING } from '../../src/player/brain/tuning.ts';
import { buildFor } from '../../src/player/brain/builds.ts';

/** plan-14 with its rules switched off: what a rule is tested against (its own switch then turns it on). */
const BARE = planWith({ rifts: false, riftRevive: false, riftLevel: 0, relics: 'first', godroll: null, finalSkips: 0, spawnTarget: 3, stayLeash: 15, leash: 10, otLeash: 0, offerings: ['manantial', 'dique', 'rompeolas'], errands: PLAN.errands.filter((e) => e !== 'altar'), errandProgress: 0, altarFromZone: 1, blessings: 'text' });
const bareWith = (over: Record<string, unknown>) => planWith(over, BARE);

// The plan's rules outside a Pokémon's build (that is kit.test.ts) and the valuation. No game is loaded here.

const k = loadValuationKnowledge('mx2447m2'), mewtwo = kitOf(k, 150);
const worth = (key: string, kit = mewtwo) => itemWorth(k.items.get(key)!, kit).value;

test('the valuation is generated from the game\'s effect data, for the kit of the Pokémon', () => {
  assert.deepEqual(mewtwo.types, { psychic: 1 });
  assert.equal(mewtwo.special, 0.75, 'three of Mewtwo\'s four kit moves are special');
  // A stat multiplier is worth 100 · weight · ln(m); a type bonus counts by the share of the kit that has the type.
  assert.ok(Math.abs(worth('wise-glasses') - 100 * Math.log(1.15) * 0.75) < 1e-9);
  assert.ok(worth('twisted-spoon') > 30 && worth('charcoal') < 5, 'a Psychic bonus matters to Mewtwo, a Fire bonus does not');
  const nidoking = kitOf(k, 32);
  assert.ok(itemWorth(k.items.get('muscle-band')!, nidoking).value > worth('muscle-band'), 'physical damage is worth more to a physical kit');
  // Effects that are not a stat are read from the effect text.
  assert.equal(textMultiplier('3% chance for a hit to deal ×8 damage: bonk!'), 1.21);
  assert.equal(textMultiplier('multiplies your damage ×1.025 for each different item you hold (up to ×1.35)'), 1.35);
  assert.equal(textMultiplier('+2% damage per second without being hit, as a separate multiplier (up to +40%)'), 1.4);
  assert.equal(textMultiplier('+15 max hp and +3% max hp.'), 1);
  for (const key of ['tm-case', 'max-ether', 'focus-band', 'berry-juice', 'metronome', 'razor-fang', 'up-grade', 'stick']) assert.ok(worth(key) >= 10, `${key} has no stat line and is still worth something: ${worth(key)}`);
  // What makes the horde bigger is kept apart as risk.
  const flute = itemWorth(k.items.get('white-flute')!, mewtwo);
  assert.ok(flute.risk > 0 && flute.value > 0);
  const cursed = vitaminWorth(k.vitamins.get('cursed')!, mewtwo);
  assert.ok(cursed.risk > 0 && cursed.value > 0, 'Cursed Incense: experience and Pokédollars are worth, the difficulty is risk');
  assert.ok(vitaminWorth(k.vitamins.get('calcium')!, mewtwo).value > vitaminWorth(k.vitamins.get('protein')!, mewtwo).value);
});

test('the valuation agrees with a leaderboard Mewtwo on what is worth stacking', () => {
  const held = JSON.parse(readFileSync(resolve(import.meta.dirname, '../fixtures/leaderboard/mewtwo-coast-29m.json'), 'utf8')).build.items as Record<string, number>;
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const stacked = Object.keys(held).filter((key) => held[key] >= 5), absent = [...k.items.keys()].filter((key) => !held[key]);
  assert.ok(mean(stacked.map((x) => worth(x))) > mean(absent.map((x) => worth(x))) * 1.2, 'items it held five or more of are worth more on average than items it did not hold');
});

test('the direction: luck, experience and Pokédollars above a damage item of their rarity; taking hits at a fraction', () => {
  assert.equal(DIRECTION.version, 'luck-experience-1');
  assert.equal(PLAN.direction, DIRECTION);
  assert.ok(worth('comet-shard') > worth('twisted-spoon') && worth('exp-share') > worth('wise-glasses'));
  for (const key of ['berry-juice', 'shell-bell', 'leftovers', 'assault-vest']) assert.ok(worth(key) > 0 && worth(key) < worth('exp-share'), `${key}: worth something, less than a lever`);
  assert.ok(worth('max-revive') >= 60, 'a second life keeps its worth: staying in a final swarm rests on it');
});

test('the item archive stack-2: every slot of the account, and what can be stacked stays in the pool', () => {
  assert.deepEqual(ARCHIVE_NAMES, ['stack-2', 'stack-3', 'stack-4', 'stack-5', 'stack-6', 'stack-7', 'stack-8']);
  assert.deepEqual(archiveOf('stack-7', k, mewtwo, 105).filter((x) => !archiveOf('stack-8', k, mewtwo, 105).includes(x)).sort(), ['cell-battery', 'choice-scarf', 'fast-ball', 'lure-ball', 'protector', 'sun-stone']);
  // stack-4 to stack-6: more of what a leaderboard Mewtwo held is left in the pool.
  const left = (name: string) => archiveOf('stack-2', k, mewtwo, 105).filter((x) => !archiveOf(name, k, mewtwo, 105).includes(x)).sort();
  assert.deepEqual(left('stack-4'), ['assault-vest', 'big-root', 'oran-berry', 'soothe-bell']);
  assert.deepEqual(left('stack-5'), ['binding-band', 'choice-specs']);
  assert.deepEqual(left('stack-6'), ['assault-vest', 'big-root', 'binding-band', 'choice-specs', 'oran-berry', 'soothe-bell']);
  assert.deepEqual(left('stack-7').filter((x) => !left('stack-6').includes(x)), ['bicycle', 'full-heal', 'heavy-ball', 'level-ball', 'razor-fang', 'reaper-cloth', 'stick', 'up-grade']);
  // stack-3: the same archive with the two unlimited max HP items left in the pool.
  const two = archiveOf('stack-2', k, mewtwo, 105), three = archiveOf('stack-3', k, mewtwo, 105);
  assert.deepEqual(two.filter((x) => !three.includes(x)).sort(), ['assault-vest', 'oran-berry']);
  assert.deepEqual(three.filter((x) => !two.includes(x)), []);
  const stack = archiveOf('stack-2', k, mewtwo, 105), pool = [...k.items.keys()].filter((x) => !stack.includes(x));
  assert.equal(stack.length, 105, 'every slot of the account is used');
  assert.equal(archiveOf('stack-2', k, mewtwo, 60).length, 60, 'never more than the slots');
  // What the leaderboard Mewtwo held ten of, as far as the direction values it, and what a run cannot do without.
  for (const key of ['comet-shard', 'exp-share', 'lucky-egg', 'star-piece', 'amulet-coin', 'twisted-spoon', 'wise-glasses', 'shiny-stone', 'dusk-stone', 'razor-claw', 'metronome', 'pp-max', 'cleanse-tag', 'macho-brace', 'max-revive', 'revive', 'tm-case', 'max-ether']) assert.ok(pool.includes(key), `${key} stays in the pool`);
  const unlimited = pool.filter((x) => k.items.get(x)!.maxStack == null).length;
  assert.ok(unlimited >= 13 && unlimited / pool.length > 0.3, `a third of the pool or more stacks without a limit of its own (${unlimited} of ${pool.length})`);
  // For another kit the archive is another one: it is generated, not listed.
  assert.notDeepEqual(archiveOf('stack-2', k, kitOf(k, 32), 105), stack);
  assert.throws(() => archiveOf('narrow-9', k, mewtwo, 105), /unknown archive "narrow-9"/);
});

const snap = (over: Record<string, unknown>): Snapshot => ({ t: 100, stage: 1, stageTime: 100, stageCleared: false, bossSpawned: false, gold: 0, ballCost: 50, points: [], player: { hp: 200, maxHp: 200, level: 20, species: 150, moves: [{ key: 'psycho-cut', name: 'Psycho Cut', cls: 'physical' }], moveSlots: 4, items: {}, vitamins: {} }, ...over } as unknown as Snapshot);
const ctx: ChooserContext = { build: buildFor(150), tuning: DEFAULT_TUNING, plan: PLAN, knowledge: k, kit: mewtwo };
const offer = (data: Record<string, unknown>) => ({ id: 'x', label: '', data });
const world = (o: Partial<World> = {}): World => ({ gold: 0, ballPrice: 50, cagePrice: 30, slotPrice: 40, items: 0, spawn: 1.6, ...o });
const point = (kind: string, d: number, o: Record<string, unknown> = {}) => ({ kind, sub: '', x: d, z: 0, r: 2, used: false, cost: 0, d, ...o });
const OT = { live: false, over: false, direct: false, round: 0 };

test('the plan names the account it was measured on; a run plays on it unless told otherwise', () => {
  const B = ['lucky-egg', 'amulet-coin', 'clover-sweet'];
  assert.deepEqual(accountOptions(150), { archive: 'stack-7', buildPlan: 'kit-1', boosts: B });
  assert.deepEqual(accountOptions(150, { buildPlan: 'none' }), { archive: 'stack-7', boosts: B });
  assert.deepEqual(accountOptions(150, { archive: 'none', buildPlan: 'none', boosts: [] }), {});
  assert.deepEqual(accountOptions(150, { archive: 'balanced' }), { archive: 'balanced', buildPlan: 'kit-1', boosts: B });
  // Run boosts: the plan's own (the owner's three, 2026-11-29), or the ones given; an empty list plays without.
  assert.deepEqual(PLAN.account.boosts, B);
  assert.deepEqual(accountOptions(150, { boosts: ['lucky-egg', 'amulet-coin'] }), { archive: 'stack-7', buildPlan: 'kit-1', boosts: ['lucky-egg', 'amulet-coin'] });
  const boosted = { ...PLAN, account: { ...PLAN.account, boosts: ['clover-sweet'] } };
  assert.deepEqual(accountOptions(150, {}, boosted), { archive: 'stack-7', buildPlan: 'kit-1', boosts: ['clover-sweet'] });
  assert.deepEqual(accountOptions(150, { boosts: [] }, boosted), { archive: 'stack-7', buildPlan: 'kit-1' });
  assert.deepEqual([boostsGiven(undefined), boostsGiven('none'), boostsGiven('lucky-egg, amulet-coin')], [{}, { boosts: [] }, { boosts: ['lucky-egg', 'amulet-coin'] }]);
  // A Pokémon the plan has no build for has no build plan either (the environment would refuse one).
  assert.deepEqual(accountOptions(6), { archive: 'stack-7', boosts: B });
  assert.ok(ARCHIVE_NAMES.includes(PLAN.account.archive) && BUILD_PLAN_NAMES.includes(PLAN.account.buildPlan));
});

test('the plan: one current version, unknown keys refused, tuning merged, the default never written into', () => {
  assert.deepEqual(Object.keys(PLANS), ['plan-14']);
  assert.equal(planWith(undefined).version, 'plan-14');
  assert.deepEqual(planWith({ base: 'plan-14' }), PLAN);
  assert.deepEqual(PLAN.leaveBySec, [1200, 1200, 1320], 'every zone left 120 s into its collapse (1080 s; 1200 s in zone 3), since plan-12');
  assert.equal(PLAN.cashDrain, 0, 'Overtime never cashed on the tide alone, since plan-13');
  assert.equal(PLAN.cashHp, 0.05, 'plan-14: Overtime cashed under 5 % of the bar');
  assert.throws(() => planWith({ base: 'plan-99' }), /no plan "plan-99"/);
  assert.throws(() => planWith({ leaveHP: 0.5 }), /no key "leaveHP"/);
  const p = planWith({ leaveHp: 0.5, tuning: { lootRange: 10 } });
  assert.deepEqual([p.leaveHp, p.tuning.lootRange, p.tuning.hordeSize, PLAN.leaveHp, PLAN.tuning.lootRange], [0.5, 10, PLAN.tuning.hordeSize, 0.4, 90]);
  const q = planWith({ sealMax: [1, 1, 1, 1] });
  q.sealMax[0] = 9; q.errands.push('x');
  assert.deepEqual([PLAN.sealMax[0], PLAN.errands.includes('x')], [3, false], 'an overridden plan never writes into the default');
  // Every Pokémon with a build: its favourites are moves of its kit, at most four.
  for (const [id, b] of Object.entries(PLAN.builds)) {
    assert.ok(b.favourites.length <= 4 && b.favourites.every((m) => b.kit.includes(m)), `build of ${id}`);
    assert.ok(b.fuse.length === 0 || b.fuse.length === 2, `build of ${id}: a fusion has two moves`);
    for (const m of [...b.kit, ...b.fuse]) assert.ok(k.moves.has(m), `build of ${id}: ${m} is a move of the game`);
  }
});

test('vitamins by phase: the farm set, then the final set from the plan\'s moment on; the risky ones after the moves at first', () => {
  const at = (stage: number, stageTime: number) => vitaminPhase(snap({ stage, stageTime }), PLAN)!;
  assert.deepEqual([at(1, 0).final, at(2, 1000).final, at(3, 719).final, at(3, 720).final, at(4, 0).final], [false, false, false, true, true]);
  assert.deepEqual([at(1, 0).wanted, at(1, 0).later, at(3, 800).wanted, at(3, 800).later], [PLAN.vitaminsFarm, PLAN.vitaminsFinal, PLAN.vitaminsFinal, []]);
  assert.equal(vitaminPhase(snap({}), planWith({ vitaminsFarm: [], vitaminsFinal: [] })), null, 'a plan without the lists has no phases');
  // Farming: the plan's vitamins before a move upgrade, in the plan's order; one of the final stage is left alone but
  // not banished; any other is junk.
  const farm = snap({ stage: 1, stageTime: 100, player: { ...snap({}).player, level: 200 } }), late = snap({ stage: 3, stageTime: 800 });
  const sc = (vit: string, where: Snapshot, kind = 'newVit') => scoreLevelUp(offer({ kind, vit }), where, ctx);
  const upMove = (where: Snapshot) => scoreLevelUp(offer({ kind: 'upMove', slot: 0 }), where, ctx).score;
  assert.ok(sc('exp-candy', farm).score > sc('cursed', farm).score && sc('cursed', farm).score > sc('star-piece-v', farm).score);
  assert.ok(sc('star-piece-v', farm).score > upMove(farm), 'a vitamin of the plan comes before a move upgrade');
  assert.deepEqual([sc('calcium', farm).score < 20, sc('calcium', farm).junk, sc('iron', farm).junk], [true, false, true]);
  assert.match(sc('calcium', farm).why, /not one of the plan's vitamins yet/);
  // Cursed Incense and Super Lure make the horde stronger: not before the build can take it, and never banished.
  assert.equal(PLAN.vitaminsRiskLevel, 120);
  const early = snap({ stage: 1, stageTime: 100, player: { ...farm.player, level: 50 } }), grown = snap({ stage: 1, stageTime: 400, player: { ...farm.player, level: 120 } });
  for (const vit of ['cursed', 'super-lure']) for (const kind of ['newVit', 'upVit']) {
    const e = sc(vit, early, kind);
    assert.ok(e.score < upMove(early) && e.score > sc('iron', early).score + 30 && !e.junk, `${vit} ${kind}: after the moves, before anything else, never banished (${e.score})`);
    assert.ok(sc(vit, grown, kind).score > 85 && sc(vit, grown, kind).score > upMove(grown), `${vit} ${kind}: first from level 120 on`);
  }
  assert.ok(sc('exp-candy', early).score > 85 && sc('nugget', early).score > 85, 'the others from the first level');
  // The final stage: the other set, and the farm vitamins are not taken again.
  assert.ok(sc('calcium', late).score > 85 && sc('hp-up', late).score > 85 && sc('exp-candy', late).score < 20);
  assert.match(sc('calcium', late).why, /for the final stage/);
  assert.equal(sc('nugget', late, 'upVit').score, 25, 'a held vitamin of the other phase is not levelled on purpose');
  // Without the lists a vitamin is scored by what a level is worth; what makes the horde bigger counts only with a full bar.
  const byWorth: ChooserContext = { ...ctx, plan: planWith({ vitaminsFarm: [], vitaminsFinal: [] }) };
  assert.match(scoreLevelUp(offer({ kind: 'newVit', vit: 'calcium' }), farm, byWorth).why, /a level/);
  assert.ok(worthNow('white-flute', farm, ctx) > worthNow('white-flute', snap({ player: { ...farm.player, hp: 80 } }), ctx));
  // Hypno is an errand in the final phase while a vitamin of the earlier one is held, also in a swarm and far away.
  const hyp = [point('hypno', 150)], none = planWith({ builds: {} });
  const errand = (stage: number, stageTime: number, vitamins: Record<string, number>, swarm = false) => errandFor(snap({ stage, stageTime, stageCleared: true, points: hyp, player: { ...snap({}).player, vitamins } }), world({}), 1, swarm, newLife(), none);
  assert.equal(errand(3, 700, { nugget: 12 }), null, 'not before the swap');
  assert.equal(errand(3, 800, { nugget: 12, calcium: 3 }, true)?.note, 'hypno');
  assert.equal(errand(3, 800, { calcium: 12, 'hp-up': 12 }, true), null, 'nothing left to forget');
});

test('a Pokémon the plan lists no build for: its own moves first, a special move borrowed, Bill and the lesson left', () => {
  const none: ChooserContext = { ...ctx, plan: planWith({ builds: {} }) }, s = snap({});
  const own = scoreLevelUp(offer({ kind: 'newMove', id: 540 }), s, none), up = scoreLevelUp(offer({ kind: 'upMove', slot: 0 }), s, none);
  assert.ok(own.score > up.score && !own.junk);
  const special = [...k.movesById.values()].find((m) => m.class === 'special' && m.type !== 'psychic')!, physical = [...k.movesById.values()].find((m) => m.class === 'physical')!;
  const sp = scoreLevelUp(offer({ kind: 'newMove', id: special.id, from: 25 }), s, none), ph = scoreLevelUp(offer({ kind: 'newMove', id: physical.id, from: 25 }), s, none);
  assert.ok(sp.score >= 80 && !sp.junk && ph.junk);
  const obs = (kind: string, extras: Record<string, boolean>) => ({ phase: 'choice', snapshot: s, decision: { kind, method: kind, options: [{ id: 'x', label: 'x', data: {} }], context: {} }, mask: { options: [true], extras } }) as never;
  assert.deepEqual(choose(obs('fusion', { leave: true }), none).action, { type: 'choice', extra: 'leave' });
  assert.deepEqual(choose(obs('lesson', { decline: true }), none).action, { type: 'choice', extra: 'decline' });
  assert.equal(errandFor(snap({ points: [point('bill', 20)] }), world({}), 1, false, newLife(), none.plan), null, 'the machine is not walked to');
});

test('errands: each map point under its own condition, the nearest first, the last metres through the horde', () => {
  const P = bareWith({ builds: {} }), pts = [point('chest', 20), point('slots', 40), point('meowth', 50), point('cage', 60), point('freechest', 70), point('cursed', 80), point('ditto', 90)];
  const go = (w: Partial<World>, hp = 1, swarm = false, s: Record<string, unknown> = {}, l = newLife()) => errandFor(snap({ points: pts, ...s }), world(w), hp, swarm, l, P);
  assert.equal(go({ gold: 0 })?.x, 70, 'without Pokédollars: the free ball');
  assert.equal(go({ gold: 35 })?.x, 60, 'the cage costs 30');
  assert.equal(go({ gold: 60 })?.x, 20, 'the Poké Ball costs 50');
  assert.equal(go({ gold: 60, ballPrice: 100 })?.x, 60);
  assert.equal(go({ gold: 60, ballPrice: 100, cagePrice: 100 })?.x, 70, 'a slot spin of 40 is more than a tenth of 60: not yet');
  assert.equal(go({ gold: 400, ballPrice: 1e6 })?.x, 40, 'the slot machine once a spin is a tenth of the Pokédollars');
  assert.equal(go({ gold: 400, ballPrice: 1e6, slotPrice: 1e6 })?.x, 50, 'the shop from 400 on');
  assert.equal(go({ gold: 0, items: 1 }, 1, false, { points: [point('ditto', 90), point('freechest', 95)] })?.x, 90, 'Ditto with an item to copy');
  assert.equal(go({ gold: 0 }, 1, false, { points: [point('ditto', 90)] }), null, 'and not without one');
  // Curses: with a high HP bar, and only under the spawn target.
  const curse = { points: [point('cursed', 30), point('cursedchest', 35), point('greed', 38)] };
  assert.equal(go({}, 1, false, curse)?.x, 30);
  assert.equal(go({}, 0.7, false, curse), null, 'not while hurt');
  assert.equal(go({ spawn: 3 }, 1, false, curse), null, 'not once the horde is as large as the game makes it');
  // Hurt, or the guardian is up: nothing. In a final swarm: only a free ball close by.
  assert.equal(go({ gold: 400 }, 0.5), null);
  assert.equal(go({ gold: 400 }, 1, false, { bossSpawned: true }), null);
  assert.equal(go({ gold: 400 }, 1, true), null);
  assert.equal(go({ gold: 400 }, 1, true, { points: [point('chest', 10), point('freechest', 25)] })?.x, 25);
  // The walk: ordered through the horde; an errand not done in time is given up for the zone.
  assert.deepEqual([go({ gold: 0 })?.force, go({ gold: 60 })?.kind, go({ gold: 60 })?.interact], [true, 'errand', true]);
  assert.equal(errandFor(snap({ points: pts }), world({}), 1, false, newLife(), bareWith({ forceHp: 2 }))?.force, false, 'with forceHp off, a far target is walked to the ordinary way');
  const l = newLife();
  assert.equal(go({ gold: 60 }, 1, false, { t: 100 }, l)?.x, 20);
  assert.equal(go({ gold: 60 }, 1, false, { t: 100 + P.errandTimeout + 1 }, l), null);
  assert.equal(go({ gold: 60 }, 1, false, { t: 100 + P.errandTimeout + 2 }, l)?.x, 60, 'the next one');
  // The shop again in the same zone only when the Pokédollars have doubled since leaving it.
  const left = newLife(); left.shopLeft = 1000;
  const shopOnly = { points: [point('meowth', 50)] };
  assert.equal(go({ gold: 1500 }, 1, false, shopOnly, left), null);
  assert.equal(go({ gold: 2000 }, 1, false, shopOnly, left)?.x, 50);
});

test('a zone: errands, Rhydon\'s roars, the guardian; then the portal stays closed and the swarm is fought next to it', () => {
  const w = world({ gold: 500 });
  const altar = point('boss', 12), far = point('boss', 200), ball = point('freechest', 20), chest = point('chest', 25), totem = point('rhydon', 260);
  const dir = (s: Record<string, unknown>, l = newLife(), swarm = false, plan = BARE) => directiveFor(snap(s), OT, l, plan, swarm, [], w);
  const due = { stageTime: BARE.wakeAfterSec[0], t: 1000 };
  // Before the wake time: errands. From it on: the altar, its last metres ordered through the horde.
  assert.equal(dir({ points: [altar, chest] }).goto?.kind, 'errand');
  const wake = dir({ points: [altar, chest], ...due }).goto!;
  assert.deepEqual([wake.kind, wake.force, wake.interact], ['wake', true, true]);
  assert.deepEqual([dir({ points: [far], ...due }).goto?.force], [true], 'a far altar too');
  assert.deepEqual(dir({ points: [altar], ...due, player: { ...snap({}).player, hp: 100 } }), {}, 'hurt: the walk is the brain\'s to break off');
  assert.equal(dir({ points: [altar], stageTime: 5, player: { ...snap({}).player, level: BARE.wakeLevel[0] } }).goto?.kind, 'wake', 'or by level, whatever the clock');
  // The wake is due and the totem still answers (the game marks it used after the third roar): the totem first.
  const l = newLife(), go = dir({ points: [altar, totem], ...due }, l).goto!;
  assert.deepEqual([go.kind, go.x, go.force, go.interact], ['errand', 260, true, true]);
  assert.match(go.note, /Rhydon/);
  assert.equal(dir({ points: [altar, totem], ...due, t: 1050 }, l).goto?.x, 260, 'one or two roars made: it is pressed again');
  assert.equal(dir({ points: [altar, { ...totem, used: true }], ...due, t: 1060 }, l).goto?.kind, 'wake', 'three roars made: the guardian');
  // A totem that cannot be reached is given up after `roarTimeout` seconds, for the zone.
  const stuck = newLife();
  assert.equal(dir({ points: [altar, totem], ...due }, stuck).goto?.kind, 'errand');
  assert.equal(dir({ points: [altar, totem], ...due, t: 1000 + BARE.roarTimeout + 1 }, stuck).goto?.kind, 'wake');
  assert.equal(dir({ points: [altar, totem], ...due, stage: 2, stageTime: BARE.wakeAfterSec[1], t: 2000 }, stuck).goto?.kind, 'errand', 'the next zone has its own totem');
  assert.deepEqual(dir({ points: [altar, totem], ...due, player: { ...snap({}).player, hp: 100 } }), {}, 'hurt: neither walk is ordered');
  // Cleared: played on. In the swarm the prizes by the portal are still fetched; a paid ball is not.
  const cleared = { stageCleared: true, bossSpawned: true, stageTime: 610 };
  assert.deepEqual(dir({ ...cleared, points: [chest] }, newLife(), true), { holdPortal: true });
  assert.equal(dir({ ...cleared, points: [ball] }, newLife(), true).goto?.x, 20);
  assert.deepEqual(dir({ ...cleared, points: [point('portal', 10)] }, newLife(), true), { holdPortal: true, leash: { x: 10, z: 0, r: BARE.stayLeash } }, 'the swarm is fought near the way out');
  const back = dir({ ...cleared, points: [point('portal', 40)] }, newLife(), true).goto!;
  assert.deepEqual([back.kind, back.force, back.interact, back.reach < BARE.stayLeash], ['stay', true, false, true], 'from further away: back to it, through the horde, without taking it');
  assert.deepEqual(dir({ ...cleared, points: [point('portal', 40)] }, newLife(), false), { holdPortal: true }, 'before the swarm: anywhere');
  assert.deepEqual(dir({ ...cleared, stageTime: BARE.leaveBySec[0], t: 660 }, newLife(), true), {}, 'the clock: 120 s into the collapse');
  const gone = newLife();
  assert.deepEqual(dir({ ...cleared, player: { ...snap({}).player, hp: 60 } }, gone, true), {}, 'under 40 % HP in the swarm: leave');
  assert.deepEqual(dir(cleared, gone, true), {}, 'the decision to leave is not taken back when HP recovers');
  assert.equal(dir({ ...cleared, stageTime: BARE.leaveBySec[0], t: 1060, points: [ball] }, newLife(), true).goto?.x, 20, 'leaving, but a prize 20 m away is taken first');
});

test('leaving a cleared zone: the HP bar, the horde\'s hits and a spent revive count only once the final swarm has begun', () => {
  const w = world({ gold: 500 });
  const dir = (s: Record<string, unknown>, l = newLife(), swarm = false) => directiveFor(snap(s), OT, l, PLAN, swarm, [], w);
  const hurt = { ...snap({}).player, hp: 2 }, portal = point('portal', 10);
  // The guardian has just fallen, 86 s into the zone, and it left 2 HP of 200 (seed 28, zone 2).
  const fallen = { stage: 2, stageCleared: true, bossSpawned: true, stageTime: 86, t: 993, player: hurt, points: [portal] };
  const l = newLife();
  assert.ok(dir(fallen, l).holdPortal, 'the portal stays closed: the zone is not over');
  assert.ok(dir({ ...fallen, stageTime: 400, t: 1307 }, l).holdPortal, 'and still, for as long as there is no swarm');
  assert.equal(l.leaving.size, 0);
  assert.deepEqual(dir({ ...fallen, stageTime: 640, t: 1547 }, l, true), {}, 'in the swarm under 40 %: through the portal');
  assert.ok(dir({ ...fallen, stageTime: 640, t: 1547, player: snap({}).player }, newLife(), true).holdPortal, 'in the swarm with a full bar: it stays');
  // A revive spent after the guardian fell but before the swarm does not end the stay, in the swarm it does.
  const full = { ...fallen, player: snap({}).player };
  const early = newLife(); dir(full, early); early.revivedAt = 1000;
  assert.ok(dir({ ...full, stageTime: 300, t: 1207 }, early).holdPortal, 'a revive before the swarm');
  assert.ok(dir({ ...full, stageTime: 610, t: 1517 }, early, true).holdPortal, 'and the swarm then begins: that revive is not held against it');
  early.revivedAt = 1530;
  assert.deepEqual(dir({ ...full, stageTime: 630, t: 1537 }, early, true), {}, 'a revive spent in the swarm: through the portal');
  // The swarm can begin while the guardian still stands: what counts is then the moment it falls.
  const late = newLife(); late.revivedAt = 1520;
  assert.ok(dir({ ...full, stageTime: 650, t: 1557 }, late, true).holdPortal, 'a revive spent on the guardian, in the swarm, before it fell');
  assert.equal(late.swarmAt, 1557);
  dir({ stage: 3, stageTime: 1, t: 1600 }, late);
  assert.equal(late.swarmAt, null, 'a new zone starts afresh');
  // The horde's damage, not the HP bar, says when a swarm has become deadly: without a revive, a hit that would take
  // all of max HP ends the stay at full HP. Enemy tuples: [i, x, z, vx, vz, hp, maxHp, radius, dmg, speed, flags, species].
  const foe = (dmg: number, flags = 0) => [0, 5, 5, 0, 0, 10, 10, 0.5, dmg, 3, flags, 19];
  const at = (dmg: number, o: Record<string, unknown> = {}) => snap({ stageCleared: true, bossSpawned: true, stageTime: 700, points: [point('portal', 8)], enemies: { count: 4, list: [foe(dmg), foe(dmg), foe(dmg), foe(dmg * 0.5), foe(1e6, 4)] }, shots: [], player: { ...snap({}).player, stats: { armor: 45 } }, ...o });
  assert.ok(Math.abs(hordeHit(at(100)) - 0.25) < 1e-9, 'the guardian\'s own damage is not the horde\'s (200 max HP, armor 45 halves a hit)');
  assert.ok(Math.abs(hordeHit(at(100, { shots: [[0, 0, 1, 0, 0.4, 400]] })) - 1) < 1e-9, 'a shot in the air counts');
  assert.ok(directiveFor(at(300), OT, newLife(), PLAN, true, [], w).holdPortal, 'three quarters of max HP a hit: stay');
  assert.deepEqual(directiveFor(at(420), OT, newLife(), PLAN, true, [], w), {}, 'a hit would take all of max HP: through the portal, at full HP');
  assert.ok(directiveFor(at(420), OT, newLife(), PLAN, false, [], w).holdPortal, 'the rule is the swarm\'s');
  const insured = newLife(); insured.revives = 1;
  assert.ok(directiveFor(at(4000), OT, insured, PLAN, true, [], w).holdPortal, 'with a revive held the stay goes on: the revive is the warning');
});

test('Overtime: fought by the portal, cashed on the HP bar, a spent revive or the last round; on the tide only where the plan says', () => {
  const w = world({}), portal = point('portal', 6), live = { ...OT, live: true, round: 3 };
  const dir = (s: Record<string, unknown>, ot: Record<string, unknown> = live, l = newLife()) => directiveFor(snap({ stage: 4, points: [portal], t: 104, ...s }), ot as never, l, BARE, false, [], w);
  const calm = dir({});
  assert.ok(calm.holdPortal && calm.leash && !calm.goto);
  assert.deepEqual(calm.leash, { x: 6, z: 0, r: BARE.leash });
  const cash = dir({ player: { ...snap({}).player, hp: 8 } });
  assert.deepEqual([cash.goto?.kind, cash.goto?.force, cash.goto?.interact], ['cash', true, true], 'under 5 % HP (plan-14)');
  // plan-14 cashes on 5 % of the bar where plan-13 cashed on 30 %: the bar is held lower for longer (docs/results.md).
  assert.equal(BARE.cashHp, 0.05);
  assert.ok(dir({ player: { ...snap({}).player, hp: 50 } }).leash, '25 % HP: on');
  const at30 = directiveFor(snap({ stage: 4, points: [portal], t: 104, player: { ...snap({}).player, hp: 50 } }), live as never, newLife(), planWith({ ...BARE, cashHp: 0.3 }), false, [], w);
  assert.equal(at30.goto?.kind, 'cash', 'cashHp 0.3: 25 % HP cashes, as plan-13 did');
  assert.ok(dir({ player: { ...snap({}).player, hp: 80 } }).leash, '40 % HP: on');
  assert.ok(dir({}, { ...live, round: 11, drain: 150 }).leash, 'the tide at three quarters of a bar a second: on');
  // plan-13: the tide alone never cashes (cashDrain 0, off): the bar is what counts. plan-12 cashed at a whole bar a
  // second, high HP or not, and lost about half a round (docs/results.md).
  assert.equal(BARE.cashDrain, 0);
  assert.ok(dir({}, { ...live, round: 21, drain: 600 }).leash, 'three bars a second with the bar full: on');
  const byTide = (ot: Record<string, unknown>) => directiveFor(snap({ stage: 4, points: [portal], t: 104 }), ot as never, newLife(), planWith({ ...BARE, cashDrain: 1 }), false, [], w);
  assert.equal(byTide({ ...live, round: 18, drain: 200 }).goto?.kind, 'cash', 'cashDrain 1: a whole bar a second cashes, as plan-12 did');
  assert.ok(byTide({ ...live, round: 11, drain: 150 }).leash, 'cashDrain 1: three quarters of a bar a second does not');
  assert.equal(dir({}, { ...live, round: BARE.cashAfterRound + 1 }).goto?.kind, 'cash');
  const revived = newLife(); dir({}, live, revived); revived.revivedAt = 110;
  assert.match(dir({ t: 111 }, live, revived).goto?.note ?? '', /a revive spent/);
  const committed = newLife(); dir({ player: { ...snap({}).player, hp: 8 } }, live, committed);
  assert.equal(dir({}, live, committed).goto?.kind, 'cash', 'once cashing, always: the bar reading high again does not call it off');
  // With `otLeash` the way back to the portal is an order beyond it (the brain's leash alone let seeds 1 and 23
  // drift 20 to 30 m away); inside it the fight goes on, and cashing still comes first.
  const held = bareWith({ otLeash: 3 }), heldDir = (s: Record<string, unknown>) => directiveFor(snap({ stage: 4, points: [portal], t: 104, ...s }), live as never, newLife(), held, false, [], w);
  assert.deepEqual([BARE.otLeash, PLAN.otLeash], [0, 3], 'the current plan fights Overtime within three metres of the portal');
  const far = heldDir({}).goto!;
  assert.deepEqual([far.kind, far.force, far.interact, far.reach < 3], ['stay', true, false, true]);
  const near = directiveFor(snap({ stage: 4, points: [point('portal', 2)], t: 104 }), live as never, newLife(), held, false, [], w);
  assert.ok(!near.goto && near.leash?.r === 3);
  assert.equal(heldDir({ player: { ...snap({}).player, hp: 8 } }).goto?.kind, 'cash');
  const rest = newLife();
  assert.ok(directiveFor(snap({ stage: 4, stageCleared: true, player: { ...snap({}).player, hp: 100 } }), OT, rest, BARE, false, [], w).holdPortal);
  assert.deepEqual(directiveFor(snap({ stage: 4, stageCleared: true, t: 200, player: { ...snap({}).player, hp: 100 } }), OT, rest, BARE, false, [], w), {});
});

test('answers: slot spins by price, restocks, seals from the list', () => {
  const obs = (kind: string, options: { id: string; data?: Record<string, unknown> }[], context: Record<string, unknown>, extras: Record<string, boolean>, s = snap({})) =>
    ({ phase: 'choice', snapshot: s, decision: { kind, method: kind, options: options.map((o) => ({ id: o.id, label: o.id, data: o.data ?? {} })), context }, mask: { options: options.map(() => true), extras } }) as never;
  const slots = (cost: number, gold: number) => choose(obs('slots', [{ id: 'spin' }], { cost, gold }, { leave: true }), ctx).action;
  assert.deepEqual(slots(40, 1000), { type: 'choice', option: 0 });
  assert.deepEqual(slots(140, 1000), { type: 'choice', extra: 'leave' });
  // The shop: what is worth holding first, then a new stock while it is cheap, then leave.
  const worthless = [...k.items.keys()].sort((a, b) => worthNow(a, snap({}), ctx) - worthNow(b, snap({}), ctx))[0];
  const stock = [{ id: 'twisted-spoon', data: { key: 'twisted-spoon', price: 100 } }, { id: worthless, data: { key: worthless, price: 80 } }];
  assert.deepEqual(choose(obs('shop', stock, { gold: 5000, rerollCost: 40 }, { reroll: true, leave: true }), ctx).action, { type: 'choice', option: 0 });
  const junk = [stock[1]];
  assert.deepEqual(choose(obs('shop', junk, { gold: 5000, rerollCost: 40 }, { reroll: true, leave: true }), ctx).action, { type: 'choice', extra: 'reroll' });
  assert.deepEqual(choose(obs('shop', junk, { gold: 5000, rerollCost: 900 }, { reroll: true, leave: true }), ctx).action, { type: 'choice', extra: 'leave' });
  // Seals: as many of the plan's list as are offered; a seal not on the list ("heal") is never put on.
  const subsets = (offers: string[]) => Array.from({ length: 1 << offers.length }, (_v, m) => offers.filter((_o, i) => m & (1 << i))).map((x) => ({ id: x.join('+') || 'none', data: { seals: x } }));
  const seal = (offers: string[], c = ctx) => { const o = subsets(offers); return o[(choose(obs('seals', o, {}, { decline: true }), c).action as { option: number }).option].id; };
  assert.equal(seal(['swift', 'clock', 'echo']), 'swift+clock+echo');
  assert.equal(seal(['swift', 'heal', 'echo']), 'swift+echo');
  assert.equal(seal(['heal']), 'none');
  assert.equal(seal(['swift', 'clock', 'echo'], { ...ctx, plan: planWith({ sealMax: [1] }) }), 'clock', 'one seal: the first of the list');
});

test('the spawn multiplier is estimated from the tier, what is held and the curses taken', () => {
  const s = snap({ diff: { enemyHp: 1.9, enemyDamage: 1.96, enemySpeed: 1.16, enemyAmount: 1.6 } });
  const st = (items: { key: string; count: number }[], vitamins: { key: string; level: number }[], pointsUsed: Record<string, number>) => ({ build: { items, vitamins }, pointsUsed }) as never;
  assert.ok(Math.abs(spawnEstimate(s, st([], [], {}), k, 0) - 1.6) < 1e-9);
  assert.ok(Math.abs(spawnEstimate(s, st([{ key: 'white-flute', count: 2 }], [], {}), k, 0) - 1.6 * 1.12 ** 2) < 1e-9);
  assert.ok(Math.abs(spawnEstimate(s, st([], [{ key: 'cursed', level: 5 }], { cursed: 1, greed: 1 }), k, 1) - 1.6 * 1.6 * 1.265 * 1.2 * 1.1025) < 1e-9);
});

test('Unown altars as an errand: at any distance before the swarm, stood in without a press, a sealed one left; the clock follows progress', () => {
  const P = bareWith({ builds: {}, errands: [...BARE.errands, 'altar'], errandProgress: 5 });
  const altar = (d: number, o: Record<string, unknown> = {}) => point('altar', d, { r: 6, tier: 0, charge: 0, sealed: false, ...o });
  const go = (pts: unknown[], swarm = false, s: Record<string, unknown> = {}, l = newLife(), plan = P) => errandFor(snap({ points: pts, ...s }), world({}), 1, swarm, l, plan);
  assert.equal(errandFor(snap({ points: [altar(30)] }), world({}), 1, false, newLife(), BARE), null, 'a plan that does not list altars');
  assert.ok(PLAN.errands.includes('altar') && PLAN.altarFromZone === 2, 'the current plan lists them, from zone 2');
  const far = go([altar(400)])!;
  assert.deepEqual([far.kind, far.x, far.interact, Math.round(far.reach * 10) / 10], ['errand', 400, false, 2.4], 'far beyond the loot range, inside the circle, nothing pressed');
  assert.match(far.note, /Unown altar \(400 m\)/);
  assert.match(go([altar(1, { tier: 3, charge: 0.4 })])!.note, /gold Unown altar \(40 % charged\)/);
  assert.equal(go([altar(30, { sealed: true }), altar(90)])?.x, 90, 'a sealed altar is passed over');
  assert.equal(go([altar(30)], true), null, 'not in a final swarm');
  const late = bareWith({ builds: {}, errands: [...BARE.errands, 'altar'], altarFromZone: 2 });
  assert.deepEqual([go([altar(30)], false, {}, newLife(), late), go([altar(30)], false, { stage: 2 }, newLife(), late)?.x], [null, 30], 'with altarFromZone 2: not in zone 1');
  assert.equal(go([altar(30), point('freechest', 20)])?.x, 20, 'the nearest errand first, whatever its kind');
  assert.equal(errandFor(snap({ points: [altar(30)] }), world({}), 0.5, false, newLife(), P), null, 'not while hurt');
  // The clock: a long walk that gets nearer is not given up, a walk that gets nowhere is, and charging counts as progress.
  // (One altar, at the same place throughout: only its distance and its charge change.)
  const at = (d: number, charge = 0) => [altar(50, { d, charge })];
  const l = newLife(), T = P.errandTimeout;
  assert.ok(go(at(300), false, { t: 100 }, l));
  assert.ok(go(at(200), false, { t: 100 + T - 1 }, l));
  assert.ok(go(at(60), false, { t: 100 + 2 * T - 2 }, l), 'twice the timeout, but 240 m nearer');
  assert.ok(go(at(3), false, { t: 100 + 3 * T - 3 }, l));
  assert.ok(go(at(3, 0.5), false, { t: 100 + 4 * T - 4 }, l), 'standing in it: the charge rises');
  assert.ok(go(at(3, 0.9), false, { t: 100 + 5 * T - 5 }, l));
  assert.ok(go(at(5, 0.9), false, { t: 100 + 5 * T }, l), 'a step back is not progress, and not yet the end');
  assert.equal(go(at(3, 0.9), false, { t: 100 + 6 * T }, l), null, 'no nearer and no more charged for the whole timeout: given up for the zone');
  assert.equal(go(at(3, 0.9), false, { t: 100 + 6 * T + 1 }, l), null);
  // Without the key the clock runs from the moment the errand was chosen, as it always did.
  const old = newLife(), Q = bareWith({ builds: {}, errands: [...BARE.errands, 'altar'] });
  assert.ok(go(at(300), false, { t: 100 }, old, Q));
  assert.ok(go(at(200), false, { t: 100 + T }, old, Q));
  assert.equal(go(at(60), false, { t: 100 + T + 1 }, old, Q), null);
});

test('blessings by worth: the stat change the direction values most, whatever its text', () => {
  const obs = (options: { id: string; mods: unknown[] }[], mask?: boolean[]) =>
    ({ phase: 'choice', snapshot: snap({}), decision: { kind: 'blessing', method: 'showBlessing', options: options.map((o) => ({ id: o.id, label: o.id, data: { mods: o.mods } })), context: {} }, mask: { options: mask ?? options.map(() => true), extras: {} } }) as never;
  const byWorth: ChooserContext = { ...ctx, plan: bareWith({ blessings: 'worth' }) };
  const offers = [{ id: '+42 max HP', mods: [{ stat: 'maxHp', add: 42 }] }, { id: '+25% damage', mods: [{ stat: 'damage', mul: 1.25 }] }, { id: '+32% experience', mods: [{ stat: 'xpGain', mul: 1.32 }] }];
  const pick = (c: ChooserContext, o = offers, m?: boolean[]) => o[(choose(obs(o, m), c).action as { option: number }).option].id;
  assert.equal(pick(byWorth), '+32% experience', 'experience is weighted above damage, and 42 HP is worth little');
  assert.equal(pick(byWorth, offers, [true, true, false]), '+25% damage', 'the mask is respected');
  assert.equal(pick(byWorth, [offers[0], { id: 'nothing', mods: [] }]), '+42 max HP');
  assert.match(choose(obs(offers), byWorth).reason, /worth \d/);
  assert.deepEqual([BARE.blessings, PLAN.blessings], ['text', 'worth'], 'the current plan takes blessings by worth');
});

test('rifts: an Incense is burned as soon as the game allows; the rift is entered, its waves called, its prizes opened, and left', () => {
  const on = bareWith({ rifts: true });
  const pt = (kind: string, d: number, used = false) => ({ kind, sub: '', x: d, z: 0, r: 2, used, cost: 0, d });
  const at = (rift: { inside: boolean; entrance: { x: number; z: number } | null }, over: Record<string, unknown> = {}) => snap({ rift, ...over });
  const outside = { inside: false, entrance: null };
  assert.equal(riftOrder(at(outside), { canOpen: true }, BARE), null, 'a plan without rifts opens none');
  assert.deepEqual([PLAN.rifts, PLAN.riftRevive, PLAN.relics], [true, true, 'rank'], 'the current plan opens them');
  assert.deepEqual(riftOrder(at(outside), { canOpen: true }, on), { incense: true });
  assert.equal(riftOrder(at(outside), { canOpen: false }, on), null, 'not while the game would refuse (no Incense, a guardian up, the sanctuary)');
  // riftRevive: no Incense is burned without a Max Revive in hand; an entrance that already stands is still walked into.
  const careful = bareWith({ rifts: true, riftRevive: true });
  assert.equal(BARE.riftRevive, false);
  assert.equal(riftOrder(at(outside), { canOpen: true }, careful, 0), null, 'no revive, no rift');
  assert.deepEqual(riftOrder(at(outside), { canOpen: true }, careful, 1), { incense: true });
  assert.deepEqual(riftOrder(at(outside), { canOpen: true }, on, 0), { incense: true }, 'without riftRevive the revives do not count');
  assert.ok(riftOrder(at({ inside: false, entrance: { x: 8, z: 0 } }), { canOpen: false }, careful, 0)?.directive?.goto, 'an open entrance is entered, revive or not');
  assert.equal(riftOrder(at(outside, { player: { ...snap({}).player, hp: 80 } }), { canOpen: true }, on), null, 'not under riftHp');
  // Nor under the plan's level (the snapshot's player is at level 20); an entrance already open is still entered.
  assert.deepEqual([BARE.riftLevel, PLAN.riftLevel], [0, 30], 'the current plan burns no Incense under level 30');
  const later = bareWith({ rifts: true, riftLevel: 21 });
  assert.deepEqual([riftOrder(at(outside), { canOpen: true }, later), riftOrder(at(outside), { canOpen: true }, bareWith({ rifts: true, riftLevel: 20 }))], [null, { incense: true }]);
  assert.ok(riftOrder(at({ inside: false, entrance: { x: 8, z: 0 } }), { canOpen: false }, later)?.directive?.goto);
  assert.deepEqual(riftOrder(at(outside, { player: { ...snap({}).player, hp: 80 } }), { canOpen: true }, bareWith({ rifts: true, riftHp: 0.3 })), { incense: true });
  // An entrance closes after 30 s: it comes before anything else, whatever the HP bar.
  const enter = riftOrder(at({ inside: false, entrance: { x: 8, z: 0 } }, { player: { ...snap({}).player, hp: 20 } }), { canOpen: false }, on);
  assert.deepEqual([enter?.directive?.goto?.x, enter?.directive?.goto?.interact, enter?.directive?.goto?.force, enter?.incense], [8, true, true, undefined]);
  // Inside: no way out yet, so the next wave is called whenever the game offers it and the brain fights.
  const inside = { inside: true, entrance: null };
  assert.deepEqual(riftOrder(at(inside), { canOpen: false }, on), { directive: { holdPortal: true }, press: true });
  // The Alpha has fallen: the prize balls first (the game refuses the portal's first press while one is unopened), then the portal.
  const won = riftOrder(at(inside, { points: [pt('portal', 5), pt('freechest', 9), pt('freechest', 3, true)] }), { canOpen: false }, on);
  assert.deepEqual([won?.directive?.goto?.x, won?.press], [9, undefined]);
  assert.match(String(won?.directive?.goto?.note), /prize/);
  const leave = riftOrder(at(inside, { points: [pt('portal', 5), pt('freechest', 3, true)] }), { canOpen: false }, on);
  assert.deepEqual([leave?.directive?.goto?.x, leave?.directive?.goto?.interact], [5, true]);
  assert.match(String(leave?.directive?.goto?.note), /leave the rift/);
  assert.deepEqual([BARE.rifts, BARE.relics], [false, 'first']);
});

test('relics by rank: rarity first, then what the stats are worth; with three held only a better one replaces the worst', () => {
  const rank = (key: string) => relicRank(key, k, mewtwo);
  assert.ok(rank('l-star') > rank('e-clock') && rank('e-clock') > rank('u-hourglass') && rank('u-hourglass') > rank('c-coin'), 'legendary above epic above uncommon above common');
  assert.equal(rank('no-such-relic'), -1);
  const obs = (offers: string[], held: string[], mask?: boolean[]) => {
    const full = held.length >= 3;
    const options = full ? offers.flatMap((key) => held.map((h, slot) => ({ id: `${key}@${slot}`, label: key, data: { key, replaces: h } }))) : offers.map((key) => ({ id: key, label: key, data: { key, replaces: null } }));
    return { phase: 'choice', snapshot: snap({}), decision: { kind: 'relic', method: 'relicChoice', options, context: { held } }, mask: { options: mask ?? options.map(() => true), extras: { decline: true } } } as never;
  };
  const ranked: ChooserContext = { ...ctx, plan: bareWith({ relics: 'rank' }) };
  const pick = (c: ChooserContext, offers: string[], held: string[], mask?: boolean[]) => { const a = choose(obs(offers, held, mask), c).action as { option?: number; extra?: string }; return a.extra ?? (obs(offers, held) as unknown as { decision: { options: { id: string }[] } }).decision.options[a.option!].id; };
  assert.equal(pick(ranked, ['c-coin', 'l-star', 'u-hourglass'], []), 'l-star');
  assert.equal(pick(ranked, ['c-coin', 'l-star', 'u-hourglass'], [], [true, false, true]), 'u-hourglass', 'the mask is respected');
  const first = { ...ctx, plan: BARE };
  assert.equal(pick(first, ['c-coin', 'l-star'], []), 'c-coin', 'a plan that takes the first');
  // Three held: the legendary takes the place of the common one (slot 1), and nothing takes the place of a legendary for less.
  assert.equal(pick(ranked, ['l-star'], ['e-clock', 'c-coin', 'u-hourglass']), 'l-star@1');
  assert.equal(pick(ranked, ['c-coin', 'u-hourglass'], ['l-star', 'l-abyss', 'e-clock']), 'decline');
  assert.equal(pick(first, ['l-star'], ['e-clock', 'c-coin', 'u-hourglass']), 'decline', 'and keeps its three');
});

test('items by phase: from the plan\'s zone and second on they are valued by its late direction', () => {
  const late = planWith({ directionLate: 'overtime-1', directionLateFrom: [3, 120] });
  const at = (stage: number, stageTime: number) => snap({ stage, stageTime });
  assert.equal(directionNow(at(4, 0), PLAN), DIRECTION, 'the current plan has one direction');
  assert.deepEqual([directionNow(at(2, 900), late), directionNow(at(3, 119), late), directionNow(at(3, 120), late), directionNow(at(4, 0), late)].map((d) => d.version), ['luck-experience-1', 'luck-experience-1', 'overtime-1', 'overtime-1']);
  assert.throws(() => directionNow(at(4, 0), planWith({ directionLate: 'no-such' })), /no-such/);
  // What changes hands: an Assault Vest (+12 % max HP) overtakes a Lucky Egg (+15 % experience) and a Big Root gains.
  const c = (plan: typeof PLAN): ChooserContext => ({ ...ctx, plan });
  const w = (key: string, stage: number, plan: typeof PLAN) => worthNow(key, at(stage, 500), c(plan));
  assert.ok(w('assault-vest', 2, late) < w('lucky-egg', 2, late), 'while the run farms, experience first');
  assert.ok(w('assault-vest', 3, late) > w('lucky-egg', 3, late), 'in the late phase, max HP first');
  assert.ok(w('big-root', 3, late) > w('big-root', 2, late) && w('comet-shard', 3, late) < w('comet-shard', 2, late));
  assert.equal(w('assault-vest', 3, PLAN), w('assault-vest', 2, PLAN), 'the current plan values an item the same all run');
  assert.ok(DIRECTION_LATE.mul.damage === DIRECTION.mul.damage && DIRECTION_LATE.mul.maxHp > DIRECTION.mul.maxHp);
});

test('the dojo: the trial of the highest belt the plan takes, the blessing worth most, and where the trial is played', () => {
  const on = planWith({ dojo: { statue: 3, circle: 2, wave: 3 } });
  assert.deepEqual(PLAN.dojo, {}, 'the current plan enters no dojo');
  const trials = (list: [string, number][], mask?: boolean[]) => ({
    phase: 'choice', snapshot: snap({}),
    decision: { kind: 'dojo', method: 'showDojo', options: list.map(([key, belt]) => ({ id: `${key}:${belt}`, label: `${key} (belt ${belt})`, data: { key, belt } })), context: {} },
    mask: { options: mask ?? list.map(() => true), extras: { decline: true } },
  }) as never;
  const taken = (c: ChooserContext, list: [string, number][], mask?: boolean[]) => { const a = choose(trials(list, mask), c).action as { option?: number; extra?: string }; return a.extra ?? list[a.option!].join(':'); };
  const with_ = { ...ctx, plan: on };
  assert.equal(taken(with_, [['rush', 1], ['circle', 2], ['statue', 3]]), 'statue:3', 'the highest belt among the trials the plan takes');
  assert.equal(taken(with_, [['statue', 1], ['chain', 2], ['circle', 3]]), 'statue:1', 'circle is taken to belt 2 only, chain never');
  assert.equal(taken(with_, [['rush', 1], ['chain', 2], ['untouched', 3]]), 'decline', 'none of them: the dojo is left');
  assert.equal(taken(with_, [['wave', 1], ['circle', 2], ['statue', 3]], [true, true, false]), 'circle:2', 'the mask is respected');
  assert.equal(taken(ctx, [['statue', 1], ['circle', 2], ['wave', 3]]), 'decline', 'the current plan leaves every dojo');

  // The prize: the blessing worth most to the build, of the ones the belt offers.
  const prizes = (labels: [string, StatMod][]) => ({
    phase: 'choice', snapshot: snap({}),
    decision: { kind: 'dojoPrize', method: 'showDojo', options: labels.map(([label, mod]) => ({ id: mod.stat, label, data: { label, mods: [mod] } })), context: {} },
    mask: { options: labels.map(() => true), extras: { decline: true } },
  }) as never;
  const prize = choose(prizes([['+42 max HP', { stat: 'maxHp', add: 42 }], ['+32% experience', { stat: 'xpGain', mul: 1.32 }], ['+17% speed', { stat: 'moveSpeed', mul: 1.17 }]]), with_);
  assert.deepEqual(prize.action, { type: 'choice', option: 1 });
  assert.match(prize.reason, /\+32% experience \(the plan's prize\)/);
  assert.deepEqual(PLAN.dojoPrize, ['critDamage', 'xpGain'], 'the owner: crit damage first');
  const crit = choose(prizes([['+32% experience', { stat: 'xpGain', mul: 1.32 }], ['+42% crit damage', { stat: 'critDamage', add: 0.42 }]]), with_);
  assert.deepEqual(crit.action, { type: 'choice', option: 1 });
  // A list the belt does not offer: the blessing worth most to the build.
  const byWorth = choose(prizes([['+42 max HP', { stat: 'maxHp', add: 42 }], ['+38% special damage', { stat: 'special', mul: 1.38 }]]), { ...ctx, plan: planWith({ dojo: { statue: 3 }, dojoPrize: ['luck'] }) });
  assert.match(byWorth.reason, /worth \d/);
  // The dojo is an errand only once the guardian has fallen and the build is killing well: an enemy lives a fifth of a
  // second or less (the enemies alive over the KOs a second of the last ten seconds).
  const killing = (alive: number, perSecond: number) => { const l = newLife(); for (let t = 90; t <= 100; t++) noteKos(l, { t, kills: 5000 + (t - 90) * perSecond }); return { l, s: { t: 100, kills: 5000 + 10 * perSecond, enemies: { count: alive } } }; };
  const fast = killing(30, 300), slow = killing(300, 300), none = killing(40, 0);
  assert.equal(hordeLife(fast.l, fast.s), 0.1);
  assert.equal(hordeLife(slow.l, slow.s), 1);
  assert.equal(hordeLife(none.l, none.s), Infinity, 'nothing dies');
  assert.equal(hordeLife(newLife(), { t: 100, kills: 0, enemies: { count: 0 } }), Infinity, 'nothing seen yet');
  assert.ok(fast.l.koLog.length <= 11, 'only the window is kept');
  const dojoAt = (cleared: boolean, k = fast, p = planWith({ dojo: { statue: 3 }, errands: [...PLAN.errands, 'dojo'] })) => errandFor(snap({ ...k.s, stageCleared: cleared, bossSpawned: cleared, points: [point('dojo', 20)], enemies: { ...snap({}).enemies, count: k.s.enemies.count } }), world({}), 1, false, k.l, p) !== null;
  assert.deepEqual([dojoAt(false), dojoAt(true)], [false, true]);
  assert.equal(dojoAt(true, slow), false, 'not while the horde outlives a fifth of a second');
  assert.equal(dojoAt(true, slow, planWith({ dojo: { statue: 3 }, dojoHordeLife: 2, errands: [...PLAN.errands, 'dojo'] })), true, 'the threshold is the plan\'s');
  assert.equal(dojoAt(true, fast, planWith({ errands: [...PLAN.errands, 'dojo'] })), false, 'a plan that takes no trial walks to no dojo');

  // While a trial is played.
  assert.equal(dojoOrder(null), null);
  const trial = (over: Record<string, unknown>) => ({ key: 'rush', belt: 1, timeLeft: 20, progress: 3, goal: 40, area: null, graceLeft: 0, holdFrac: 0, fighters: 0, nearestFighter: null, ...over }) as never;
  assert.deepEqual(dojoOrder(trial({})), { holdPortal: true }, 'rush is the fighting the player does anyway');
  assert.deepEqual(dojoOrder(trial({ key: 'statue', area: { x: 5, z: -3, radius: 3 } }), { x: 5, z: -2.5 }), { holdPortal: true, leash: { x: 5, z: -3, r: 0.99 } });
  assert.equal(dojoOrder(trial({ key: 'statue', area: { x: 5, z: -3, radius: 3 } }), { x: 5, z: -1.5 })?.goto?.force, true, 'the stance is narrower: back in past a third of its radius');
  assert.deepEqual(dojoOrder(trial({ key: 'circle', area: { x: 5, z: -3, radius: 8.5 } }), { x: 8, z: -3 })?.leash, { x: 5, z: -3, r: 4.25 });
  // Past half the radius it is walked back before anything else: a ball on the ground does not take it out.
  const back = dojoOrder(trial({ key: 'circle', area: { x: 5, z: -3, radius: 8.5 } }), { x: 10, z: -3 })!;
  assert.deepEqual([back.goto?.x, back.goto?.z, back.goto?.force, back.goto?.interact, back.leash], [5, -3, true, false, undefined]);
  assert.match(back.goto!.note, /back into the dojo's circle \(5\.0 m out of 8\.5\)/);
  const race = dojoOrder(trial({ key: 'race', area: { x: 30, z: 4, radius: 0 } }))!.goto!;
  assert.deepEqual([race.x, race.z, race.force, race.interact], [30, 4, true, false]);
  const chain = dojoOrder(trial({ key: 'chain', fighters: 2, nearestFighter: { x: -9, z: 2 } }))!.goto!;
  assert.deepEqual([chain.x, chain.z, chain.force], [-9, 2, true], 'a fighter has to fall every few seconds: before everything');
  assert.equal(dojoOrder(trial({ key: 'elites', fighters: 1, nearestFighter: { x: -9, z: 2 } }))!.goto!.force, false);
  assert.deepEqual(dojoOrder(trial({ key: 'wave', fighters: 0, nearestFighter: null })), { holdPortal: true }, 'no fighter is up yet');
});

test('the godroll: once luck is there a vitamin is forgotten at Hypno, once, and its levels are taken again on legendary cards', () => {
  const G = bareWith({ godroll: { luck: 450, vitamins: ['cursed', 'super-lure', 'nugget', 'exp-candy'] } });
  assert.deepEqual([PLAN.godroll?.luck, PLAN.godroll?.sink, PLAN.godroll?.keep], [450, 'nugget', 0], 'the current plan godrolls with a sink (the next test)');
  const held = { 'exp-candy': 12, cursed: 12, 'super-lure': 12, nugget: 12, 'star-piece-v': 12 };
  const at = (luck: number, over: Record<string, unknown> = {}, vitamins: Record<string, number> = held) => snap({ ...over, player: { ...snap({}).player, vitamins, stats: { luck } } });
  const memo = (...done: string[]) => ({ banished: new Set<string>(), lessonZone: 0, godrolled: new Set(done) });

  // What is due: nothing under the plan's luck, the plan's vitamins in its order at it, never one already forgotten,
  // never one that is not held, and nothing once the final stage's vitamins have their turn.
  assert.deepEqual(godrollDue(at(449), G, memo()), []);
  assert.deepEqual(godrollDue(at(450), G, memo()), ['cursed', 'super-lure', 'nugget', 'exp-candy']);
  assert.deepEqual(godrollDue(at(900), G, memo('cursed', 'nugget')), ['super-lure', 'exp-candy']);
  assert.deepEqual(godrollDue(at(900, {}, { cursed: 12 }), G, memo()), ['cursed']);
  assert.deepEqual(godrollDue(at(900, { stage: 3, stageTime: 800 }), G, memo()), [], 'the final stage forgets them for good');
  assert.deepEqual(godrollDue(at(900), BARE, memo()), []);

  // Hypno: walked to while one is due, and each is forgotten in turn.
  const hypno = [point('hypno', 300)];
  const errand = (s: Snapshot, done: string[] = []) => { const l = newLife(); l.memo = memo(...done); return errandFor({ ...s, points: hypno, stageCleared: true } as Snapshot, world({}), 1, false, l, G) !== null; };
  assert.deepEqual([errand(at(449)), errand(at(450)), errand(at(900), ['cursed', 'super-lure', 'nugget', 'exp-candy'])], [false, true, false]);
  const forget = (s: Snapshot, done: string[] = []) => {
    const options = Object.keys(held).map((key) => ({ id: `vitamin:${key}`, label: `forget ${key}`, data: { what: 'vitamin', key, level: 12 } }));
    const c = choose({ phase: 'choice', snapshot: s, decision: { kind: 'forget', method: 'showForget', options, context: { lessonReady: false } }, mask: { options: options.map(() => true), extras: { leave: true } } } as never, { ...ctx, plan: G, memo: memo(...done) });
    return 'extra' in c.action ? c.action.extra : options[c.action.option].data.key;
  };
  assert.equal(forget(at(449)), 'leave');
  assert.equal(forget(at(600)), 'exp-candy', 'the first of the dialog\'s vitamins that is due');
  assert.equal(forget(at(600), ['exp-candy', 'cursed', 'super-lure']), 'nugget');
  assert.equal(forget(at(600), ['exp-candy', 'cursed', 'super-lure', 'nugget']), 'leave', 'the luck vitamin is not of the list');

  // Level-ups afterwards: a legendary card of a forgotten vitamin comes before everything, the plan's first vitamin
  // first; a lesser card scores under the refresh line, and the last of the list highest among them.
  const during: ChooserContext = { ...ctx, plan: G, memo: memo('cursed', 'exp-candy') };
  const card = (vit: string, rarity: number, c = during, kind = 'upVit') => scoreLevelUp(offer({ kind, vit, rarity }), at(600), c);
  assert.ok(card('cursed', 4).score > card('exp-candy', 4).score && card('exp-candy', 4).score >= 95);
  assert.match(card('cursed', 4).why, /a legendary level of the godroll/);
  assert.ok(card('cursed', 3).score < G.rerollBelow && card('exp-candy', 3).score < G.rerollBelow, 'an epic card is refreshed');
  assert.ok(card('exp-candy', 3).score > card('cursed', 3).score, 'forced to take one, the last of the list takes it');
  assert.ok(card('cursed', 2).score < G.skipBelow && card('exp-candy', 0).score < G.skipBelow, 'a rare or lesser card is skipped');
  // The first card of a forgotten vitamin is taken whatever its rarity, before a legendary level of another; and
  // while one is out, no other vitamin is taken into its slot (seed 5 of batch 109: Protein took Cursed Incense's).
  const out = (kind: string, vit: string, rarity: number, vitamins: Record<string, number>) => scoreLevelUp(offer({ kind, vit, rarity }), at(600, {}, vitamins), during);
  const gone = { 'star-piece-v': 12, 'super-lure': 12, nugget: 12 };
  assert.ok(out('newVit', 'cursed', 0, gone).score > out('upVit', 'exp-candy', 4, gone).score, 'back into its slot before anything');
  assert.ok(out('newVit', 'cursed', 0, gone).score > out('newVit', 'exp-candy', 4, gone).score, "the plan's first vitamin first");
  assert.ok(out('newVit', 'protein', 4, gone).score < out('upVit', 'exp-candy', 0, { ...gone, 'exp-candy': 3 }).score, 'no other vitamin into the open slot');
  assert.match(out('newVit', 'protein', 4, gone).why, /owed to cursed/);
  assert.equal(out('newVit', 'protein', 2, { ...gone, cursed: 1, 'exp-candy': 1 }).score, scoreLevelUp(offer({ kind: 'newVit', vit: 'protein', rarity: 2 }), at(600, {}, { ...gone, cursed: 1, 'exp-candy': 1 }), { ...ctx, plan: G }).score, 'judged as before once all are held again');
  // Until the first vitamin is forgotten the plan's last refreshes and skips are kept for the godroll.
  const weak = (rerolls: number, skips: number, c: ChooserContext) => { const a = choose({ phase: 'choice', snapshot: at(100), decision: { kind: 'levelup', method: 'showLevelUp', options: [offer({ kind: 'newVit', vit: 'iron', rarity: 0 })], context: { rerolls, skips, banishes: 0 } }, mask: { options: [true], extras: { refresh: rerolls > 0, skip: skips > 0 } } } as never, c).action as { extra?: string; option?: number }; return a.extra ?? 'take'; };
  const keeping: ChooserContext = { ...ctx, plan: bareWith({ godroll: { luck: 450, vitamins: ['cursed'], keep: 6 } }), memo: memo() };
  assert.deepEqual([weak(9, 9, keeping), weak(6, 9, keeping), weak(6, 6, keeping), weak(6, 6, ctx)], ['refresh', 'skip', 'take', 'refresh']);
  assert.equal(weak(6, 6, { ...keeping, memo: memo('cursed') }), 'refresh', 'once the godroll has begun they are its own');
  // A vitamin of the list that was not forgotten (luck not there yet), and the luck vitamin, are judged as before.
  const before: ChooserContext = { ...ctx, plan: G, memo: memo() };
  assert.equal(card('cursed', 1, before).score, scoreLevelUp(offer({ kind: 'upVit', vit: 'cursed', rarity: 1 }), at(600), ctx).score);
  assert.equal(card('star-piece-v', 1).score, scoreLevelUp(offer({ kind: 'upVit', vit: 'star-piece-v', rarity: 1 }), at(600), ctx).score);
});

test('skips for the final stage: the plan holds some back until its final vitamins have their turn', () => {
  assert.deepEqual([BARE.finalSkips, PLAN.finalSkips], [0, 4], 'the current plan holds four back');
  const P = bareWith({ finalSkips: 4 });
  // An offer of one vitamin the plan does not want: skipped while a skip may be spent, taken otherwise.
  const weak = (skips: number, plan: typeof BARE, over: Record<string, unknown> = {}) => {
    const a = choose({ phase: 'choice', snapshot: snap(over), decision: { kind: 'levelup', method: 'showLevelUp', options: [offer({ kind: 'newVit', vit: 'iron', rarity: 0 })], context: { rerolls: 0, skips, banishes: 0 } }, mask: { options: [true], extras: { refresh: false, skip: skips > 0 } } } as never, { ...ctx, plan }).action as { extra?: string };
    return a.extra ?? 'take';
  };
  assert.deepEqual([weak(5, P), weak(4, P), weak(1, P), weak(4, BARE)], ['skip', 'take', 'take', 'skip']);
  const final = { stage: BARE.swapZone, stageTime: BARE.swapAtSec };
  assert.deepEqual([weak(4, P, final), weak(1, P, final), weak(0, P, final)], ['skip', 'skip', 'take'], 'in the final stage they are spent');
});

test('the final swap with a vitamin held back: Hypno forgets it once the others of the final stage are in place', () => {
  assert.deepEqual([PLAN.swapHold, PLAN.swapHoldSec], [[], 150], 'the current plan holds none back');
  const P = planWith({ swapHold: ['exp-candy'] });
  const farm = { 'exp-candy': 12, cursed: 12, 'super-lure': 12, nugget: 12, 'star-piece-v': 12 };
  const at = (vitamins: Record<string, number>, sec = PLAN.swapAtSec, stage = PLAN.swapZone) => snap({ stage, stageTime: sec, player: { ...snap({}).player, vitamins, vitaminSlots: 5 } });
  assert.deepEqual(swapDue(at(farm, PLAN.swapAtSec - 1), P), [], 'not before the final stage');
  assert.deepEqual(swapDue(at(farm), PLAN), Object.keys(farm), 'without a hold: all at once');
  assert.deepEqual(swapDue(at(farm), P), ['cursed', 'super-lure', 'nugget', 'star-piece-v']);
  const four = { calcium: 12, 'hp-up': 12, ether: 12, stardust: 12 };
  assert.deepEqual(swapDue(at({ 'exp-candy': 12, calcium: 12, 'hp-up': 3 }), P), [], 'the others are still being levelled');
  assert.deepEqual(swapDue(at({ 'exp-candy': 12, ...four, stardust: 11 }), P), []);
  assert.deepEqual(swapDue(at({ 'exp-candy': 12, calcium: 12, 'hp-up': 12, ether: 12, iron: 2 }), P), ['iron'], 'a stray taken meanwhile goes at once');
  assert.deepEqual(swapDue(at({ 'exp-candy': 12, ...four }), P), ['exp-candy'], 'the four others are at the top level');
  assert.deepEqual(swapDue(at({ 'exp-candy': 12, calcium: 12 }, PLAN.swapAtSec + P.swapHoldSec), P), ['exp-candy'], 'its time is up');
  assert.deepEqual(swapDue(at({ 'exp-candy': 12, calcium: 12 }, 10, PLAN.swapZone + 1), P), ['exp-candy'], 'nor in a later zone');
  assert.deepEqual([swapWaiting(at(farm), P), swapWaiting(at(farm), PLAN), swapWaiting(at(four), P), swapWaiting(at(farm, PLAN.swapAtSec + P.swapHoldSec), P)], [true, false, false, false]);

  // Hypno: the others are forgotten, the one held back is left; he is left with it and visited again when it is due.
  const forget = (vitamins: Record<string, number>, plan = P) => {
    const options = Object.keys(vitamins).map((key) => ({ id: `vitamin:${key}`, label: `forget ${key}`, data: { what: 'vitamin', key, level: vitamins[key] } }));
    const c = choose({ phase: 'choice', snapshot: at(vitamins), decision: { kind: 'forget', method: 'showForget', options, context: { lessonReady: false } }, mask: { options: options.map(() => true), extras: { leave: true } } } as never, { ...ctx, plan });
    return 'extra' in c.action ? c.action.extra : options[c.action.option].data.key;
  };
  assert.deepEqual([forget(farm), forget(farm, PLAN), forget({ 'exp-candy': 12, calcium: 4 }), forget({ 'exp-candy': 12, ...four })], ['cursed', 'exp-candy', 'leave', 'exp-candy']);
  const errand = (vitamins: Record<string, number>) => errandFor({ ...at(vitamins), points: [point('hypno', 300)], stageCleared: true } as Snapshot, world({}), 1, false, newLife(), P) !== null;
  assert.deepEqual([errand(farm), errand({ 'exp-candy': 12, calcium: 4 }), errand({ 'exp-candy': 12, ...four })], [true, false, true]);
});

test('the godroll with a sink: the target takes legendary cards only, the sink takes the rest and is emptied again', () => {
  const G = planWith({ godroll: { luck: 450, vitamins: ['cursed', 'super-lure', 'exp-candy'], sink: 'exp-candy', sinkAt: 6, startBy: 420, refillBy: 600 } });
  // With a sink its thresholds are the plan's: none has a value of its own in the rules.
  assert.throws(() => planWith({ godroll: { luck: 450, vitamins: ['cursed'], sink: 'nugget', sinkAt: 6, refillBy: 600 } }), /a sink and no "startBy"/);
  assert.equal(PLAN.hypnoStay, 6);
  const full = { 'exp-candy': 12, cursed: 12, 'super-lure': 12, 'star-piece-v': 12 };
  const at = (vitamins: Record<string, number>, over: Record<string, unknown> = {}) => snap({ stageTime: 100, ...over, player: { ...snap({}).player, vitamins, vitaminSlots: 5, stats: { luck: 600 } } });
  const memo = (done: string[], more: Record<string, unknown> = {}) => ({ banished: new Set<string>(), lessonZone: 0, godrolled: new Set(done), ...more });
  const begun = (done: string[], more: Record<string, unknown> = {}) => memo(done, { godrollTop: 12, ...more });

  // What is forgotten: the first target with the sink; the sink again once it is filling up while the target is
  // short of its levels; the next target when the first has them all; the sink a last time at the end.
  assert.equal(godrollTarget(at(full), G, memo([])), 'cursed');
  assert.deepEqual(godrollDue(at(full), G, memo([])), ['cursed', 'exp-candy']);
  assert.deepEqual(godrollDue(at(full, { stageTime: 500 }), G, memo([])), [], 'a target is not begun late in the zone');
  assert.deepEqual(godrollDue(at({ ...full, cursed: 3, 'exp-candy': 4 }), G, begun(['cursed'])), [], 'the sink has room');
  assert.deepEqual(godrollDue(at({ ...full, cursed: 3, 'exp-candy': 7 }), G, begun(['cursed'])), ['exp-candy']);
  assert.deepEqual(godrollDue(at({ ...full, cursed: 3, 'exp-candy': 7 }, { stageTime: 500 }), G, begun(['cursed'])), ['exp-candy'], 'a target begun is gone on with until the swarm');
  assert.deepEqual(godrollDue(at({ ...full, cursed: 3, 'exp-candy': 7 }, { stageTime: 640 }), G, begun(['cursed'])), [], 'the swarm is not left for Hypno');
  assert.equal(godrollTarget(at({ ...full, 'exp-candy': 5 }), G, begun(['cursed'])), 'super-lure');
  assert.deepEqual(godrollDue(at({ ...full, 'exp-candy': 5 }), G, begun(['cursed'])), ['super-lure']);
  assert.equal(godrollTarget(at({ ...full, 'exp-candy': 5 }), G, begun(['cursed', 'super-lure'])), null);
  assert.deepEqual(godrollDue(at({ ...full, 'exp-candy': 5 }), G, begun(['cursed', 'super-lure'])), ['exp-candy'], "the sink's last forget");
  assert.deepEqual(godrollDue(at({ ...full, 'exp-candy': 5 }), G, begun(['cursed', 'super-lure', 'exp-candy'], { sinkDone: true })), []);
  assert.deepEqual(godrollDue(snap({ player: { ...snap({}).player, vitamins: full, stats: { luck: 300 } } }), G, memo([])), [], "not under the plan's luck");

  // While there is work for Hypno in the zone, a cleared zone is played at his side, the swarm included up to
  // the plan's second; with nothing left for him, at the portal as before.
  const cleared = (s: Snapshot, done: string[], more: Record<string, unknown> = {}) => { const l = newLife(); l.memo = begun(done, more) as never; return directiveFor({ ...s, stageCleared: true, points: [point('hypno', 40), { ...point('portal', 10), z: 5 }] } as Snapshot, OT, l, G, s.stageTime >= 600, [], world({})); };
  const walk = cleared(at({ ...full, cursed: 3, 'exp-candy': 2 }), ['cursed']).goto!;
  assert.deepEqual([walk.kind, walk.force, walk.interact], ['stay', true, false]);
  assert.match(walk.note, /Hypno's side/);
  assert.ok(godrollLive(at(full), G, memo([])) && godrollLive(at({ ...full, 'exp-candy': 5 }), G, begun(['cursed', 'super-lure'])));
  assert.ok(!godrollLive(at({ ...full, cursed: 3 }, { stageTime: 640 }), G, begun(['cursed'])) && !godrollLive(at(full, { stageTime: 500 }), G, memo([])));
  assert.ok(!godrollLive(at(full), G, begun(['cursed', 'super-lure', 'exp-candy'], { sinkDone: true })));
  const swarmG = planWith({ godroll: { ...G.godroll!, startBy: 840, refillBy: 900 } });
  assert.ok(godrollLive(at({ ...full, cursed: 3 }, { stageTime: 640 }), swarmG, begun(['cursed'])) && !godrollLive(at({ ...full, cursed: 3 }, { stageTime: 910 }), swarmG, begun(['cursed'])));
  const done = cleared(at(full, { stageTime: 640 }), ['cursed', 'super-lure', 'exp-candy'], { sinkDone: true });
  assert.ok(done.goto?.kind !== 'stay' || /portal/.test(done.goto.note));

  // Level-ups while the target is short of its levels.
  const live: ChooserContext = { ...ctx, plan: G, memo: begun(['cursed']) };
  const card = (kind: string, vit: string, rarity: number, vitamins: Record<string, number>, c = live) => scoreLevelUp(offer({ kind, vit, rarity }), at(vitamins), c);
  const mid = { ...full, cursed: 3, 'exp-candy': 2 };
  assert.ok(card('upVit', 'cursed', 4, mid).score > card('upVit', 'exp-candy', 4, mid).score, 'a legendary card goes to the target');
  assert.ok(card('upVit', 'exp-candy', 0, mid).score > card('upVit', 'cursed', 3, mid).score, 'any other level goes to the sink');
  assert.ok(card('upVit', 'exp-candy', 0, mid).score >= G.rerollBelow, 'without a refresh or a skip');
  assert.match(card('upVit', 'exp-candy', 0, mid).why, /takes the level the godroll's target does not/);
  const gone = { 'star-piece-v': 12, 'super-lure': 12 };
  assert.ok(card('newVit', 'cursed', 0, gone).score > card('newVit', 'exp-candy', 4, gone).score && card('newVit', 'exp-candy', 0, gone).score >= G.rerollBelow, 'the target first, the sink at once too');
  // Any vitamin is taken into an open slot to take the spare levels (the offers there are drawn from all of them,
  // and waiting costs a refresh or a skip each time), the plan's sink before another; but the last open slot is
  // the target's while it is out.
  assert.ok(card('newVit', 'protein', 0, gone).score >= G.rerollBelow && card('newVit', 'exp-candy', 0, gone).score > card('newVit', 'protein', 0, gone).score);
  assert.ok(card('newVit', 'protein', 4, { ...gone, nugget: 12, calcium: 2 }).score < G.skipBelow, 'the last open slot is kept for the target');
  assert.ok(card('newVit', 'protein', 0, { ...gone, nugget: 12, cursed: 2 }).score >= G.rerollBelow, 'with the target back, the last slot takes a filler');
  assert.ok(card('upVit', 'calcium', 0, { ...gone, nugget: 12, cursed: 2, calcium: 3 }).score > card('upVit', 'cursed', 3, { ...gone, nugget: 12, cursed: 2, calcium: 3 }).score, 'a stray takes the level as the sink would');
  // A stray is emptied like the sink; with the target out and every slot taken, the fullest filler makes room; at
  // the end the strays go and the sink has its last forget, then comes back on its first card and nothing else does.
  assert.deepEqual(godrollDue(at({ ...gone, nugget: 12, cursed: 2, calcium: 6 }), G, begun(['cursed'])), ['calcium']);
  assert.deepEqual(godrollDue(at({ ...gone, nugget: 12, calcium: 2, 'exp-candy': 4 }), G, begun(['cursed'])), ['exp-candy']);
  assert.deepEqual(godrollDue(at({ ...full, calcium: 1 }), G, begun(['cursed', 'super-lure'])), ['calcium', 'exp-candy']);
  // A target that is not held and was never forgotten is passed over (seed 27 of batch 126 stopped there, its sink
  // out of its slot for the rest of the run); and with no target under way the strays go, whenever they were taken
  // (seed 12 held Iron and Super Potion where the plan wants Cursed Incense and Super Lure).
  const noLure = { 'star-piece-v': 12, cursed: 12, nugget: 12, 'exp-candy': 4, 'hp-up': 3 };
  assert.equal(godrollTarget(at(noLure), G, begun(['cursed'])), null);
  assert.deepEqual(godrollDue(at(noLure), G, begun(['cursed'])), ['hp-up', 'exp-candy']);
  assert.deepEqual(godrollDue(at({ ...full, 'exp-candy': 3, calcium: 2 }, { stageTime: 500 }), G, begun(['cursed'])), ['calcium'], 'too late for the next target: the stray still goes');
  assert.deepEqual(godrollDue(at({ 'star-piece-v': 12, nugget: 12, 'exp-candy': 12, iron: 12, 'super-potion': 12 }), G, memo([])), ['iron', 'super-potion']);
  assert.ok(godrollLive(at({ 'star-piece-v': 12, nugget: 12, 'exp-candy': 12, iron: 12, 'super-potion': 12 }), G, memo([])));
  const tidy: ChooserContext = { ...ctx, plan: G, memo: begun(['cursed', 'super-lure']) };
  assert.ok(card('newVit', 'exp-candy', 0, { ...gone, cursed: 12, nugget: 12 }, tidy).score > 100 && card('newVit', 'protein', 4, { ...gone, cursed: 12, nugget: 12 }, tidy).score < G.skipBelow);
  assert.ok(godrollLive(at({ ...full, calcium: 1 }), G, begun(['cursed', 'super-lure', 'exp-candy'], { sinkDone: true })), 'a stray is still to be forgotten');
  // The next target waits for Hypno: until then the sink is a vitamin like any other.
  assert.equal(card('upVit', 'exp-candy', 1, { ...full, 'exp-candy': 5 }).score, scoreLevelUp(offer({ kind: 'upVit', vit: 'exp-candy', rarity: 1 }), at({ ...full, 'exp-candy': 5 }), ctx).score);
  // After its last forget the sink is levelled as a vitamin of the godroll without one: legendary first, a lesser card refreshed.
  const last: ChooserContext = { ...ctx, plan: G, memo: begun(['cursed', 'super-lure', 'exp-candy'], { sinkDone: true }) };
  assert.ok(card('newVit', 'exp-candy', 0, { ...full, 'exp-candy': 0 }, last).score > 100);
  assert.ok(card('upVit', 'exp-candy', 4, { ...full, 'exp-candy': 3 }, last).score >= 95 && card('upVit', 'exp-candy', 3, { ...full, 'exp-candy': 3 }, last).score < G.rerollBelow);
});

test('the guide\'s smaller rules: blessings by the plan\'s order, relics at sight, altars after the Comet Shards, the slot machine at 300 luck', () => {
  // Blessings: the first stat of the order that is offered; of two cards of one stat the higher rarity; else by worth.
  const order = bareWith({ blessings: 'order', blessingOrder: ['critDamage', 'special', 'physical', 'damage', 'eliteDamage', 'xpGain', 'area', 'maxHp'] });
  const bless = (cards: [string, StatMod, number][], p = order, mask?: boolean[]) => {
    const options = cards.map(([label, mod, rarity]) => ({ id: label, label, data: { label, mods: [mod], rarity } }));
    const c = choose({ phase: 'choice', snapshot: snap({}), decision: { kind: 'blessing', method: 'showBlessing', options, context: {} }, mask: { options: mask ?? options.map(() => true), extras: {} } } as never, { ...ctx, plan: p });
    return { pick: options[(c.action as { option: number }).option].label, why: c.reason };
  };
  const luck: [string, StatMod, number] = ['+32 luck', { stat: 'luck', add: 32 }, 4], xp: [string, StatMod, number] = ['+26% experience', { stat: 'xpGain', mul: 1.26 }, 3];
  const crit: [string, StatMod, number] = ['+24% crit damage', { stat: 'critDamage', add: 0.24 }, 1], special: [string, StatMod, number] = ['+38% special damage', { stat: 'special', mul: 1.38 }, 4];
  assert.equal(bless([luck, special, crit]).pick, '+24% crit damage', 'crit damage before anything, whatever the rarity');
  assert.match(bless([luck, special, crit]).why, /place 1 of the plan's order/);
  assert.equal(bless([luck, xp, special]).pick, '+38% special damage');
  assert.equal(bless([luck, special, crit], order, [true, true, false]).pick, '+38% special damage', 'the mask is respected');
  assert.equal(bless([['+22% experience', { stat: 'xpGain', mul: 1.22 }, 2], xp, luck]).pick, '+26% experience', 'of two of one stat, the higher rarity');
  assert.match(bless([luck, ['+0.8 regeneration', { stat: 'regen', add: 0.8 }, 0]]).why, /worth/, 'none of the order offered: by worth');
  assert.deepEqual([BARE.blessings, BARE.blessingOrder], ['text', []]);

  // Relics at sight: into a free slot, or in place of the lowest by rank; one already held is not taken twice.
  const R = bareWith({ relics: 'rank', relicFirst: ['l-chalice', 'c-coin'] });
  const relic = (offers: string[], held: string[], p = R) => {
    const full = held.length >= 3;
    const options = full ? offers.flatMap((key) => held.map((h, slot) => ({ id: `${key}@${slot}`, label: key, data: { key, replaces: h } }))) : offers.map((key) => ({ id: key, label: key, data: { key, replaces: null } }));
    const a = choose({ phase: 'choice', snapshot: snap({}), decision: { kind: 'relic', method: 'relicChoice', options, context: { held } }, mask: { options: options.map(() => true), extras: { decline: true } } } as never, { ...ctx, plan: p }).action as { option?: number; extra?: string };
    return a.extra ?? options[a.option!].id;
  };
  assert.equal(relic(['l-star', 'c-coin', 'e-clock'], []), 'c-coin', 'the Engraved Coin before a legendary');
  assert.equal(relic(['c-coin', 'l-chalice'], []), 'l-chalice', 'the plan\'s order');
  assert.equal(relic(['c-coin', 'l-star'], ['c-coin']), 'l-star', 'held already: the rule after it decides');
  assert.equal(relic(['c-coin'], ['l-star', 'u-hourglass', 'e-clock']), 'c-coin@1', 'in place of the lowest by rank');
  assert.equal(relic(['l-star'], ['l-chalice', 'c-coin', 'u-hourglass']), 'l-star@2', 'a relic taken at sight is not the one given up');
  assert.equal(relic(['l-star', 'c-coin'], [], bareWith({ relics: 'rank' })), 'l-star');

  // Altars and Snorlax wait for the plan's items, until the zone's second `altarBySec`.
  const A = bareWith({ altarItems: { 'comet-shard': 10 }, altarBySec: 480, errands: [...BARE.errands, 'altar'] });
  const due = (shards: number, stageTime: number, p = A) => altarsDue({ stageTime, player: { items: { 'comet-shard': shards } } }, p);
  assert.deepEqual([due(9, 100), due(10, 100), due(0, 480), due(0, 100, BARE)], [false, true, true, true]);
  const walk = (kind: string, shards: number) => errandFor(snap({ points: [point(kind, 20)], player: { ...snap({}).player, items: { 'comet-shard': shards } } }), world({}), 1, false, newLife(), A) !== null;
  assert.deepEqual([walk('altar', 3), walk('altar', 10), walk('snorlax', 3), walk('snorlax', 10)], [false, true, false, true]);

  // The slot machine: from the plan's luck on, one spin is enough to walk there and it is spun while it can be paid.
  const S = bareWith({ slotAllLuck: 300 });
  const lucky = (luck: number) => snap({ player: { ...snap({}).player, stats: { luck } } });
  assert.deepEqual([slotsAll(lucky(299), S), slotsAll(lucky(300), S), slotsAll(lucky(900), BARE)], [false, true, false]);
  const spin = (luck: number, cost: number, gold: number, p = S) => { const a = choose({ phase: 'choice', snapshot: lucky(luck), decision: { kind: 'slots', method: 'showSlots', options: [{ id: 'spin', label: 'spin', data: {} }], context: { cost, gold } }, mask: { options: [true], extras: { leave: true } } } as never, { ...ctx, plan: p }).action as { option?: number; extra?: string }; return a.extra ?? 'spin'; };
  assert.deepEqual([spin(300, 900, 1000), spin(300, 1001, 1000), spin(299, 900, 1000), spin(299, 90, 1000)], ['spin', 'leave', 'leave', 'spin']);
  const toSlots = (luck: number, gold: number) => errandFor({ ...lucky(luck), points: [point('slots', 20)] } as Snapshot, world({ gold, slotPrice: 400 }), 1, false, newLife(), S) !== null;
  assert.deepEqual([toSlots(300, 450), toSlots(299, 450), toSlots(300, 399)], [true, false, false]);
});

test('challenge altars after the plan\'s vitamins; Porygon by the plan\'s stats; the fossil ruins\' offer of the plan', () => {
  const C = planWith({ errands: [...PLAN.errands, 'challenge', 'porygon', 'fossil'], challengeAfter: { 'star-piece-v': 12 }, porygon: ['damage', 'special', 'physical', 'moveSpeed', 'luck'], fossil: 'dome' });
  const walk = (kind: string, vitamins: Record<string, number>, p = C) => errandFor(snap({ points: [point(kind, 20)], player: { ...snap({}).player, vitamins } }), world({}), 1, false, newLife(), p) !== null;
  assert.deepEqual([walk('challenge', { 'star-piece-v': 11 }), walk('challenge', { 'star-piece-v': 12 }), walk('porygon', {}), walk('fossil', {})], [false, true, true, true]);
  const off = planWith({ errands: [...PLAN.errands, 'challenge', 'porygon', 'fossil'] });
  assert.deepEqual([walk('challenge', {}, off), walk('porygon', {}, off), walk('fossil', {}, off)], [true, false, false], 'no wait for a challenge; no trade without a rule');
  assert.deepEqual([PLAN.challengeAfter, PLAN.porygon, PLAN.fossil], [{}, [], null]);

  const trade = (ids: string[], p = C, mask?: boolean[]) => { const options = ids.map((id) => ({ id, label: id, data: { key: id } })); const a = choose({ phase: 'choice', snapshot: snap({}), decision: { kind: 'trade', method: 'showTrade', options, context: { species: 137, help: '' } }, mask: { options: mask ?? ids.map(() => true), extras: { decline: true } } } as never, { ...ctx, plan: p }).action as { option?: number; extra?: string }; return a.extra ?? ids[a.option!]; };
  // Porygon: damage of any kind, then speed, then luck; nothing else; never at the price of one of them.
  assert.equal(trade(['area>statusChance', 'damage>maxHp', 'xpGain>duration']), 'damage>maxHp');
  assert.equal(trade(['luck>statusChance', 'moveSpeed>regen', 'maxHp>regen']), 'moveSpeed>regen', 'speed before luck');
  assert.equal(trade(['luck>statusChance', 'armor>attackSpeed', 'maxHp>regen']), 'luck>statusChance');
  assert.equal(trade(['duration>damage', 'regen>statusChance', 'maxHp>critChance']), 'decline', 'the rest is not cared for');
  assert.equal(trade(['luck>damage', 'special>luck', 'area>regen']), 'decline', 'not at the price of a stat of the list');
  assert.equal(trade(['damage>maxHp', 'luck>regen'], C, [false, true]), 'luck>regen', 'the mask is respected');
  assert.equal(trade(['damage>maxHp'], PLAN), 'decline');
  // The fossil ruins: the plan's offer, the middle one by the owner.
  assert.equal(trade(['helix', 'dome', 'amber']), 'dome');
  assert.equal(trade(['helix', 'dome', 'amber'], C, [true, false, true]), 'decline');
  assert.equal(trade(['helix', 'dome', 'amber'], PLAN), 'decline');
  assert.equal(trade(['trick', 'treat']), 'decline', 'any other trade is declined');
});
