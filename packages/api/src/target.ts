import { ApiError } from './errors.ts';
import { decodeBuildCode } from '../../../src/knowledge/buildcode.ts';
import { PLAN } from '../../../src/player/plan.ts';
import type { SpeciesBuild } from '../../../src/player/plan.ts';
import { FAVOURITES_MAX, PLAN_MOVES_MAX } from '../../../src/player/kit.ts';
import type { Knowledge } from '../../../src/player/values.ts';

/**
 * A target build (spec §4.6): the build the player aims for in place of the plan's own build for that Pokémon. How
 * each offer is answered stays the player's logic. The items and relics are recorded, not steered toward (the owner's
 * decision, 2026-12-01).
 */
export interface TargetBuild {
  /** The League member the build is for. */
  pokemon: number;
  /** The two moves to fuse at Bill's machine (the game's own order of the fusion's ingredients), or null. */
  fuse: [string, string] | null;
  /** The moves held besides the Pokémon's own four and the fusion's ingredients, in the record's order (at most 8). */
  kit: string[];
  /** The build plan's favourite moves: at most four, all in `kit`. */
  favourites: string[];
  /** The vitamins, in the record's order: the plan's final vitamins. */
  vitamins: string[];
  /** Items held, with counts (a build code has no counts: 1 each). */
  items: Record<string, number>;
  relics: string[];
  source: 'run-record' | 'build-code';
}

/** A run record (the game's leaderboard run-record JSON) or `{ buildCode }` (the game's "Import a build" code). */
export type TargetInput = Record<string, unknown> | { buildCode: string };

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const invalid = (message: string, field: string, value?: unknown): never => { throw new ApiError('TARGET_INVALID', message, { field, value }); };

/** Check that every move can be held by `pokemon`: one of its own four, or offered to its evolution line. */
function checkMoves(pokemon: number, moves: string[], k: Knowledge): void {
  const own = new Set(k.kitOf(pokemon)), pool = k.learnableFamily(pokemon);
  const can = new Set([...own, ...pool.line, ...pool.shared]);
  for (const m of moves) if (!can.has(m)) throw new ApiError('TARGET_MOVE_NOT_IN_KIT', `${pokemon} cannot hold "${m}": it is not one of its own moves, nor offered to its evolution line in this game build`, { field: 'moves', value: m });
}

/** The fusion to aim for among the ones held: the Pokémon's own signature fusion if held, else the first. */
function pickFusion(pokemon: number, held: { key: string; parts: [string, string] | null }[], k: Knowledge): { key: string; parts: [string, string] } | null {
  const withParts = held.map((f) => ({ key: f.key, parts: k.fusions.get(f.key)?.ingredients ?? f.parts })).filter((f): f is { key: string; parts: [string, string] } => !!f.parts);
  return withParts.find((f) => k.fusions.get(f.key)?.member === pokemon) ?? withParts[0] ?? null;
}

function assemble(pokemon: number, moves: string[], fusions: { key: string; parts: [string, string] | null }[], favourites: string[] | null, vitamins: string[], items: Record<string, number>, relics: string[], source: TargetBuild['source'], k: Knowledge): TargetBuild {
  for (const f of fusions) if (!k.fusions.has(f.key) && !f.parts) throw new ApiError('TARGET_MOVE_NOT_IN_KIT', `fusion "${f.key}" is not in this game build and the target does not name its two moves`, { field: 'moves', value: f.key });
  const fusion = pickFusion(pokemon, fusions, k);
  // Every move the build holds, the parts of every fusion included, must be one the Pokémon can hold.
  const all = [...moves, ...fusions.flatMap((f) => k.fusions.get(f.key)?.ingredients ?? f.parts ?? [])];
  checkMoves(pokemon, all, k);
  const own = new Set(k.kitOf(pokemon));
  // The build plan's kit: the moves held beyond the Pokémon's own four and the chosen fusion's ingredients (as the
  // plan's own builds are); the parts of another fusion held are moves to hold too.
  const kit = [...new Set(all)].filter((m) => !own.has(m) && !fusion?.parts.includes(m)).slice(0, PLAN_MOVES_MAX);
  const favs = (favourites ?? kit).filter((m) => kit.includes(m)).slice(0, FAVOURITES_MAX);
  return { pokemon, fuse: fusion ? [...fusion.parts] : null, kit, favourites: favs, vitamins, items, relics, source };
}

