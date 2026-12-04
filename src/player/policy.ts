import type { Nav, Snapshot } from '../observations/snapshot.ts';
import { buildFor } from './brain/builds.ts';
import type { Build } from './brain/builds.ts';
import { decide, markVisited, newMemory } from './brain/movement.ts';
import type { Directive, Memory } from './brain/movement.ts';
import { DEFAULT_TUNING } from './brain/tuning.ts';
import type { Tuning } from './brain/tuning.ts';
import type { Policy } from '../environment/policies.ts';
import type { Action, Observation, PlayMask } from '../environment/types.ts';
import type { RunState } from '../observations/state.ts';
import { toPlayAction } from './adapter.ts';
import { choose, godrollDue, godrollLive, godrollNow, kitOfObservation, slotsAll, swapDue, swapWaiting, vitaminPhase } from './chooser.ts';
import type { ChooserContext, KitMemo } from './chooser.ts';
import type { KitState } from './kit.ts';
import { EF, E_DMG, E_FLAGS } from '../observations/snapshot.ts';
import type { Point } from '../observations/snapshot.ts';
import { planWith } from './plan.ts';
import type { Plan } from './plan.ts';
import { resolve } from 'node:path';
import { knowledgeDir } from '../knowledge/load.ts';
import { kitOf, loadValuationKnowledge } from './values.ts';
import type { Kit, Knowledge } from './values.ts';

/**
 * The player. Movement and fighting are the brain's (brain/movement.ts); this file is the run's lifecycle, the orders
 * it gives the brain, and the bookkeeping between dialogs. Dialogs are answered in chooser.ts, by the plan (plan.ts):
 *
 *   zone        errands (`errandFor`), Rhydon's three roars, then the guardian; once it has fallen the portal stays
 *               closed and the zone is played on, through its final swarm, until the plan says leave
 *   sanctuary   the legendary, a rest, Overtime
 *   Overtime    fight near the portal; cash when the plan says so
 *
 * It sees the observation, the read-only route planner and the game's knowledge export; it is deterministic.
 */
export const PLAYER_VERSION = '3';
const SERVICE_DIALOGS = new Set(['shop', 'ditto', 'trade', 'dojo', 'slots', 'forget', 'fusion']);
/** The game build whose data export the player reads when the caller names none. */
export const DEFAULT_BUILD = 'mx2447m2';

export interface PlayerOptions {
  planRoute?: (x: number, z: number) => Nav | null;
  /**
   * The running game's build, or how to ask for it: its data export is read (data/game-knowledge/<build>/) when the
   * first observation arrives. Default: the pinned build.
   */
  build?: string | (() => string);
  /**
   * The folder of that build's data export (items.json, moves.json, species.json). Default:
   * data/game-knowledge/<build>/. A folder without them fails at the first observation, naming it.
   */
  knowledgeDir?: string;
  /** Keys of the plan to replace (plan.ts). */
  plan?: Record<string, unknown>;
  onEvent?: (e: { t: number; what: string; detail: string }) => void;
}
export interface Lifecycle {
  cashing: boolean; restSince: number | null;
  /** zones whose portal the policy has decided to take */
  leaving: Set<number>;
  /** The zone the next three fields belong to; errands given up in it; the errand under way; Pokédollars held on leaving its shop. */
  zone: number; skip: Set<string>; errand: { key: string; since: number; d: number; charge: number } | null; shopLeft: number | null;
  /** Gengar curses drawn at slot machines in this run. */
  gengar: number;
  /** Revives held when last seen; run time a revive was last spent; run time the current zone was cleared, its final swarm was first seen with the guardian fallen (the later of the two when the swarm began first), and Overtime began. */
  revives: number | null; revivedAt: number; clearedAt: number | null; swarmAt: number | null; otAt: number | null;
  /** Run time the walk to this zone's Rhydon totem was first ordered ahead of the wake. */
  roarSince: number | null;
  /** The run's KO count at moments of the last seconds (`noteKos`): what `hordeLife` measures the kill rate from. */
  koLog: [t: number, kills: number][];
  /** Moves banished and the zone whose lesson is gone (chooser.ts, `KitMemo`); the moves held when Hypno was last left (he is not visited again for the kit until they change). */
  memo: KitMemo; hypnoLeft: string | null;
}
export const newLife = (): Lifecycle => ({ cashing: false, restSince: null, leaving: new Set(), zone: 0, skip: new Set(), errand: null, shopLeft: null, gengar: 0, revives: null, revivedAt: -Infinity, clearedAt: null, otAt: null, swarmAt: null, koLog: [], roarSince: null, memo: { banished: new Set(), lessonZone: 0, godrolled: new Set() }, hypnoLeft: null });

/** What Hypno could change for the kit: the moves held, by slot, and whether this zone's lesson is still to be had. */
export const kitSignature = (kit: KitState, life: Pick<Lifecycle, 'memo'>, stage: number): string => `${kit.held.map((m) => `${m.slot}:${m.key}`).join(',')}|${life.memo.lessonZone === stage ? 'no lesson' : 'lesson'}`;

