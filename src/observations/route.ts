/**
 * The route planner: A* over a route map (the ground's height and what blocks a walker, on a coarse grid over the
 * whole map). The environment plans with it from the live game (`GameEnvironment.planRoute`), and the player API's
 * engine plans with it from the route map an app sends in its observations: the same function on the same numbers,
 * so both give the same route. docs/api/observation.md#the-route-map documents the map; docs/snapshot.md `nav` the
 * route.
 */
import type { Nav } from './snapshot.ts';

/** A prop that blocks a walker: its centre (x, z), its radius, the height of its top. */
export type RouteProp = [x: number, z: number, r: number, h: number];

/** The route map without its id: what `extractRouteGround` and `extractRouteProps` read from the game. */
export interface RouteGround {
  /** Nodes per side. Node (i, j) is the world point (i × cell − half, j × cell − half), for i and j from 0 to size − 1. */
  size: number;
  /** Metres between two nodes. */
  cell: number;
  /** Half the side of the whole map. */
  half: number;
  /** A route stays inside the square |x|, |z| ≤ limit. */
  limit: number;
  /** The ground's height at each node, as a 32-bit float, row by row: index j × size + i. */
  heights: number[];
  /** 1 where a node is outside the square or under water, else 0; same index as `heights`. */
  blocked: number[];
}

export interface RouteMap extends RouteGround {
  /** Names the map's content: the same id is the same map. */
  id: string;
  /** The props that are up now and can block (radius 0.35 m or more). */
  props: RouteProp[];
}

/** The id of a route map's content: FNV-1a over every number of it, as hex. */
export function routeMapId(g: RouteGround, props: readonly RouteProp[]): string {
  const f = new Float64Array(1), b = new Uint8Array(f.buffer);
  let h = 0x811c9dc5;
  const mix = (v: number) => { f[0] = v; for (let k = 0; k < 8; k++) { h ^= b[k]; h = Math.imul(h, 0x01000193) >>> 0; } };
  mix(g.size); mix(g.cell); mix(g.half); mix(g.limit);
  for (const v of g.heights) mix(v);
  for (const v of g.blocked) mix(v);
  mix(props.length);
  for (const p of props) { mix(p[0]); mix(p[1]); mix(p[2]); mix(p[3]); }
  return `${g.size}-${h.toString(16).padStart(8, '0')}`;
}

const r2 = (v: number) => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : 0);

/**
 * The next waypoint of a route from (px, pz) to the goal (navX, navZ), or null when no route could be planned.
 * A* on the map's grid (one node every ~2.2 m). A step is walkable when it is not too steep, jumpable when it is
 * steeper but a run of jumps climbs it, and blocked by tall props, deep water and the edge of the map. Dropping down
 * is always allowed. Returns the waypoint about 8 m along the route.
 */
