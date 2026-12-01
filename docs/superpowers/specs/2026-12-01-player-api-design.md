# The player API: design

Status: approved by the owner (2026-12-01).

## 1. Intent

The rule-based player (`src/player`) becomes a package other apps build against. An app gives it everything a
decision needs and gets back exactly what to do; the app carries that out and nothing else. The user has no input
during a run. The owner's words: "give the API everything it needs in order to make a decision, and then somehow
enable the app to execute that decision".

Apps run a replica of the game, played the way a live Ranked run is played. What an app's author builds around the
package is theirs; this project builds and tests it only against the offline copy and the headless environment.

## 2. Goals, non-goals, anti-goals

Goals:
- An npm package (TypeScript, with type declarations) exposing two layers over the same code the player runs today:
  - **the engine**: one snapshot in, one action out, with the reason;
  - **the runner**: loads the app's own copy of the game headless, plays whole runs, reports every step and the result.
- Inputs set before a run: the Pokémon, map and tier; the user's own account (the game's saved profile JSON); an
  optional target build, as a leaderboard run record (JSON) or as the game's own build code; the mode.
- Documentation complete to the last field, with example requests and responses for every kind of step, kept true
  by tests (§7).
- Private releases.

Non-goals (for now):
- Speedrun and Progression modes. The `mode` input is reserved for them; `ranked-kos` (the player as measured) is
  the only value.
- Any language other than JavaScript/TypeScript (no .dll, no service).
- Public npm publication.

Anti-goals (a failure even if it works):
- **Anything that touches the live game.** No adapter that reads the browser game's state or presses its keys, no
  fetching of leaderboard entries, no docs on hooking the package into the live game. The docs say that feeding it
  from live Ranked runs would put bot runs on the real leaderboard.
- **Shipping someone else's game.** Neither the game copy nor the tables exported from it (`data/game-knowledge`)
  are in the package; they are built from the app's own copy (§4.4).
- **Docs that drift.** An API whose docs describe an older plan is broken.
- **A second copy of the player.** The API is the plan that was measured, never a fork of it.

## 3. Constraints

- The repository's rules hold (CLAUDE.md): offline only, rules general and data specific, a new plan version for a
  change to play, a test for every change, a branch and a pull request per change.
- Node 24 or later (the environment is measured on Node 24 and 26). The code runs as TypeScript in Node today with
  no build step; the package adds one (JavaScript and `.d.ts` out).
- The runner needs the headless environment's dependencies (`happy-dom`), which become runtime dependencies of the
  package.
- The game's code is minified and changes with every build: anything read from it is found by shape, as
  `src/environment/profile.ts` does, and refused by name when not found.

## 4. The design

### 4.1 Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | A package in this repository (`packages/api`) over the existing code | One source of truth; the API's version moves with each plan; the repo gains a package build step | **Chosen by the owner** |
| B | A separate repository with a copy of the player | API code kept apart, but every plan change must be copied across and its docs trail the model | Rejected |
| C | The engine only; each app writes its own state reader | Smaller, but contradicts "both layers" | Rejected |

### 4.2 The engine

```ts
import { prepare, createEngine } from '<package>';

const game = await prepare({ gameDir: '/path/to/the/apps/game/copy' });   // §4.4
const engine = createEngine({
  game,                       // from prepare()
  pokemon: 150, map: 'forest', tier: 2,
  account: savedProfileJson,  // §4.5
  target: runRecordJson,      // or { buildCode: '…' }, or omitted (§4.6)
  mode: 'ranked-kos',
  route: (x, z) => myNav(x, z),   // optional: a path to (x, z) on the map (§4.2.1)
});
engine.reset(seed);
const { action, reason, intent, meta } = engine.decide(observation);
```

- `decide(observation)` takes one `Observation` (today's `src/environment/types.ts`: `phase`, `snapshot`,
  `decision`, `mask`, `state`) and returns:
  - `action`: a `PlayAction` (`move` one of nine directions, buttons `jump`, `dash`, `ultimate`, `interact`,
    `form`, `incense`, `fuse`) in the play phase, or a `ChoiceAction` (`option` index, or an `extra` such as
    `skip`, `banish`, `reroll` with its `target`) in a dialog;
  - `reason`: one line ("levelup: Psystrike, +damage", "wake guardian (lv 527, 360 s)");
  - `intent`: what the player is doing (`farm`, `stay`, `portal`, `flee`, …) and its note;
  - `meta`: the API version, plan version, game build, mode, and `measured` (§4.7).
