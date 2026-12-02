import { PLAN } from '../../../src/player/plan.ts';
import type { Plan } from '../../../src/player/plan.ts';

/**
 * Which parts of a run's setup the plan's figures were measured with (spec §4.7). Any Pokémon, map and tier plays; a
 * part that is false has no figures behind it. Read from the plan's own data (`plan.measured`, `plan.account`).
 */
export interface Measured {
  pokemon: boolean; map: boolean; tier: boolean; gameBuild: boolean;
  /** The unlocked preset with the plan's whole setup (its archive, its build plan and every one of its run boosts). */
  account: boolean;
  /** No target: the plan's own build. */
  target: boolean;
  /** The package's route planner, on the route map of the game (the runner, and an engine without an app `route`). */
  route: boolean;
}

export interface Setup {
  pokemon: number; map: string; tier: number; gameBuild: string;
  /** `preset`: the unlocked preset; `given`: a player's own account. */
  account: 'preset' | 'given';
  /** The account's setup before a run as played: the archive, the build plan and the run boosts used. */
  setup: { archive?: string; buildPlan?: string; boosts: string[] };
  target: boolean;
  /** `planner`: the package's route planner; `app`: the app's own `route`. */
  route: 'planner' | 'app';
}

const sameSet = (a: string[], b: string[]): boolean => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

export function measuredFor(s: Setup, plan: Plan = PLAN): Measured {
  const m = plan.measured;
  return {
    pokemon: m.pokemon.includes(s.pokemon), map: m.maps.includes(s.map), tier: m.tiers.includes(s.tier), gameBuild: m.builds.includes(s.gameBuild),
    account: s.account === m.account && s.setup.archive === plan.account.archive && s.setup.buildPlan === plan.account.buildPlan && sameSet(s.setup.boosts, plan.account.boosts),
    target: !s.target,
    route: s.route === m.route,
  };
}
