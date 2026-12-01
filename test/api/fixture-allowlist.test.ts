import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROFILE_FIELDS_READ } from '../../packages/api/src/profile.ts';
import { FIXTURE_EXTRAS, LOOKS_IDENTIFYING, fixtureOf } from '../../scripts/api-fixture-profile.ts';

// The owner's profile is committed as an allowlist of fields (spec §9): the ones the package reads, and the few the
// game needs to take a profile as it is, each with its reason. Committed history is permanent.

const fixture = JSON.parse(readFileSync(new URL('../fixtures/api/profile-owner.json', import.meta.url), 'utf8'));
const ALLOWED = new Set([...PROFILE_FIELDS_READ, ...Object.keys(FIXTURE_EXTRAS)]);

function strings(v: unknown, path: string, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(`${path} = ${v}`);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(`${path}.${k} (key)`); strings(x, `${path}.${k}`, out); }
  return out;
}

test('the owner\'s profile fixture holds only allowlisted fields, and nothing that looks like an id, an address or a link', () => {
  const keys = Object.keys(fixture.profile);
  assert.deepEqual(keys.filter((k) => !ALLOWED.has(k)), [], 'every field is read by the package or named as needed by the game');
  assert.deepEqual([...fixture.source.kept].sort(), [...keys].sort(), 'the source lists what was kept');
  for (const [k, why] of Object.entries(FIXTURE_EXTRAS)) if (k in fixture.profile) assert.ok(typeof why === 'string' && why.length > 20, `${k} has its reason`);
  const bad = strings(fixture, '').filter((s) => LOOKS_IDENTIFYING.test(s.split(' = ').pop()!));
  assert.deepEqual(bad, []);
  assert.ok(!('name' in fixture.profile) && !('runs' in fixture.profile));
});

test('fixtureOf keeps the allowlist only and refuses a kept value that looks identifying', () => {
  const made = fixtureOf({ profile: { v: 1, name: 'Somebody', starter: 4, league: [4, 63], lab: { hp: 2 }, runs: [{ id: 'x' }], settings: { a: 1 } }, now: 1 });
  assert.deepEqual(made.profile, { v: 1, starter: 4, league: [4, 63], lab: { hp: 2 } });
  assert.deepEqual(made.source.kept.sort(), ['lab', 'league', 'starter', 'v']);
  assert.throws(() => fixtureOf({ profile: { league: [4], bag: { 'someone@example.com': 1 } } }), /looks like/);
  assert.throws(() => fixtureOf({ name: 'not a GET /profile response' }), /profile/);
});
