import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { knowledgeDir } from '../../src/knowledge/load.ts';
import { accountOptions } from '../../src/player/plan.ts';
import { playerAdvisor } from '../../src/player/policy.ts';

// SLOW GROUP: three child processes each boot the real game and play 300 s of seed 1 with the player; three more
// boot it and stop at an error. The game copy's folder and the tables' folder as options (docs/environment.md):
// play is the same wherever they are, and a folder without them fails by name instead of falling back to the default.

const BUILD = 'mx2447m2';
const TABLES = knowledgeDir(BUILD);
if (!existsSync(join(TABLES, 'moves.json'))) throw new Error(`${TABLES} has no export. Run "node scripts/export-knowledge.ts" (it needs the local mirror of build ${BUILD}).`);
const MIRROR = resolve('mirror');
if (!existsSync(join(MIRROR, 'index.html'))) throw new Error(`no local game copy at ${MIRROR}: the owner makes it with "npm run mirror".`);

const CHILD = fileURLToPath(new URL('./play-digest.ts', import.meta.url));
const ENV = { species: 150, map: 'forest', tier: 2, ...accountOptions(150) };
const empty = () => mkdtempSync(join(tmpdir(), 'autoplay-empty-'));

type Out = { digest?: string; steps?: number; stage?: string; message?: string };
function play(env: Record<string, unknown>, player: Record<string, unknown> = {}, maxTime = 300): Promise<Out> {
  return new Promise((done, fail) => {
    const c = spawn(process.execPath, [CHILD, JSON.stringify({ seed: 1, maxTime, env, player })], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => {
      const m = /@@(RESULT|ERROR)@@(.*)/.exec(out);
      if (!m) return fail(new Error(`play-digest gave nothing (exit ${code})\n${err.slice(-2000)}`));
      done(JSON.parse(m[2]));
    });
  });
}

test('the game copy\'s folder and the tables\' folder as options: the same play, decision for decision', async () => {
  // The tables in a folder of their own, away from the default.
  const copy = mkdtempSync(join(tmpdir(), 'autoplay-tables-'));
  cpSync(TABLES, copy, { recursive: true });
  const [plain, named, moved] = await Promise.all([
    play(ENV),
    play({ ...ENV, gameDir: MIRROR }, { knowledgeDir: TABLES }),
    play({ ...ENV, gameDir: MIRROR, knowledgeDir: copy }, { knowledgeDir: copy }),
  ]);
  assert.ok(plain.digest, `default: ${plain.message}`);
  assert.ok((plain.steps ?? 0) > 1000, 'a real stretch of play');
  assert.equal(named.digest, plain.digest, `gameDir and the player's knowledgeDir named explicitly: ${named.message ?? ''}`);
  assert.equal(moved.digest, plain.digest, `the tables moved to ${copy} for both the environment and the player: ${moved.message ?? ''}`);
});

test('a folder without the game copy or the tables fails by name, and never falls back to the default', async () => {
  const noGame = empty(), noTablesEnv = empty(), noTablesPlayer = empty();
  const [a, b, c] = await Promise.all([
    play({ ...ENV, gameDir: noGame }, {}, 5),
    play({ ...ENV, knowledgeDir: noTablesEnv }, {}, 5),
    play(ENV, { knowledgeDir: noTablesPlayer }, 5),
  ]);
  assert.equal(a.stage, 'reset');
  assert.match(a.message ?? '', new RegExp(noGame), 'the empty game folder is named');
  assert.equal(b.stage, 'reset', 'the environment reads the tables at reset for the archive and the build plan');
  assert.match(b.message ?? '', new RegExp(noTablesEnv), 'the environment\'s empty tables folder is named');
  assert.equal(c.stage, 'play', 'the player reads the tables at its first decision');
  assert.match(c.message ?? '', new RegExp(noTablesPlayer), 'the player\'s empty tables folder is named');
});

test('two players in one process with different tables folders for the same build each read their own', () => {
  const other = mkdtempSync(join(tmpdir(), 'autoplay-tables-'));
  cpSync(TABLES, other, { recursive: true });
  const items = JSON.parse(readFileSync(join(other, 'items.json'), 'utf8'));
  items.heldItems = items.heldItems.slice(1);
  writeFileSync(join(other, 'items.json'), JSON.stringify(items));
  const a = playerAdvisor({ build: BUILD, knowledgeDir: TABLES }).knowledge;
  const b = playerAdvisor({ build: BUILD, knowledgeDir: other }).knowledge;
  const again = playerAdvisor({ build: BUILD }).knowledge;
  assert.equal(b.items.size, a.items.size - 1);
  assert.equal(again.items.size, a.items.size, 'the default folder is still the default');
});
