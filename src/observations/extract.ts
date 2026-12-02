/**
 * `extractSnapshot` runs INSIDE the sandbox page, with `this` bound to the game's live run object (it is sent as source
 * text through the debugger). It only reads: it copies the numbers the strategy needs into a plain JSON object and
 * returns it. Keep it self-contained: no imports, no closures, nothing from this module's scope.
 *
 * The result is a `Snapshot` (src/observations/snapshot.ts); docs/snapshot.md documents every field.
 */
export function extractSnapshot(this: any): unknown {
  const run = this;
  const p = run.player;
  if (!p || !p.pos) return null;
  const r2 = (v: any) => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : 0);
  const px: number = p.pos.x, pz: number = p.pos.z;

  // ---- player ----
  const moves: any[] = [];
  for (const m of p.moves || []) {
    if (!m || !m.def) continue;
    moves.push({ key: m.def.key, name: m.def.name, level: m.level | 0, type: m.def.type || '', arch: m.def.arch || '', cls: m.def.cls || '', cd: r2(m.def.cd), area: r2(m.def.area) });
  }
  const items: Record<string, number> = {};
  if (p.items && p.items.forEach) p.items.forEach((n: number, k: string) => { items[k] = n; });
  const vitamins: Record<string, number> = {};
  if (p.vitamins && p.vitamins.forEach) p.vitamins.forEach((v: any, k: string) => { vitamins[k] = (v && v.level) | 0; });
  const stats: Record<string, number> = {};
  for (const k of Object.keys(p.stats || {})) if (typeof p.stats[k] === 'number') stats[k] = r2(p.stats[k]);
  const player = {
    x: r2(px), y: r2(p.pos.y), z: r2(pz), rawX: px, rawZ: pz, vx: r2(p.vel?.x), vz: r2(p.vel?.z),
    hp: r2(p.hp), maxHp: r2(p.maxHp), shield: r2(p.shield),
    level: p.level | 0, xp: r2(p.xp), xpNext: r2(p.xpNext),
    dead: !!p.dead, iframes: r2(p.iframes), grounded: !!p.grounded,
    speed: r2(p.speedNow), radius: r2(p.radius), pickupRange: r2(p.stats?.pickupRange),
    sliding: p.slideT > 0,
    dashReady: typeof p.slideCd === 'number' ? p.slideCd <= 0 || run.time >= p.slideCd : true,
    jumpsLeft: p.jumpsLeft | 0, species: p.speciesId | 0, ability: String(p.ability || ''),
    moves, moveSlots: p.moveSlots | 0, vitaminSlots: p.vitaminSlots | 0, items, vitamins, stats,
  };

  // ---- enemies: the nearest ones, closest first ----
  const E = run.enemies;
  const near: any[] = [];
  let count = 0;
  const SKIP = 32768 | 65536; // map objects and other players' proxies are not threats
  if (E && E.alive) {
    for (let i = 0; i < E.n; i++) {
      if (!E.alive[i] || E.dying[i] > 0) continue;
      const f = E.flags[i];
      if (f & SKIP) continue;
      count++;
      const dx = E.x[i] - px, dz = E.z[i] - pz, d2 = dx * dx + dz * dz;
      if (d2 > 2025) continue;
      near.push([d2, i]);
    }
  }
  near.sort((a, b) => a[0] - b[0]);
  const list: any[] = [];
  for (let k = 0; k < near.length && k < 160; k++) {
    const i = near[k][1];
    list.push([i, r2(E.x[i]), r2(E.z[i]), r2(E.vx[i]), r2(E.vz[i]), r2(E.hp[i]), r2(E.maxHp[i]), r2(E.radius[i] * (E.scale[i] || 1)), r2(E.dmg[i]), r2(E.speed[i]), E.flags[i], E.species[i], r2(E.atk ? E.atk[i] : 9)]);
  }

  // ---- hostile projectiles near the player ----
  const shots: any[] = [];
  const P = run.projectiles;
  if (P && P.alive) {
    for (let i = 0; i < P.n && shots.length < 60; i++) {
      if (!P.alive[i] || !(P.flags[i] & 1)) continue;
      const dx = P.x[i] - px, dz = P.z[i] - pz;
      if (dx * dx + dz * dz > 900) continue;
      shots.push([r2(P.x[i]), r2(P.z[i]), r2(P.vx[i]), r2(P.vz[i]), r2(P.rad[i] || P.size[i] || 0.4), r2(P.dmg[i])]);
    }
  }

  // ---- boss, its ground hazards and shock rings ----
  const hazards: any[] = [], waves: any[] = [];
  const B = run.boss;
  let boss: any = null;
  const circles = (src: any, kind: string, depth: number) => {
    if (!src || typeof src !== 'object' || depth < 0) return;
    for (const k of Object.keys(src)) {
      if (k === 'run' || k === 'waves' || k === 'escorts') continue;
      const v = src[k];
      if (Array.isArray(v)) {
        for (const o of v) {
          if (o && typeof o === 'object' && typeof o.x === 'number' && typeof o.z === 'number' && typeof o.r === 'number' && hazards.length < 60) {
            const dx = o.x - px, dz = o.z - pz;
            if (dx * dx + dz * dz < 3600) hazards.push({ x: r2(o.x), z: r2(o.z), r: r2(o.r), t: r2(typeof o.t === 'number' ? o.t : typeof o.life === 'number' ? o.life : 0), kind: kind + '.' + k });
          }
        }
      } else if (v && typeof v === 'object' && depth > 0 && (k === 'kit' || k === 'mech' || k === 'flame' || k === 'spiral')) circles(v, kind + '.' + k, depth - 1);
    }
  };
  if (B) {
    circles(B, 'boss', 2);
    for (const w of B.waves || []) if (w && typeof w.r === 'number') waves.push({ x: r2(w.x), z: r2(w.z), r: r2(w.r), max: r2(w.max), speed: r2(w.speed) });
    const bi = B.bossIndex;
    if (typeof bi === 'number' && bi >= 0 && E && E.alive[bi]) {
      const mech = B.mech || B.kit || {};
      const phase = mech.epoch ?? mech.phase ?? B.phase ?? '';
      boss = {
        i: bi, name: String(B.name || ''), species: E.species[bi], x: r2(E.x[bi]), z: r2(E.z[bi]), hp: r2(E.hp[bi]), maxHp: r2(E.maxHp[bi]),
        radius: r2(E.radius[bi] * (E.scale[bi] || 1)), enraged: !!B.enraged, chargeT: r2(B.chargeT), cdx: r2(B.cdx), cdz: r2(B.cdz),
        move: String(B.moveName || B.last || ''), moveT: r2(B.moveT), fightT: r2(B.fightT), phase: String(phase),
      };
    }
  }
  for (const m of run.minibosses?.list || []) circles(m, 'mini', 0);
  // Telegraphed strikes: the warning circle the game draws before an attack lands (a boss's bolt, a totem's slam).
  // They only exist as "held" rings in the effects pool: where, how wide, and how long until impact.
  const G = run.vfx?.rings;
  if (G && G.hold && G.life) {
    for (let i = 0; i < G.n && hazards.length < 60; i++) {
      if (!G.hold[i] || !(G.life[i] > 0) || G.r0[i] < 0.8) continue;
      const dx = G.px[i] - px, dz = G.pz[i] - pz;
      if (dx * dx + dz * dz < 2500) hazards.push({ x: r2(G.px[i]), z: r2(G.pz[i]), r: r2(Math.max(G.r0[i], G.r1[i])), t: r2(G.life[i]), kind: 'telegraph' });
    }
  }

  // ---- pickups ----
  const K = run.pickups;
  let xpN = 0, xpX = 0, xpZ = 0;
  const heal: any[] = [], other: any[] = [];
  if (K && K.alive) {
    for (let i = 0; i < K.n; i++) {
      if (!K.alive[i]) continue;
      const dx = K.x[i] - px, dz = K.z[i] - pz, d2 = dx * dx + dz * dz;
      if (K.kind[i] === 0) { if (d2 < 400) { const w = K.value[i] || 1; xpN += w; xpX += K.x[i] * w; xpZ += K.z[i] * w; } }
      else if (d2 < 1600 && other.length < 24) other.push([K.kind[i], r2(K.x[i]), r2(K.z[i])]);
    }
  }
  if (xpN > 0) { xpX /= xpN; xpZ /= xpN; }

  // ---- map points: the nearest unused of each kind, plus every boss altar and portal ----
  const points: any[] = [];
  const byKind: Record<string, any[]> = {};
  // The game prices paid Poké Balls with one rising counter, not per ball: the list's own `cost` is always 0.
  let ballCost = 0;
  try { ballCost = Number(run.interactables.chestCost()) || 0; } catch { /* not every build */ }
  for (const it of run.interactables?.list || []) {
    if (!it || typeof it.x !== 'number') continue;
    const dx = it.x - px, dz = it.z - pz;
    const pt = { kind: String(it.kind), sub: String(it.data?.sub ?? ''), x: r2(it.x), z: r2(it.z), r: r2(it.r), used: !!it.used, cost: it.kind === 'chest' ? r2(ballCost) : r2(it.cost), d: r2(Math.sqrt(dx * dx + dz * dz)) };
    if (pt.kind === 'altar') { (pt as any).tier = Number(it.data?.tier) || 0; (pt as any).charge = r2(Number(it.charge) || 0); (pt as any).sealed = !!it.data?.sealed; }
    (byKind[pt.kind] ||= []).push(pt);
  }
  for (const kind of Object.keys(byKind)) {
    const arr = byKind[kind].sort((a, b) => a.d - b.d);
    const keep = kind === 'boss' || kind === 'portal' || kind === 'rush' ? arr : arr.filter((q) => !q.used).slice(0, 2);
    for (const q of keep) if (points.length < 60) points.push(q);
  }

  // ---- capture window ----
  let capture: any = null;
  const C = run.capture;
  if (C && C.state && C.state !== 'idle') {
    const ci = C.index;
    let canThrow = false;
    try { canThrow = !!C.canThrow?.(); } catch { /* not every build */ }
    capture = {
      state: String(C.state), index: ci, species: C.species | 0, mode: String(C.mode || ''), shiny: !!C.shiny,
      x: ci >= 0 && E?.alive[ci] ? r2(E.x[ci]) : 0, z: ci >= 0 && E?.alive[ci] ? r2(E.z[ci]) : 0, weakT: r2(C.weakT), canThrow,
    };
  }

  let friendBall = false;
  try { friendBall = !!run.allies?.canThrow?.(); } catch { /* not every build */ }

  // ---- terrain around the player ----
  // Measured with the game's own height map and prop colliders, the way the game itself decides what can be walked.
  //   free[k]  metres that can be walked in direction k before something stops a walker (a step up, a prop, the edge)
  //   hop[k]   metres that can be covered when jumping all the way (steps a jump clears, props low enough to clear)
  const T = run.terrain;
  const ring: number[] = [], ring2: number[] = [], blocked: number[] = [], free: number[] = [], hop: number[] = [];
  const REACH = 9, STEP = 0.5, WALK_UP = 0.6, JUMP_UP = 1.5;
  let h0 = p.pos.y;
  try { h0 = T.height(px, pz); } catch { /* keep the player's own height */ }
  const wet = (x: number, z: number, h: number) => { try { return T.hasWater && T.waterAt && h < T.waterAt(x, z) - 0.6; } catch { return false; } };
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8, cx = Math.cos(a), cz = Math.sin(a);
    let d1 = 0, d2 = 0, bl = 0, fr = REACH, hp = REACH;
    try {
      d1 = T.height(px + cx * 2.5, pz + cz * 2.5) - h0;
      d2 = T.height(px + cx * 5, pz + cz * 5) - h0;
      let prev = h0, walking = true;
      for (let q = STEP; q <= REACH; q += STEP) {
        const x = px + cx * q, z = pz + cz * q, h = T.height(x, z);
        const out = T.inBounds ? !T.inBounds(x, z, 1.5) : false;
        const prop = T.hitProp ? T.hitProp(x, h + 0.3, z, 0.4) : false;
        const tall = prop && T.hitProp(x, h + 2.2, z, 0.4);
        const up = h - prev;
        if (out || tall || wet(x, z, h)) { if (walking) fr = q - STEP; hp = q - STEP; if (q <= 2.5) bl = 1; break; }
        if (walking && (up > WALK_UP || prop)) { fr = q - STEP; walking = false; }
        if (up > JUMP_UP) { hp = q - STEP; break; }
        prev = h;
      }
    } catch { /* leave the defaults */ }
    ring.push(r2(d1)); ring2.push(r2(d2)); blocked.push(bl); free.push(fr); hop.push(hp);
  }

  const R = run.rifts;
  let riftInside = false, entrance: any = null;
  try { riftInside = !!(R && (R.inside || R.isInside?.())); } catch { /* optional */ }
  if (R && R.entrance && typeof R.entrance.x === 'number') entrance = { x: r2(R.entrance.x), z: r2(R.entrance.z) };

  const mut = run.mutation;
  const d = run.diff || {};
  return {
    v: 1,
    t: r2(run.time), state: String(run.state), mode: String(run.mode), biome: String(run.biome?.id || ''), tier: run.tier | 0,
    stage: run.stage | 0, stageTime: r2(run.stageTime),
    mutation: mut ? String(mut.def?.id ?? mut.def?.key ?? mut.key ?? mut.id ?? 'on') : null,
    diff: { enemyHp: r2(d.enemyHp ?? 1), enemyDamage: r2(d.enemyDamage ?? 1), enemySpeed: r2(d.enemySpeed ?? 1), enemyAmount: r2(d.enemyAmount ?? 1) },
    timeScale: r2(run.timeScale), fps: Math.round(run.playFps || run.fps || 60), camYaw: Math.round((run.camYaw || 0) * 1000) / 1000,
    gold: Math.floor(run.gold || 0), ballCost: r2(ballCost), pendingLevels: run.pendingLevels | 0,
    bossSpawned: !!run.bossSpawned, stageCleared: !!run.stageCleared, victory: !!run.victory,
    weather: String(run.weather || ''), kills: run.stats?.kills | 0,
    player,
    ult: { charge: r2(run.ult?.charge), active: !!(run.ult?.active > 0), ready: (run.ult?.charge ?? 0) >= 1 && !(run.ult?.active > 0) },
    enemies: { count, list },
    shots, hazards, waves, boss,
    pickups: { xpN: r2(xpN), xpX: r2(xpX), xpZ: r2(xpZ), heal, other },
    points, capture, friendBall,
    rift: { inside: riftInside, entrance },
    terrain: { ring, ring2, blocked, free, hop, bounds: r2(T?.play ?? 168) },
    nav: null,
  };
}

