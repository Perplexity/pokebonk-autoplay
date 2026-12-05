import type { Tuning } from './brain/tuning.ts';
import { DIRECTION } from './values.ts';
import type { Direction } from './values.ts';

/**
 * The plan: every threshold and every list the player plays by, in one versioned object. A batch stores the plan it
 * was played with (`--policy-options={"plan":{…}}` replaces single keys for one batch); changing a value for good
 * means a new `version`, measured against the one before (docs/meta.md).
 *
 * The shape of a run under it: in a zone, do the errands, wake the guardian, stay through the final swarm next to the
 * portal and leave before the collapse; in the sanctuary beat the legendary; in Overtime fight by the portal and cash
 * before the tide wins. What the build becomes is in `builds` (per Pokémon) and the vitamins by phase.
 */
export interface Plan {
  version: string;

  // ---- a zone ----
  /**
   * The guardian is woken once the zone clock reaches `wakeAfterSec` (by zone, the last value repeats) or the player's
   * level reaches `wakeLevel`. With today's builds the level is passed in zone 1's final swarm, so the guardians of
   * zones 2 and 3 are woken on arrival and those zones are all errands and final swarm.
   */
  wakeLevel: number[]; wakeAfterSec: number[];
  /** HP share needed to set out for the guardian's altar. */
  wakeHp: number;
  /** Rhydon's totem roars three times before the guardian is woken; the walk there is given up after this many seconds. */
  roarTimeout: number;
  /** Challenge Seals put on, in order of preference, at most `sealMax` per fight by zone (the sanctuary is zone 4). */
  sealsTake: string[]; sealMax: number[];
  /**
   * Errands: map points the plan walks to and uses, nearest first, each under its own condition (policy.ts,
   * `errandFor`), within `lootRange` metres and while HP is at least `lootHp`. One that is not done after
   * `errandTimeout` seconds is given up for the zone. During a final swarm only free Poké Balls within
   * `swarmLootRange` are fetched. Hypno, Bill's machine and Unown altars (`altar`: stood in until charged, a sealed
   * one left for later) are walked to at any distance; altars only while there is no final swarm, and only from zone
   * `altarFromZone` on.
   */
  errands: string[]; lootRange: number; lootHp: number; errandTimeout: number; swarmLootRange: number; altarFromZone: number;
  /**
   * With this above 0, an errand's clock starts again whenever its point is at least this many metres nearer than
   * when the clock last started, or (an altar) its charge has risen: `errandTimeout` then measures a walk that gets
   * nowhere, not a long one. 0: the clock runs from the moment the errand was chosen.
   */
  errandProgress: number;
  /**
   * The last metres to a target are walked through the horde within `forceWithin` metres of it, and the whole walk
   * from this HP share on: an ordinary walk weighs the horde and the map edge more than the target and never arrives.
   */
  forceWithin: number; forceHp: number;
  /** The shop is walked to with at least this many Pokédollars, and again once they are `shopRevisit` times what was left on leaving it. */
  shopGold: number; shopRevisit: number;
  /**
   * Slot machine: walked to when the Pokédollars cover this many spins; spun while one spin costs at most `slotShare`
   * of the Pokédollars held. From `slotAllLuck` luck on (0: never) it is walked to for one spin and spun while a spin
   * can be paid at all: the guide's "at 300 luck, spam the slot machine until poor".
   */
  slotMinSpins: number; slotShare: number; slotAllLuck: number;
  /** Curses (cursed altar, cursed Poké Ball, Gengar's altar) are taken while HP is at least `riskHp` and the estimated spawn multiplier is under `spawnTarget`. */
  riskHp: number; spawnTarget: number;
  /**
   * Leaving a cleared zone. Only once its final swarm has begun (the game starts it at the zone's second 600): when
   * HP falls under `leaveHp`, when a Max Revive is spent, or when, with no revive held, a hit of the horde would take
   * `leaveThreat` of max HP (policy.ts, `hordeHit`). And at `leaveBySec` whatever the HP (the collapse begins at
   * 1080 s, in zone 3 at 1200 s). The swarm is fought within `stayLeash` metres of the portal.
   */
  leaveHp: number; leaveThreat: number; leaveBySec: number[]; stayLeash: number;

