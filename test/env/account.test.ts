import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { knowledgeDir } from '../../src/knowledge/load.ts';
import { PLAN, accountOptions } from '../../src/player/plan.ts';
import { archiveOf, kitOf, loadValuationKnowledge } from '../../src/player/values.ts';
import { buildPlanOf } from '../../src/player/kit.ts';

// SLOW GROUP: child processes boot the real game. A player's own account in place of the unlocked preset
// (docs/environment.md), set up within what it has: the owner's account (test/fixtures/api/profile-owner.json) has
// 7 archive slots, one Amulet Coin in its bag and no Mewtwo.

const BUILD = 'mx2447m2';
if (!existsSync(join(knowledgeDir(BUILD), 'moves.json'))) throw new Error(`${knowledgeDir(BUILD)} has no export. Run "node scripts/export-knowledge.ts" (it needs the local mirror of build ${BUILD}).`);
if (!existsSync(resolve('mirror/index.html'))) throw new Error('no local game copy at mirror/: the owner makes it with "npm run mirror".');
const k = loadValuationKnowledge(BUILD);
const owner = JSON.parse(readFileSync(new URL('../fixtures/api/profile-owner.json', import.meta.url), 'utf8')).profile;
const CHILD = fileURLToPath(new URL('./play-digest.ts', import.meta.url));

type Out = { digest?: string; steps?: number; favs?: number[]; movesOff?: string[]; preset?: string; summary?: Record<string, any>; itemsOff?: string[]; boosts?: string[]; profile?: Record<string, unknown>; stage?: string; message?: string };
function play(cfg: Record<string, unknown>): Promise<Out> {
  return new Promise((done, fail) => {
    const c = spawn(process.execPath, [CHILD, JSON.stringify({ seed: 1, maxTime: 20, player: {}, ...cfg })], { stdio: ['ignore', 'pipe', 'pipe'] });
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
const ok = (o: Out): Out => { assert.ok(!o.message, `${o.stage}: ${o.message}`); return o; };

test('the unlocked preset\'s own profile given as an account plays as the preset, decision for decision', async () => {
  // The preset's account as the game holds it (no archive, no build plan, an empty bag), and the bag the preset's
  // boosts put in it: given as an account with the plan's own setup, it must be the same account and the same play.
  const dumped = ok(await play({ env: { species: 150, map: 'forest', tier: 2 }, dumpProfile: true })).profile!;
  const account = { ...dumped, bag: Object.fromEntries(PLAN.account.boosts.map((b) => [b, 1])) };
  const ENV = { species: 150, map: 'forest', tier: 2, ...accountOptions(150) };
  const [preset, given] = await Promise.all([play({ env: ENV, maxTime: 300 }), play({ env: { ...ENV, account }, maxTime: 300 })]);
  ok(preset); ok(given);
  assert.ok((preset.steps ?? 0) > 1000);
  assert.deepEqual(given.itemsOff, preset.itemsOff, 'the same archive');
  assert.deepEqual(given.boosts, preset.boosts, 'the same run boosts');
  assert.equal(given.digest, preset.digest, 'the same play');
  assert.equal(given.preset, `account:${PLAN.account.archive}:${PLAN.account.buildPlan}:${[...PLAN.account.boosts].sort().join('+')}`);
});

test('the owner\'s account: an archive within its 7 slots of items it can find, and only the boost its bag holds', async () => {
  const out = ok(await play({ env: { species: 63, map: 'forest', tier: 2, account: owner, ...accountOptions(63), boosts: PLAN.account.boosts } }));
  const slots = 5 * owner.lab.archive + owner.itemsOwned.length;
  assert.equal(slots, 7);
  assert.equal(out.itemsOff!.length, out.summary!.archived);
  assert.ok(out.itemsOff!.length > 0 && out.itemsOff!.length <= slots);
  // A Stardust-shop item the account has not bought is not in its pool: never archived.
  const locked = out.itemsOff!.filter((key) => k.items.get(key)?.shop && !owner.itemsOwned.includes(key));
  assert.deepEqual(locked, []);
  assert.ok(out.summary!.itemsInPool < k.items.size, 'the account cannot find every item');
  assert.deepEqual(out.boosts, ['amulet-coin']);
  assert.deepEqual(out.summary!.boostsNotHeld, ['clover-sweet', 'lucky-egg'].filter((b) => PLAN.account.boosts.includes(b)));
  assert.equal(out.preset, `account:${PLAN.account.archive}:none:amulet-coin`);
});

test('the owner\'s account with a target: nothing the build holds is archived, and the build plan reaches the game', async () => {
  // Five items the account can find that today's ranking would archive first.
  const ranked = archiveOf('stack-2', k, kitOf(k, 63), k.items.size).filter((key) => !k.items.get(key)!.shop);
  const keep = ranked.slice(0, 5);
  const abra = { fuse: [], kit: ['barrier', 'yawn', 'twin-beam'], favourites: ['barrier', 'twin-beam'] };
  const out = ok(await play({ env: { species: 63, map: 'forest', tier: 2, account: owner, archive: PLAN.account.archive, archiveBuild: keep, buildPlan: 'kit-1', builds: { 63: abra } } }));
  assert.equal(out.itemsOff!.length, 7);
  assert.deepEqual(out.itemsOff!.filter((key) => keep.includes(key)), []);
  // The environment checks the favourites and the moves off at every run start; the run started, so the game has them.
  assert.equal(out.preset, 'account:build:kit-1:none');
});

test('the unlocked preset with a target: the target\'s build plan reaches the game, for a Pokémon outside the plan\'s builds and for Mewtwo', async () => {
  // A target is given as the builds the build plan is made from (the runner child passes the target's plan.builds).
  const abra = { fuse: [], kit: ['barrier', 'yawn', 'twin-beam'], favourites: ['barrier', 'twin-beam'] };
  const aimed = ok(await play({ env: { species: 63, map: 'forest', tier: 2, archive: PLAN.account.archive, buildPlan: 'kit-1', builds: { 63: abra } } }));
  const want = buildPlanOf('kit-1', 63, k, { 63: abra });
  assert.deepEqual([aimed.favs, aimed.movesOff], [want.favs, want.movesOff]);
  // Mewtwo with a kit other than the plan's: the game holds the target's favourites and moves off, not the plan's.
  const mewtwo = { fuse: ['psystrike', 'psycho-boost'], kit: ['future-sight', 'mist', 'encore'], favourites: ['future-sight', 'encore'] };
  const target = ok(await play({ env: { species: 150, map: 'forest', tier: 2, archive: PLAN.account.archive, buildPlan: 'kit-1', builds: { 150: mewtwo } } }));
  const wantM = buildPlanOf('kit-1', 150, k, { 150: mewtwo }), planM = buildPlanOf('kit-1', 150, k);
  assert.notDeepEqual(wantM.favs, planM.favs);
  assert.deepEqual([target.favs, target.movesOff], [wantM.favs, wantM.movesOff]);
});

test('an account that is not an object, or archiveBuild without an account, is refused before anything is loaded', async () => {
  const [a, b] = await Promise.all([play({ env: { species: 63, account: [owner] } }), play({ env: { species: 63, archiveBuild: ['oran-berry'] } })]);
  assert.equal(a.stage, 'create');
  assert.match(a.message ?? '', /GET \/profile/);
  assert.equal(b.stage, 'create');
  assert.match(b.message ?? '', /needs an account/);
});
