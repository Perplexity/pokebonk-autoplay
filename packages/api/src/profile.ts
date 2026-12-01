import { ApiError } from './errors.ts';
import type { Knowledge } from '../../../src/player/values.ts';

/**
 * The account: the `profile` object of the game's response to `GET /profile` (spec §4.5). The package reads these
 * fields of it; every other field is passed to the game untouched, and the game fills in any that is missing with its
 * own default.
 *
 *   league       the League members the account has: the chosen Pokémon must be one
 *   unlocked     the Pokédex families unlocked
 *   lab          Lab upgrades and their levels (the archive's slots: 5 per level of `archive`)
 *   itemsOwned   the Stardust-shop items bought (each adds one archive slot)
 *   itemsOff     the item archive as saved; replaced for the run by the player's (spec §4.5)
 *   movesOff     moves switched off, per family; the chosen Pokémon's family's replaced by the player's build plan
 *   bag          the run boosts held; a run starts only with the plan's boosts the bag holds
 *   biomes       the highest tier reached on each map
 *   friendship   friendship points per League member
 *   research     research progress per family
 *   shinies      the shinies caught
 *   johtoForms   the alternative forms unlocked
 */
export const PROFILE_FIELDS_READ: readonly string[] = ['league', 'unlocked', 'lab', 'itemsOwned', 'itemsOff', 'movesOff', 'bag', 'biomes', 'friendship', 'research', 'shinies', 'johtoForms'];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const bad = (field: string, message: string, value?: unknown): never => { throw new ApiError('PROFILE_INVALID', `profile.${field || '(the profile itself)'}: ${message}`, { field, value }); };

function intList(p: Record<string, unknown>, field: string): void {
  if (field in p && p[field] !== undefined && !(Array.isArray(p[field]) && (p[field] as unknown[]).every((x) => Number.isInteger(x)))) bad(field, 'must be a list of whole numbers', p[field]);
}
function strList(p: Record<string, unknown>, field: string): void {
  if (field in p && p[field] !== undefined && !(Array.isArray(p[field]) && (p[field] as unknown[]).every((x) => typeof x === 'string'))) bad(field, 'must be a list of keys', p[field]);
}
function numbers(p: Record<string, unknown>, field: string, min: number): void {
  if (!(field in p) || p[field] === undefined) return;
  if (!isObj(p[field])) bad(field, 'must be an object', p[field]);
  for (const [k, v] of Object.entries(p[field] as Record<string, unknown>)) if (typeof v !== 'number' || !Number.isFinite(v) || v < min) bad(`${field}.${k}`, `must be a number of at least ${min}`, v);
}
function object(p: Record<string, unknown>, field: string): void {
  if (field in p && p[field] !== undefined && !isObj(p[field])) bad(field, 'must be an object', p[field]);
}

/**
 * Check an account's profile for a run of `pokemon` and return a copy of it. Refused (`PROFILE_INVALID`, with the
 * field named): anything that is not an object; a field the package reads with the wrong shape; a profile in which
 * `pokemon` is not a League member (the account has not unlocked it). A field the game fills in itself may be missing,
 * except `league`.
 */
export function validateProfile(profile: unknown, pokemon: number, knowledge: Knowledge): Record<string, unknown> {
  if (!isObj(profile)) bad('', 'must be the `profile` object of the game\'s GET /profile response', profile);
  const p = profile as Record<string, unknown>;
  if (!Array.isArray(p.league)) bad('league', 'must be the list of the account\'s League members', p.league);
  intList(p, 'league'); intList(p, 'unlocked'); intList(p, 'shinies'); intList(p, 'johtoForms');
  strList(p, 'itemsOwned'); strList(p, 'itemsOff');
  numbers(p, 'lab', 0); numbers(p, 'bag', 0); numbers(p, 'biomes', 0); numbers(p, 'friendship', 0); numbers(p, 'research', 0);
  object(p, 'movesOff');
  if (knowledge.kitOf(pokemon).length === 0) bad('league', `${pokemon} is not a League member of this game build`, pokemon);
  if (!(p.league as number[]).includes(pokemon)) bad('league', `the account has not unlocked ${pokemon}: it is not among its League members`, pokemon);
  return structuredClone(p);
}
