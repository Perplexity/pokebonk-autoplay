import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeMapId, routeOn } from '../../src/observations/route.ts';
import type { RouteGround, RouteMap, RouteProp } from '../../src/observations/route.ts';

// A flat 41 × 41 map, 2 m between nodes: node (i, j) is the world point (2i − 40, 2j − 40).
const flat = (edit?: (heights: number[], blocked: number[], at: (x: number, z: number) => number) => void, props: RouteProp[] = []): RouteMap => {
  const size = 41, cell = 2, half = 40;
  const heights = new Array(size * size).fill(0), blocked = new Array(size * size).fill(0);
  const at = (x: number, z: number) => Math.round((z + half) / cell) * size + Math.round((x + half) / cell);
  edit?.(heights, blocked, at);
  const g: RouteGround = { size, cell, half, limit: 38, heights, blocked };
  return { id: routeMapId(g, props), ...g, props };
};

test('a route on open ground goes straight at the goal: the waypoint about 8 m along, the length the distance', () => {
  const nav = routeOn(flat(), 0, 0, 20, 0)!;
  assert.deepEqual(nav, { tx: 20, tz: 0, ok: true, len: 20, jump: false, x: 8, z: 0 });
});

test('a wall of blocked nodes is gone round; a goal walled off leads to the closest point, ok false', () => {
  // A wall at x = 10 from z = −20 to z = 20.
  const walled = flat((_h, b, at) => { for (let z = -20; z <= 20; z += 2) b[at(10, z)] = 1; });
  const round = routeOn(walled, 0, 0, 20, 0)!;
  assert.equal(round.ok, true);
  assert.ok(round.len > 40, `round the wall: ${round.len} m`);
  assert.ok(Math.abs(round.z) > 0, 'the first waypoint already turns off the straight line');
  // The goal in a closed box.
  const boxed = flat((_h, b, at) => { for (let k = -6; k <= 6; k += 2) { b[at(14 + k, -6)] = 1; b[at(14 + k, 6)] = 1; b[at(8, k)] = 1; b[at(20, k)] = 1; } });
  const shut = routeOn(boxed, 0, 0, 14, 0)!;
  assert.equal(shut.ok, false);
});

test('a tall prop blocks where it stands; a low one (top under 2.2 m above the ground) is jumped', () => {
  const tall = routeOn(flat(undefined, [[6, 0, 3, 10]]), 0, 0, 12, 0)!;
  assert.ok(tall.len > 12, `round a tall prop: ${tall.len} m`);
  assert.equal(routeOn(flat(undefined, [[6, 0, 3, 1]]), 0, 0, 12, 0)!.len, 12, 'straight over a low one');
});

test('a step up steeper than a walk but climbable by jumps: the route climbs it, and says to jump', () => {
  // The ground rises by 3 m at x = 4 (a step of 3 m over 2 m: more than a walk, less than a wall).
  const step = flat((h, _b, at) => { for (let x = 4; x <= 40; x += 2) for (let z = -40; z <= 40; z += 2) h[at(x, z)] = 3; });
  const nav = routeOn(step, 0, 0, 12, 0)!;
  assert.equal(nav.ok, true);
  assert.equal(nav.jump, true);
});

test('no map, no route; the id names the content', () => {
  assert.equal(routeOn(null, 0, 0, 10, 0), null);
  const a = flat(), b = flat(), c = flat(undefined, [[6, 0, 3, 10]]), d = flat((h, _b, at) => { h[at(0, 0)] = 0.5; });
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, c.id, 'a prop more');
  assert.notEqual(a.id, d.id, 'one height changed');
});
