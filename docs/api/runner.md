# The runner

```ts
function createRunner(o: RunnerOptions): Runner;
type RunnerOptions = Omit<EngineOptions, 'route'>;   // game, pokemon, map, tier, account, target?, mode?

interface Runner {
  on(event: 'step', f: (s: StepEvent) => void): Runner;
  on(event: 'decision', f: (d: DecisionEvent) => void): Runner;
  play(o: { seed: number; maxGameTime?: number }): Promise<RunResult>;
  start(o: { seed: number; maxGameTime?: number }): Promise<void>;
  step(): Promise<StepEvent | null>;
  readonly result: RunResult | null;
  readonly target: TargetBuild | null;
  readonly pid: number | null;
  close(): Promise<void>;
}
```

The runner plays whole runs of the app's own game copy, headless, with the engine deciding every step. The engine plans its routes on the route maps the runner puts in its
observations, as an app's engine does ([observation.md](observation.md#the-route-map)). Each run is a game process of its own: a crash ends that run only (`RUN_CRASHED`).
It plays as this repository's batch runner does, and sums a run up the same way: a test plays the same seed with both
and requires the same ranked KOs, level, end and dialogs.

## Options

The engine's options without `route` ([engine.md](engine.md#options)). They are checked when the runner is made,
before any game starts: an account without the Pokémon is `PROFILE_INVALID`, a target for another Pokémon
`TARGET_INVALID`, an unknown mode `OPTION_INVALID`.

**The account's setup before each run** is the player's, within what the account has ([inputs.md](inputs.md#the-setup-before-a-run)):
the item archive, the build plan and the run boosts.

## Calls

| Call | What it does |
|---|---|
| `on('step', f)` | `f` gets a `StepEvent` for every decision of the player. Register before `play`/`start`. Steps come 20 a second of the run's clock (tens of thousands in a run), so a `play` run sends them only if a listener was registered when it opened: one added during a `play` run gets nothing from it. A `start` run sends every step, for `step()`. |
| `on('decision', f)` | `f` gets a `DecisionEvent` for every dialog of the game. |
| `play({ seed, maxGameTime })` | Plays one run to its end and resolves with its `RunResult`. `maxGameTime`: a cap on the run's clock in seconds (default `DEFAULT_MAX_GAME_TIME`, 9000: a whole run with every Overtime round; at the cap the run ends with `endCause` "truncated: …"). With a run already open on this runner it rejects `OPTION_INVALID`, as `start` does. |
| `start({ seed, maxGameTime })` | Opens a run to be played one decision at a time. |
| `step()` | Plays the open run's next decision and resolves with its `StepEvent`, or `null` once the run is over (then `result` holds it). Before `start`: `OPTION_INVALID`. |
| `result` | The `RunResult` of the last run that ended, or null. |
| `target` | The target build read from `target`, or null. |
| `pid` | The open run's game process id, or null. |
| `close()` | Ends the open run's game process, if any, and resolves once it has ended. A `play` (or `step`) still waiting then rejects with `RUN_CRASHED`, its message saying the run was closed by `close()` and `value: 'closed'`. A run started after `close()` has resolved is a run of its own. |

One run at a time per runner (`OPTION_INVALID` otherwise); make several runners for runs in parallel. Each run's game
process takes about one CPU core and up to about 1.4 GB of memory late in a long run.

## Events

```ts
interface StepEvent {
  observation: Observation;                  // what the player saw (observation.md), with the route map when it changed
  action: Action;                            // what it did (actions.md)
  reason: string;
  intent: { kind: string; note: string };
}

interface DecisionEvent {
  serial: number;                            // the dialog's number in the run, from 1
  kind: string;                              // one of the 23 kinds (decisions.md)
  options: { id: string; label: string }[];  // the dialog's options
  chosen: Action;                            // the answer: { type: 'choice', option } or { type: 'choice', extra, target? }
  reason: string;                            // why
  gameTime: number;                          // the run's clock, seconds
}
```

## The result

```ts
interface RunResult {
  seed: number;
  rankedKos: number;       // what the leaderboard shows: kos, plus overtimeBonus when overtimeCashed
  kos: number;             // KOs of the run
  overtimeBonus: number;   // the Overtime bonus at the end (0 without Overtime)
  overtimeCashed: boolean; // whether the bonus was cashed (it is lost if the player falls in Overtime)
  level: number;
  gameTime: number;        // seconds of the run's clock
  endCause: string;        // why the run ended: the game's own cause, or "truncated: …" at maxGameTime
  victory: boolean;        // the game's own victory flag
  steps: number;           // decisions of the player
  finalBuild: FinalBuild;  // the build at the end (below)
  counters: Counters;      // the run's counters (observation.md#counters)
  meta: Meta;              // with measured.route true: the runner plays with the package's route planner
}
```

`FinalBuild`: `species`, `startSpecies`, `evoStage`, `passive`, `level`, `maxHp`, `moveSlots`, `moves[]` (each
`slot`, `key`, `id`, `name`, `level`, `type`, `arch`, `cls`, `damageDone`, `fusion`, `linked`), `vitaminSlots`,
`vitamins[]` (`key`, `level`), `items[]` (`key`, `count`), `relics[]`, `refreshes`, `skips`, `banishes`, `revives`,
and `stats` (the game's computed stat block, by stat name).

A recorded result is in [examples/run-result.json](examples/run-result.json).

## Example

```js
const runner = createRunner({ game, pokemon: 63, map: 'forest', tier: 2, account: myProfile, target: myRunRecord });
runner.on('decision', (d) => log(d.kind, d.reason));
const r = await runner.play({ seed: 7 });
// r.meta.measured.pokemon === false: Abra has no figures; the run plays all the same
```

Paced:

```js
await runner.start({ seed: 7 });
let s;
while ((s = await runner.step())) show(s.observation, s.action, s.reason);
console.log(runner.result.rankedKos);
```

## Errors

`OPTION_INVALID`, `PROFILE_INVALID`, `TARGET_INVALID`, `TARGET_MOVE_NOT_IN_KIT`, `BUILD_CODE_INVALID` when the runner is
made; `RUN_CRASHED` (the game process died; the message names its exit code or signal) and `UNKNOWN_SITUATION` (anything
else that stopped the run, with its message) from a run. See [errors.md](errors.md).