  // ---- Overtime ----
  /** Offerings in order of preference (others are declined). */
  offerings: string[];
  /**
   * Cashed when HP falls under `cashHp`, after round `cashAfterRound`, when the tide takes `cashDrain` of max HP a
   * second (0: never on the tide alone), or when a Max Revive is spent. The fight is kept within `leash` metres of the portal. That leash is one
   * goal among the brain's others and does not hold: seeds 1 and 23, traced with `leash: 3`, spent Overtime's last
   * ninety seconds 20 to 30 m from the portal, and seed 23 lost a bonus of 12 million 14.7 m from it, cashing
   * ordered. `otLeash` (metres; 0: off): beyond it the way back to the portal is an order, through the horde.
   */
  cashHp: number; cashAfterRound: number; cashDrain: number; leash: number; otLeash: number;

  // ---- dialogs ----
  /**
   * Level-ups: an offer scoring under `rerollBelow` is refreshed, under `skipBelow` skipped, while refreshes and skips are left.
   * `finalSkips`: this many skips are not spent before the final stage of the vitamins (0: none held back). With a
   * slot open an offer can be four vitamins the plan does not want, and without a skip one of them takes the slot
   * for good (batch 129, seeds 1 to 30: every run came to the final stage with no skip, and 18 of 30 ended with a
   * vitamin that is not of the plan; plan-9 came with a median of 3 skips, and 2 of 30 did).
   */
  rerollBelow: number; skipBelow: number; finalSkips: number;
  /**
   * Blessings: `worth` picks the one whose stat changes are worth most to the build (values.ts); `text` the one whose
   * text scores best (brain/choices.ts); `order` the one whose stat comes first in `blessingOrder` (the higher
   * rarity of two of one stat), and by worth when none offered is in the list. The owner's order, 2026-11-29, from
   * a guide: crit damage, physical or special damage, damage, damage to elites, experience and area, max HP.
   */
  blessings: 'worth' | 'text' | 'order'; blessingOrder: string[];
  /** Items: sold instead of taken when worth less than this; bought in the shop when worth at least `shopMinWorth`; a new stock is paid for while it costs at most `restockShare` of the Pokédollars held. */
  itemSellBelow: number; shopMinWorth: number; restockShare: number;

