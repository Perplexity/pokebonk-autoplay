# The player API: design

Status: approved by the owner (2026-12-01). Revised after the first two reviews of PR #20: the account's setup
before a run (§4.5, the owner's answer), the route and the plan's data in `measured` (§4.7), how the examples are
kept true without the game copy in the repository (§5), and the profile fixture (§9).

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
the docs say what is lost without it. Every figure was played with the game's own route, so an engine with the app's
route, or none, reports `measured.route: false` (§4.7).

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
- The runner starts every run on that profile instead of the unlocked preset (`src/environment/profile.ts`): its
  League members, Lab upgrades, items owned, friendship, research and shinies stay as saved.
- **The setup before a run is the player's, within what the account has** (the owner, 2026-12-01: "automatically
  archive everything that isn't included in the build. We also have to consider which items the user actually has
  unlocked. We can't expect to find items we don't have unlocked, nor can we expect to archive items we don't have
  unlocked."). Part by part, replacing what the profile has saved for the run:
  - **Item archive** (`itemsOff`). The items the account can find are the ones the game itself counts in its pool
    (`meta.itemInPool`, asked with the archive cleared). With a target: every one of those the target does not hold
    is archived. Without a target: the plan's own archive (`plan.account.archive`, today `stack-7`), restricted to
    the same items. Items outside the account's pool are neither archived nor expected. The game limits the archive
    to `5 × lab.archive + itemsOwned.length` slots in its menu; when more items qualify, the ones the player values
    least for the kit go first (today's ranking, `archiveOf` in `src/player/values.ts`) (§8).
  - **Build plan** (`movesOff` for the species' family, and the favourites, which the game keeps in the browser's
    storage under the account's id, not in the profile): the plan's (`plan.account.buildPlan`, today `kit-1`), with
    the target's favourites when there is a target. The runner writes both where the game reads them.
  - **Run boosts** (`bag`): the plan's boosts (`plan.account.boosts`) that the bag holds, one of each; a boost the
    bag lacks is not used (§8).
  - With the unlocked preset's own profile the setup is exactly today's `accountOptions`, so the measured play is
    reproduced (a replay shows it).
- The check that the game adopted the profile compares the game's own view with the profile given (League, Lab,
  items in the pool, the archive, the bag, the build plan), not with "everything unlocked": `verifyUnlocked` stays
  for the preset only.
- The engine reads from it what the plan uses (the build plan, the boosts, what can be offered).
- The docs list every profile field the package reads and what it does with it; fields it ignores are named as
  ignored. An unknown or malformed profile is refused with the field named. A profile in which the chosen Pokémon
  is not a League member is refused (`PROFILE_INVALID`, field `league`).

### 4.6 The target build

Two formats, one meaning:
- **A run record** (the game's leaderboard run-record JSON; `test/fixtures/leaderboard/` holds two): `species`,
  and in `build` the held moves with levels (a fusion as `fu-<id>` with its two parts), the vitamins with levels,
  the items with counts and the relics.
- **A build code** (`{ buildCode: '…' }`): the code the game's "Import a build" dialog takes. **Settled by Task 0
  (PR #21, `docs/api/notes/build-code.md`): the code holds the whole build** (`PBB1.` and the build as JSON in
  base64url), so it decodes without the game's server; the server lookups (`/builds/rental/…`, `/runs/{id}/build`)
  are other features and the package never calls them. The game's own decoder checks a code against the running
  game's tables, so the package reads the format itself with the exported tables, and a test requires it to agree
  with the game's decoder on codes the game's own encoder makes. The author's name and account id that a code
  carries are never returned. A code that does not decode is refused (`BUILD_CODE_INVALID`).

Both become one `TargetBuild`: `{ pokemon, fuse: [a, b] | null, kit: [...], favourites: [...], vitamins: [...],
items: { key: count }, relics: [...] }`. It takes the place of the plan's own build for that Pokémon
(`plan.builds[species]`): the moves to fuse, the kit, the favourites, and the final vitamins (`vitaminsFinal`).
How each offer is answered stays the player's logic. Without a target, the plan's own build is played (for
Mewtwo, the plan as measured). A target whose moves are not the Pokémon's is refused, naming the move.

### 4.7 Pokémon, maps and tiers not measured

Any Pokémon, map and tier plays. `meta.measured` says, for each of Pokémon, map, tier, game build, account, target
and route, whether the plan's figures were measured with it (today: Mewtwo, forest, tier 2, build `mx2447m2`, the
unlocked account with `stack-7`, `kit-1` and the three boosts, no target, the game's own route). What was measured is
data of the plan (`plan.measured`, beside `plan.account`), not a rule of the package, so a plan measured on another
setup says so itself. `account` is decided by the setup the account gets (§4.5), not by comparing profiles: the
unlocked preset's own profile with the plan's full setup. The docs carry the table of what has figures, from
docs/results.md.

### 4.8 Errors

Every error is an `ApiError` with a stable `code`, one of exactly these: `GAME_NOT_FOUND`, `GAME_BUILD_UNKNOWN`,
`PROFILE_INVALID`, `TARGET_INVALID`, `TARGET_MOVE_NOT_IN_KIT`, `BUILD_CODE_INVALID`, `OBSERVATION_OUT_OF_ORDER`,
`RUN_OVER` (an observation after the run ended), `UNKNOWN_SITUATION`, `OPTION_INVALID` (an option the package does
not take, such as an unknown `mode`) and `RUN_CRASHED` (a game process that died). It carries a message and the
field or value at fault. The docs list every code, when it is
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

**Kept true by tests:** the examples are recorded from a real run of the runner, and each carries its seed, its
step and the run's options. The engine keeps memory across a run, so one recorded observation fed to a fresh engine
would not reproduce the response: `test/api/examples.test.ts` replays each example's run from `reset(seed)` with the
runner and requires the response at that step, field for field, except `meta.api` (the package version, which every
release changes). A type test requires every exported type and field to appear in the docs. A change to the player
that alters a response fails `npm test` until the example and its doc are updated.

The replay needs the game copy (`mirror/`) and its tables (`data/game-knowledge/<build>/`), which are not in the
repository. Like the repository's other tests that need them (`test/knowledge/export.test.ts`), the API tests then
fail and name what is missing and the command that makes it; they are never skipped, so a green `npm test` always
means they ran. The review workflow runs no tests; the tests run where the game copy is, before every pull request.

REVIEW.md gains the rule: a pull request that changes play, an input or an output updates `docs/api/` in the same
pull request. It is a change to REVIEW.md, so it goes in its own pull request, opened with the first API code, for the
owner to merge.

## 6. Release

A private tarball (`npm pack`) attached to a GitHub release of this repository, built by a script that compiles to
JavaScript with declarations, runs the tests, and refuses to pack if `docs/api/` examples fail. Apps install it from
the tarball. The package name avoids the game's and Pokémon's trademarks. The script builds the tarball; creating the
GitHub release is the owner's step.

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
- **The archive's slot limit is kept.** The game enforces it in its menu, so a live player could not archive more;
  when more items qualify than the account has slots, the ones the player values least for the kit are archived
  first. (On the owner's account: 7 slots.)
- **Boosts only from the bag.** By the same reasoning as the owner's rule for items: a run cannot start with a boost
  the account does not hold.
- **A retried request** (the same `step`) is answered from the cache only if the observation is the same as the first
  time; a different observation at the same step is `OBSERVATION_OUT_OF_ORDER`.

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
- A real profile for the docs and tests: the owner provided theirs (2026-12-01). It is committed as a fixture that
  keeps only an allowlist of fields: the ones the package reads (`PROFILE_FIELDS_READ`) and any the game needs to
  accept a profile, each named with its reason. Everything else, including the display name, run history, run ids
  and co-op party ids, is left out, and a test fails if the fixture holds any other key. (Committed history is
  permanent; an allowlist cannot let through a field nobody thought of.)
- The setup before a run on a user's account (2026-12-01): the archive is every item of the account's pool that the
  build does not hold; items the account has not unlocked are neither archived nor expected (§4.5).