/**
 * What one hit of the horde would take, as a share of max HP: the upper quartile of the damage of the enemies in view
 * (guardians and map objects apart) or the hardest shot in the air, whichever is more, after armor (the game's
 * armor / (armor + 45)). The game caps a contact hit at 40 % of max HP, but not every source of damage.
 */
export function hordeHit(s: Snapshot): number {
  const armor = Math.max(0, Number(s.player.stats?.armor) || 0), dm: number[] = [];
  for (const e of s.enemies?.list ?? []) if (!(e[E_FLAGS] & (EF.Boss | EF.Capture | EF.Object))) dm.push(e[E_DMG]);
  dm.sort((a, b) => a - b);
  let worst = dm.length ? dm[Math.floor(0.75 * (dm.length - 1))] : 0;
  for (const b of s.shots ?? []) worst = Math.max(worst, b[5]);
  return s.player.maxHp > 0 ? worst * (1 - armor / (armor + 45)) / s.player.maxHp : 0;
}

/** What the plan needs to know besides the snapshot: prices, what is held, and the estimated spawn multiplier. */
export interface World { gold: number; ballPrice: number; cagePrice: number; slotPrice: number; items: number; spawn: number; /** The state of the Pokémon's build, when the plan lists one (kit.ts). */ kit?: KitState }
const POINT_NAME: Record<string, string> = { challenge: 'challenge altar', porygon: 'Porygon altar', fossil: 'fossil ruins', dojo: 'dojo', altar: 'Unown altar', bill: "Bill's machine", freechest: 'Great Ball (free)', chest: 'Poké Ball', berry: 'berries', slots: 'slot machine', meowth: 'shop', ditto: 'Ditto', cage: 'cage', snorlax: 'Snorlax', magnet: 'Magnemite', rhydon: "Rhydon's roar", cursedchest: 'cursed Poké Ball', cursed: 'cursed altar', greed: "Gengar's altar" };
export const pointKey = (q: Pick<Point, 'kind' | 'x' | 'z'>): string => `${q.kind}:${Math.round(q.x)}:${Math.round(q.z)}`;

/**
 * The spawn multiplier the game would apply (it caps difficulty × enemy amount × the tier's amount at 3), ESTIMATED from
 * what the observation shows: the tier's amount, held items and vitamins that change enemy numbers or difficulty, and
 * the curses taken (cursed altar ×1.15 enemies ×1.1 difficulty, cursed Poké Ball ×1.05, Gengar's altar ×1.2, a Gengar
 * at the slot machine ×1.05 each: the game's own numbers). The stat sheet itself is not in the observation.
 */
export function spawnEstimate(s: Snapshot, st: Pick<RunState, 'build' | 'pointsUsed'>, k: Knowledge, gengar: number): number {
  let m = s.diff?.enemyAmount || 1;
  for (const it of st.build.items) for (const mod of k.items.get(it.key)?.mods ?? []) if ((mod.stat === 'enemyAmount' || mod.stat === 'difficulty') && mod.mul) m *= mod.mul ** it.count;
  for (const v of st.build.vitamins) { const info = k.vitamins.get(v.key); if (info && info.kind === 'mul' && (info.stat === 'enemyAmount' || info.stat === 'difficulty')) m *= 1 + info.perLevel * v.level; }
  const used = st.pointsUsed ?? {};
  return m * (1.15 * 1.1) ** (used.cursed ?? 0) * 1.05 ** (used.cursedchest ?? 0) * 1.2 ** (used.greed ?? 0) * (1.05 * 1.05) ** gengar;
}

/**
 * The errand the plan sends the brain on, or null. The nearest map point of `plan.errands` whose own condition
 * holds: a free ball always; a paid ball, a cage or the slot machine when the Pokédollars cover it; the shop on the
 * first visit or when the Pokédollars have grown; berries when hurt; Ditto with an item to copy; Rhydon before the
 * guardian wakes; curses while HP is high and the spawn multiplier is under the target. Exported for tests.
 */
/** Map points walked to from anywhere in the zone, outside its final swarm: there are one to five of each, and each is used once. */
const FAR_ERRANDS = new Set(['altar', 'challenge', 'dojo', 'porygon', 'fossil']);
/** The plan's wait for altars and Snorlax is over: every item of `altarItems` is held in its number, or the zone is at `altarBySec`. */
export const altarsDue = (s: Pick<Snapshot, 'stageTime'> & { player: { items?: Record<string, number> } }, plan: Pick<Plan, 'altarItems' | 'altarBySec'>): boolean =>
  s.stageTime >= plan.altarBySec || Object.entries(plan.altarItems).every(([key, n]) => (s.player.items?.[key] ?? 0) >= n);
