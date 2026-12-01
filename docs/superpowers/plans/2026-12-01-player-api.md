# Player API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the rule-based player as a private npm package with an engine (observation in, action out) and a runner (the app's own game copy, whole runs), documented to the last field with examples a test keeps true.

**Architecture:** A new `packages/api/` in this repository holds only a facade over the existing code (`src/player`, `src/environment`, `src/knowledge`, `src/runner`); nothing of the player is copied. Two small changes to the existing code make the game copy's folder, the knowledge folder and the account profile options instead of fixed. `tsc` compiles the facade and what it imports to `packages/api/dist/` with declarations; `npm pack` makes the release.

**Tech Stack:** TypeScript 5.9 (`rewriteRelativeImportExtensions`), Node 24+, `node:test`, `happy-dom` (runtime dependency of the runner).

**Spec:** `docs/superpowers/specs/2026-12-01-player-api-design.md`

## Global Constraints

- Offline only: nothing in the package opens a network connection; the game process keeps refusing them. No adapter to the live game, no fetching of leaderboard entries or build codes from the game's server.
- Neither the game copy nor `data/game-knowledge` ships in the package; `prepare()` builds the tables from the app's copy.
- No rule of the player changes in this plan: every task that touches `src/` shows that play is unchanged by a replay (CLAUDE.md): a batch with `playerPolicy` on tuning seeds 1–5, whole episodes, from a snapshot worktree before and after the change, compared with `node scripts/compare-batches.ts --a=<before> --b=<after> --refactor` → identical, decision for decision.
- Tests that need the game copy (`mirror/`) or its tables (`data/game-knowledge/<build>/`) fail when they are missing, naming what is missing and the command that makes it (as `test/knowledge/export.test.ts` does); they are never skipped (spec §5).
- Node `>=24`. Package name `autoplay-player`, `"private": true`; no use of the game's or Pokémon's names in the package name.
- `mode` accepts `'ranked-kos'` only; every run is played with the game's `competitive: true`.
- Every response carries `meta: { api: string; plan: string; gameBuild: string; mode: 'ranked-kos'; measured: Measured }`.
- Errors are `ApiError` with a `code` from the fixed list in Task 1.
- Do not edit `src/` in a checkout a batch is running from (CLAUDE.md); work in this worktree.
- A branch and a pull request per task group; each PR keeps `npm test` and `npm run typecheck` green.

## Review Focus

1. **The same observation sent twice** (an app retrying after a timeout): the second call returns the first call's response and does not advance the player's memory; a different observation with the same `step` is `OBSERVATION_OUT_OF_ORDER`. Test in Task 6.
2. **An observation after the run is over** (`phase: 'over'`): `ApiError('RUN_OVER')`, not a crash from inside the player. Test in Task 6.
3. **A game copy of a build the package cannot read** (newer game): `ApiError('GAME_BUILD_UNKNOWN')` naming the build and pointing to docs/game-updates.md, not a stack trace. Test in Task 4.
4. **A target for another Pokémon than `pokemon`**: `ApiError('TARGET_INVALID')` naming both species. Test in Task 5.
5. **A profile in which the chosen Pokémon is not a League member**: `ApiError('PROFILE_INVALID', { field: 'league' })` before the game starts. Test in Task 3.

---

### Task 0: Settle the build code (spec §4.6, "first")

**Files:**
- Create: `docs/api/notes/build-code.md` (the finding)
- Create: `src/knowledge/buildcode.ts`
- Test: `test/knowledge/buildcode.test.ts`

**Interfaces:**
- Produces, either way: the decision recorded in `docs/api/notes/build-code.md`: `offline` or `server`.
- **Done (offline), PR #21; the source is `docs/api/notes/build-code.md` there (chunk `buildshare-CWhMNBm9-mx2447m2.js`: the encoder's and decoder's shapes, the format, and no `this.req(`, `fetch(` or server path anywhere in the chunk's decode path):** the code is `PBB1.` + base64url JSON. The game's decoder checks a code against the tables of the running game, so it can be called only in a booted game; `src/knowledge/buildcode.ts` therefore has `decodeBuildCode(text: string, k: Knowledge): BuildCodeContent | null` (the package's own reader, with the exported tables; never returns the author's name or account id) and `readBuildCodeFunctions(paths: string[]): Promise<{ encode, decode }>` (the game's own, by shape, in a booted game). The test requires both decoders to agree. `BUILD_CODE_PREFIX = 'PBB1.'`.

