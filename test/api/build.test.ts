import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(REPO, 'packages/api/dist/packages/api/src');

test('the package builds to JavaScript with declarations, and the built module works', async () => {
  execFileSync('npm', ['run', '-s', 'api:build'], { cwd: REPO, stdio: 'pipe' });
  assert.ok(existsSync(join(OUT, 'index.js')), 'index.js');
  assert.ok(existsSync(join(OUT, 'index.d.ts')), 'index.d.ts');
  const built = await import(pathToFileURL(join(OUT, 'index.js')).href);
  const e: { code: string } = new built.ApiError('RUN_OVER', 'the run is over');
  assert.equal(e.code, 'RUN_OVER');
  assert.ok(e instanceof Error);
  assert.equal(typeof built.API_VERSION, 'string');
});