export function routeOn(map: RouteMap | null, px: number, pz: number, navX: number, navZ: number): Nav | null {
  if (!map) return null;
  try {
    const cell = map.cell, half = map.half, N = map.size, lim = map.limit;
    const toI = (v: number) => Math.max(0, Math.min(N - 1, Math.round((v + half) / cell)));
    const toW = (i: number) => i * cell - half;
    const si = toI(px), sj = toI(pz), ti = toI(Math.max(-lim, Math.min(lim, navX))), tj = toI(Math.max(-lim, Math.min(lim, navZ)));
    // Search window: the box around start and target, with a margin to go around things.
    const M = 22, i0 = Math.max(0, Math.min(si, ti) - M), i1 = Math.min(N - 1, Math.max(si, ti) + M), j0 = Math.max(0, Math.min(sj, tj) - M), j1 = Math.min(N - 1, Math.max(sj, tj) + M);
    const W = i1 - i0 + 1, Hh = j1 - j0 + 1, size = W * Hh;
    const hgt = new Float32Array(size), solid = new Uint8Array(size);
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const id = j * W + i, at = (j + j0) * N + (i + i0);
      hgt[id] = map.heights[at];
      if (map.blocked[at]) solid[id] = 1;
    }
    for (const [cx, cz, cr, ch] of map.props) {
      const ci = toI(cx) - i0, cj = toI(cz) - j0, rr = Math.ceil((cr + 0.5) / cell);
      for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= W || j >= Hh) continue;
        const x = toW(i + i0) - cx, z = toW(j + j0) - cz;
        // Only props that stand well above the ground there: the low ones are jumped.
        if (x * x + z * z <= (cr + 0.5) * (cr + 0.5) && ch > hgt[j * W + i] + 2.2) solid[j * W + i] = 1;
      }
    }
    const start = (sj - j0) * W + (si - i0), goal = (tj - j0) * W + (ti - i0);
    solid[start] = 0; solid[goal] = 0;
    const g = new Float32Array(size).fill(Infinity), from = new Int32Array(size).fill(-1), closed = new Uint8Array(size);
    // Binary heap of [f, id].
    const heapF: number[] = [], heapI: number[] = [];
    const push = (f: number, id: number) => { let n = heapF.length; heapF.push(f); heapI.push(id); while (n > 0) { const m = (n - 1) >> 1; if (heapF[m] <= f) break; heapF[n] = heapF[m]; heapI[n] = heapI[m]; n = m; } heapF[n] = f; heapI[n] = id; };
    const pop = () => { const top = heapI[0], f = heapF.pop()!, id = heapI.pop()!; const L = heapF.length; if (L) { let n = 0; for (;;) { let c = 2 * n + 1; if (c >= L) break; if (c + 1 < L && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[n] = heapF[c]; heapI[n] = heapI[c]; n = c; } heapF[n] = f; heapI[n] = id; } return top; };
    const gi = goal % W, gj = (goal / W) | 0;
    const hEst = (id: number) => { const dx = Math.abs((id % W) - gi), dz = Math.abs(((id / W) | 0) - gj); return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * cell; };
    g[start] = 0; push(hEst(start), start);
    let found = false, best = start, bestH = hEst(start), expanded = 0;
    while (heapF.length && expanded < 30000) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1; expanded++;
      const he = hEst(cur);
      if (he < bestH) { bestH = he; best = cur; }
      if (cur === goal) { found = true; break; }
      const ci = cur % W, cj = (cur / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= W || j >= Hh) continue;
        const nb = j * W + i;
        if (closed[nb] || solid[nb]) continue;
        const dist = (di && dj ? 1.414 : 1) * cell, up = hgt[nb] - hgt[cur];
        let cost = dist;
        if (up > dist * 1.8) continue;                 // a wall
        else if (up > dist * 1.0) cost += 4 + up;      // a climb of jumps: possible, slow
        else if (up < -6) cost += 2;                   // a long drop: fine, but not the first choice
        const ng = g[cur] + cost;
        if (ng < g[nb]) { g[nb] = ng; from[nb] = cur; push(ng + hEst(nb), nb); }
      }
    }
    // Walk the route back from the goal (or from the closest point reached) and take the node ~8 m from us.
    const chain: number[] = [];
    for (let c = found ? goal : best; c >= 0 && chain.length < 4000; c = from[c]) chain.push(c);
    chain.reverse();
    let wp = chain[chain.length - 1], climb = false, walked = 0;
    for (let n = 1; n < chain.length; n++) {
      const A = chain[n - 1], B = chain[n];
      walked += Math.hypot((B % W) - (A % W), ((B / W) | 0) - ((A / W) | 0)) * cell;
      if (walked <= 9 && hgt[B] - hgt[A] > cell * 0.9) climb = true;
      if (walked >= 8) { wp = B; break; }
    }
    return {
      tx: r2(navX), tz: r2(navZ), ok: found, len: r2(g[found ? goal : best]), jump: climb,
      x: chain.length > 1 ? r2(toW((wp % W) + i0)) : r2(navX), z: chain.length > 1 ? r2(toW(((wp / W) | 0) + j0)) : r2(navZ),
    };
  } catch { return null; }
}
