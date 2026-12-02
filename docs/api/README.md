# autoplay-player: the player as a library

`autoplay-player` is the rule-based player of this repository, packaged for other apps. Give it everything a decision
needs and it returns exactly what to do. The user has no input during a run: the player decides every step.

It plays a local copy of a browser survivors game the way a live Ranked run is played, and is built and tested only
against an offline copy of that game. **It must not be fed from live Ranked runs:** that would put bot runs on the
real leaderboard. The package contains no adapter to the live game and opens no network connection; the game process
it starts refuses every connection.

Neither the game nor tables taken from it ship in the package: `prepare()` reads them from the app's own copy.

## Two layers

| Layer | What it does | Page |
|---|---|---|
| **Engine** | One observation in, one decision out (`action`, `reason`, `intent`, `meta`), with the player's memory of the run kept between calls. The app runs the game, sends its state (with the route map: the engine plans its own routes) and carries the action out. | [engine.md](engine.md) |
| **Runner** | Loads the app's game copy headless, plays whole runs (one game process per run), reports every step and dialog, and returns the run's result. | [runner.md](runner.md) |

Both take the same inputs ([inputs.md](inputs.md)): a game copy from `prepare()` ([prepare.md](prepare.md)), the
Pokémon, map and tier, the account (the player's own saved profile, or the unlocked preset), an optional target build
(a leaderboard run record or the game's build code), and the mode.

## Install

The package is private: it is released as a tarball attached to a GitHub release of this repository
([versions.md](versions.md)). Node 24 or later.

```sh
npm install ./autoplay-player-0.2.0.tgz
```

## A first run

```js
import { prepare, createRunner } from 'autoplay-player';

const game = await prepare({ gameDir: '/path/to/your/game/copy' });   // the first time: minutes (it exports the tables)
const runner = createRunner({ game, pokemon: 150, map: 'forest', tier: 2, account: 'preset' });
runner.on('decision', (d) => console.log(d.gameTime.toFixed(0), d.kind, d.reason));
const result = await runner.play({ seed: 1 });
console.log(result.rankedKos, result.endCause, result.meta.measured);
```

`account: 'preset'` is the unlocked account every figure of the plan was measured on. A player's own account is the
`profile` object of the game's `GET /profile` response ([inputs.md](inputs.md#the-account)).

## The same, step by step with the engine

```js
import { prepare, createEngine, routeMapFeed } from 'autoplay-player';

const game = await prepare({ gameDir: '/path/to/your/game/copy' });
const engine = createEngine({ game, pokemon: 63, map: 'forest', tier: 2, account: myProfile, target: myRunRecord });
const withMap = routeMapFeed(readRouteMap);       // your app: the map of the moment (observation.md#the-route-map)
engine.reset(seed);
for (;;) {
  const observation = withMap(readObservation()); // your app: the game's state as an Observation (observation.md)
  if (observation.phase === 'over') break;
  const { action, reason } = engine.decide(observation);
  carryOut(action);                               // your app: the action in the game (actions.md)
}
```

## Pages

| Page | What it holds |
|---|---|
| [prepare.md](prepare.md) | `prepare()`, `GameHandle`, the cache of exported tables |
| [engine.md](engine.md) | `createEngine()`, `Engine`, `Decision`, `Meta`, retries and order |
| [runner.md](runner.md) | `createRunner()`, `Runner`, `StepEvent`, `DecisionEvent`, `RunResult` |
| [inputs.md](inputs.md) | the account (every profile field read), the setup before a run, the target build (run record, build code), the mode |
| [observation.md](observation.md) | every field of an `Observation`, and the route map the engine plans on |
| [actions.md](actions.md) | every field of an `Action` |
| [decisions.md](decisions.md) | the 23 kinds of dialog: what the game asks, each option's data, what the player answers and why |
| [errors.md](errors.md) | every error code, when it is raised and what to do |
| [measured.md](measured.md) | which setups the plan's figures were measured with (`meta.measured`) |
| [versions.md](versions.md) | the package version, the plan version, the game builds, the changelog |
| [examples/](examples/) | recorded requests and responses, one per kind of step; a test replays every one |

## Kept true

The examples are recorded from a real run (seed 1, Mewtwo, forest, tier 2, the preset) and `test/api/examples.test.ts`
replays that run and requires every response, field for field. The dialogs met in the first 1800 s of the run are
replayed by every `npm test`; the ones met later (marked `"checkedAt": "release"`: the trade, the sanctuary, Overtime)
take about half an hour of play to reach and are replayed by the release script before every release; `test/api/docs-coverage.test.ts` requires every exported name and every field of the API's types to
appear in these pages. A change to the player that alters a response fails the tests until the example and its page
are updated.