  // ---- the build ----
  /** What stats are worth (values.ts). */
  direction: Direction;
  /**
   * Items, blessings and relics by phase, as vitamins are: from zone `directionLateFrom[0]`, second
   * `directionLateFrom[1]` of its clock, they are valued by the direction of this name (values.ts, `DIRECTIONS`).
   * Null: one direction for the whole run.
   */
  directionLate: string | null; directionLateFrom: [zone: number, sec: number];
  /**
   * Vitamins by phase. While the run farms, a new vitamin is taken only from `vitaminsFarm`, in that order. From zone
   * second `swapAtSec` of zone `swapZone` on, the wanted ones are `vitaminsFinal`: Hypno is visited to forget the
   * others (he pays for them), and the level-ups of the rest of that zone's final swarm fill the freed slots. A
   * vitamin that makes the horde bigger or stronger comes after any move upgrade until level `vitaminsRiskLevel`.
   * `swapHold`: vitamins of the farm that Hypno forgets last: only once every other slot holds a vitamin of the
   * final stage at the top level, or `swapHoldSec` seconds into the stage; the player stays at his side meanwhile.
   * (The experience vitamin: seed 28 of batch 132 took 1.4 levels a second before the swap and one in 12 seconds
   * after it, so the 60 levels of the final vitamins lasted into the last rounds of Overtime.)
   * (Both lists empty: by worth, with `vitaminMin` the least one level must be worth and `banishBelow` what is banished.)
   */
  vitaminsFarm: string[]; vitaminsFinal: string[]; swapZone: number; swapAtSec: number; swapHold: string[]; swapHoldSec: number; vitaminsRiskLevel: number;
  vitaminMin: number; banishBelow: number;
  /**
   * The godroll (the owner, 2026-11-29, from a guide for zone 1). A level of a vitamin gives its amount times 1, 1.2,
   * 1.45, 1.75 or 2.1 by the rarity of the card it is taken on, and the share of legendary cards grows with luck
   * (about 12 % at 300 luck, 22 % at 450, 44 % at 900). Vitamins are levelled as they come while luck is low. Once
   * luck is at `luck`, each vitamin of `vitamins` is forgotten at Hypno, once in the run, and taken again: its
   * first card at once whatever its rarity (while it is out, no other vitamin is taken into its slot: on seed 5 of
   * batch 109 Protein took Cursed Incense's and the run ended at level 1,479), its other levels on legendary
   * cards, the first of `vitamins` first when several show. A lesser card is refreshed or skipped while refreshes
   * and skips are left; with none left the highest rarity is taken, for the last of `vitamins` first. Not after the final stage's vitamins have their turn. `keep`: until the first vitamin
   * is forgotten, this many refreshes and this many skips are not spent, so that the godroll has them (seed 1, traced
   * without: all eighteen were gone by second 180, and 29 of 48 levels went to lesser cards). null: no vitamin is forgotten.
   *
   * `sink` (the owner, 2026-11-29: "We forget two things, and use one of them as a sink"): one vitamin of the list.
   * The others are then godrolled one at a time. The target is forgotten together with the sink and takes a level
   * only on a legendary card; every other level-up goes to a filler: the sink, or whatever vitamin was taken into
   * an open slot (the offers for an open slot are drawn from every vitamin, and with no refresh and no skip left
   * one of them has to be taken: seed 5, traced, lost two slots that way before any vitamin could fill in). A filler
   * at `sinkAt` or more is forgotten again. When every target is done, what is held besides the plan's
   * vitamins is forgotten, and the sink a last time, to be levelled as it comes. A target is not begun after the
   * zone's second `startBy`, and nothing is forgotten after `refillBy`. With a sink the three are given with it
   * (`Godroll`, below): the rules hold no value of their own for them.
   * Once the guardian has fallen, the player stays within the plan's `hypnoStay` metres of Hypno while a target is short of its
   * levels or may still be begun: before the swarm a target takes about two minutes (seed 5, traced: 0.3 level-ups
   * a second there, 2.4 in zone 1's swarm), so later values of `startBy` and `refillBy` do it in the swarm.
   */
  godroll: Godroll | null;
  /** Metres kept to at Hypno's side while the godroll with a sink, or the final swap with a vitamin held back, has the player wait there. */
  hypnoStay: number;
  /**
   * The moves a Pokémon's build ends with, by Pokédex number (kit.ts). A Pokémon without an entry plays its own four
   * moves, and borrows a move of another League member into a free slot when it is of class `borrowClass`.
   */
  builds: Record<number, SpeciesBuild>;
  borrowClass: string;
  /**
   * The account every figure of the plan was measured on (options of the environment): the item archive, the
   * build plan that carries the builds' favourites, and the run boosts every run starts with
   * (plan-10: the owner's three, 2026-11-29). The runner and the trace play on it unless told otherwise (`accountOptions`): a batch on another account is a setup nobody measured.
   */
  account: { archive: string; buildPlan: string; boosts: string[] };
  /**
   * What the plan's figures were measured with (docs/results.md): the Pokémon, maps, tiers and game builds, the
   * account (`preset`: the unlocked preset with the setup `account` above) and the route (`planner`: the package's
   * route planner on the game's route map, as the runner plays). Data only: the player API reports from it which parts of a run's setup have
   * figures (`meta.measured`). It changes no play.
   */
  measured: { pokemon: number[]; maps: string[]; tiers: number[]; builds: string[]; account: 'preset'; route: 'planner' };