export function errandFor(s: Snapshot, w: World, hp: number, swarm: boolean, life: Lifecycle, plan: Plan, brainSkip: string[] = []): NonNullable<Directive['goto']> | null {
  if (hp < plan.lootHp || (s.bossSpawned && !s.stageCleared)) return null;
  const range = swarm ? plan.swarmLootRange : plan.lootRange;
  const wanted = (q: Point): boolean => {
    switch (q.kind) {
      case 'freechest': return true;
      case 'chest': return w.ballPrice > 0 && w.gold >= w.ballPrice;
      case 'berry': return hp < 0.8;
      case 'slots': return w.slotPrice > 0 && (slotsAll(s, plan) ? w.gold >= w.slotPrice : w.gold >= plan.slotMinSpins * w.slotPrice && w.slotPrice <= plan.slotShare * w.gold);
      case 'meowth': return w.gold >= plan.shopGold && (life.shopLeft === null || (plan.shopRevisit > 0 && w.gold >= plan.shopRevisit * Math.max(life.shopLeft, plan.shopGold)));
      case 'ditto': return w.items > 0;
      case 'altar': return !q.sealed && s.stage >= plan.altarFromZone && altarsDue(s, plan);
      case 'cage': return w.cagePrice > 0 && w.gold >= w.cagePrice;
      case 'snorlax': return altarsDue(s, plan);
      case 'challenge': return Object.entries(plan.challengeAfter).every(([key, level]) => (s.player.vitamins?.[key] ?? 0) >= level);
      case 'porygon': return plan.porygon.length > 0;
      case 'fossil': return plan.fossil !== null;
      case 'magnet': return true;
      case 'rhydon': return !s.bossSpawned && !s.stageCleared;
      // Bill's machine: whenever the build's fusion or a link of two of its moves is ready (kit.ts).
      case 'bill': return !!(w.kit?.on && (w.kit.fuse || w.kit.link));
      case 'cursedchest': case 'cursed': case 'greed': return hp >= plan.riskHp && w.spawn < plan.spawnTarget;
      // The dojo: once the guardian has fallen and the build is killing well (`dojoHordeLife`), while the plan takes any
      // of its trials. Which one is the chooser's business ('dojo').
      case 'dojo': return s.stageCleared && Object.values(plan.dojo).some((belt) => belt > 0) && hordeLife(life, s) <= plan.dojoHordeLife;
      // Hypno: once the final phase has begun, while a vitamin of the earlier phase is still held (chooser.ts, 'forget').
      // Also to forget a move the kit has no place for, and for this zone's lesson into a free slot; not again
      // for either until the moves held have changed since he was last left.
      case 'hypno': {
        const phase = vitaminPhase(s, plan);
        if (!!phase?.final && swapDue(s, plan).length > 0) return true;
        if (godrollDue(s, plan, life.memo).length) return true;
        const kit = w.kit;
        return !!kit?.on && s.player.level >= kit.lessonFrom && (kit.forget.length > 0 || (kit.takeable.length > 0 && life.memo.lessonZone !== s.stage)) && kitSignature(kit, life, s.stage) !== life.hypnoLeft;
      }
      default: return false;
    }
  };
  const q = s.points.filter((x) => !x.used && plan.errands.includes(x.kind) && (x.kind === 'hypno' || (x.kind === 'bill' && !!w.kit?.on) || (FAR_ERRANDS.has(x.kind) && !swarm) || (x.d <= range && (!swarm || x.kind === 'freechest')))
    && !life.skip.has(pointKey(x)) && !brainSkip.includes(pointKey(x)) && wanted(x)).sort((a, b) => a.d - b.d)[0];
  if (!q) { life.errand = null; return null; }
  // An errand that does not get done (out of reach, or the press went to another point) is given up for the zone.
  const key = pointKey(q);
  const charge = q.charge ?? 0;
  if (life.errand?.key !== key) life.errand = { key, since: s.t, d: q.d, charge };
  else if (plan.errandProgress > 0 && (q.d <= life.errand.d - plan.errandProgress || charge > life.errand.charge)) life.errand = { key, since: s.t, d: Math.min(q.d, life.errand.d), charge };
  else if (s.t - life.errand.since > plan.errandTimeout) { life.skip.add(key); life.errand = null; return null; }
  const price = q.kind === 'chest' ? w.ballPrice : q.kind === 'slots' ? w.slotPrice : q.kind === 'cage' ? w.cagePrice : 0;
  const note = `${POINT_NAME[q.kind] ?? q.kind}${price ? ` ${Math.round(price)}₽ of ${Math.floor(w.gold)}₽` : q.kind === 'meowth' ? ` with ${Math.floor(w.gold)}₽` : ''}`;
  // An altar is stood in, well inside its circle (the charge drains outside it), and nothing is pressed.
  if (q.kind === 'altar') return { kind: 'errand', x: q.x, z: q.z, reach: Math.max(1, q.r * 0.4), interact: false, force: q.d <= plan.forceWithin || hp >= plan.forceHp, note: `${['Unown altar', 'rare Unown altar', 'epic Unown altar', 'gold Unown altar'][q.tier ?? 0] ?? 'altar'}${charge > 0 ? ` (${Math.round(charge * 100)} % charged)` : ` (${Math.round(q.d)} m)`}` };
  return { kind: 'errand', x: q.x, z: q.z, reach: Math.max(1, q.r * 0.6), interact: true, force: q.d <= plan.forceWithin || hp >= plan.forceHp, note };
}

