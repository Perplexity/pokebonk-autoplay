import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ApiError } from '../../packages/api/src/errors.ts';
import { PROFILE_FIELDS_READ, validateProfile } from '../../packages/api/src/profile.ts';
import { loadValuationKnowledge } from '../../src/player/values.ts';

const k = loadValuationKnowledge('mx2447m2');
const owner = JSON.parse(readFileSync(new URL('../fixtures/api/profile-owner.json', import.meta.url), 'utf8')).profile;

const refused = (f: () => unknown, field: string) => assert.throws(f, (e: unknown) => e instanceof ApiError && e.code === 'PROFILE_INVALID' && e.field === field, `PROFILE_INVALID at "${field}"`);

test('validateProfile: the owner\'s account plays Abra and is refused Mewtwo, which it has not unlocked', () => {
  const ok = validateProfile(owner, 63, k);
  assert.deepEqual(ok, owner, 'returned as given');
  assert.notEqual(ok, owner, 'a copy: the caller\'s object is never changed');
  refused(() => validateProfile(owner, 150, k), 'league');
  assert.throws(() => validateProfile(owner, 150, k), /150/);
});

test('validateProfile: a profile that is not one, or a field of the wrong shape, is refused with the field named', () => {
  refused(() => validateProfile(null, 63, k), '');
  refused(() => validateProfile([owner], 63, k), '');
  refused(() => validateProfile({ ...owner, league: undefined }, 63, k), 'league');
  refused(() => validateProfile({ ...owner, league: '63' }, 63, k), 'league');
  refused(() => validateProfile({ ...owner, lab: [] }, 63, k), 'lab');
  refused(() => validateProfile({ ...owner, lab: { hp: 'six' } }, 63, k), 'lab.hp');
  refused(() => validateProfile({ ...owner, itemsOwned: [1] }, 63, k), 'itemsOwned');
  refused(() => validateProfile({ ...owner, itemsOff: 'x' }, 63, k), 'itemsOff');
  refused(() => validateProfile({ ...owner, bag: { 'amulet-coin': -1 } }, 63, k), 'bag.amulet-coin');
  refused(() => validateProfile({ ...owner, movesOff: [] }, 63, k), 'movesOff');
  refused(() => validateProfile({ ...owner, biomes: { forest: 'x' } }, 63, k), 'biomes.forest');
  refused(() => validateProfile({ ...owner, shinies: {} }, 63, k), 'shinies');
  refused(() => validateProfile(owner, 9999, k), 'league');
});

test('validateProfile: a field the game fills in itself may be missing', () => {
  const { lab: _lab, bag: _bag, itemsOff: _off, ...bare } = owner;
  assert.ok(validateProfile(bare, 63, k));
  assert.ok(PROFILE_FIELDS_READ.includes('league') && PROFILE_FIELDS_READ.includes('lab'));
});
