# Errors

Every error the package raises is an `ApiError`: an `Error` with a stable `code` (one of `API_ERROR_CODES`), a message,
and, where there is one, the input `field` and `value` at fault. Branch on `code`, never on the message.

```ts
class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly field?: string;
  readonly value?: unknown;
}
```

| Code | Raised by | When | What to do |
|---|---|---|---|
| `GAME_NOT_FOUND` | `prepare` | `gameDir` has no `index.html`, or it names no main module of the game. `field`: `gameDir`. | Point `gameDir` at the folder holding the game's `index.html` and `assets/`. |
| `GAME_BUILD_UNKNOWN` | `prepare` | The copy's main module is missing; the export could not read its tables; its build-code format is not the one the package reads. `value`: the build id. | The game was updated to a build this package release cannot read: a new release is needed. |
| `PROFILE_INVALID` | `createEngine`, `createRunner` | The account is not an object; a field the package reads has another shape (`field` names it, with its path inside an object, e.g. `lab.hp`); the chosen `pokemon` is not among the account's League members (`field`: `league`). | Pass the `profile` object of the game's `GET /profile` response, unchanged; choose a Pokémon the account has unlocked. |
| `TARGET_INVALID` | `createEngine`, `createRunner` | The target is neither a run record nor `{ buildCode }`; a run record has no `species` or no `build.moves`; the target is for another Pokémon (the message names both). | Pass the run record of a run of the chosen Pokémon. |
| `TARGET_MOVE_NOT_IN_KIT` | `createEngine`, `createRunner` | The target holds a move the Pokémon cannot hold (not one of its own four, not offered to its evolution line in this game build), or a fusion the game build does not have. `value`: the move. | Use a target of that Pokémon from the same game version. |
| `BUILD_CODE_INVALID` | `createEngine`, `createRunner` | The build code does not decode. `field`: `buildCode`. | Pass the text the game's "Import a build" dialog takes (`PBB1.…`). |
| `OBSERVATION_OUT_OF_ORDER` | `Engine.decide` | An observation with an older `step` than the last one answered, or a different observation with the same `step`. `field`: `step`. | Send observations in the game's order; to retry, send exactly the same observation again. Call `reset` before a new run. |
| `RUN_OVER` | `Engine.decide` | An observation with `phase: 'over'`. | The run is over: call `reset(seed)` before the next run's first observation. |
| `UNKNOWN_SITUATION` | `Engine.decide`, `Runner.play`, `Runner.step` | The player met a situation it has no rule for (`value`: the player's own details), or a run stopped for another reason (the message says which). | Report it with the observation and the seed: it is a gap in the player. |
| `OPTION_INVALID` | `createEngine`, `createRunner`, `Runner.play`, `Runner.start`, `Runner.step`, `Engine.setupFor` | An option the package does not take: an unknown `mode` (`field`: `mode`); a `pokemon` that is not a League member of the game build (`field`: `pokemon`); a second run on a runner with one open; `step()` before `start()`. From `setupFor`: an engine made with `'preset'` (`field`: `account`); a `findable` that is not a list of item keys (`field`: `findable`); a `pokemon` the game build's species table gives no family for (`field`: `pokemon`). | Fix the option; one run at a time per runner. `setupFor` is for a player's own account (the runner sets the preset up itself); pass the item keys the game counts in the account's pool. |
| `MAP_INVALID` | `Engine.decide` | The observation's route map ([observation.md](observation.md#the-route-map)) names by its `id` alone a map not sent whole in this run, or a whole map's fields do not fit (`heights` and `blocked` not `size × size` long, a `blocked` value other than 0 or 1, a prop that is not four numbers). `field`: `map`. Nothing of the run moves: the same step can be sent again. | Send the whole map the first time the run meets it (after `reset`, every map is new again), and its id alone after that. |
| `RUN_CRASHED` | `Runner.play`, `Runner.step` | The run's game process ended before the run did. The message names its exit code or signal (e.g. `signal SIGKILL`, often the system out of memory) and the last lines it wrote; after `close()` it says the run was closed (`value`: `closed`). | Start the run again; give the machine more free memory (a long run's process takes up to about 1.4 GB). |

Examples recorded from the package are in [examples/](examples/) (`error-*.json`) for eight codes: `GAME_NOT_FOUND`,
`PROFILE_INVALID`, `TARGET_INVALID`, `TARGET_MOVE_NOT_IN_KIT`, `BUILD_CODE_INVALID`, `RUN_OVER`, `MAP_INVALID` and
`OPTION_INVALID`.
The other four have none: `GAME_BUILD_UNKNOWN` needs a game copy of another build, `OBSERVATION_OUT_OF_ORDER` an app
that sends observations out of order, `UNKNOWN_SITUATION` a gap in the player, and `RUN_CRASHED` a game process that
dies. `test/api/prepare.test.ts`, `engine.test.ts` and `runner.test.ts` raise the first, the second and the last.