/**
 * Rifts (the plan's `rifts`): what the player does about one right now, or null when a rift is not its business.
 *
 *   - Inside one (its own small map, the zone's clock stopped): the waves are called as soon as the game offers the
 *     next (`press`); once the Alpha has fallen the prize balls are opened, then the portal back is taken. The game
 *     itself refuses the portal's first press while a ball is unopened.
 *   - An entrance stands (it closes after 30 s): it is walked into, before anything else.
 *   - Otherwise an Incense is burned (`incense`) the moment the game would open a rift and the HP bar allows
 *     (and, with `riftRevive`, a Max Revive is held).
 *
 * `directive` replaces the zone's order; `press` and `incense` are buttons added to the brain's action. Exported for tests.
 */
export interface RiftOrder { directive?: Directive; press?: boolean; incense?: boolean }

/** Seconds of KOs `hordeLife` looks back over. */
const KO_WINDOW = 10;
/** Keep the run's KO count of this moment, and drop what is older than the window (one sample a second is enough). */
export function noteKos(life: Pick<Lifecycle, 'koLog'>, s: Pick<Snapshot, 't' | 'kills'>): void {
  const log = life.koLog, last = log[log.length - 1];
  if (last && s.t < last[0]) log.length = 0;
  if (!last || s.t - last[0] >= 1 || s.t < last[0]) log.push([s.t, s.kills]);
  while (log.length > 1 && s.t - log[1][0] >= KO_WINDOW) log.shift();
}
/**
 * How long an enemy lives, in seconds: the enemies alive divided by the KOs a second of the last ten seconds. It is
 * how well the build is killing whatever the zone and the spawn rate are: under a fifth of a second the horde dies
 * as it arrives, over a second it is piling up (two runs sampled: 0.01 to 0.3 s through a final swarm, 0.8 to 3.5 s
 * in its last minutes). Infinity until five seconds have been seen, and while nothing dies.
 */
export function hordeLife(life: Pick<Lifecycle, 'koLog'>, s: Pick<Snapshot, 't' | 'kills'> & { enemies?: { count: number } | null }): number {
  const first = life.koLog[0];
  if (!first || s.t - first[0] < KO_WINDOW / 2) return Infinity;
  const rate = (s.kills - first[1]) / (s.t - first[0]);
  return rate > 0 ? (s.enemies?.count ?? 0) / rate : Infinity;
}

/**
 * A dojo trial being played (`state.dojo`): where the player has to be for it, or null when no trial is on.
 *
 *   - circle, statue: inside the trial's area. Past half its radius the player is walked back before anything
 *     else (a Poké Ball on the ground took it out of a circle in the first trial traced); inside that half it
 *     fights on a leash.
 *   - race: the next mark, before anything else.
 *   - chain: the nearest of the dojo's fighters, before anything else (one has to fall every few seconds).
 *   - wave, elites, master: the nearest of the dojo's fighters, as an ordinary errand.
 *   - rush and anything else: no order; the trial is the fighting the player does anyway.
 *
 * The portal is held throughout: a trial is not left for the next zone. Exported for tests.
 */
export function dojoOrder(dojo: RunState['dojo'], at: { x: number; z: number } = { x: NaN, z: NaN }): Directive | null {
  if (!dojo) return null;
  const a = dojo.area, f = dojo.nearestFighter;
  if (a && (dojo.key === 'circle' || dojo.key === 'statue')) {
    // (The stance is a few metres wide and is lost at once outside it: a third of its radius, not half.)
    const r = Math.max(0.8, a.radius * (dojo.key === 'statue' ? 0.33 : 0.5)), out = Math.hypot(at.x - a.x, at.z - a.z);
    if (out > r) return { holdPortal: true, goto: { kind: 'dojo', x: a.x, z: a.z, reach: r * 0.5, interact: false, force: true, note: `back into the dojo's ${dojo.key === 'circle' ? 'circle' : 'stance'} (${out.toFixed(1)} m out of ${a.radius.toFixed(1)})` } };
    return { holdPortal: true, leash: { x: a.x, z: a.z, r } };
  }
  if (a && dojo.key === 'race') return { holdPortal: true, goto: { kind: 'dojo', x: a.x, z: a.z, reach: 0.8, interact: false, force: true, note: `the dojo's next mark (${dojo.progress} of ${dojo.goal})` } };
  if (f && ['chain', 'wave', 'elites', 'master'].includes(dojo.key)) return { holdPortal: true, goto: { kind: 'dojo', x: f.x, z: f.z, reach: 6, interact: false, force: dojo.key === 'chain', note: `the dojo's fighters (${dojo.progress} of ${dojo.goal}, ${Math.round(dojo.timeLeft)} s left)` } };
  return { holdPortal: true };
}
export function riftOrder(s: Snapshot, rift: Pick<RunState['rift'], 'canOpen'>, plan: Plan, revives = 0): RiftOrder | null {
  if (!plan.rifts) return null;
  const hp = s.player.maxHp > 0 ? s.player.hp / s.player.maxHp : 0;
  if (s.rift.inside) {
    const nearest = (kind: string): Point | undefined => s.points.filter((q) => q.kind === kind && !q.used).sort((a, b) => a.d - b.d)[0];
    const out = nearest('portal');
    if (!out) return { directive: { holdPortal: true }, press: true };
    const ball = nearest('freechest') ?? nearest('chest');
    if (ball) return { directive: { holdPortal: true, goto: { kind: 'rift', x: ball.x, z: ball.z, reach: Math.max(1, ball.r * 0.6), interact: true, force: true, note: `the rift's prize (${Math.round(ball.d)} m)` } } };
    return { directive: { holdPortal: true, goto: { kind: 'rift', x: out.x, z: out.z, reach: Math.max(1, out.r * 0.5), interact: true, force: true, note: `leave the rift (${Math.round(out.d)} m)` } } };
  }
  const e = s.rift.entrance;
  if (e) return { directive: { holdPortal: true, goto: { kind: 'rift', x: e.x, z: e.z, reach: 2, interact: true, force: true, note: `enter the rift (${Math.round(Math.hypot(e.x - s.player.x, e.z - s.player.z))} m)` } } };
  return rift.canOpen && hp >= plan.riftHp && s.player.level >= plan.riftLevel && (!plan.riftRevive || revives > 0) ? { incense: true } : null;
}

