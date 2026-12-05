import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { API_VERSION } from '../../packages/api/src/version.ts';

// The release tarball (spec §6): the built package, its declarations and its docs; never the game copy or its tables.

test('the release, dry run: the tarball holds the build, its declarations and the docs, and nothing of the game', () => {
  const out = JSON.parse(execFileSync(process.execPath, ['scripts/api-release.ts', '--dry-run'], { stdio: ['ignore', 'pipe', 'inherit'] }).toString());
  const files: string[] = out.files;
  for (const f of ['dist/packages/api/src/index.js', 'dist/packages/api/src/index.d.ts', 'dist/packages/api/src/runner-child.js', 'dist/packages/api/src/prepare-child.js', 'docs/api/README.md', 'docs/api/errors.md', 'README.md', 'CHANGELOG.md', 'package.json']) assert.ok(files.includes(f), f);
  assert.deepEqual(files.filter((f) => /(^|\/)(mirror|data)\//.test(f)), []);
  assert.ok(!files.some((f) => f.startsWith('test/')), 'no test file or fixture');
});

test('the release is refused without a changelog entry for its version', () => {
  const dir = mkdtempSync(join(tmpdir(), 'autoplay-changelog-'));
  writeFileSync(join(dir, 'CHANGELOG.md'), '# Changelog\n\n## 0.0.9\n');
  const r = spawnSync(process.execPath, ['scripts/api-release.ts', '--dry-run', `--changelog=${join(dir, 'CHANGELOG.md')}`], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.ok(r.stderr.includes(`no entry "## ${API_VERSION}"`), r.stderr);
});

test('the packed package works installed elsewhere: imported from its tarball, it prepares the local copy, makes an engine and plays a runner run', async () => {
  // npm pack into a temp folder, unpack as node_modules/autoplay-player, and lend it this repository's happy-dom (no
  // network: nothing is fetched).
  const dir = mkdtempSync(join(tmpdir(), 'autoplay-install-'));
  execFileSync(process.execPath, ['scripts/api-release.ts', '--dry-run'], { stdio: 'ignore' });
  const tgz = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', dir], { cwd: 'packages/api', stdio: ['ignore', 'pipe', 'inherit'] }).toString())[0].filename;
  const mod = join(dir, 'node_modules');
  execFileSync('mkdir', ['-p', join(mod, 'autoplay-player'), join(mod, '@happy-dom')]);
  execFileSync('tar', ['-xzf', join(dir, tgz), '-C', join(mod, 'autoplay-player'), '--strip-components=1']);
  symlinkSync(resolve('node_modules/happy-dom'), join(mod, 'happy-dom'));
  symlinkSync(resolve('node_modules/@happy-dom/global-registrator'), join(mod, '@happy-dom', 'global-registrator'));
  writeFileSync(join(dir, 'app.mjs'), `import { prepare, createEngine, createRunner, API_VERSION } from 'autoplay-player';
const game = await prepare({ gameDir: ${JSON.stringify(resolve('mirror'))}, cacheDir: ${JSON.stringify(resolve('data/game-knowledge'))} });
const engine = createEngine({ game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' });
const run = await createRunner({ game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' }).play({ seed: 1, maxGameTime: 5 });
console.log(JSON.stringify({ api: API_VERSION, build: game.build, plan: engine.meta.plan, ran: run.gameTime >= 5 }));`);
  const out = JSON.parse(execFileSync(process.execPath, ['app.mjs'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] }).toString());
  assert.deepEqual(out, { api: '0.4.0', build: 'mx2447m2', plan: 'plan-14', ran: true }, 'the runner\'s game process starts from the built package too');
});
