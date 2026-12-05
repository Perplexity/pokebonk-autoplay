import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ApiError, API_ERROR_CODES, API_VERSION } from '../../packages/api/src/index.ts';

test('ApiError: a stable code, a message, and the field and value at fault', () => {
  const e = new ApiError('PROFILE_INVALID', 'the chosen Pokémon is not a League member of this account', { field: 'league', value: 150 });
  assert.ok(e instanceof Error);
  assert.ok(e instanceof ApiError);
  assert.equal(e.name, 'ApiError');
  assert.equal(e.code, 'PROFILE_INVALID');
  assert.equal(e.field, 'league');
  assert.equal(e.value, 150);
  assert.equal(e.message, 'the chosen Pokémon is not a League member of this account');
  const bare = new ApiError('RUN_OVER', 'the run is over');
  assert.equal(bare.field, undefined);
  assert.equal(bare.value, undefined);
});

test('ApiError: the codes are the fixed list of the plan, each once', () => {
  assert.deepEqual([...API_ERROR_CODES], [
    'GAME_NOT_FOUND', 'GAME_BUILD_UNKNOWN', 'PROFILE_INVALID', 'TARGET_INVALID', 'TARGET_MOVE_NOT_IN_KIT',
    'BUILD_CODE_INVALID', 'OBSERVATION_OUT_OF_ORDER', 'RUN_OVER', 'UNKNOWN_SITUATION', 'OPTION_INVALID', 'RUN_CRASHED',
    'MAP_INVALID',
  ]);
  assert.equal(new Set(API_ERROR_CODES).size, API_ERROR_CODES.length);
});

test('API_VERSION is the package\'s own version', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../packages/api/package.json', import.meta.url), 'utf8'));
  assert.equal(API_VERSION, pkg.version);
  assert.equal(pkg.version, '0.4.0');
  assert.equal(pkg.name, 'autoplay-player');
  assert.equal(pkg.private, true);
});