- The engine keeps the run's memory between calls (today's `Lifecycle`): one engine plays one run at a time;
  `reset(seed)` starts the next. Calls must come in the game's order; an observation older than the last one is an
  error.
- It is today's `playerAdvisor` (`src/player/policy.ts`) behind a stable facade; no rule changes.

#### 4.2.1 Routes

The player asks for a path to its goal about twice a second (`planRoute`). The runner supplies it from the game's
own map. An engine user supplies `route` or plays without one (the brain then steers straight, as the tests do);
the docs say what is lost without it.

### 4.3 The runner

```ts
const runner = createRunner({ game, pokemon: 150, map: 'forest', tier: 2, account, target, mode: 'ranked-kos' });
runner.on('step', (s) => { /* s.observation, s.action, s.reason, s.intent */ });
runner.on('decision', (d) => { /* every dialog: kind, options, chosen, reason */ });
const result = await runner.play({ seed: 1, maxGameTime: 9000 });
// result: { rankedKos, kos, overtimeBonus, overtimeCashed, level, gameTime, endCause, finalBuild, counters, meta }
```

- Today's `GameEnvironment` driven by the engine, with the game copy taken from `game.dir` instead of the
  repository's `mirror/`. One run per game process, as now (`src/runner`), so a crash ends one run.
- Network stays refused in the game process, as now.
- `runner.play` can also be stepped (`runner.step()`) for apps that want to pace it (the watch mode does this).

### 4.4 `prepare`: the game data from the app's copy

`prepare({ gameDir })` checks that `gameDir` holds a copy of a build the package knows how to read, runs today's
export (`src/knowledge`, `scripts/export-knowledge.ts`) into a cache folder the app chooses (default: next to the
copy), and returns `{ dir, build, version, knowledge }`. It refuses, by name, a build whose tables it cannot find
(docs/game-updates.md is the procedure that makes a new build readable). The package says which builds it was
measured on.

### 4.5 The account: the game's saved profile

