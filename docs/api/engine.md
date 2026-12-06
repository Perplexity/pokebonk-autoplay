# The engine

```ts
function createEngine(o: EngineOptions): Engine;

interface EngineOptions {
  game: GameHandle;                                // from prepare()
  pokemon: number;                                 // the League member played, by Pokédex number (e.g. 150)
  map: string;                                     // the game's map id: forest, desert, coast, …
  tier: number;                                    // difficulty tier: 0, 1 or 2
  account: Record<string, unknown> | 'preset';     // the player's saved profile, or the unlocked preset
  target?: TargetInput;                            // a leaderboard run record, or { buildCode }
  mode?: Mode;                                     // 'ranked-kos' (the default and only value)
  route?: (x: number, z: number) => Nav | null;    // the app's own route planner (rarely wanted: see below)
}

interface Engine {
  reset(seed: number): void;
  decide(observation: Observation): Decision;
  readonly meta: Meta;
  readonly target: TargetBuild | null;
  setupFor(input: SetupInput): RunSetup;           // the account's settings before a run (inputs.md#setting-the-account-up-in-an-app)
}

interface Decision {
  action: Action;                            // what to do (actions.md)
  reason: string;                            // why, in one line
  intent: { kind: string; note: string };    // what the player is doing
  meta: Meta;
}

interface Meta {
  api: string;          // the package's version, e.g. "0.5.0"
  plan: string;         // the player's plan version, e.g. "plan-14"
  gameBuild: string;    // the game build the engine was made for, e.g. "mx2447m2"
  mode: Mode;           // "ranked-kos"
  measured: Measured;   // which parts of this setup the plan's figures were measured with (measured.md)
}
```

