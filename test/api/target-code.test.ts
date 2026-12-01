import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createEnvironment } from '../../src/environment/index.ts';
import { readBuildCodeFunctions } from '../../src/knowledge/buildcode.ts';
import { loadValuationKnowledge } from '../../src/player/values.ts';
import { parseTarget } from '../../packages/api/src/target.ts';

// SLOW GROUP: boots the real game to make a build code with the game's own encoder (spec §8: no player's code is
// committed; codes are made from the local copy).

const k = loadValuationKnowledge('mx2447m2');
const env = createEnvironment({ maxGameTime: 5 });
after(async () => { await env.close(); });

test('a build code made by the game\'s own encoder from a run record\'s build gives the same target as the record', async () => {
  await env.reset({ seed: 1 });
  const chunk = readdirSync('mirror/assets').find((f) => /^buildshare-.*-mx2447m2\.js$/.test(f))!;
  const game = await readBuildCodeFunctions([`/assets/${chunk}`]);
  const record = JSON.parse(readFileSync(new URL('../fixtures/leaderboard/mewtwo-coast-29m.json', import.meta.url), 'utf8'));
  record.build.moves = [
    { k: 'trick-room', lv: 10 }, { k: 'future-sight', lv: 10 }, { k: 'fu-150', p: ['psycho-boost', 'psystrike'], lv: 6 },
    { k: 'perish-song', lv: 10 }, { k: 'mist', lv: 10 }, { k: 'encore', lv: 10 },
  ];
  const fromRecord = parseTarget(record, 150, k);
  const id = (m: string) => k.moves.get(m)!.id;
  const code = game.encode({
    member: 150,
    plan: { moves: [...fromRecord.fuse!, ...fromRecord.kit].map(id), vits: fromRecord.vitamins, fus: ['fu-150'], items: Object.keys(fromRecord.items), favs: fromRecord.favourites.map(id), relics: fromRecord.relics },
    off: [],
  }, 'Some Author', [], 'acct-123');
  const fromCode = parseTarget({ buildCode: code }, 150, k);
  assert.equal(fromCode.source, 'build-code');
  for (const f of ['pokemon', 'fuse', 'kit', 'favourites', 'vitamins', 'relics'] as const) assert.deepEqual(fromCode[f], fromRecord[f], f);
  assert.deepEqual(Object.keys(fromCode.items).sort(), Object.keys(fromRecord.items).sort(), 'the same items (a code carries no counts)');
  assert.ok(!JSON.stringify(fromCode).includes('Some Author') && !JSON.stringify(fromCode).includes('acct-123'));
});