- Input: the account's profile exactly as the game holds it: the `profile` object of the game's response to
  `GET /profile` when a player signs in. (The game keeps it on its server, not in the browser's storage; only a few
  preferences go back, by `PUT /profile/prefs`.) The package never fetches it: the app passes it. The docs say how a
  player copies their own (the browser's developer tools, Network, the `profile` request, its response).
- The runner starts every run on that profile instead of the unlocked preset (`src/environment/profile.ts`): the
  League members, lab upgrades, items owned, the item pool (archive), the build plans, the friendship, research and
  shinies, and the run boosts it holds.
- The engine reads from it what the plan uses (the build plan, the boosts, what can be offered).
- The docs list every profile field the package reads and what it does with it; fields it ignores are named as
  ignored. An unknown or malformed profile is refused with the field named.

### 4.6 The target build

Two formats, one meaning:
- **A run record** (the game's leaderboard run-record JSON; `test/fixtures/leaderboard/` holds two): `species`,
  and in `build` the held moves with levels (a fusion as `fu-<id>` with its two parts), the vitamins with levels,
  the items with counts and the relics.
- **A build code** (`{ buildCode: '…' }`): the code the game's "Import a build" dialog takes, decoded with the
  game's own function, found by shape in the app's copy. **Only if the game decodes it without its server:** the
  game also has server lookups (`/builds/rental/…`, `/runs/{id}/build`). If a code is only a key to a build on the
  server, the package refuses it (`BUILD_CODE_NEEDS_SERVER`) and the docs tell the app to pass the run record
  instead. The builder settles which it is first, before the rest of §4.6.

Both become one `TargetBuild`: `{ pokemon, fuse: [a, b] | null, kit: [...], favourites: [...], vitamins: [...],
items: { key: count }, relics: [...] }`. It takes the place of the plan's own build for that Pokémon
(`plan.builds[species]`): the moves to fuse, the kit, the favourites, and the final vitamins (`vitaminsFinal`).
How each offer is answered stays the player's logic. Without a target, the plan's own build is played (for
Mewtwo, the plan as measured). A target whose moves are not the Pokémon's is refused, naming the move.

### 4.7 Pokémon, maps and tiers not measured

Any Pokémon, map and tier plays. `meta.measured` says, for each of Pokémon, map, tier, account and target, whether
the plan's figures were measured with it (today: Mewtwo, forest, tier 2, the unlocked account with `stack-7`,
`kit-1` and the three boosts, no target). The docs carry the table of what has figures, from docs/results.md.

### 4.8 Errors

Every error is an `ApiError` with a stable `code` (`GAME_NOT_FOUND`, `GAME_BUILD_UNKNOWN`, `PROFILE_INVALID`,
`TARGET_INVALID`, `TARGET_MOVE_NOT_IN_KIT`, `BUILD_CODE_INVALID`, `OBSERVATION_OUT_OF_ORDER`,
`UNKNOWN_SITUATION`, …), a message, and the field or value at fault. The docs list every code, when it is
raised and what to do.

### 4.9 Versions

- The package follows semver. A new plan is a minor version (play changes, the interface does not); a change to
  any input or output shape is a major version.
- Every response's `meta` names the package version, the plan (`plan-12`), the game build and the mode.
- A CHANGELOG entry per release names the plan, its figures and any interface change.

## 5. Documentation

`docs/api/`, Markdown:
- `README.md`: what the package is, the two layers, install, a first run in ten lines, the offline boundary.
- `engine.md`, `runner.md`, `prepare.md`: every function, option and return field, with types.
- `inputs.md`: the profile fields read, the run record, the build code, the target build, the mode.
- `observation.md` and `actions.md`: every observation field (built from docs/snapshot.md and docs/observation.md)
  and every action.
- `decisions.md`: each of the 23 decision kinds (`levelup`, `shop`, `altar` via `item`, `overtimeOffer`, …): what
  the game asks, the options' data, and what the player answers and why.
- `errors.md`, `versions.md`, `measured.md` (what has figures).
- `examples/`: JSON files, one request and response per kind of step (a play tick, a level-up, a shop, an altar,
  an Overtime offer, a forget, a fusion), a run record, a build code, a profile, a run result.

**Kept true by tests:** the examples are recorded from a real run of the runner. `test/api/examples.test.ts` feeds
each example request to the API and requires the example response, field for field; a type test requires every
exported type and field to appear in the docs. A change to the player that alters a response fails `npm test` until
the example and its doc are updated. REVIEW.md gains the rule: a pull request that changes play, an input or an
output updates `docs/api/` in the same pull request.

## 6. Release

A private tarball (`npm pack`) attached to a GitHub release of this repository, built by a script that compiles to
JavaScript with declarations, runs the tests, and refuses to pack if `docs/api/` examples fail. Apps install it from
the tarball. The package name avoids the game's and Pokémon's trademarks.

## 7. What is left to the builder

- The facade's module layout and the package build (tsc project references or a plain `tsc -p`).
- How the runner points the environment at `game.dir` (today the environment reads `mirror/` from the repository).
- Finding the game's build-code decoder by shape (the "Import a build" dialog's code in the `buildplan` /
  `buildshare` chunks).
- Choosing the four favourites when a target holds more kit moves than four.
- The recording script for `docs/api/examples/`.

## 8. Calls made in writing this (the owner can overrule any)

- **Favourites from a target:** the game's build plan takes at most four. When a target holds more kit moves, the
  four are the first four in the target's own order (a run record lists held moves in slot order).
- **Build-code examples and tests** use codes made with the game's own encoder from the local copy, so no player's
  code is committed.
- **Ranked always:** `ranked-kos` runs with the game's `competitive: true`, as every measured run does.
- **`prepare` takes minutes the first time** (the export takes about 5 minutes on this machine) and is cached by game
  build; the docs say so.
- **One engine, one run at a time;** an app that wants runs in parallel makes several engines or runners.

## 9. The owner's answers (2026-12-01)

- Where decisions are carried out: a replica of the live game, played as a live Ranked run; what an app builds
  around it is outside this project. This project builds and tests against the offline copy only (§2).
- Consumers: JavaScript/TypeScript apps (an npm package).
- During a run: the player decides everything; the user has no input.
- Layers: both, the engine and the runner.
- Leaderboard entry: the game's run-record JSON.
- Pokémon not measured: played, flagged (`meta.measured`).
- Release: private.
- Account: the user's own, as the game's profile.
- Custom build: the run-record shape, and the game's build code as well.
- A target's items and relics: recorded in the response, not steering play; steering toward them is a later plan,
  measured like any other.
- A real profile for the docs and tests: the owner provides theirs; it is committed as a fixture with the name, ids
  and anything personal removed.
