import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './errors.ts';
import { BUILD_CODE_PREFIX } from '../../../src/knowledge/buildcode.ts';

/** A game copy the package can play: what `prepare()` returns, and what the engine and the runner take. */
export interface GameHandle {
  /** The game copy's folder (absolute). */
  dir: string;
  /** The game's build id, from the copy's own index.html (e.g. `mx2447m2`). */
  build: string;
  /** The game's version, from the bundle's own release list as the export read it (e.g. `0.10.46`). */
  version: string;
  /** The folder of the tables exported from this copy (items.json, moves.json, species.json). */
  knowledgeDir: string;
}

/** The header of an exported dataset, as far as `prepare` reads it. */
export interface TablesHeader { build: string; gameVersion: string | null; [k: string]: unknown }

const UPDATE = 'docs/game-updates.md in the autoplay repository is the procedure that makes a new game build readable';
const TABLES = ['species.json', 'moves.json', 'items.json'];

/**
 * Check a copy of the game and make its tables (spec §4.4). The tables are exported once per build into
 * `<cacheDir>/<build>/` (default `cacheDir`: `autoplay-cache` next to the copy) and read from there afterwards; the
 * first export boots the game in a process of its own and takes minutes.
 * Refused: a folder without the game's index.html (`GAME_NOT_FOUND`); a build whose code the package cannot read, or
 * whose build-code format is not the one the package reads (`GAME_BUILD_UNKNOWN`).
 */
export async function prepare(o: { gameDir: string; cacheDir?: string }): Promise<GameHandle> {
  const dir = resolve(o.gameDir);
  const html = join(dir, 'index.html');
  if (!existsSync(html)) throw new ApiError('GAME_NOT_FOUND', `no game copy in ${dir}: it has no index.html`, { field: 'gameDir', value: dir });
  const entry = /<script type="module"[^>]*\ssrc="\.\/assets\/(main-[A-Za-z0-9_-]+\.js)"/.exec(readFileSync(html, 'utf8'))?.[1];
  const build = entry ? /-([a-z0-9]+)\.js$/.exec(entry)?.[1] : undefined;
  if (!entry || !build) throw new ApiError('GAME_NOT_FOUND', `${html} names no main module of the game (assets/main-<hash>-<build>.js)`, { field: 'gameDir', value: dir });
  const assets = join(dir, 'assets');
  const share = existsSync(assets) ? readdirSync(assets).find((f) => f.startsWith('buildshare-') && f.endsWith(`-${build}.js`)) : undefined;
  if (share && !readFileSync(join(assets, share), 'utf8').includes(`\`${BUILD_CODE_PREFIX}\``)) {
    throw new ApiError('GAME_BUILD_UNKNOWN', `game build ${build}: its build code is not the format the package reads (${BUILD_CODE_PREFIX}…, assets/${share}). ${UPDATE}.`, { field: 'gameDir', value: build });
  }
  const knowledgeDir = join(resolve(o.cacheDir ?? join(dir, '..', 'autoplay-cache')), build);
  let header = cachedHeader(knowledgeDir, build);
  if (!header) {
    if (!existsSync(join(assets, entry))) throw new ApiError('GAME_BUILD_UNKNOWN', `game build ${build}: its main module assets/${entry} is not in ${dir}, so the package cannot read it. ${UPDATE}.`, { field: 'gameDir', value: build });
    try { header = await exportTables(dir, knowledgeDir); } catch (e) {
      throw new ApiError('GAME_BUILD_UNKNOWN', `game build ${build}: the package could not read its tables (${(e as Error).message}). ${UPDATE}.`, { field: 'gameDir', value: build });
    }
    if (header.build !== build) throw new ApiError('GAME_BUILD_UNKNOWN', `the copy in ${dir} names build ${build} but runs build ${header.build}. ${UPDATE}.`, { field: 'gameDir', value: build });
  }
  return { dir, build, version: header.gameVersion ?? 'unknown', knowledgeDir };
}

/** The tables already exported for `build` in `dir`, or null. */
function cachedHeader(dir: string, build: string): TablesHeader | null {
  if (!TABLES.every((f) => existsSync(join(dir, f)))) return null;
  const headers = TABLES.map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')).header as TablesHeader);
  return headers.every((h) => h?.build === build) ? headers[0] : null;
}

/**
 * Export the tables of the game copy in `gameDir` into `outDir`, in a process of its own (one game per process).
 * `only`: some League members only (a partial export, for tests). Returns the species dataset's header.
 */
export function exportTables(gameDir: string, outDir: string, only?: number[]): Promise<TablesHeader> {
  const here = fileURLToPath(import.meta.url);
  const child = join(dirname(here), `prepare-child${here.endsWith('.ts') ? '.ts' : '.js'}`);
  return new Promise((done, fail) => {
    const c = spawn(process.execPath, [child, JSON.stringify({ gameDir: resolve(gameDir), outDir: resolve(outDir), only })], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => {
      const m = /@@(RESULT|ERROR)@@(.*)/.exec(out);
      if (!m) return fail(new Error(`the export process ended with no result (exit ${code}): ${err.trim().split('\n').slice(-3).join(' ')}`));
      const v = JSON.parse(m[2]);
      if (m[1] === 'ERROR') return fail(new Error(String(v)));
      done(v as TablesHeader);
    });
  });
}