  // ---- rifts ----
  /**
   * An Incense is burned as soon as the game would open a rift and the HP bar is at `riftHp` or more; the rift is
   * entered, its waves are called as soon as the game allows, its prizes are opened and it is left through its
   * portal. The owner, 2026-11-28: "Incense should be used as soon as possible, therefore rifts should be done as
   * soon as the player has an incense" (at most three are held, and one found at three is lost). False: never.
   */
  rifts: boolean; riftHp: number;
  /**
   * An Incense is burned only while a Max Revive is held: a rift is a closed arena, and its Alpha hits harder than the
   * zone's enemies (×1.15 to ×1.5 by rarity). Seed 27 with rifts on: the sixth rift was opened at full HP with no
   * revive ever held, and its Alpha took four hits of a quarter of the 353 max HP in four seconds.
   */
  riftRevive: boolean;
  /**
   * No Incense is burned under this level (0: from the first second). The account starts a run with Incense, and the
   * game opens a rift at second 0: plan-10 walked into it at level 1 with 205 HP, where the rift's Alpha hits for 42
   * to 70, and 3 of the 100 runs of the check set (and 2 of 100 on seeds 2000001 to 2000100) fainted within 65 s
   * with a revive spent. The first 300 s of seeds 2000001 to 2000100 (batches 157 to 159): from level 30 and from
   * level 60 no run faints; by second 300 the runs have cleared 1.22 rifts from level 0, 1.29 from level 30 and 0.58
   * from level 60.
   */
  riftLevel: number;
  /** A rift's relic: 'first' takes the first offered while a slot is free; 'rank' takes the best by rarity, then by what its stats are worth (values.ts), and with three held replaces the worst for a better one. */
  relics: 'first' | 'rank';
  /** Relics taken at sight, in this order, before any rule above (with three held, in place of the lowest by rank). The guide: Chalice of Fortune or Engraved Coin "immediately if offered". */
  relicFirst: string[];
  /**
   * Unown altars and Snorlax wait until this many of each item are held (a blessing's rarity is drawn by luck: the
   * guide does them "when you have max Comet Shard", ten of them by the owner). From the zone's second
   * `altarBySec` on they are done whatever is held, so that a zone's altars are not lost to its final swarm. Empty: no wait.
   */
  altarItems: Record<string, number>; altarBySec: number;

  // ---- the dojo ----
  /**
   * The dojo's trials the player takes, each with the highest belt it takes it at (a trial not named, or 0: never).
   * Of the three trials a dojo offers (one per belt) the one with the highest belt allowed here is played; with
   * none, the dojo is left. A trial lost closes the dojo for the zone and costs nothing else. Empty: the dojo is
   * never entered. The owner, 2026-11-29: "with the dojo we need to prioritise crit dmg and choose the hardest
   * difficulty tier available … We should also only attempt it when we're doing a decent amount of damage."
   *
   * The dojo is walked to as an errand when `errands` has `dojo`, once the zone's guardian has fallen and an enemy
   * lives `dojoHordeLife` seconds or less on average (`hordeLife`, policy.ts: the player's own measure of "a
   * decent amount of damage"; the owner gave no number). A run's first seconds are no time for a trial (seed 1,
   * traced: a race taken at second 14 and level 3 ended the run at second 57).
   *
   * `dojoPrize`: the blessing to fight for, which the dojo lets the player choose: the first stat of this list that
   * the belt offers, else the one worth most to the build (values.ts). Crit damage is +0.42 at the black belt,
   * added to the stat (values.ts prices a blessing as a product, which undervalues it).
   */
  dojo: Record<string, number>; dojoPrize: string[]; dojoHordeLife: number;

  // ---- challenge altars and the two trades ----
  /**
   * A challenge altar (a ring of the zone's Pokémon to defeat; a free Great Ball and an Incense for it) is walked to
   * when `errands` has `challenge`, once every vitamin named here is held at its level: the guide starts them
   * "once Star Piece is maxed" (the luck vitamin at its top level, by the owner). Empty: no wait.
   */
  challengeAfter: Record<string, number>;
  /**
   * The Porygon altar raises one stat and lowers another for the run, once. `porygon`: the stats worth raising, best
   * first (the owner, 2026-11-29: "Dmg (any) -> Speed -> Luck - the rest we dont care about"); an offer that lowers
   * one of them is never taken. Empty: declined. Walked to when `errands` has `porygon`.
   */
  porygon: string[];
  /**
   * The fossil ruins: the offer taken, by its key (`helix`: two items for 15 % of max HP; `dome`: a legendary
   * blessing at one and a half times its size for 20 %; `amber`: a recruit for 25 %). The owner: "whatever the
   * middle option is", which is `dome`. null: declined. Walked to when `errands` has `fossil`.
   */
  fossil: string | null;

  /** The brain's tuning (brain/tuning.ts), where the plan differs from its defaults. */
  tuning: Partial<Tuning>;
}

/**
 * The godroll (the plan's `godroll`). With a `sink` its three thresholds are given with it: none has a value of its
 * own in the rules (`planWith` refuses a sink without them).
 */
