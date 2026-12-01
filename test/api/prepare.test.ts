import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ApiError } from '../../packages/api/src/errors.ts';
import { exportTables, prepare } from '../../packages/api/src/prepare.ts';

// prepare() makes a handle on the app's own game copy: its build, its version and the folder of the tables exported
// from it (spec §4.4). The export itself boots the game; the cache test below reads tables already exported.

const MIRROR = resolve('mirror');
if (!existsSync(join(MIRROR, 'index.html'))) throw new Error(`no local game copy at ${MIRROR}: the owner makes it with "npm run mirror".`);
const TABLES = resolve('data/game-knowledge');
if (!existsSync(join(TABLES, 'mx2447m2', 'species.json'))) throw new Error(`${TABLES}/mx2447m2 has no export. Run "node scripts/export-knowledge.ts".`);
const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));
const apiError = (code: string, re: RegExp) => (e: unknown) => e instanceof ApiError && e.code === code && re.test(e.message);

test('prepare: a folder that is not a game copy is GAME_NOT_FOUND, naming it', async () => {
  const empty = tmp('autoplay-nogame-');
  await assert.rejects(prepare({ gameDir: empty }), apiError('GAME_NOT_FOUND', new RegExp(empty)));
  await assert.rejects(prepare({ gameDir: join(empty, 'does-not-exist') }), apiError('GAME_NOT_FOUND', /does-not-exist/));
});

test('prepare: the local copy with its tables already exported is read from the cache, without booting the game', async () => {
  const t0 = performance.now();
  const game = await prepare({ gameDir: 'mirror', cacheDir: 'data/game-knowledge' });
  assert.ok(performance.now() - t0 < 5000, 'a cache hit');
  assert.deepEqual(game, { dir: MIRROR, build: 'mx2447m2', version: '0.10.46', knowledgeDir: join(TABLES, 'mx2447m2') });
});

test('prepare: a copy of a build the package cannot read is GAME_BUILD_UNKNOWN, naming the build and the update procedure', async () => {
  // index.html names a main chunk that is not there (a build whose code the package has never seen).
  const copy = tmp('autoplay-unknown-');
  writeFileSync(join(copy, 'index.html'), readFileSync(join(MIRROR, 'index.html'), 'utf8').replace(/main-[A-Za-z0-9_-]+-mx2447m2\.js/, 'main-ZZZZZZZZ-zz999999.js'));
  await assert.rejects(prepare({ gameDir: copy, cacheDir: tmp('autoplay-cache-') }), apiError('GAME_BUILD_UNKNOWN', /zz999999[\s\S]*docs\/game-updates\.md/));
  // The build-code chunk no longer uses the format the package reads.
  const old = tmp('autoplay-format-');
  copyFileSync(join(MIRROR, 'index.html'), join(old, 'index.html'));
  mkdirSync(join(old, 'assets'));
  const chunk = readdirSync(join(MIRROR, 'assets')).find((f) => /^buildshare-.*-mx2447m2\.js$/.test(f))!;
  writeFileSync(join(old, 'assets', chunk), readFileSync(join(MIRROR, 'assets', chunk), 'utf8').replaceAll('`PBB1.`', '`PBB2.`'));
  await assert.rejects(prepare({ gameDir: old, cacheDir: 'data/game-knowledge' }), apiError('GAME_BUILD_UNKNOWN', /build code[\s\S]*mx2447m2/));
});

test('exportTables: the export prepare runs on a cache miss, in a process of its own, from the copy given', async () => {
  const out = tmp('autoplay-export-');
  const header = await exportTables(MIRROR, out, [150]);
  assert.equal(header.build, 'mx2447m2');
  assert.equal(header.gameVersion, '0.10.46');
  for (const f of ['species.json', 'moves.json', 'items.json']) assert.ok(existsSync(join(out, f)), f);
  const species = JSON.parse(readFileSync(join(out, 'species.json'), 'utf8'));
  assert.deepEqual(species.species.map((s: { id: number }) => s.id), [150]);
});