/**
 * Read a target build for a run of `pokemon`. Refused: a target for another Pokémon or one that is not a run record
 * or build code (`TARGET_INVALID`), a move the Pokémon cannot hold (`TARGET_MOVE_NOT_IN_KIT`), a build code that does
 * not decode (`BUILD_CODE_INVALID`).
 */
export function parseTarget(input: TargetInput, pokemon: number, k: Knowledge): TargetBuild {
  if (isObj(input) && 'buildCode' in input) {
    const c = typeof input.buildCode === 'string' ? decodeBuildCode(input.buildCode, k) : null;
    if (!c) throw new ApiError('BUILD_CODE_INVALID', 'the build code does not decode: it should be the text the game\'s "Import a build" dialog takes (PBB1.…)', { field: 'buildCode' });
    if (c.member !== pokemon) invalid(`the build code is for ${c.member}, the run is for ${pokemon}`, 'buildCode', c.member);
    const fusions = c.fusions.map((key) => ({ key, parts: null }));
    return assemble(pokemon, c.moves, fusions, c.favourites, c.vitamins, Object.fromEntries(c.items.map((i) => [i, 1])), c.relics, 'build-code', k);
  }
  if (!isObj(input)) invalid('a target is a run record (the game\'s leaderboard run-record JSON) or { buildCode }', '', input);
  const r = input as Record<string, any>;
  if (!Number.isInteger(r.species)) invalid('the run record has no species', 'species', r.species);
  if (r.species !== pokemon) invalid(`the run record is for ${r.species}, the run is for ${pokemon}`, 'species', r.species);
  if (!isObj(r.build)) invalid('the run record has no build', 'build', r.build);
  const b = r.build as Record<string, any>;
  if (!Array.isArray(b.moves) || b.moves.length === 0) invalid('the run record\'s build holds no moves (build.moves)', 'build.moves', b.moves);
  const held = (b.moves as unknown[]).filter((m): m is { k: string; p?: unknown } => isObj(m) && typeof m.k === 'string');
  const isFusion = (m: { k: string }) => m.k.startsWith('fu-');
  const parts = (p: unknown): [string, string] | null => (Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string') ? [p[0], p[1]] : null);
  const moves = held.filter((m) => !isFusion(m)).map((m) => m.k);
  const fusions = held.filter(isFusion).map((m) => ({ key: m.k, parts: parts(m.p) }));
  const vitamins = (Array.isArray(b.vits) ? b.vits : []).filter((v: any) => isObj(v) && typeof v.k === 'string').map((v: any) => v.k as string);
  const items = Object.fromEntries(Object.entries(isObj(b.items) ? b.items : {}).filter(([, n]) => typeof n === 'number' && n > 0)) as Record<string, number>;
  const relics = (Array.isArray(b.held?.relics) ? b.held.relics : Array.isArray(b.relics) ? b.relics : []).filter((x: unknown) => typeof x === 'string');
  return assemble(pokemon, moves, fusions, null, vitamins, items, relics, 'run-record', k);
}

/** The plan keys a target replaces (spec §4.6): its Pokémon's build among the plan's builds, and the final vitamins. */
export function planOverrides(t: TargetBuild): { builds: Record<number, SpeciesBuild>; vitaminsFinal: string[] } {
  return { builds: { ...PLAN.builds, [t.pokemon]: { fuse: t.fuse ? [...t.fuse] : [], kit: [...t.kit], favourites: [...t.favourites] } }, vitaminsFinal: [...t.vitamins] };
}