export type Godroll =
  | { luck: number; vitamins: string[]; keep?: number; sink?: undefined }
  | { luck: number; vitamins: string[]; keep?: number; sink: string; sinkAt: number; startBy: number; refillBy: number };

/**
 * One Pokémon's build. `fuse`: the two moves Bill's machine fuses (empty: none). `kit`: the other moves, in order of
 * preference; those the machine can link are linked two by two, so that a fusion, two pairs and one move that cannot
 * be linked fill four slots. `favourites`: the moves the account's build plan marks as favourites (at most four, all
 * of `kit`); the rest of the pool is switched off as far as the game allows.
 */
export interface SpeciesBuild { fuse: string[]; kit: string[]; favourites: string[] }

/**
 * plan-14: plan-13 with Overtime cashed under 5 % of the HP bar (`cashHp` 0.05; plan-13 cashed under 30 %).
 * plan-13 was plan-12 with Overtime never cashed on the tide alone (`cashDrain` 0; plan-12 cashed once the tide took a
 * whole bar a second, however full the bar): it is cashed on the bar (`cashHp`), a spent revive or the last round.
 * plan-12 was plan-11 with every zone left 120 s into its collapse (`leaveBySec` 1200, 1200, 1320; plan-11 left every
 * zone at 1060: 20 s before the collapse in zones 1–2, 140 s before it in zone 3). plan-11 was plan-10 with no Incense burned under level 30 (`riftLevel`).
 * Measured on tier 2, forest, Mewtwo, game build mx2447m2 (0.10.46), with the item archive `stack-7`, the build
 * plan `kit-1` and the run boosts Lucky Egg, Amulet Coin and Clover Sweet (docs/results.md has the figures and the
 * plans before it).
 * plan-10 against plan-9: rifts with relics by rank and a revive kept for them, Unown altars from zone 2, every curse
 * (`spawnTarget`), the swarm and Overtime fought within a few metres of the portal (`stayLeash`, `leash`,
 * `otLeash`), the offerings Pleamar and Corriente, blessings by worth, the godroll with Nugget as the sink, four
 * skips kept for the final vitamins, and the account: the pool of `stack-7` and the three boosts.
 */
export const PLAN: Plan = {
  version: 'plan-14',
  wakeLevel: [999, 999, 999], wakeAfterSec: [420, 360, 360], wakeHp: 0.7, roarTimeout: 120,
  sealsTake: ['clock', 'swift', 'echo', 'fury', 'horde'], sealMax: [3, 3, 3, 3],
  errands: ['freechest', 'chest', 'berry', 'slots', 'meowth', 'ditto', 'cage', 'snorlax', 'magnet', 'rhydon', 'cursedchest', 'cursed', 'greed', 'hypno', 'bill', 'altar'],
  lootRange: 120, lootHp: 0.55, errandTimeout: 40, swarmLootRange: 30, errandProgress: 5, altarFromZone: 2,
  forceWithin: 30, forceHp: 0.55,
  shopGold: 400, shopRevisit: 2, slotMinSpins: 3, slotShare: 0.1, slotAllLuck: 0,
  riskHp: 0.8, spawnTarget: 99,
  leaveHp: 0.4, leaveThreat: 1, leaveBySec: [1200, 1200, 1320], stayLeash: 5,
  offerings: ['manantial', 'dique', 'rompeolas', 'pleamar', 'corriente'], cashHp: 0.05, cashAfterRound: 24, cashDrain: 0, leash: 3, otLeash: 3,
  rerollBelow: 62, skipBelow: 30, finalSkips: 4, blessings: 'worth', blessingOrder: [],
  itemSellBelow: 1, shopMinWorth: 8, restockShare: 0.1,
  direction: DIRECTION, directionLate: null, directionLateFrom: [3, 0],
  vitaminsFarm: ['exp-candy', 'cursed', 'super-lure', 'nugget', 'star-piece-v'],
  vitaminsFinal: ['calcium', 'hp-up', 'ether', 'stardust', 'pp-up'],
  swapZone: 3, swapAtSec: 720, swapHold: [], swapHoldSec: 150, vitaminsRiskLevel: 120,
  vitaminMin: 4, banishBelow: 2,
  godroll: { luck: 450, vitamins: ['cursed', 'super-lure', 'exp-candy', 'nugget'], sink: 'nugget', keep: 0, sinkAt: 6, startBy: 720, refillBy: 800 },
  hypnoStay: 6,
  builds: {
    // Mewtwo: the leaderboard build. The owner, 2026-11-28: "aim for that for mewtwo but we have to consider boost
    // moves like Encore since they boost the damage of other moves".
    150: { fuse: ['psystrike', 'psycho-boost'], kit: ['future-sight', 'perish-song', 'trick-room', 'mist', 'encore'], favourites: ['future-sight', 'perish-song', 'trick-room', 'mist'] },
  },
  borrowClass: 'special',
  account: { archive: 'stack-7', buildPlan: 'kit-1', boosts: ['lucky-egg', 'amulet-coin', 'clover-sweet'] },
  // plan-12's figures: Mewtwo, forest, tier 2, game build mx2447m2 only (docs/results.md), the unlocked preset, the route planner.
  measured: { pokemon: [150], maps: ['forest'], tiers: [2], builds: ['mx2447m2'], account: 'preset', route: 'planner' },
  rifts: true, riftHp: 0.5, riftRevive: true, riftLevel: 30, relics: 'rank', relicFirst: [], altarItems: {}, altarBySec: 480, challengeAfter: {}, porygon: [], fossil: null, dojo: {}, dojoPrize: ['critDamage', 'xpGain'], dojoHordeLife: 0.2,
  tuning: { lootRange: 90, visitRange: 60, lootCalm: 5, hordeSize: 140, shopGold: 60 },
};