/** The directive for the brain. Exported for tests. */
export const wakeAfter = (plan: Plan, stage: number): number => plan.wakeAfterSec[Math.min(plan.wakeAfterSec.length - 1, Math.max(0, stage - 1))];

export function directiveFor(s: Snapshot, ot: Pick<RunState['overtime'], 'live' | 'over' | 'direct' | 'round'> & { drain?: number }, life: Lifecycle, plan: Plan, swarm: boolean, skip: string[], world: World): Directive {
  const hp = s.player.maxHp > 0 ? s.player.hp / s.player.maxHp : 0;
  if (ot.over) return {};
  if (s.stage !== life.zone) { life.zone = s.stage; life.skip = new Set(); life.errand = null; life.shopLeft = null; life.clearedAt = null; life.swarmAt = null; life.roarSince = null; life.hypnoLeft = null; }
  if (s.stageCleared) life.clearedAt ??= s.t;
  if (ot.live || ot.direct) life.otAt ??= s.t;
  if (!(ot.live || ot.direct)) {
    if (s.stage >= 4) {
      if (s.stageCleared) { life.restSince ??= s.t; if (hp < 0.9 && s.t - life.restSince < 45) return { holdPortal: true }; }
      return {};
    }
    if (!s.stageCleared) {
      // Time to wake the guardian: the walk is the plan's, so that its last metres are made through the horde.
      const wakeLv = plan.wakeLevel[Math.min(plan.wakeLevel.length - 1, Math.max(0, s.stage - 1))];
      if (!s.bossSpawned && (s.stageTime >= wakeAfter(plan, s.stage) || s.player.level >= wakeLv)) {
        // Rhydon answers only while the guardian sleeps, three times. The roars still owed come first.
        const totem = hp >= plan.wakeHp ? s.points.find((q) => q.kind === 'rhydon' && !q.used && !life.skip.has(pointKey(q)) && !skip.includes(pointKey(q))) : undefined;
        if (totem) {
          life.roarSince ??= s.t;
          if (s.t - life.roarSince <= plan.roarTimeout) return { goto: { kind: 'errand', x: totem.x, z: totem.z, reach: Math.max(1, totem.r * 0.6), interact: true, force: true, note: `Rhydon's roars before the guardian (${Math.round(totem.d)} m)` } };
          life.skip.add(pointKey(totem));
        }
        const altar = s.points.filter((q) => q.kind === 'boss' && !q.used).sort((a, b) => a.d - b.d)[0];
        if (altar && hp >= plan.wakeHp) return { goto: { kind: 'wake', x: altar.x, z: altar.z, reach: Math.max(1.5, altar.r * 0.6), interact: true, force: altar.d <= plan.forceWithin || hp >= plan.forceHp, note: `wake guardian (lv ${s.player.level}, ${Math.round(s.stageTime)}s)` } };
        return {};
      }
      const errand = errandFor(s, world, hp, swarm, life, plan, skip);
      return errand ? { goto: errand } : {};
    }
    // The guardian has fallen: its prizes first, then the zone is played on through its final swarm, and left through
    // the portal when the plan says so. The HP bar, the horde's hits and a spent revive count only once the final swarm
    // is on: until then a cleared zone is an ordinary one, and a bar the guardian emptied is the brain's to refill.
    const by = plan.leaveBySec[Math.min(plan.leaveBySec.length - 1, s.stage - 1)];
    if (swarm) life.swarmAt ??= s.t;
    const since = Math.max(life.clearedAt ?? Infinity, life.swarmAt ?? Infinity);
    if ((swarm && hp < plan.leaveHp) || s.stageTime >= by
      || (swarm && plan.leaveThreat > 0 && !((life.revives ?? 0) > 0) && hordeHit(s) >= plan.leaveThreat)
      || life.revivedAt >= since) life.leaving.add(s.stage);
    const errand = errandFor(s, world, hp, swarm || life.leaving.has(s.stage), life, plan, skip);
    if (life.leaving.has(s.stage)) return errand ? { holdPortal: true, goto: errand } : {};
    if (errand) return { holdPortal: true, goto: errand };
    // A godroll with a sink is done at Hypno's side: once the swarm is on the sink fills within seconds, and each
    // walk from the portal and back would be made through the horde.
    const waiting = swapWaiting(s, plan);
    const hypno = waiting || godrollLive(s, plan, life.memo) ? s.points.filter((q) => q.kind === 'hypno' && !q.used).sort((a, b) => a.d - b.d)[0] : undefined;
    if (hypno) {
      const r = plan.hypnoStay;
      if (hypno.d > r) return { holdPortal: true, goto: { kind: 'stay', x: hypno.x, z: hypno.z, reach: r * 0.5, interact: false, force: true, note: `to Hypno's side for the ${waiting ? 'final vitamins' : 'godroll'} (${Math.round(hypno.d)} m)` } };
      return { holdPortal: true, leash: { x: hypno.x, z: hypno.z, r } };
    }
    // The swarm is fought next to the way out. The brain's own leash comes after its experience and loot goals and
    // let a run drift 200 m from the portal (seed 1): beyond the leash the way back is an order.
    const exit = swarm && plan.stayLeash > 0 ? s.points.filter((q) => q.kind === 'portal').sort((a, b) => a.d - b.d)[0] : undefined;
    if (!exit) return { holdPortal: true };
    if (exit.d > plan.stayLeash) return { holdPortal: true, goto: { kind: 'stay', x: exit.x, z: exit.z, reach: plan.stayLeash * 0.5, interact: false, force: true, note: `back to the portal (${Math.round(exit.d)} m)` } };
    return { holdPortal: true, leash: { x: exit.x, z: exit.z, r: plan.stayLeash } };
  }
  const portal = s.points.filter((q) => q.kind === 'portal').sort((a, b) => a.d - b.d)[0];
  if (!portal) return { holdPortal: true };
  const drain = s.player.maxHp > 0 ? (ot.drain ?? 0) / s.player.maxHp : 0;
  const revived = life.revivedAt >= (life.otAt ?? Infinity);
  if (life.cashing || hp < plan.cashHp || ot.round > plan.cashAfterRound || (plan.cashDrain > 0 && drain >= plan.cashDrain) || revived) {
    life.cashing = true;
    return { holdPortal: true, goto: { kind: 'cash', x: portal.x, z: portal.z, reach: Math.max(1, portal.r * 0.5), interact: true, force: true, note: `cash out overtime (hp ${Math.round(hp * 100)}%, round ${ot.round}, tide ${(drain * 100).toFixed(1)}%/s${revived ? ', a revive spent' : ''})` } };
  }
  if (plan.otLeash > 0 && portal.d > plan.otLeash) return { holdPortal: true, goto: { kind: 'stay', x: portal.x, z: portal.z, reach: plan.otLeash * 0.5, interact: false, force: true, note: `back to the portal (${Math.round(portal.d)} m)` } };
  return { holdPortal: true, leash: { x: portal.x, z: portal.z, r: plan.otLeash > 0 ? Math.min(plan.leash, plan.otLeash) : plan.leash } };
}