/**
 * The ground of the route map (src/observations/route.ts), read from the live run's terrain (`this` is the run, as for
 * `extractSnapshot`; self-contained the same way). One node every 2 cells of the game's height map (about 2.2 m) over
 * the whole map: the ground's height there, and whether a route may not pass (outside the playable square less 2 m,
 * or more than 0.6 m under water). null when the run has no height map. `raw`: the heights (unrounded) of an earlier
 * reading of the same terrain object, read again in place of the height map; the result carries them as `raw`.
 */
export function extractRouteGround(this: any, raw?: number[]): { size: number; cell: number; half: number; limit: number; heights: number[]; blocked: number[]; raw: number[] } | null {
  const T = this.terrain;
  if (!T || !T.heights) return null;
  const ST = 2, cell = T.cell * ST, half = T.world / 2, N = Math.floor((T.res - 1) / ST) + 1, lim = T.play - 2;
  const wet = (x: number, z: number, h: number) => { try { return T.hasWater && T.waterAt && h < T.waterAt(x, z) - 0.6; } catch { return false; } };
  const f32 = new Float32Array(1), heights: number[] = new Array(N * N), blocked: number[] = new Array(N * N);
  const rawOut: number[] = raw && raw.length === N * N ? raw : new Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell - half, z = j * cell - half, id = j * N + i, h = rawOut === raw ? raw[id] : (rawOut[id] = T.height(x, z));
    f32[0] = h; heights[id] = f32[0];
    blocked[id] = Math.abs(x) > lim || Math.abs(z) > lim || wet(x, z, h) ? 1 : 0;
  }
  return { size: N, cell, half, limit: lim, heights, blocked, raw: rawOut };
}

/** The props of the route map: every collider of the run's terrain that is up and has a radius of 0.35 m or more, as [x, z, r, top]. */
export function extractRouteProps(this: any): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const c of this.terrain?.colliders || []) {
    // A prop with a number that is not finite never blocks (the planner compares it with the ground and the grid).
    if (c.off || c.r < 0.35 || ![c.x, c.z, c.r, c.h].every((v) => typeof v === 'number' && isFinite(v))) continue;
    out.push([c.x, c.z, c.r, c.h]);
  }
  return out;
}