export const PLANS: Record<string, Plan> = { [PLAN.version]: PLAN };

/**
 * The environment's account options for a run of `species` under the plan: the plan's own account, each part
 * replaced by what is given ('none', or an empty list of boosts: without it). The build plan applies only to a
 * Pokémon the plan has a build for.
 */
export function accountOptions(species: number, given: { archive?: string; buildPlan?: string; boosts?: string[] } = {}, plan: Plan = PLAN): { archive?: string; buildPlan?: string; boosts?: string[] } {
  const archive = given.archive ?? plan.account.archive;
  const buildPlan = given.buildPlan ?? (plan.builds[species] ? plan.account.buildPlan : 'none');
  const boosts = given.boosts ?? plan.account.boosts;
  return { ...(archive !== 'none' ? { archive } : {}), ...(buildPlan !== 'none' ? { buildPlan } : {}), ...(boosts.length ? { boosts: [...boosts] } : {}) };
}

/** `--boosts=a,b` of a command line as the list `accountOptions` takes: 'none' is the empty list, absent is not given. */
export const boostsGiven = (flag: string | undefined): { boosts?: string[] } => (flag === undefined ? {} : { boosts: flag === 'none' ? [] : flag.split(',').map((b) => b.trim()).filter(Boolean) });

/**
 * The plan with single keys replaced (nested `tuning` merged). Unknown keys are an error: a typo must not play
 * silently. The key `base` names the plan to start from (there is one).
 */
export function planWith(over: Record<string, unknown> | undefined, from?: Plan): Plan {
  const name = over?.base;
  if (name !== undefined && !(String(name) in PLANS)) throw new Error(`the player has no plan "${String(name)}" (it has: ${Object.keys(PLANS).join(', ')})`);
  const base = from ?? (name !== undefined ? PLANS[String(name)] : PLAN);
  const out: Plan = { ...base, tuning: { ...base.tuning } };
  for (const [k, v] of Object.entries(base)) if (Array.isArray(v)) (out as unknown as Record<string, unknown>)[k] = [...v];
  for (const [k, v] of Object.entries(over ?? {})) {
    if (k === 'base') continue;
    if (!(k in base)) throw new Error(`the plan has no key "${k}" (it has: ${Object.keys(base).join(', ')})`);
    if (k === 'tuning') Object.assign(out.tuning, v as object);
    else (out as unknown as Record<string, unknown>)[k] = v;
  }
  const g = out.godroll as Record<string, unknown> | null;
  if (g?.sink !== undefined) for (const key of ['sinkAt', 'startBy', 'refillBy']) if (!Number.isFinite(g[key])) throw new Error(`the plan's godroll has a sink and no "${key}": with a sink, sinkAt, startBy and refillBy are given`);
  return out;
}