/** The data exports read so far, by folder: two players of the same build reading different folders keep their own. */
const cached = new Map<string, Knowledge>();

/** What the player would do in one play tick: the snapshot the brain sees (with the planned route), its tuning and the plan's order. */
export interface Advice { snap: Snapshot; tuning: Tuning; directive: Directive; /** Buttons the plan adds to the brain's action (a rift's next wave, an Incense). */ press?: boolean; incense?: boolean }

/**
 * The player taken apart: the plan's order for a play tick
 * (`advise`), the brain's answer to an order WITHOUT committing it (`peek`), committing one (`commit`), and the
 * answer to a dialog (`choose`) with the bookkeeping the plan does on whatever was answered (`noteChoice`).
 * `playerPolicy` below is these five in order.
 */
export interface PlayerAdvisor {
  readonly plan: Plan;
  readonly knowledge: Knowledge;
  /** The brain's tuning without the zone's wake time. */
  readonly baseTuning: Tuning;
  readonly state: { intent: string; note: string; plan: string };
  readonly life: Lifecycle;
  /** Map points the brain has given up on in this zone ("kind:x:z"). */
  readonly skip: readonly string[];
  kit(species: number): Kit;
  context(species: number): ChooserContext;
  reset(): void;
  /** Once per play observation: logs HP, tracks revives, and returns the plan's order. Advances the plan's own state. */
  advise(obs: Observation): Advice;
  /** The brain's decision for an order, not committed. Pure. */
  peek(advice: Advice): ReturnType<typeof decide>;
  /** Make a peeked decision the one that is played: the brain's memory moves on, and the action is fitted to the mask. */
  commit(obs: Observation, out: ReturnType<typeof decide>): Action;
  choose(obs: Observation): { action: Action; reason: string };
  /** After a dialog was answered (by anyone): what the plan remembers of it. */
  noteChoice(obs: Observation, action: Action, reason: string): void;
}

