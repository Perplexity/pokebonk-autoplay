/**
 * Make a test fixture from a player's profile (the game's GET /profile response) by an ALLOWLIST of fields: the ones
 * the API reads (`PROFILE_FIELDS_READ`) and the few the game needs to take a profile as it is (`FIXTURE_EXTRAS`, each
 * with its reason). Every other field (the name, run history, run ids, settings, …) is left out. A kept value that
 * looks like an id, an e-mail address or a link stops the script. (Spec §9: committed history is permanent.)
 *
 *   node scripts/api-fixture-profile.ts <GET /profile response.json> test/fixtures/api/profile-owner.json
 *
 * The response file stays outside the repository.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROFILE_FIELDS_READ } from '../packages/api/src/profile.ts';

/** Fields kept beyond the ones the API reads, because the game changes the account without them. */
export const FIXTURE_EXTRAS: Record<string, string> = {
  v: 'the profile format version; the game reads it to know the shape it is given',
  starter: 'without a number here the game\'s profile normalizer adds its starter Pokémon to league and unlocked, which would change the account (read in the bundle, mx2447m2: the normalizer\'s `typeof e.starter != "number"` branch)',
};

/** A value (or key) that could identify a person or an account, or link to one. */
export const LOOKS_IDENTIFYING = /@|https?:|^[0-9a-f]{24,}$/i;

export interface ProfileFixture { source: { from: string; kept: string[]; why: Record<string, string>; left_out: number }; profile: Record<string, unknown> }

export function fixtureOf(response: unknown, from = 'a player\'s GET /profile response'): ProfileFixture {
  const profile = (response as { profile?: unknown })?.profile;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error('not a GET /profile response: it has no `profile` object');
  const allowed = [...PROFILE_FIELDS_READ, ...Object.keys(FIXTURE_EXTRAS)];
  const kept: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(profile as Record<string, unknown>)) if (allowed.includes(k)) kept[k] = structuredClone(v);
  (function check(v: unknown, path: string): void {
    if (typeof v === 'string' && LOOKS_IDENTIFYING.test(v)) throw new Error(`${path} looks like an id, an address or a link: "${v.slice(0, 12)}…"`);
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (LOOKS_IDENTIFYING.test(k)) throw new Error(`${path}.${k}: the key looks like an id, an address or a link`); check(x, `${path}.${k}`); }
  })(kept, 'profile');
  const why = Object.fromEntries(Object.keys(kept).map((k) => [k, FIXTURE_EXTRAS[k] ?? 'read by the API (packages/api/src/profile.ts)']));
  return { source: { from, kept: Object.keys(kept), why, left_out: Object.keys(profile).length - Object.keys(kept).length }, profile: kept };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) { process.stderr.write('usage: node scripts/api-fixture-profile.ts <GET /profile response.json> <fixture.json>\n'); process.exit(2); }
  const fx = fixtureOf(JSON.parse(readFileSync(input, 'utf8')), 'the owner\'s GET /profile response, 2026-12-01');
  writeFileSync(output, JSON.stringify(fx, null, 2) + '\n');
  process.stdout.write(`kept ${fx.source.kept.length} fields (${fx.source.kept.join(', ')}); left out ${fx.source.left_out}\n`);
}