- [x] **Step 1:** Read the game's "Importar código" / "Importar una build" dialog in the local copy (`mirror/assets/buildplan-*-mx2447m2.js`, `buildshare-*-mx2447m2.js`, the English strings in `en-*.js`) and follow the code from the dialog's input to the build it produces. Write in `docs/api/notes/build-code.md`: the chunk, the function's shape, what the code encodes, and whether it calls `this.req(` (a server lookup: `/builds/rental/…`, `/runs/{id}/build`).
- [x] **Step 2 (offline):** Write `test/knowledge/buildcode.test.ts`: boot the game and take its `encode` and `decode` with `readBuildCodeFunctions`; encode Mewtwo's plan build (`PLAN.builds[150]` with `vitaminsFinal`, a fusion, items, relics, an archive, an author and an account id) with the game's `encode`; decode it with both the game's `decode` and `decodeBuildCode`; require the two results to be equal, field for field, and neither the author nor the account id in ours; a code with one character changed gives `null` from both; both accept and refuse the same members (species 1 to 400); text without the prefix or not JSON gives `null`.
- [x] **Step 3 (offline):** Implement `decodeBuildCode` and `readBuildCodeFunctions`; run `node --test test/knowledge/buildcode.test.ts`, expect PASS.
- [x] **Step 2 (server):** (Not taken: Task 0 found the code offline. `BUILD_CODE_NEEDS_SERVER` is dropped from the error codes.)
- [x] **Step 4:** Commit `docs/api/notes/build-code.md`, the code and the test: `git commit -m "API: the game's build code, read in the code (offline)"` (PR #21).

### Task 1: The package, its errors and its build

**Files:**
- Create: `packages/api/package.json`, `packages/api/tsconfig.json`, `packages/api/src/index.ts`, `packages/api/src/errors.ts`, `packages/api/src/version.ts`
- Modify: `package.json` (scripts `api:build`, `api:test`), `tsconfig.json` (include `packages/api/src`)
- Test: `test/api/errors.test.ts`, `test/api/build.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ApiErrorCode = 'GAME_NOT_FOUND' | 'GAME_BUILD_UNKNOWN' | 'PROFILE_INVALID' | 'TARGET_INVALID'
    | 'TARGET_MOVE_NOT_IN_KIT' | 'BUILD_CODE_INVALID' | 'OBSERVATION_OUT_OF_ORDER'
    | 'RUN_OVER' | 'UNKNOWN_SITUATION' | 'OPTION_INVALID' | 'RUN_CRASHED';
  export class ApiError extends Error { readonly code: ApiErrorCode; readonly field?: string; readonly value?: unknown;
    constructor(code: ApiErrorCode, message: string, at?: { field?: string; value?: unknown }) }
  export const API_VERSION: string;   // packages/api/package.json "version", starting "0.1.0"
  ```
- `packages/api/package.json`: `name` `autoplay-player`, `private` true, `type` module, `main` `dist/packages/api/src/index.js`, `types` alongside, `engines.node` `>=24`, `dependencies` `happy-dom` (the root's version), `files` `["dist", "README.md"]`.
- `packages/api/tsconfig.json`: extends the root, `rootDir` the repository, `outDir` `packages/api/dist`, `declaration` true, `rewriteRelativeImportExtensions` true, `include` `packages/api/src`.

- [ ] **Step 1:** Write `test/api/errors.test.ts`: `new ApiError('PROFILE_INVALID', 'm', { field: 'league' })` has `code`, `field`, `message`, is `instanceof Error`; `API_VERSION` equals `packages/api/package.json`'s version.
- [ ] **Step 2:** Run `node --test test/api/errors.test.ts`; expect FAIL (module not found).
- [ ] **Step 3:** Create the files above; `index.ts` re-exports `errors.ts` and `version.ts`.
- [ ] **Step 4:** Write `test/api/build.test.ts`: runs `npm run api:build` (child process) and asserts `packages/api/dist/packages/api/src/index.js` and `index.d.ts` exist and that importing the built `index.js` gives `ApiError`.
- [ ] **Step 5:** Run `npm test` and `npm run typecheck`; expect PASS. Add `packages/api/dist/` to `.gitignore`.
- [ ] **Step 6:** Commit: `git commit -m "API: the package, its errors and its build"`.
- [ ] **Step 7:** With this task's pull request, open a separate one (the owner merges REVIEW.md changes by hand) adding to `REVIEW.md`: "A pull request that changes play, an API input or an API output updates `docs/api/` and its examples in the same pull request."

### Task 2: The game copy's folder and the knowledge folder as options

**Files:**
- Modify: `src/environment/types.ts` (`GameEnvironmentOptions.gameDir?: string`, `GameEnvironmentOptions.knowledgeDir?: string`), `src/environment/GameEnvironment.ts:129,319` (and the `findHuntSpecies` reader) and every `loadValuationKnowledge(this.buildId())` in it (`:239` the build plan, `:254` the archive), `src/sim/env.ts:115,129,138,183` (`opt.gameDir`), `src/player/policy.ts` (`PlayerOptions.knowledgeDir?: string`, passed to `loadValuationKnowledge(id, dir)`; the module's table cache at `:319` keyed by directory, not by build alone)
- Test: `test/env/game-dir.test.ts`

**Interfaces:**
- Produces: `GameEnvironmentOptions.gameDir` (absolute path; default `join(REPO, 'mirror')`), `GameEnvironmentOptions.knowledgeDir` and `PlayerOptions.knowledgeDir` (absolute path of one build's tables; default `knowledgeDir(build)`). Every reader of the tables in `src/environment` uses the environment's option (Task 3's account pool included); the runner (Task 7) passes `game.knowledgeDir` to both.

- [ ] **Step 1:** Write `test/env/game-dir.test.ts`: (a) an environment with `gameDir` set to the absolute path of `mirror/` and stepped with `playerPolicy({ knowledgeDir: <absolute path of data/game-knowledge/mx2447m2> })` plays seed 1 for 300 s of game time and gives the same per-step digest (`scripts/env-determinism.ts`'s) as one with neither option; (b) `gameDir` pointing at an empty temp folder fails at `reset` with a message naming the folder; (c) the player's `knowledgeDir` pointing at an empty temp folder fails at the first decision naming the folder; (d) the tables copied to a temp folder, both `knowledgeDir` options pointing at it, and `accountOptions(150)` (the archive and the build plan, which the environment reads tables for) give the same digest as (a); (e) the environment's `knowledgeDir` pointing at an empty temp folder with `accountOptions(150)` fails at `reset` naming the folder (so it does not fall back to the default directory); (f) two `playerAdvisor`s in one process with different `knowledgeDir` for the same build each read their own (the cache is keyed by directory).
- [ ] **Step 2:** Run it; expect FAIL (unknown option).
- [ ] **Step 3:** Thread `gameDir` through every `join(REPO, 'mirror', …)` in `src/environment` and `src/sim`; thread `knowledgeDir` through `playerAdvisor`'s `know()` and through every `loadValuationKnowledge` call in `src/environment`.
- [ ] **Step 4:** Run `npm test`, `npm run typecheck`; expect PASS.
- [ ] **Step 5:** Replay (Global Constraints): a batch on seeds 1–5 from a snapshot of `main` and one from a snapshot of this branch; `compare-batches --refactor` → identical. Put the two batch ids and the result in the pull request.
- [ ] **Step 6:** Commit: `git commit -m "Environment: the game copy's folder and the knowledge folder as options (play unchanged)"`.

### Task 3: The account as an option, with the player's setup within what it has (spec §4.5)

**Files:**
- Create: `packages/api/src/profile.ts`
- Modify: `src/environment/types.ts`, `src/environment/GameEnvironment.ts:234-270` (the preset branch gains an account branch), `src/player/values.ts` (`archiveOf` takes the pool), `src/player/kit.ts` (`buildPlanOf` takes the builds)
- Create: `test/fixtures/api/profile-owner.json` (the owner's profile, allowlisted), `scripts/api-fixture-profile.ts` (makes it)
- Test: `test/api/profile.test.ts`, `test/env/account.test.ts`, `test/player/archive.test.ts`, `test/api/fixture-allowlist.test.ts`

**Interfaces:**
- `scripts/api-fixture-profile.ts <GET /profile response> <out>` keeps only `PROFILE_FIELDS_READ` plus the fields the game needs to accept a profile (`v`, `created`, `starter`, `starterJ`, `seen`, `forms`, each named with its reason in the fixture's `source` field once Step 0 has found which the game needs), writes `{ source, profile }`, and refuses any value that looks like an id, an e-mail address or a URL.
- Produces in `src/environment/types.ts`:
  ```ts
  // GameEnvironmentOptions gains:
  account?: Record<string, unknown>;   // the game's saved profile; replaces the unlocked preset
  archiveBuild?: string[];             // with account: the target's items; archive = the account's pool minus these
  builds?: Record<number, SpeciesBuild>; // the build plan's source (default PLAN.builds): a target's build
  ```
  With `account`, the existing `archive`, `buildPlan` and `boosts` options are applied within the account (spec §4.5): the archive from the account's pool (the game's `meta.itemInPool` for every item key of the knowledge, asked after adopting the profile with `itemsOff: []`) and cut to `5 × lab.archive + itemsOwned.length`; with `archiveBuild`, the archive is the pool minus `archiveBuild`, cut the same way; the build plan from `buildPlanOf(name, species, k, builds)`, written to `movesOff[family]` and to `localStorage` as today; the boosts that `profile.bag` holds, one each. `getMetadata().profile.preset` is `account:<archive or build or none>:<plan or none>:<boosts joined by + or none>`.
- `archiveOf(name: string, k: Knowledge, kit: Kit, slots: number, pool?: ReadonlySet<string>): string[]` and `archiveFromBuild(k: Knowledge, kit: Kit, slots: number, pool: ReadonlySet<string>, keep: readonly string[]): string[]` in `src/player/values.ts`: both rank by today's value (least valued first) and take only items in `pool` (all items when `pool` is omitted, so today's calls are unchanged).
- `buildPlanOf(name, species, k, builds: Record<number, SpeciesBuild> = PLAN.builds)`: the build plan is made from `builds[species]` (for `kit-1`: its favourites and its kit), not looked up in `BUILD_PLANS`, which is built once from `PLAN.builds` when the module loads; `BUILD_PLANS` keeps only the names. A test: `buildPlanOf('kit-1', 63, k, { 63: <a build> })` gives that build's favourites and `movesOff`, where `PLAN.builds` has nothing for 63.
- The adoption check for an account compares the game's own view with what was given: `meta.inLeague` for each `league` id, `meta.lab(id)` for each `lab` entry, `meta.profile.itemsOff` equal to the archive, `meta.profile.bag` holding the boosts used, the build plan's `movesOff` and favourites as today. `verifyUnlocked` runs for the preset only.
- Produces in `packages/api/src/profile.ts`: `validateProfile(profile: unknown, pokemon: number, knowledge: Knowledge): Record<string, unknown>` (throws `ApiError('PROFILE_INVALID', …, { field })`); `PROFILE_FIELDS_READ: readonly string[]`: `league`, `unlocked`, `lab`, `itemsOwned`, `itemsOff`, `movesOff`, `bag`, `biomes`, `friendship`, `research`, `shinies`, `johtoForms`. Everything else is passed to the game untouched.

- [ ] **Step 0:** Write `test/api/fixture-allowlist.test.ts`: every key of `profile-owner.json`'s `profile` is in the allowlist (`PROFILE_FIELDS_READ` plus the named extras), and no string value matches `/@|https?:|^[0-9a-f]{24,}$/i`. Run it; expect FAIL (no fixture). Find which fields the game needs to adopt a profile by adopting the allowlisted profile in the environment and adding back only what it refuses without; make the fixture with the script from the owner's file (outside the repository); run it; expect PASS.
- [ ] **Step 1:** Write `test/player/archive.test.ts` (knowledge only, no game): `archiveOf('stack-7', k, kitOf(k, 150), 105)` equals today's result with `pool` omitted and with `pool` = every item key; with a pool of 20 items it holds only those; `archiveFromBuild(k, kit, 7, pool, keep)` holds 7 items, none in `keep`, none outside `pool`, and they are the 7 least valued of `pool − keep`.
- [ ] **Step 2:** Write `test/api/profile.test.ts` against the sanitised owner fixture (Step 0's file) and the preset's profile (`unlockedProfile`, written to `test/fixtures/api/profile-unlocked.json` by the test's setup from the local copy): the preset's profile is valid for 150; the owner's is valid for 63 and refused for 150 with `PROFILE_INVALID` field `league` (Review Focus 5: the owner's account does not have Mewtwo); not an object → field `''`; `lab` not an object → field `lab`.
- [ ] **Step 3:** Write `test/env/account.test.ts`: (a) `account` = the preset's profile with `accountOptions(150)` gives the same per-step digest with `playerPolicy` for 300 s of seed 1 as the preset with `accountOptions(150)`; (b) `account` = the owner's fixture, species 63, `accountOptions(63)` plus `boosts: PLAN.account.boosts`: the game reports `itemsOff` of at most 7 items, all `meta.itemInPool` before archiving, the bag used is Amulet Coin only, and `preset` names it; (c) the same with `archiveBuild` = five item keys of the account's pool, named in the test, archives none of them.
- [ ] **Step 4:** Run the three; expect FAIL.
- [ ] **Step 5:** Implement.
- [ ] **Step 6:** Run `npm test`, `npm run typecheck`; expect PASS.
- [ ] **Step 7:** Replay (Global Constraints) on seeds 1–5 → identical (the preset path must not change).
- [ ] **Step 8:** Commit: `git commit -m "Environment: a saved account, set up by the player within what it has (play unchanged on the preset)"`.

### Task 4: `prepare`

**Files:**
- Create: `packages/api/src/prepare.ts`
- Test: `test/api/prepare.test.ts`

**Interfaces:**
- Consumes: `GameEnvironmentOptions.gameDir` (Task 2), `buildKnowledge`, `writeKnowledge`, `readDataset` (`src/knowledge/export.ts`).
- Produces:
  ```ts
  export interface GameHandle { dir: string; build: string; version: string; knowledgeDir: string }
  export function prepare(o: { gameDir: string; cacheDir?: string }): Promise<GameHandle>;
  ```
  `build` from `index.html`'s `assets/main-XXXXXXXX-<build>.js`; `version` from the exported tables' header (`gameVersion`, which the export reads from the bundle's own release list; the copy's `version.json` is not used: the mirror's still reads 0.10.26); cache at `cacheDir ?? join(gameDir, '..', 'autoplay-cache')` `/<build>/`. Which builds the plan was measured on is `PLAN.measured.builds` (Task 6), not a field of the handle.

- [ ] **Step 1:** Write `test/api/prepare.test.ts`: (a) `gameDir` with no `index.html` → `GAME_NOT_FOUND` naming the folder; (b) `gameDir: 'mirror'`, `cacheDir: 'data/game-knowledge'` returns `{ build: 'mx2447m2', version: '0.10.46' }` in under 5 s (the cache hit, no export); without `mirror/` or the export it fails naming them (Global Constraints); (c) an `index.html` naming a build whose registries are missing (a temp copy of `mirror/index.html` pointing at a renamed main chunk) → `GAME_BUILD_UNKNOWN` with the build in the message and `docs/game-updates.md` named (Review Focus 3). (d) a copy whose `buildshare-*` chunk does not hold `` `PBB1.` `` → `GAME_BUILD_UNKNOWN` naming the build-code format (Task 0's reader would no longer match the game).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement. On a cache miss, run the export in a child process (one game per process) and write the three datasets.
- [ ] **Step 4:** Run `npm test`; expect PASS.
- [ ] **Step 5:** Commit: `git commit -m "API: prepare() builds the game-data tables from the app's own copy"`.

### Task 5: The target build

**Files:**
- Create: `packages/api/src/target.ts`
- Test: `test/api/target.test.ts`

**Interfaces:**
- Consumes: `Knowledge` (Task 4's `knowledgeDir`), Task 0's decoder if offline.
- Produces:
  ```ts
  export interface TargetBuild { pokemon: number; fuse: [string, string] | null; kit: string[]; favourites: string[];
    vitamins: string[]; items: Record<string, number>; relics: string[]; source: 'run-record' | 'build-code' }
  export type TargetInput = Record<string, unknown> /* run record */ | { buildCode: string };
  export function parseTarget(input: TargetInput, pokemon: number, knowledge: Knowledge): TargetBuild;   // a build code through Task 0's decodeBuildCode; null → BUILD_CODE_INVALID
  export function planOverrides(t: TargetBuild): { builds: Record<number, SpeciesBuild>; vitaminsFinal: string[] };
  ```
  Favourites: the first four kit moves in the record's order (spec §8). A fusion `fu-<id>` resolves to its two parts from `knowledge`.

- [ ] **Step 1:** Write `test/api/target.test.ts`: `test/fixtures/leaderboard/mewtwo-coast-29m.json` with `pokemon: 150` gives `fuse: ['psycho-boost', 'psystrike']` (in the knowledge's order), `kit` `['trick-room', 'future-sight', 'perish-song', 'mist', 'encore']`, `favourites` the first four of those, five vitamins, the items with counts, three relics; the Nidoking record with `pokemon: 150` → `TARGET_INVALID` naming 34 and 150 (Review Focus 4); a record whose kit holds a move not in Mewtwo's kit → `TARGET_MOVE_NOT_IN_KIT` naming the move; `{ buildCode }` made by the game's own encoder (Task 0's `readBuildCodeFunctions`, booted game) gives the same `TargetBuild` as the run record it was made from, and a broken code → `BUILD_CODE_INVALID`; `planOverrides` of the Mewtwo record equals `{ builds: { 150: { fuse, kit, favourites } }, vitaminsFinal }`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`; expect PASS.
- [ ] **Step 5:** Commit: `git commit -m "API: a target build from a run record (and the game's build code)"`.

### Task 6: The engine

**Files:**
- Create: `packages/api/src/engine.ts`, `packages/api/src/measured.ts`
- Modify: `src/player/plan.ts` (`Plan.measured` and plan-12's value)
- Test: `test/api/engine.test.ts`

**Interfaces:**
- Consumes: `playerAdvisor` (`src/player/policy.ts`), `planWith`, Tasks 3–5.
- Produces:
  ```ts
  export type Mode = 'ranked-kos';
  export interface Measured { pokemon: boolean; map: boolean; tier: boolean; gameBuild: boolean; account: boolean; target: boolean; route: boolean }
  export interface Meta { api: string; plan: string; gameBuild: string; mode: Mode; measured: Measured }
  export interface EngineOptions { game: GameHandle; pokemon: number; map: string; tier: number; account: Record<string, unknown>;
    target?: TargetInput; mode?: Mode; route?: (x: number, z: number) => Nav | null }
  export interface Decision { action: Action; reason: string; intent: { kind: string; note: string }; meta: Meta }
  export interface Engine { reset(seed: number): void; decide(observation: Observation): Decision; readonly meta: Meta }
  export function createEngine(o: EngineOptions): Engine;
  export function measuredFor(o: { pokemon: number; map: string; tier: number; gameBuild: string; account: 'preset' | 'given'; setup: { archive?: string; buildPlan?: string; boosts: string[] }; target: boolean; route: 'game' | 'app' | 'none' }, plan?: Plan): Measured;
  ```
  What was measured is data of the plan: `src/player/plan.ts` gains `Plan.measured: { pokemon: number[]; maps: string[]; tiers: number[]; builds: string[]; account: 'preset'; route: 'game' }`, for plan-12 `{ pokemon: [150], maps: ['forest'], tiers: [2], builds: ['mx2447m2'], account: 'preset', route: 'game' }` (docs/results.md: plan-12 has figures on `mx2447m2` only). `measuredFor` reads it: `account` is true only for the preset's profile with the plan's full setup (`plan.account`: the archive, the build plan and every boost actually used), `target` only without one, `route` only for `'game'` (the runner). Adding the field is data, not play: no new plan version.

- [ ] **Step 1:** Write `test/api/engine.test.ts`:
  - **Same play:** an environment on seed 1 for 300 s of game time, stepped with `playerPolicy()`'s action; at every step `createEngine({ …, account: the preset profile }).decide(observation).action` is `deepEqual` to that action.
  - **Retry (Review Focus 1):** `decide(o)` twice with the same `o` returns `deepEqual` responses and the next observation's response equals the policy's; a different observation with the same `step` → `OBSERVATION_OUT_OF_ORDER`.
  - **Order:** an observation whose `step` is lower than the last → `OBSERVATION_OUT_OF_ORDER`.
  - **Over (Review Focus 2):** `phase: 'over'` → `RUN_OVER`.
  - **Meta:** `meta.plan` is `PLAN.version`, `meta.gameBuild` `mx2447m2`; `measuredFor` is all true for Mewtwo/forest/2/`mx2447m2`/preset with `accountOptions(150)`/no target/route `'game'`; `pokemon` false for 34; `route` false for `'app'` and `'none'` (an engine with or without `route` reports `'app'` or `'none'`); `account` false for the owner's fixture; `gameBuild` false for `mwsewi0r`; a plan given with `measured.maps: ['coast']` makes `map` false for `forest` (the rule reads the data).
  - **Mode:** `mode: 'speedrun'` → `OPTION_INVALID`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement: `playerAdvisor({ plan: planOverrides(target) ?? undefined, build: game.build, knowledgeDir: game.knowledgeDir, planRoute: route })`; `decide` does what `playerPolicy.act` does, caches the last `{ step, observation, response }` (a retry must carry an equal observation), maps the player's `UnknownSituationError` to `UNKNOWN_SITUATION`.
- [ ] **Step 4:** Run `npm test`, `npm run typecheck`; expect PASS.
- [ ] **Step 5:** Commit: `git commit -m "API: the engine (one observation in, one action out; plays as playerPolicy does)"`.

### Task 7: The runner

**Files:**
- Create: `packages/api/src/runner.ts`, `packages/api/src/runner-child.ts`
- Test: `test/api/runner.test.ts`

**Interfaces:**
- Consumes: `createEngine` (Task 6), `GameEnvironmentOptions.gameDir` and `account` (Tasks 2–3).
- Produces:
  ```ts
  export interface RunnerOptions extends Omit<EngineOptions, 'route'> {}
  export interface StepEvent { observation: Observation; action: Action; reason: string; intent: { kind: string; note: string } }
  export interface DecisionEvent { serial: number; kind: string; options: { id: string; label: string }[]; chosen: Action; reason: string; gameTime: number }
  export interface RunResult { rankedKos: number; kos: number; overtimeBonus: number; overtimeCashed: boolean; level: number;
    gameTime: number; endCause: string; finalBuild: unknown; counters: Record<string, number>; meta: Meta }
  export interface Runner { on(e: 'step', f: (s: StepEvent) => void): Runner; on(e: 'decision', f: (d: DecisionEvent) => void): Runner;
    play(o: { seed: number; maxGameTime?: number }): Promise<RunResult>; step(): Promise<StepEvent | null>; close(): Promise<void> }
  export function createRunner(o: RunnerOptions): Runner;
  ```
  One game per child process (`node runner-child.ts`, messages over IPC); the child builds the environment with `gameDir`, `account`, `ranked: true`, `knowledgeDir: game.knowledgeDir`, the setup of spec §4.5: `accountOptions(pokemon, {}, plan)` for `archive`, `buildPlan` and `boosts`, where `plan = target ? planWith(planOverrides(target)) : PLAN` (so a target for a Pokémon the plan has no build for still gets the build plan), and with a target `archiveBuild` = the target's item keys and `builds` = `plan.builds`, and the engine with the environment's `planRoute` (route `'game'`). `maxGameTime` default 9000.

- [ ] **Step 1:** Write `test/api/runner.test.ts`: `createRunner` with the preset's profile plays seed 1 to `maxGameTime: 300` and its `rankedKos`, `level` and the count of `decision` events equal those of the existing runner (`src/runner`, which uses `accountOptions(150)` on the preset) on the same seed and cap with `playerPolicy`; with the owner's fixture and Pokémon 63 a run starts and `meta.measured.account` and `.pokemon` are false; with the owner's fixture, Pokémon 63 and a target for 63 (a run record written in the test from the target's moves), the game reports the target's favourites in its build plan and the `movesOff` that `buildPlanOf('kit-1', 63, k, plan.builds)` gives; `step()` after the end returns `null`; a child that dies (kill it in the test) rejects `play` with `ApiError('RUN_CRASHED')` naming the exit code.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`; expect PASS.
- [ ] **Step 5:** Commit: `git commit -m "API: the runner (the app's game copy headless, one run per process, every step reported)"`.

### Task 8: The documentation and the tests that keep it true

**Files:**
- Create: `docs/api/README.md`, `engine.md`, `runner.md`, `prepare.md`, `inputs.md`, `observation.md`, `actions.md`, `decisions.md`, `errors.md`, `versions.md`, `measured.md`; `docs/api/examples/*.json`; `scripts/api-examples.ts`
- Test: `test/api/examples.test.ts`, `test/api/docs-coverage.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `scripts/api-examples.ts` writes `docs/api/examples/<name>.json` as `{ request, response }` pairs from one runner run (seed 1, preset profile, the Mewtwo record as target), one for each of: `play-tick`, `levelup`, `shop`, `item` (an altar), `overtimeOffer`, `forget`, `fusion`, `seals`, `sanctuaryPath`; plus `run-record.json`, `profile.json` (the owner's allowlisted fixture), `run-result.json`, and one per error code. Each step example carries `{ seed, step, options }` beside `{ request, response }`.

- [ ] **Step 1:** Write `test/api/examples.test.ts`: the step examples are grouped by `{ seed, options }`; for each group one runner run from `reset(seed)` with those options is played up to the last example's step, and at each example's step the runner's observation equals `request` and its response equals `response` field for field, except `meta.api` (spec §5); each error example's `request` raises its `code`. Without `mirror/` or the export the test fails naming them (Global Constraints).
- [ ] **Step 2:** Write `test/api/docs-coverage.test.ts`: every exported name of `packages/api/src/index.ts`, every field of `EngineOptions`, `RunnerOptions`, `Decision`, `Meta`, `Measured`, `RunResult`, `TargetBuild`, every `ApiErrorCode`, every `DecisionKind` and every name in `PROFILE_FIELDS_READ` appears in `docs/api/*.md` (read the types with the TypeScript compiler API).
- [ ] **Step 3:** Run both; expect FAIL.
- [ ] **Step 4:** Run `node scripts/api-examples.ts`; write the docs (spec §5: what each file holds; the offline boundary and the sentence on live Ranked runs in `README.md`; how a player copies their profile in `inputs.md`; `measured.md` from docs/results.md).
- [ ] **Step 5:** Run `npm test`; expect PASS.
- [ ] **Step 6:** Commit: `git commit -m "API: documentation, with every example checked by a test"`. (The REVIEW.md rule went in its own pull request with Task 1.)

### Task 9: Release

**Files:**
- Create: `scripts/api-release.ts`, `packages/api/CHANGELOG.md`, `packages/api/README.md` (points to `docs/api/`)
- Test: `test/api/release.test.ts`

**Interfaces:**
- Produces: `node scripts/api-release.ts` → runs `npm run typecheck`, `npm test`, `npm run api:build`, copies `docs/api` into the package, `npm pack` in `packages/api/`, prints the tarball path; refuses when `packages/api/CHANGELOG.md` has no entry for the version.

- [ ] **Step 1:** Write `test/api/release.test.ts`: with `--dry-run` the script lists a tarball containing `dist/…/index.js`, `index.d.ts`, `docs/api/README.md`, and no file under `mirror/` or `data/`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement; CHANGELOG `0.1.0`: plan-12, its figures (docs/results.md), the interface.
- [ ] **Step 4:** Run `npm test`; expect PASS.
- [ ] **Step 5:** Commit. The release itself is the owner's step: tell the owner the tarball's path and the command (`gh release create api-v0.1.0 <tarball>`); do not run it.

(The owner's profile arrived on 2026-12-01; its allowlisted fixture is made and tested in Task 3.)