export function playerAdvisor(options: PlayerOptions = {}): PlayerAdvisor {
  const plan = planWith(options.plan);
  const base: Tuning = { ...DEFAULT_TUNING, ...plan.tuning, wakeLevel: [...plan.wakeLevel], wakeAfterSec: plan.wakeAfterSec[0], visitKinds: [...(plan.tuning.visitKinds ?? DEFAULT_TUNING.visitKinds)] };
  let known: Knowledge | null = null;
  const know = (): Knowledge => {
    if (!known) { const id = typeof options.build === 'function' ? options.build() : options.build ?? DEFAULT_BUILD; const dir = resolve(options.knowledgeDir ?? knowledgeDir(id)); known = cached.get(dir) ?? loadValuationKnowledge(id, dir); cached.set(dir, known); }
    return known;
  };
  let mem: Memory = newMemory(), build: Build | null = null, kit: Kit | null = null;
  let life: Lifecycle = newLife();
  let nav: Nav | null = null, navAt = -Infinity, navGoal: { x: number; z: number } | null = null, intent = '', note = '';
  let buttons: { press: boolean; incense: boolean; still?: boolean } = { press: false, incense: false }, inRift = false, inTrial: string | null = null, trialSeen = '';
  const emit = (t: number, what: string, detail: string) => options.onEvent?.({ t, what, detail });
  const ctxOf = (species: number): ChooserContext => ({ build: (build ??= buildFor(species)), tuning: base, plan, knowledge: know(), kit: (kit ??= kitOf(know(), species)), memo: life.memo });
  return {
    plan, baseTuning: base,
    get knowledge() { return know(); },
    get state() { return { intent, note, plan: plan.version }; },
    get life() { return life; },
    get skip() { return mem.skip; },
    kit: (species) => (kit ??= kitOf(know(), species)),
    context: ctxOf,
    reset() { mem = newMemory(); build = null; kit = null; nav = null; navAt = -Infinity; navGoal = null; intent = ''; note = ''; life = newLife(); buttons = { press: false, incense: false }; inRift = false; inTrial = null; trialSeen = ''; },
    choose(obs) { return choose(obs, ctxOf(obs.snapshot.player.species)); },
    noteChoice(obs, action, reason) {
      const d = obs.decision!, s = obs.snapshot;
      if (SERVICE_DIALOGS.has(d.kind)) mem = markVisited(mem);
      // What the plan remembers of the answers: what was left on leaving the shop, and Gengar's curses at the slot machine.
      if (d.kind === 'shop' && 'extra' in action && action.extra === 'leave') life.shopLeft = s.gold;
      if (d.kind === 'slots' && (d.context.last as { prize?: string } | null)?.prize === 'gengar') life.gengar++;
      // A banished move does not come back; a lesson answered either way is gone for the zone (turned down,
      // it offers the same moves again); Hypno left, and a machine left unused, are not walked to again as things are.
      if (d.kind === 'levelup' && 'extra' in action && action.extra === 'banish') { const o = d.options[Number((action as { target?: number }).target)]; const key = o?.data.kind === 'newMove' ? know().movesById.get(Number(o.data.id))?.key : undefined; if (key) life.memo.banished.add(key); }
      if (d.kind === 'lesson' || (d.kind === 'forget' && d.context.lessonReady === false)) life.memo.lessonZone = s.stage;
      // The godroll: a vitamin forgotten for it is remembered for the run (its cards are now judged by their rarity).
      // (With a sink: the top level is read at the first forget; a target is of the set once forgotten, the sink
      // only after its last forget; a filler forgotten to make room is not remembered.)
      if (d.kind === 'forget' && 'option' in action) {
        const o = d.options[Number(action.option)], key = String(o?.data.key), memo = life.memo, g = plan.godroll;
        if (o?.data.what === 'vitamin' && godrollDue(s, plan, memo).includes(key)) {
          const now = godrollNow(s, plan, memo);
          memo.godrollTop ??= Math.max(0, ...Object.values(s.player.vitamins ?? {}));
          if (!now) (memo.godrolled ??= new Set()).add(key);
          else if (key === now.target) (memo.godrolled ??= new Set()).add(key);
          else if (key === g?.sink && now.target === null) { memo.sinkDone = true; (memo.godrolled ??= new Set()).add(key); }
        }
      }
      if (plan.builds[s.player.species]) {
        if (d.kind === 'forget' && 'extra' in action && action.extra === 'leave') life.hypnoLeft = kitSignature(kitOfObservation(obs, { plan, knowledge: know() }), life, s.stage);
        if (d.kind === 'fusion' && 'extra' in action && action.extra === 'leave') { const q = s.points.filter((x) => x.kind === 'bill' && !x.used).sort((a, b) => a.d - b.d)[0]; if (q) life.skip.add(pointKey(q)); }
      }
      // A trade or a dojo turned down is not walked to again: the same offers would be shown.
      if ((d.kind === 'trade' || d.kind === 'dojo') && 'extra' in action && action.extra === 'decline') { const kind = d.kind === 'dojo' ? 'dojo' : d.options.some((o) => String(o.id).includes('>')) ? 'porygon' : 'fossil'; const q = s.points.filter((x) => x.kind === kind && !x.used).sort((a, b) => a.d - b.d)[0]; if (q) life.skip.add(pointKey(q)); }
      emit(s.t, `choice:${d.kind}`, reason);
    },
    advise(obs) {
      const s = obs.snapshot;
      ctxOf(s.player.species);
      let snap: Snapshot = s;
      if (options.planRoute && navGoal && (s.t - navAt >= 0.45 || s.t < navAt)) { nav = options.planRoute(navGoal.x, navGoal.z); navAt = s.t; }
      if (nav && s.t - navAt < 1.5 && s.t >= navAt) snap = { ...s, nav };
      // The wake time is the zone's own.
      const tuning: Tuning = base.wakeAfterSec === wakeAfter(plan, s.stage) ? base : { ...base, wakeAfterSec: wakeAfter(plan, s.stage) };
      const st = obs.state;
      if (life.revives !== null && st.build.revives < life.revives) life.revivedAt = s.t;
      life.revives = st.build.revives;
      noteKos(life, s);
      const world: World = { gold: s.gold, ballPrice: st.economy.ballPrice, cagePrice: st.economy.cagePrice, slotPrice: st.economy.slotPrice, items: st.build.items.length, spawn: spawnEstimate(s, st, know(), life.gengar), ...(plan.builds[s.player.species] ? { kit: kitOfObservation(obs, { plan, knowledge: know() }) } : {}) };
      // A rift comes before the zone's order; inside one the zone's own clocks and errands stand still.
      const rift = riftOrder(s, st.rift, plan, st.build.revives);
      buttons = { press: !!rift?.press, incense: !!rift?.incense };
      if (s.rift.inside !== inRift) { inRift = s.rift.inside; life.errand = null; emit(s.t, inRift ? 'rift:entered' : 'rift:left', `rifts cleared ${st.counters.riftsCleared}, relics ${st.build.relics.join(', ') || 'none'}, Incense ${st.rift.incense}`); }
      if (rift?.directive) return { snap, tuning, directive: rift.directive, press: buttons.press };
      // A dojo trial is played where it asks; the zone's order waits for its end.
      const trial = dojoOrder(st.dojo, s.player);
      if ((st.dojo?.key ?? null) !== inTrial) { inTrial = st.dojo?.key ?? null; life.errand = null; emit(s.t, inTrial ? 'dojo:trial' : 'dojo:over', inTrial ? `${inTrial} at belt ${st.dojo!.belt}: ${st.dojo!.goal} in ${Math.round(st.dojo!.timeLeft)} s` : `last seen at ${trialSeen}`); }
      if (st.dojo) trialSeen = `${Math.round(st.dojo.progress * 10) / 10} of ${st.dojo.goal} with ${Math.round(st.dojo.timeLeft)} s left`;
      // The stance (statue) is lost by one dash or jump out of it: none is made while it is held.
      if (trial) { buttons.still = st.dojo?.key === 'statue'; return { snap, tuning, directive: trial, incense: false }; }
      return { snap, tuning, directive: directiveFor(s, st.overtime, life, plan, st.zone.finalSwarm, mem.skip, world), incense: buttons.incense };
    },
    peek(advice) { return decide(advice.snap, mem, advice.tuning, advice.directive); },
    commit(obs, out) {
      const s = obs.snapshot;
      mem = out.mem;
      navGoal = out.goal?.far ? { x: out.goal.x, z: out.goal.z } : null;
      if (out.action.intent !== intent) emit(s.t, `intent:${out.action.intent}`, out.action.note);
      intent = out.action.intent; note = out.action.note;
      const mask = obs.mask as PlayMask, action = toPlayAction(out.action, mask).action;
      if (buttons.still) { action.dash = false; action.jump = false; }
      if (buttons.press && mask.interact) action.interact = true;
      if (buttons.incense && mask.incense) { action.incense = true; emit(s.t, 'rift:incense', 'an Incense burned for a rift'); }
      return action;
    },
  };
}

export function playerPolicy(options: PlayerOptions = {}): Policy & { readonly state: { intent: string; note: string; plan: string } } {
  const adv = playerAdvisor(options);
  return {
    name: 'player',
    get state() { return adv.state; },
    reset() { adv.reset(); },
    act(obs: Observation): Action {
      if (obs.phase === 'choice') {
        const c = adv.choose(obs);
        adv.noteChoice(obs, c.action, c.reason);
        return c.action;
      }
      if (obs.phase !== 'play') throw new Error('player policy: the episode is over');
      return adv.commit(obs, adv.peek(adv.advise(obs)));
    },
  };
}
