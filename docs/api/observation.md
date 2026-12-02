# The observation

What the engine is asked about: one moment of a run, as plain JSON (no reference to a live game object). The runner
reads it from the game copy; an app using the engine alone must give the same shape. A recorded one, complete, is in
[examples/play-tick.json](examples/play-tick.json) (`request`).

```ts
interface Observation {
  schema: 3;
  phase: 'play' | 'choice' | 'over';
  step: number;
  simStep: number;
  snapshot: Snapshot;
  decision: Decision | null;
  mask: PlayMask | ChoiceMask | OverMask;
  state: RunState;
  map?: RouteMap | { id: string };   // the route map: whole when it changes, by id when a map sent before comes back
}
```

| Field | Meaning |
|---|---|
| `schema` | The observation format's version: `3`. It changes when a field changes meaning or shape. |
| `phase` | `play`: the run is live and a `PlayAction` is due. `choice`: a dialog is open (`decision`) and a `ChoiceAction` is due. `over`: the run has ended; no action is valid. |
| `step` | Decisions taken so far in this run (0 for the first observation). It increases by one per decision: the engine uses it to keep observations in order. |
| `simStep` | Simulation steps of 1/60 s run so far (loading phases left out). A play decision is held for 3 of them. |
| `snapshot` | The surroundings: the player, enemies, threats, the map ([below](#snapshot)). |
| `decision` | The open dialog in the choice phase, else null ([decisions.md](decisions.md)). |
| `mask` | What may be answered now ([below](#mask)). |
| `state` | The run: build, economy, clocks, guardian, Overtime, all live enemies, counters ([below](#state)). |
| `map` | The route map: the ground and what blocks a walker over the whole map, which the engine plans its routes on ([below](#the-route-map)). Only when it changed. |

**Conventions.** The ground is x and z, y is up; distances in metres; times in seconds of the run's clock. A direction
as an index `k` (0–15) is the angle `k · 22.5°` measured from +x towards +z. Numbers in the snapshot are rounded to two
decimals.

## Mask

`PlayMask` (phase `play`):

| Field | Meaning |
|---|---|
| `phase` | `'play'`. |
| `move` | One flag per direction of `MOVES` (`none`, `n` … `nw`): all true, every direction can always be asked for. |
| `jump`, `dash` | Always true (the game decides the effect). |
| `ultimate` | The ultimate is charged and not running. |
| `interact` | Something in reach would be used by the interact key now (the game's own checks, in its order). |
| `form` | A Max form charge is held and the form is not running. |
| `incense` | The game would open a rift now (Incense held, nothing in the way: no rift open, no guardian fight, not in the sanctuary…). |
| `fuse` | The same for a fused rift (three Incense). |

`ChoiceMask` (phase `choice`): `phase: 'choice'`; `options`: one flag per `decision.options` index (can it be picked);
`extras`: for each extra action of the dialog, a flag, or one flag per option when the action needs a target.

`OverMask`: `{ phase: 'over' }`.

## Snapshot

| Field | Meaning |
|---|---|
| `v` | Format version: `1`. |
| `t` | The run's clock. |
| `state` | The game's run state: `play`, `paused`, `modal` (a dialog is open), `transition`, `dead`, `over`. |
| `mode` | The game mode: `standard` for a Ranked run. |
| `biome` | The map id (`forest`, `desert`, `coast`, …). |
| `tier` | Difficulty tier (0–2). |
| `stage` | Zone: 1–3 are the map's zones, 4 the sanctuary. |
| `stageTime` | Seconds spent in the zone. |
| `mutation` | Key of the daily arena-wide modifier (the mutation mode), or null. |
| `diff` | `{ enemyHp, enemyDamage, enemySpeed, enemyAmount }`: multipliers the run applies to enemies (tier and mutation). |
| `timeScale` | Game speed factor. |
| `fps` | Frames per second the game measured. |
| `camYaw` | Camera yaw, radians: the keyboard's "up" walks along (−sin camYaw, −cos camYaw). |
| `gold` | Pokédollars held. |
| `ballCost` | Price of the next paid Poké Ball (rises with every one bought; Great Balls and cursed balls are free). |
| `pendingLevels` | Level-ups waiting for a choice. |
| `bossSpawned` | The zone's guardian has been woken. |
| `stageCleared` | The guardian is down (the portal is open). |
| `victory` | The run is won. |
| `weather` | The current weather. |
| `kills` | KOs so far. |
| `player` | The player ([below](#player)). |
| `ult` | `{ charge, active, ready }`: `charge` 0 → 1; `ready` charged and not running. |
| `enemies` | `{ count, list }`: `count` every living enemy in the arena; `list` the nearest (at most 160, within 45 m), closest first, each a tuple ([below](#enemies)). |
| `shots` | Hostile projectiles within 30 m: `[x, z, vx, vz, radius, dmg]`. |
| `hazards` | Circles on the ground that hurt or are about to: `{ x, z, r, t, kind }`. `kind: "telegraph"` is a strike on its way with `t` seconds until impact; other kinds are areas that hurt while they last, `t` seconds left. |
| `waves` | Expanding shock rings: `{ x, z, r, max, speed }` (jump as `r` reaches the player, or stand beyond `max`). |
| `boss` | null, or `{ i, name, species, x, z, hp, maxHp, radius, enraged, chargeT, cdx, cdz, move, moveT, fightT, phase }`: `chargeT > 0` is a charge along (`cdx`, `cdz`); `fightT` seconds of the fight; `phase` the boss's own phase label. **Not reliable on its own**: the game reuses the object after the guardian fell. A guardian is up exactly while `bossSpawned && !stageCleared` (or `state.guardian.alive`). |
| `pickups` | `{ xpN, xpX, xpZ, heal, other }`: the weight and centre of the experience within 20 m; `heal` healing pickups as `[x, z]`; `other` other pickups within 40 m as `[kind, x, z]`. |
| `points` | Things on the map: `{ kind, sub, x, z, r, used, cost, d }` (`d` the distance). Every guardian altar (`boss`) and `portal`, and the two nearest unused of every other kind (`chest`, `freechest`, `altar`, `berry`, `challenge`, `slots`, …). Unown altars also have `tier` (0 common … 3 gold), `charge` (0–1) and `sealed`. |
| `capture` | null, or the open capture window: `{ state, index, species, mode, shiny, x, z, weakT, canThrow }`. |
| `friendBall` | A fallen Alpha is in reach and can be recruited (interact). |
| `rift` | `{ inside, entrance }`: inside a rift's bonus area; where an open rift is (or null). |
| `terrain` | Walkability around the player in 16 directions: `free[k]` metres that can be walked before a step up, a prop, water or the edge stops a walker (0–9); `hop[k]` metres covered jumping all the way; `ring[k]` and `ring2[k]` height change 2.5 m and 5 m away; `blocked[k]` 1 where it is water, lava or outside the map at 2.5 m; `bounds` half the side of the playable square (the map ends at \|x\| or \|z\| = bounds). `hop < 1.5` is a wall. |
| `nav` | null. (Inside the player, the route it planned on the [route map](#the-route-map): `{ tx, tz, ok, len, jump, x, z }`.) |

### Player

| Field | Meaning |
|---|---|
| `x`, `y`, `z`, `vx`, `vz` | Position and ground velocity. |
| `rawX`, `rawZ` | x and z unrounded: where a route starts from ([the route map](#the-route-map)). With the rounded ones, a route can start one node off now and then, and the run then plays differently from the measured one. |
| `hp`, `maxHp`, `shield` | Hit points. |
| `level`, `xp`, `xpNext` | Level and progress to the next. |
| `dead` | Fainted. |
| `iframes` | Seconds of invulnerability left (≤ 0: none). |
| `grounded` | On the ground. |
| `speed`, `radius`, `pickupRange` | Ground speed (m/s) when a direction is held, body radius, pickup radius. |
| `sliding`, `dashReady`, `jumpsLeft` | In the middle of a dash; the dash is off cooldown; extra jumps left. |
| `species`, `ability` | Current Pokédex number (changes on evolution) and passive. |
| `moves` | `{ key, name, level, type, arch, cls, cd, area }` per move held: `arch` is the move's shape (`cone`, `shot`, `nova`, `aura`, `strike`, …), `cls` its class (physical, special, …), `cd` its cooldown, `area` its reach. |
| `moveSlots`, `vitaminSlots` | How many moves / vitamins the run can hold. |
| `items`, `vitamins` | Key → count / level. |
| `stats` | The game's computed stat block (damage, area, armor, regen, moveSpeed, critChance, …). |

### Enemies

Each entry of `enemies.list` is a tuple:

| Index | Meaning |
|---|---|
| 0 | Index in the game's enemy pool (stable while it lives). |
| 1, 2 | Position x, z. |
| 3, 4 | Velocity x, z. |
| 5, 6 | HP, max HP. |
| 7 | Body radius. |
| 8 | Contact damage. |
| 9 | Move speed. |
| 10 | Flags (a bit set): Elite 1, Alpha 2, Boss 4, Ranged 8, Flying 16, Healer 32, Shielder 64, Capture 128 (weakened, can be caught), Charger 256, Swarm 512, Stampede 1024, Shiny 2048, Totem 4096, Summoner 8192, Treasure 16384, Object 32768, Remote 65536, Classic 131072, Horde 8388608. |
| 11 | Pokédex number. |
| 12 | Seconds until its next attack (a Charger dashes when it reaches 0). |

## The route map

The engine plans the way to a far goal (an altar, a rift, a guardian) itself, as the measured runs did: A* over the
whole map, on a grid of nodes about 2.2 m apart. What it needs from the game is the map, sent in `observation.map`:

```ts
interface RouteMap {
  id: string;          // names the content: the same id is the same map
  size: number;        // nodes per side; node (i, j) is the point (i × cell − half, j × cell − half)
  cell: number;        // metres between two nodes
  half: number;        // half the side of the whole map
  limit: number;       // a route stays inside |x|, |z| ≤ limit
  heights: number[];   // the ground's height at each node, row by row (index j × size + i)
  blocked: number[];   // 1 where a node is outside |x|, |z| ≤ limit or more than 0.6 m under water, else 0
  props: RouteProp[];  // the props up now that can block (radius ≥ 0.35 m)
}

type RouteProp = [x: number, z: number, r: number, top: number];   // centre, radius, height of the top
```

**When to send it.** The whole map on the run's first observation, and again whenever it changes: entering a rift
swaps in the rift's own map, leaving it swaps the zone's back, a new zone has its own, and props come and go (trees
of another epoch, raised rocks, a guardian's columns). A map already sent whole in this run can come back as
`{ id }` alone. While it does not change, leave `map` out: the engine keeps planning on the last one. A map named
by id before it was sent whole, or one whose arrays do not fit its `size`, is `MAP_INVALID` ([errors.md](errors.md)).
The runner sends its maps exactly this way, with the package's `routeMapFeed(read)`: given a function that reads the
map of the moment (`read: () => RouteMap | null`), it returns one that adds `map` to an observation only as above. An
app can use it too: one feed per run.

**Reading it from the game.** The run's `terrain` holds all of it. `size` is `floor((res − 1) / 2) + 1`, `cell`
is `2 × cell` of the terrain, `half` is `world / 2`, `limit` is `play − 2`. `heights` are the terrain's
`height(x, z)` at each node, as 32-bit floats; `blocked` uses its `waterAt(x, z)`; `props` are its `colliders` that
are not `off`. `id` is any text that changes when the content does (the runner's is a hash of the numbers).

On the forest map the zone's map is 161 × 161 nodes with 447 props, about 550 KB as JSON; a rift's is 58 × 58,
about 67 KB. In the first 300 s of seed 1 the runner sends 5 whole maps (the zone's, then two rifts, each once
without and once with its props) and names the zone's again by id twice, when it comes back out of each rift.

## State

`state` is the run as the game counts it (format `schema: 2`).

| Group | Fields |
|---|---|
| `build` | `species`, `startSpecies`, `evoStage`, `passive`, `level`, `xp`, `xpNext`, `pendingLevels`, `moveSlots`, `moveSlotsFree`; `moves`: one entry per move slot (null when empty), each `{ slot, key, id, level, type, cls, arch, cooldownLeft, cooldownTotal, busy, damageDone, fusion, linked }` (`cooldownLeft` the game's timer; `cooldownTotal` seconds between casts, computed with the game's formula without its lower bound; `busy` in the middle of a cast; `linked` the key of the move linked to it at Bill's machine, or null); `vitaminSlots`, `vitaminSlotsFree`, `vitamins` (`{ key, level }`), `items` (`{ key, count }`), `relics`, `refreshes`, `skips`, `banishes` (uses left), `nextEvolution` (`{ to, level }` or null), `revives` |
| `player` | `dashCooldown` (seconds, 0 = ready), `dashing`, `grounded`, `jumpsLeft`, `diving`, `vy` (vertical speed), `height` (above the ground) |
| `ultimate` | `charge` (0–1), `ready`, `active` (seconds the running one still lasts), `uses` |
| `economy` | `gold`, `ballPrice`, `ballsBought`, `shopRerolls`, `cagePrice`, `slotPrice` |
| `forms` | Max form: `charges` (0–3, filled at a Power Altar), `ready`, `active` (seconds left), `locked` |
| `rift` | `incense` (0–3), `canOpen`, `canFuse` |
| `hypnoLessonReady` | Hypno's lesson of this zone is still unused |
| `dojo` | The dojo trial being played, or null: `key`, `belt`, `timeLeft`, `progress` and `goal` (in the trial's own unit), `area` (`{ x, z, radius }` to stay in, or the next mark; null for other trials), `graceLeft`, `holdFrac`, `fighters`, `nearestFighter` (`{ x, z }` or null) |
| `pointsUsed` | Map point kind → points of that kind used so far |
| `zone` | `zone`, `zoneTime`, `time`, `weather`, `finalSwarm`, `finalSwarmSeconds`, `collapseDrain` (HP per second the zone's collapse drains), `healMultiplier` (1 = unaffected), `inSanctuary` |
| `guardian` | `species` (0 when the zone has none), `asleep`, `alive`, `hp`, `maxHp`, `enraged`, `fightTime`, `seals` (put on the fight), `sealsBroken`, `clockLeft` (seconds of the clock seal, 0 = none) |
| flags | `stageCleared`, `regionCleared`, `sealsKept` |
| `overtime` | `offered`, `live`, `over`, `cashed`, `lost`, `direct`, `round` (from 1), `roundTimeLeft`, `seconds`, `multiplier`, `bonus` (KOs it would add if cashed now), `drain` (HP per second the tide drains), `ringClosing`, `ringRadius`, `arenaRadius`, `offerings` |
| `enemies` | `live`, `elites`, `alphas`, `ranged`, `cap` (the cap on live bodies now), `capMax`, `density` (48 counts: 16 directions × 3 distance bands [0, 10), [10, 25), [25, ∞) m over every live enemy; index = direction × 3 + band) |
| `counters` | the run's cumulative counters ([below](#counters)) |

### Counters

All are the game's own figures except `shopSold` and `pointsUsed`, which the environment counts (the game keeps no
such total):

`time`, `kills`, `damageDealt`, `damageTaken`, `healed`, `hits`, `dodges`, `guardiansDefeated` (guardians and
legendaries), `legendariesDefeated`, `alphasDefeated`, `totemsDefeated`, `summonersDefeated`, `zonesEntered`,
`zonesCleared`, `level`, `itemsHeld`, `itemsPeak`, `movesLearned`, `evolutions`, `ultimatesUsed`, `goldEarned`,
`goldSpent`, `ballsBought`, `captured`, `sealsKept`, `sealsBroken`, `overtimeBonus`, `overtimeRounds`, `shopBought`,
`shopSpent`, `shopSold` (owned items sold in the shop), `itemsSold` (also found items turned down for Pokédollars),
`slotSpins`, `lessons`, `forgets`, `riftsCleared`, `formsUsed`, `movesLinked`, `pointsUsed` (map points used, each
once, the guardian altar, the sanctuary shrine and portals left out), `mapUse` (`pointsUsed` + shop purchases + slot
spins + lessons + rifts cleared + Max forms).
