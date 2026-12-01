import { ORIGIN } from '../sim/net.ts';
import type { Knowledge } from '../player/values.ts';

/**
 * The game's build code: what its "Import a build" dialog takes (docs/api/notes/build-code.md). The prefix, then the
 * build as JSON in base64url without padding. The whole build is in the code; decoding needs no server.
 *
 * The game's own decoder checks a code against the League, item and relic tables of the running game, so it can be
 * called only inside a booted game. `decodeBuildCode` reads the same format with the exported tables
 * (`data/game-knowledge`) instead; test/knowledge/buildcode.test.ts requires both to agree on codes the game's own
 * encoder makes. The author's display name and account id that a code carries are never returned.
 */
export const BUILD_CODE_PREFIX = 'PBB1.';

/** A build code's content, in move, vitamin, item and relic keys. */
export interface BuildCodeContent {
  /** The League member (species id). */
  member: number;
  /** The plan's moves, in the code's order. */
  moves: string[];
  /** The favourite moves, in the code's order. */
  favourites: string[];
  vitamins: string[];
  /** Fusion keys (`fu-150`). */
  fusions: string[];
  items: string[];
  /** The item archive the code carries (items the game knows, at most 400). */
  archive: string[];
  /** Relics the game knows, at most 3, without repeats. */
  relics: string[];
  /** Moves switched off, at most 40. */
  off: string[];
  /** The starting move, if the code names one. */
  start: string | null;
}

const ints = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x) => Number.isInteger(x)) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** Read a build code (found anywhere in `text`, as the game finds it); `null` when the game would show no build. */
export function decodeBuildCode(text: string, k: Knowledge): BuildCodeContent | null {
  const at = text.indexOf(BUILD_CODE_PREFIX);
  if (at < 0) return null;
  const payload = /^[A-Za-z0-9_-]+/.exec(text.slice(at + BUILD_CODE_PREFIX.length))?.[0];
  if (!payload) return null;
  let j: any;
  try {
    // The game's own steps: atob on the base64 alphabet, then the bytes as UTF-8.
    j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
  } catch { return null; }
  if (!j || !Number.isInteger(j.m) || k.kitOf(j.m).length === 0 || !Array.isArray(j.p)) return null;
  const key = (n: number): string | undefined => k.movesById.get(n)?.key;
  const keys = (ns: number[]): string[] => ns.map(key).filter((x): x is string => x != null);
  return {
    member: j.m,
    moves: keys(ints(j.p[0])),
    favourites: keys(ints(j.p[4])),
    vitamins: strs(j.p[1]),
    fusions: strs(j.p[2]),
    items: strs(j.p[3]),
    archive: Array.isArray(j.p[6]) ? strs(j.p[6]).filter((x) => k.items.has(x)).slice(0, 400) : [],
    relics: [...new Set(strs(j.r).filter((x) => k.relics.has(x)))].slice(0, 3),
    off: strs(j.o).slice(0, 40),
    start: Number.isInteger(j.s) && j.s > 0 ? key(j.s) ?? null : null,
  };
}

/** The game's own encoder and decoder, for tests that compare with them. */
export interface GameBuildCodeFunctions {
  /** `(build, author, items = [], from = '') => code` */
  encode: (build: unknown, author: string, items?: string[], from?: string) => string;
  /** `(text) => { build, author, items } | null` */
  decode: (text: string) => unknown;
}

/** Function exports found by what their source does (the names are minified). Each must match exactly one export. */
const SHAPES: Record<keyof GameBuildCodeFunctions, (src: string) => boolean> = {
  encode: (src) => /JSON\.stringify\(\{m:[\w$]+\.member,p:\[/.test(src),
  decode: (src) => /Number\.isInteger\([\w$]+\.m\)/.test(src) && /\.p\[5\]/.test(src),
};

/** Find the game's encoder and decoder among the exports of `paths` (URL paths of chunks, e.g. `/assets/x.js`) in a booted game. */
export async function readBuildCodeFunctions(paths: string[]): Promise<GameBuildCodeFunctions> {
  const hits: Record<string, { fn: unknown; where: string }[]> = { encode: [], decode: [] };
  for (const path of paths) {
    const mod = (await import(`${ORIGIN}${path}`)) as Record<string, unknown>;
    for (const [name, value] of Object.entries(mod)) {
      if (typeof value !== 'function') continue;
      const src = Function.prototype.toString.call(value);
      for (const [k, test] of Object.entries(SHAPES)) if (test(src) && !hits[k].some((h) => h.fn === value)) hits[k].push({ fn: value, where: `${path.split('/').pop()}#${name}` });
    }
  }
  for (const [k, h] of Object.entries(hits)) if (h.length !== 1) throw new Error(`[knowledge] the game's build-code ${k}r: expected exactly one matching export, found ${h.length}${h.length ? ` (${h.map((x) => x.where).join(', ')})` : ''}. The game build has changed; re-read docs/api/notes/build-code.md.`);
  return { encode: hits.encode[0].fn as GameBuildCodeFunctions['encode'], decode: hits.decode[0].fn as GameBuildCodeFunctions['decode'] };
}
