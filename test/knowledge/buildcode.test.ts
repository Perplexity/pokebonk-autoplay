import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createEnvironment } from '../../src/environment/index.ts';
import { knowledgeDir } from '../../src/knowledge/load.ts';
import { loadValuationKnowledge } from '../../src/player/values.ts';
import { PLAN } from '../../src/player/plan.ts';
import { BUILD_CODE_PREFIX, decodeBuildCode, readBuildCodeFunctions } from '../../src/knowledge/buildcode.ts';

// SLOW GROUP (the last two tests): boots the real game bundle headless to compare with the game's own encoder and
// decoder. See docs/api/notes/build-code.md.

const BUILD = 'mx2447m2';
if (!existsSync(join(knowledgeDir(BUILD), 'moves.json'))) throw new Error(`${knowledgeDir(BUILD)} has no export. Run "node scripts/export-knowledge.ts" (it needs the local mirror of build ${BUILD}).`);
const k = loadValuationKnowledge(BUILD);
const id = (key: string): number => k.moves.get(key)!.id;
/** A code made the way the game makes one: the prefix and the JSON in base64url without padding. */
const codeOf = (json: unknown): string => BUILD_CODE_PREFIX + Buffer.from(JSON.stringify(json), 'utf8').toString('base64url');

test('a build code: anything without the prefix, or not base64url JSON with a League member and a plan list, is nothing', () => {
  assert.equal(decodeBuildCode('', k), null);
  assert.equal(decodeBuildCode('hello', k), null);
  assert.equal(decodeBuildCode(`${BUILD_CODE_PREFIX}!!!`, k), null);
  assert.equal(decodeBuildCode(`${BUILD_CODE_PREFIX}bm90IGpzb24`, k), null, 'base64url of "not json"');
  assert.equal(decodeBuildCode(codeOf({ p: [] }), k), null, 'no member');
  assert.equal(decodeBuildCode(codeOf({ m: 9999, p: [] }), k), null, 'not a League member');
  assert.equal(decodeBuildCode(codeOf({ m: 150, p: {} }), k), null, 'the plan is not a list');
});

test('a build code: the author\'s name and account id are never returned', () => {
  const code = codeOf({ m: 150, p: [[id('psystrike')], ['calcium'], [], [], []], o: [], a: 'Some Author', f: 'acct-123', i: [] });
  const got = decodeBuildCode(`Look at my build: ${code} !`, k);
  assert.ok(got, 'found inside other text, as the game finds it');
  assert.deepEqual(got.moves, ['psystrike']);
  assert.ok(!JSON.stringify(got).includes('Some Author') && !JSON.stringify(got).includes('acct-123'));
});

const env = createEnvironment({ maxGameTime: 5 });
after(async () => { await env.close(); });

async function gameFunctions() {
  await env.reset({ seed: 1 });
  const chunk = readdirSync('mirror/assets').find((f) => new RegExp(`^buildshare-.*-${BUILD}\\.js$`).test(f));
  assert.ok(chunk, 'the build-share chunk of the local copy');
  assert.ok(readFileSync(join('mirror/assets', chunk), 'utf8').includes(`\`${BUILD_CODE_PREFIX}\``), 'the chunk uses the prefix the reader expects');
  return readBuildCodeFunctions([`/assets/${chunk}`]);
}

test('a build code made by the game\'s own encoder reads the same with the game\'s decoder and with ours', async () => {
  const game = await gameFunctions();
  const b = PLAN.builds[150];
  const build = {
    member: 150,
    plan: { moves: [...b.fuse, ...b.kit].map(id), vits: [...PLAN.vitaminsFinal], fus: ['fu-150'], items: ['assault-vest', 'choice-specs'], favs: b.favourites.map(id), relics: [...k.relics.keys()].slice(0, 2), arch: ['oran-berry', 'stick'], start: id(b.kit[0]) },
    off: k.learnable(150).line.slice(0, 3),
  };
  const code = game.encode(build, 'Some Author', [], 'acct-123');
  assert.ok(code.startsWith(BUILD_CODE_PREFIX));
  const theirs = game.decode(code) as { build: { member: number; plan: Record<string, any>; off: string[] }; author: string };
  assert.ok(theirs, 'the game decodes its own code');
  assert.equal(theirs.author, 'Some Author', 'the game\'s code carries the author');
  assert.equal(theirs.build.plan.from, 'acct-123', 'and the author\'s account id');
  const key = (n: number): string => k.movesById.get(n)!.key;
  const p = theirs.build.plan;
  const ours = decodeBuildCode(code, k);
  assert.deepEqual(ours, {
    member: theirs.build.member, moves: p.moves.map(key), favourites: p.favs.map(key), vitamins: p.vits, fusions: p.fus,
    items: p.items, archive: p.arch ?? [], relics: p.relics ?? [], off: theirs.build.off, start: p.start ? key(p.start) : null,
  });
  assert.deepEqual(ours!.moves, [...b.fuse, ...b.kit]);
  assert.ok(!JSON.stringify(ours).includes('Some Author') && !JSON.stringify(ours).includes('acct-123'));
  // A code broken in its first character after the prefix is nothing to both.
  const broken = BUILD_CODE_PREFIX + 'A' + code.slice(BUILD_CODE_PREFIX.length + 1);
  assert.equal(game.decode(broken), null);
  assert.equal(decodeBuildCode(broken, k), null);
});

test('the game\'s decoder and ours accept and refuse the same members (every species number 1 to 400)', async () => {
  const game = await gameFunctions();
  const differ: number[] = [];
  for (let m = 1; m <= 400; m++) {
    const code = codeOf({ m, p: [[], [], [], [], []], o: [] });
    if ((game.decode(code) === null) !== (decodeBuildCode(code, k) === null)) differ.push(m);
  }
  assert.deepEqual(differ, []);
});
