import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legendShinyCandidates } from '../../src/environment/profile.ts';

const LEGENDS = new Set([144, 145, 146, 150, 151, 243, 244, 245]);
const isLegend = (id: number) => LEGENDS.has(id);
const hunt = [144, 145, 146, 150, 151], birds = [144, 145, 146], beasts = [243, 244, 245];
const at = (value: number[], where: string) => ({ value, where });

test('the legendary-shiny list: the one list of legendaries (0.10.26), whatever membership tests exist', () => {
  const got = legendShinyCandidates([at(hunt, 'a'), at([1, 2, 3], 'starters')], [], isLegend);
  assert.deepEqual(got.map((h) => h.where), ['a']);
});

test('the legendary-shiny list: with the birds and the beasts exported too (0.10.46), the list the hunt test answers for', () => {
  const lists = [at(beasts, 'Mt'), at(birds, 'Nt'), at(hunt, 'Tr')];
  const huntTest = (id: number) => hunt.includes(id);
  const other = (id: number) => id > 1000;
  assert.deepEqual(legendShinyCandidates(lists, [other, huntTest], isLegend).map((h) => h.where), ['Tr']);
  // No test that tells them apart: none comes back, and the caller stops with its "re-validate" error.
  assert.deepEqual(legendShinyCandidates(lists, [other], isLegend), []);
});
