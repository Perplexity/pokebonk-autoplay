/**
 * The account's settings before a run (docs/api/inputs.md#the-setup-before-a-run), for an app that starts its runs
 * itself: the same item archive, build plan and run boosts the runner gives the game (runner-child.ts and the
 * environment's adoptAccount), worked out without the game. The one thing only the game knows, which items the account
 * can find (the game's own `meta.itemInPool`), the app reads from its game and passes in.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiError } from './errors.ts';
import type { TargetBuild } from './target.ts';
import { planOverrides } from './target.ts';
import { PLAN, accountOptions, planWith } from '../../../src/player/plan.ts';
import { buildPlanOf } from '../../../src/player/kit.ts';
import { archiveFromBuild, archiveOf, kitOf } from '../../../src/player/values.ts';
import type { Knowledge } from '../../../src/player/values.ts';

/** What the player sets in the account before a run. */
export interface RunSetup {
  /** The item archive, for `profile.itemsOff`; null: the account's own archive is kept. */
  itemsOff: string[] | null;
  /**
   * The build plan for the Pokémon's family, or null (none: the account's own is kept). `movesOff` goes into
   * `profile.movesOff[family]`; `moves` and `favourites` (move ids) into the game's own build-plan store.
   */
  buildPlan: { family: number; moves: number[]; favourites: number[]; movesOff: string[] } | null;
  /** The run boosts to ask for when the run starts: the player's, only those the account's bag holds, sorted, each once. */
  boosts: string[];
}

/** The input an app gives: the item keys its game counts in the account's pool (the game's `meta.itemInPool(key)`). */
export interface SetupInput { findable: string[] }

/** Each species' family, from the build's species table (the number the game files build plans under). */
function familyOf(knowledgeDir: string, species: number): number {
  const sp = JSON.parse(readFileSync(join(knowledgeDir, 'species.json'), 'utf8'));
  const entry = (sp.pokedex ?? []).find((x: { id: number }) => x.id === species);
  if (!entry || !Number.isInteger(entry.family)) throw new ApiError('OPTION_INVALID', `the species table of this game build has no family for ${species}`, { field: 'pokemon', value: species });
  return entry.family;
}

export function runSetup(o: { pokemon: number; account: Record<string, unknown>; target: TargetBuild | null; knowledge: Knowledge; knowledgeDir: string }, input: SetupInput): RunSetup {
  if (!input || !Array.isArray(input.findable) || input.findable.some((k) => typeof k !== 'string')) throw new ApiError('OPTION_INVALID', 'findable must be a list of item keys (the items the game counts in the account\'s pool)', { field: 'findable', value: input?.findable });
  const plan = o.target ? planWith(planOverrides(o.target)) : PLAN;
  const setup = accountOptions(o.pokemon, {}, plan);
  const account = o.account as Record<string, any>;
  // The pool: the items the game says the account can find, of the items this build has (an unknown key is dropped).
  const pool = new Set(input.findable.filter((key) => o.knowledge.items.has(key)));
  const slots = 5 * (Number(account.lab?.archive) || 0) + (Array.isArray(account.itemsOwned) ? account.itemsOwned.length : 0);
  const kit = kitOf(o.knowledge, o.pokemon);
  const itemsOff = o.target ? archiveFromBuild(o.knowledge, kit, slots, pool, Object.keys(o.target.items))
    : setup.archive != null ? archiveOf(setup.archive, o.knowledge, kit, slots, pool) : null;
  const buildPlan = setup.buildPlan != null
    ? (() => { const bp = buildPlanOf(setup.buildPlan!, o.pokemon, o.knowledge, o.target ? plan.builds : undefined); return { family: familyOf(o.knowledgeDir, o.pokemon), moves: bp.moves, favourites: bp.favs, movesOff: bp.movesOff }; })()
    : null;
  const bag: Record<string, unknown> = account.bag && typeof account.bag === 'object' ? account.bag : {};
  const boosts = [...new Set((setup.boosts ?? []).filter((id) => Number(bag[id]) >= 1))].sort();
  return { itemsOff, buildPlan, boosts };
}