The engine is the player: `decide` gives the answer to one observation. The app reads the game into an `Observation`
([observation.md](observation.md)), asks, and carries the `action` out ([actions.md](actions.md)). It is the same code
the player runs in this repository's batches: a test plays 300 s of a run with both and requires the same action at
every step. The app gives only the game's state: the engine plans its own routes, on the route map the observations
carry ([observation.md](observation.md#the-route-map)), with the same planner as the batches.

## Options

| Option | Required | Meaning |
|---|---|---|
| `game` | yes | The `GameHandle` from [prepare](prepare.md). The engine reads the tables in `game.knowledgeDir`. |
| `pokemon` | yes | The League member played, by Pokédex number. With a profile, it must be one of the account's League members (`PROFILE_INVALID` otherwise); with `'preset'`, one of the game's (`OPTION_INVALID`). |
| `map`, `tier` | yes | The run's map and difficulty tier. They change only `meta.measured`; the player reads the map from each observation. |
| `account` | yes | The `profile` object of the game's `GET /profile` response, checked field by field ([inputs.md](inputs.md#the-account)), or `'preset'`. |
| `target` | no | A build to aim for in place of the plan's own ([inputs.md](inputs.md#the-target-build)). Read once, at creation; `engine.target` holds what was read. |
| `mode` | no | `'ranked-kos'`: the most ranked KOs (the KOs plus the Overtime bonus, what the leaderboard shows). Any other value is `OPTION_INVALID`. Speedrun and Progression modes will come later. |
| `route` | no | The app's own route planner, in place of the package's. Leave it out: the engine then plans on the route maps in the observations ([observation.md](observation.md#the-route-map)) with the planner the plan's figures were measured with, and reports `meta.measured.route: true`. Given, it is called about twice a second with a goal on the map and returns a `Nav` (below) towards it, or null; the route maps are then not used, and `meta.measured.route` is false. |

`Nav` (the route): `{ tx, tz, ok, len, jump, x, z }`: the goal `(tx, tz)`; `ok` false when the goal cannot be
reached (the route then leads to the closest point); `len` the route's length in metres; `(x, z)` the waypoint about
8 m along it; `jump` true when the next stretch climbs and needs a jump.

## Calls

- **`reset(seed)`** starts a new run: the player forgets the previous one. `seed` is the run's seed (the player itself
  draws nothing at random; it is kept for the record).
- **`decide(observation)`** returns the `Decision` for that observation:
  - observations come in the game's order: `observation.step` increases by one per decision;
  - **the same observation again** (an app retrying after a timeout) returns the same `Decision` and does not move the
    player's memory;
  - an older `step`, or a different observation at a `step` already answered: `OBSERVATION_OUT_OF_ORDER`;
  - `phase: 'over'`: `RUN_OVER`; call `reset` for the next run;
  - a situation the player has no rule for: `UNKNOWN_SITUATION` (with the player's own details in `value`).
- **`setupFor({ findable })`** returns the account's settings before a run, as the player sets them (a `RunSetup`:
  the item archive, the build plan and the run boosts), for an app that starts its runs itself. `findable` is the list
  of item keys the app's game counts in the account's pool. Only for a player's own account (`OPTION_INVALID` for
  `'preset'`, or for a `findable` that is not a list of item keys). See
  [inputs.md](inputs.md#setting-the-account-up-in-an-app).
- **`meta`** is the same object every response carries.

One engine plays one run at a time. For runs in parallel, make one engine per run.

## Example: a play tick

From [examples/play-tick.json](examples/play-tick.json), seed 1, step 100. Request (abridged: the full observation is in
the file):

```json
{ "phase": "play", "step": 100, "simStep": 300,
  "snapshot": { "t": 5, "state": "play", "stage": 1, "kills": 0, "player": { "x": 25.38, "z": -28.17, "hp": 205, "maxHp": 205, "level": 1 } },
  "decision": null,
  "mask": { "phase": "play", "move": [true, true, true, true, true, true, true, true, true], "jump": true, "dash": true,
            "ultimate": false, "interact": false, "form": false, "incense": true, "fuse": false } }
```

Response:

```json
{ "action": { "type": "play", "move": "n", "dash": true },
  "reason": "Rhydon's roar",
  "intent": { "kind": "errand", "note": "Rhydon's roar" },
  "meta": { "api": "0.5.0", "plan": "plan-14", "gameBuild": "mx2447m2", "mode": "ranked-kos",
            "measured": { "pokemon": true, "map": true, "tier": true, "gameBuild": true, "account": true, "target": true, "route": true } } }
```

(The player is walking to Rhydon's totem, an errand of the plan, dashing on the way. The route map came with the
run's first observation; this one has none, as the map has not changed since.)

## Example: a dialog

From [examples/levelup.json](examples/levelup.json), the first level-up of the run. The dialog's options (abridged):

```json
[ { "id": "newMove:m540", "label": "m540", "data": { "kind": "newMove", "id": 540, "rarity": 0, "key": "m540" } },
  { "id": "newMove:m243", "label": "m243", "data": { "kind": "newMove", "id": 243, "rarity": 0, "key": "m243", "from": 202 } },
  { "id": "newVit:vcalcium", "label": "vcalcium", "data": { "kind": "newVit", "vit": "calcium", "rarity": 0, "key": "vcalcium" } },
  { "id": "upMove:m427", "label": "m427", "data": { "kind": "upMove", "slot": 0, "rarity": 0, "ups": [{ "key": "area", "value": 0.15, "label": "+15% area" }, { "key": "speed", "value": 0.15, "label": "+15% speed" }], "key": "m427" } } ]
```

Response: `{ "action": { "type": "choice", "option": 0 }, "reason": "psystrike: one of the two moves of the plan's fusion (score 99)", … }`.

The exact recorded pairs, one per kind of step, are in [examples/](examples/); [decisions.md](decisions.md) shows a
response for each kind of dialog.

## Errors

`OPTION_INVALID`, `PROFILE_INVALID`, `TARGET_INVALID`, `TARGET_MOVE_NOT_IN_KIT`, `BUILD_CODE_INVALID` at creation;
`OBSERVATION_OUT_OF_ORDER`, `RUN_OVER`, `MAP_INVALID`, `UNKNOWN_SITUATION` from `decide`. See [errors.md](errors.md).
