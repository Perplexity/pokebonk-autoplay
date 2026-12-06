import { ApiError } from './errors.ts';
import { API_VERSION } from './version.ts';
import { validateProfile } from './profile.ts';
import { parseTarget, planOverrides } from './target.ts';
import type { TargetBuild, TargetInput } from './target.ts';
import { measuredFor } from './measured.ts';
import type { Measured } from './measured.ts';
import type { GameHandle } from './prepare.ts';
import { runSetup } from './setup.ts';
import type { RunSetup, SetupInput } from './setup.ts';
import { PLAN } from '../../../src/player/plan.ts';
import { playerAdvisor } from '../../../src/player/policy.ts';
import { loadValuationKnowledge } from '../../../src/player/values.ts';
import { UnknownSituationError } from '../../../src/environment/types.ts';
import type { Action, Observation } from '../../../src/environment/types.ts';
import type { Nav } from '../../../src/observations/snapshot.ts';
import { routeOn } from '../../../src/observations/route.ts';
import type { RouteMap } from '../../../src/observations/route.ts';

export type { Measured, Setup } from './measured.ts';
export { measuredFor } from './measured.ts';
export type { RunSetup, SetupInput } from './setup.ts';
/** What the player plays for. Only `ranked-kos` (the most ranked KOs, as measured) today; speedrun and Progression come later. */
export type Mode = 'ranked-kos';
export const MODES: readonly Mode[] = ['ranked-kos'];

/** Carried by every response: which package, plan, game build and mode answered, and what of the setup has figures. */
export interface Meta { api: string; plan: string; gameBuild: string; mode: Mode; measured: Measured }

export interface EngineOptions {
  /** From `prepare()`. */
  game: GameHandle;
  /** The League member played (its Pokédex number, e.g. 150). */
  pokemon: number;
  map: string;
  tier: number;
  /** The account: the `profile` object of the game's GET /profile response, or `'preset'` (the unlocked preset the plan was measured on). */
  account: Record<string, unknown> | 'preset';
  /** A leaderboard run record or `{ buildCode }`: the build aimed for in place of the plan's own (spec §4.6). */
  target?: TargetInput;
  mode?: Mode;
  /**
   * The app's own route planner, in place of the package's: a path from the player to (x, z) on the map, asked about
   * twice a second. Without it (the usual case) the engine plans on the route map the observations carry
   * (docs/api/observation.md#the-route-map), as the runner does.
   */
  route?: (x: number, z: number) => Nav | null;
}

export interface Decision {
  /** What to do: a play action (a direction and buttons) in the play phase, an option or extra action in a dialog. */
  action: Action;
  /** Why, in one line. */
  reason: string;
  /** What the player is doing (`farm`, `stay`, `portal`, …) and its note. */
  intent: { kind: string; note: string };
  meta: Meta;
}

export interface Engine {
  /** Start a new run (the next observation is that run's first). */
  reset(seed: number): void;
  /** The decision for one observation. Observations come in the game's order; the same one again gets the same answer. */
  decide(observation: Observation): Decision;
  readonly meta: Meta;
  /** The target build read from `target`, or null. */
  readonly target: TargetBuild | null;
  /**
   * The account's settings before a run, as the player sets them (docs/api/inputs.md#the-setup-before-a-run): the item
   * archive, the build plan and the run boosts. `findable`: the item keys the app's game counts in the account's pool.
   * Only for a player's own account (the runner sets the preset up itself).
   */
  setupFor(input: SetupInput): RunSetup;
}

/** An engine plays one run at a time: what the player is, with its memory of the run, behind a stable interface (spec §4.2). */
export function createEngine(o: EngineOptions): Engine {
  const mode = o.mode ?? 'ranked-kos';
  if (!MODES.includes(mode)) throw new ApiError('OPTION_INVALID', `mode "${String(mode)}" is not one the package plays (it plays: ${MODES.join(', ')})`, { field: 'mode', value: mode });
  const knowledge = loadValuationKnowledge(o.game.build, o.game.knowledgeDir);
  if (o.account !== 'preset') validateProfile(o.account, o.pokemon, knowledge);
  else if (knowledge.kitOf(o.pokemon).length === 0) throw new ApiError('OPTION_INVALID', `${o.pokemon} is not a League member of game build ${o.game.build}`, { field: 'pokemon', value: o.pokemon });
  const target = o.target !== undefined ? parseTarget(o.target, o.pokemon, knowledge) : null;
  // The route map in force (the last one an observation carried), and every map sent in this run by id.
  const maps = new Map<string, RouteMap>();
  let map: RouteMap | null = null, at = { x: 0, z: 0 };
  const planRoute = o.route ?? ((x: number, z: number) => routeOn(map, at.x, at.z, x, z));
  const adv = playerAdvisor({ plan: target ? planOverrides(target) : undefined, build: o.game.build, knowledgeDir: o.game.knowledgeDir, planRoute });
  const meta: Meta = {
    api: API_VERSION, plan: PLAN.version, gameBuild: o.game.build, mode,
    measured: measuredFor({
      pokemon: o.pokemon, map: o.map, tier: o.tier, gameBuild: o.game.build, account: o.account === 'preset' ? 'preset' : 'given',
      setup: { ...PLAN.account }, target: !!target, route: o.route ? 'app' : 'planner',
    }),
  };
  let last: { step: number; seen: string; response: Decision } | null = null;
  return {
    meta, target,
    setupFor(input: SetupInput): RunSetup {
      if (o.account === 'preset') throw new ApiError('OPTION_INVALID', 'setupFor is for a player\'s own account: the runner sets the preset up itself', { field: 'account', value: 'preset' });
      return runSetup({ pokemon: o.pokemon, account: o.account, target, knowledge, knowledgeDir: o.game.knowledgeDir }, input);
    },
    reset(_seed: number) { adv.reset(); last = null; maps.clear(); map = null; },
    decide(obs: Observation): Decision {
      if (obs.phase === 'over') throw new ApiError('RUN_OVER', 'the run is over: reset() starts the next one', { field: 'phase', value: obs.phase });
      const seen = JSON.stringify(obs);
      if (last && obs.step === last.step) {
        if (seen === last.seen) return last.response;
        throw new ApiError('OBSERVATION_OUT_OF_ORDER', `step ${obs.step} was already answered for another observation`, { field: 'step', value: obs.step });
      }
      if (last && obs.step < last.step) throw new ApiError('OBSERVATION_OUT_OF_ORDER', `step ${obs.step} comes after step ${last.step} was answered: observations come in the game's order`, { field: 'step', value: obs.step });
      const next = obs.map === undefined ? map : mapOf(obs.map, maps);
      if (next && !maps.has(next.id)) maps.set(next.id, next);
      map = next;
      const p = obs.snapshot.player;
      at = { x: typeof p.rawX === 'number' ? p.rawX : p.x, z: typeof p.rawZ === 'number' ? p.rawZ : p.z };
      let action: Action, reason: string;
      try {
        if (obs.phase === 'choice') {
          const c = adv.choose(obs);
          adv.noteChoice(obs, c.action, c.reason);
          action = c.action; reason = c.reason;
        } else {
          action = adv.commit(obs, adv.peek(adv.advise(obs)));
          reason = adv.state.note || adv.state.intent;
        }
      } catch (e) {
        if (e instanceof UnknownSituationError) throw new ApiError('UNKNOWN_SITUATION', e.message, { value: e.details });
        throw e;
      }
      const response: Decision = { action, reason, intent: { kind: adv.state.intent, note: adv.state.note }, meta };
      last = { step: obs.step, seen, response };
      return response;
    },
  };
}

/** The route map an observation names: a whole map (checked), or the id of one sent earlier in the run. */
function mapOf(m: unknown, maps: ReadonlyMap<string, RouteMap>): RouteMap {
  const bad = (why: string): never => { throw new ApiError('MAP_INVALID', `observation.map: ${why}`, { field: 'map' }); };
  if (!m || typeof m !== 'object') return bad('not an object');
  const r = m as Partial<RouteMap>;
  if (typeof r.id !== 'string' || r.id.length === 0) return bad('no id');
  if (r.heights === undefined) return maps.get(r.id) ?? bad(`map "${r.id}" was never sent whole in this run: send the whole map the first time`);
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!Number.isInteger(r.size) || r.size! < 1 || !num(r.cell) || r.cell! <= 0 || !num(r.half) || !num(r.limit)) return bad('size, cell, half and limit are numbers (size a whole number of nodes, cell more than 0)');
  const n = r.size! * r.size!;
  if (!Array.isArray(r.heights) || r.heights.length !== n || !r.heights.every(num)) return bad(`heights: ${n} numbers (size × size)`);
  if (!Array.isArray(r.blocked) || r.blocked.length !== n || !r.blocked.every((v) => v === 0 || v === 1)) return bad(`blocked: ${n} numbers, each 0 or 1`);
  if (!Array.isArray(r.props) || !r.props.every((q) => Array.isArray(q) && q.length === 4 && q.every(num))) return bad('props: a list of [x, z, r, top], four numbers each');
  // A copy: the app may reuse its own object for the next map.
  return structuredClone(r) as RouteMap;
}
