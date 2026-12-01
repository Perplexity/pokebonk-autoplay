# Player API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the rule-based player as a private npm package with an engine (observation in, action out) and a runner (the app's own game copy, whole runs), documented to the last field with examples a test keeps true.

**Architecture:** A new `packages/api/` in this repository holds only a facade over the existing code (`src/player`, `src/environment`, `src/knowledge`, `src/runner`); nothing of the player is copied. Two small changes to the existing code make the game copy's folder, the knowledge folder and the account profile options instead of fixed. `tsc` compiles the facade and what it imports to `packages/api/dist/` with declarations; `npm pack` makes the release.

**Tech Stack:** TypeScript 5.9 (`rewriteRelativeImportExtensions`), Node 24+, `node:test`, `happy-dom` (runtime dependency of the runner).

**Spec:** `docs/superpowers/specs/2026-12-01-player-api-design.md`

## Global Constraints

- Offline only: nothing in the package opens a network connection; the game process keeps refusing them. No adapter to the live game, no fetching of leaderboard entries or build codes from the game's server.
- Neither the game copy nor `data/game-knowledge` ships in the package; `prepare()` builds the tables from the app's copy.
- No rule of the player changes in this plan: every task that touches `src/` shows that play is unchanged (a test on the same seed, or a replay).
- Node `>=24`. Package name `autoplay-player`, `"private": true`; no use of the game's or Pokémon's names in the package name.
- `mode` accepts `'ranked-kos'` only; every run is played with the game's `competitive: true`.
- Every response carries `meta: { api: string; plan: string; gameBuild: string; mode: 'ranked-kos'; measured: Measured }`.
- Errors are `ApiError` with a `code` from the fixed list in Task 1.
- Do not edit `src/` in a checkout a batch is running from (CLAUDE.md); work in this worktree.
- A branch and a pull request per task group; each PR keeps `npm test` and `npm run typecheck` green.

## Review Focus

1. **The same observation sent twice** (an app retrying after a timeout): the second call returns the first call's response and does not advance the player's memory. Test in Task 6.
2. **An observation after the run is over** (`phase: 'over'`): `ApiError('RUN_OVER')`, not a crash from inside the player. Test in Task 6.
3. **A game copy of a build the package cannot read** (newer game): `ApiError('GAME_BUILD_UNKNOWN')` naming the build and pointing to docs/game-updates.md, not a stack trace. Test in Task 4.
4. **A target for another Pokémon than `pokemon`**: `ApiError('TARGET_INVALID')` naming both species. Test in Task 5.
5. **A profile in which the chosen Pokémon is not a League member**: `ApiError('PROFILE_INVALID', { field: 'league' })` before the game starts. Test in Task 3.

---

### Task 0: Settle the build code (spec §4.6, "first")

**Files:**
- Create: `docs/api/notes/build-code.md` (the finding)
- Create (only if offline-decodable): `src/knowledge/buildcode.ts`
- Test: `test/knowledge/buildcode.test.ts`

**Interfaces:**
- Produces, if the game decodes offline: `findBuildCodeDecoder(gameDir: string): (code: string) => unknown` (found by shape, refused by name like `src/environment/profile.ts`), and `findBuildCodeEncoder(gameDir: string): (build: unknown) => string` for the tests.
- Produces, either way: the decision recorded in `docs/api/notes/build-code.md`: `offline` or `server`.

- [ ] **Step 1:** Read the game's "Importar código" / "Importar una build" dialog in the local copy (`mirror/assets/buildplan-*-mx2447m2.js`, `buildshare-*-mx2447m2.js`, the English strings in `en-*.js`) and follow the code from the dialog's input to the build it produces. Write in `docs/api/notes/build-code.md`: the chunk, the function's shape, what the code encodes, and whether it calls `this.req(` (a server lookup: `/builds/rental/…`, `/runs/{id}/build`).
- [ ] **Step 2 (offline):** Write `test/knowledge/buildcode.test.ts`: encode Mewtwo's plan build (`PLAN.builds[150]` with `vitaminsFinal`) with the game's encoder, decode it with `findBuildCodeDecoder('mirror')`, and `assert.deepEqual` the moves and vitamins; a code with one character changed throws.
- [ ] **Step 3 (offline):** Implement both finders; run `node --test test/knowledge/buildcode.test.ts`, expect PASS.
- [ ] **Step 2 (server):** Skip the code; Task 5 refuses every build code with `BUILD_CODE_NEEDS_SERVER`.
- [ ] **Step 4:** Commit `docs/api/notes/build-code.md` (and the code and test, if any): `git commit -m "API: the game's build code, read in the code (offline|server)"`.

### Task 1: The package, its errors and its build

**Files:**
- Create: `packages/api/package.json`, `packages/api/tsconfig.json`, `packages/api/src/index.ts`, `packages/api/src/errors.ts`, `packages/api/src/version.ts`
- Modify: `package.json` (scripts `api:build`, `api:test`), `tsconfig.json` (include `packages/api/src`)
- Test: `test/api/errors.test.ts`, `test/api/build.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ApiErrorCode = 'GAME_NOT_FOUND' | 'GAME_BUILD_UNKNOWN' | 'PROFILE_INVALID' | 'TARGET_INVALID'
    | 'TARGET_MOVE_NOT_IN_KIT' | 'BUILD_CODE_INVALID' | 'BUILD_CODE_NEEDS_SERVER' | 'OBSERVATION_OUT_OF_ORDER'
    | 'RUN_OVER' | 'UNKNOWN_SITUATION' | 'OPTION_INVALID';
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

### Task 2: The game copy's folder and the knowledge folder as options

**Files:**
- Modify: `src/environment/types.ts` (`GameEnvironmentOptions.gameDir?: string`), `src/environment/GameEnvironment.ts:129,319` (and the `findHuntSpecies` reader), `src/sim/env.ts:115,129,138` (`opt.gameDir`), `src/player/policy.ts` (`PlayerOptions.knowledgeDir?: string`, passed to `loadValuationKnowledge(id, dir)`)
- Test: `test/env/game-dir.test.ts`

**Interfaces:**
- Produces: `GameEnvironmentOptions.gameDir` (absolute path; default `join(REPO, 'mirror')`), `PlayerOptions.knowledgeDir` (default `knowledgeDir(build)`).

- [ ] **Step 1:** Write `test/env/game-dir.test.ts`: (a) an environment with `gameDir` set to the absolute path of `mirror/` plays seed 1 for 60 s of game time with the random policy and gives the same per-step digest as one without it (reuse the digest of `scripts/env-determinism.ts`); (b) `gameDir` pointing at an empty temp folder fails at `reset` with a message naming the folder.
- [ ] **Step 2:** Run it; expect FAIL (unknown option).
- [ ] **Step 3:** Thread `gameDir` through every `join(REPO, 'mirror', …)` in `src/environment` and `src/sim`; thread `knowledgeDir` through `playerAdvisor`'s `know()`.
- [ ] **Step 4:** Run `npm test`, `npm run typecheck`, `node scripts/env-determinism.ts`; expect PASS and `RESULT: identical`.
- [ ] **Step 5:** Commit: `git commit -m "Environment: the game copy's folder and the knowledge folder as options (play unchanged)"`.

### Task 3: The account as an option

**Files:**
- Create: `packages/api/src/profile.ts`
- Modify: `src/environment/types.ts` (`GameEnvironmentOptions.account?: Record<string, unknown>`), `src/environment/GameEnvironment.ts:247-258` (`sim.api.unlockPreset` returns the given profile when `account` is set, and the adoption check covers it)
- Test: `test/api/profile.test.ts`, `test/env/account.test.ts`

**Interfaces:**
- Produces: `validateProfile(profile: unknown, pokemon: number, knowledge: Knowledge): Record<string, unknown>` (throws `ApiError('PROFILE_INVALID', …, { field })`); `PROFILE_FIELDS_READ: readonly string[]` (the fields the package reads, for the docs).
- The fields read: `league`, `unlocked`, `lab`, `itemsOwned`, `itemsOff`, `movesOff`, `bag`, `biomes`, `friendship`, `research`, `shinies`, `johtoForms`. Everything else is passed to the game untouched.

- [ ] **Step 1:** Write `test/api/profile.test.ts` with a profile made by the environment's own `unlockedProfile` (exported to `test/fixtures/api/profile-unlocked.json` by a one-off script in the test's setup from the local copy): valid → returned; not an object → `PROFILE_INVALID` field `''`; `league` without 150 and `pokemon: 150` → `PROFILE_INVALID` field `league` (Review Focus 5); `lab` not an object → field `lab`.
- [ ] **Step 2:** Write `test/env/account.test.ts`: an environment given `account` = that profile plays seed 1 for 60 s and gives the same digest as the default unlocked preset (the same profile, so play is unchanged); `getMetadata().profile.preset` is `'account'`.
- [ ] **Step 3:** Run both; expect FAIL.
- [ ] **Step 4:** Implement `validateProfile` and the `account` option.
- [ ] **Step 5:** Run `npm test`, `npm run typecheck`; expect PASS.
- [ ] **Step 6:** Commit: `git commit -m "API: the user's account as the game's profile (play unchanged on the preset's own profile)"`.

### Task 4: `prepare`

**Files:**
- Create: `packages/api/src/prepare.ts`
- Test: `test/api/prepare.test.ts`

**Interfaces:**
- Consumes: `GameEnvironmentOptions.gameDir` (Task 2), `buildKnowledge`, `writeKnowledge`, `readDataset` (`src/knowledge/export.ts`).
- Produces:
  ```ts
  export interface GameHandle { dir: string; build: string; version: string; knowledgeDir: string; measuredBuilds: readonly string[] }
  export function prepare(o: { gameDir: string; cacheDir?: string }): Promise<GameHandle>;
  ```
  `build` from `index.html`'s `assets/main-XXXXXXXX-<build>.js`; `version` from the news chunk (as `scratchpad` tooling does today); cache at `cacheDir ?? join(gameDir, '..', 'autoplay-cache')` `/<build>/`; `measuredBuilds` `['mwsewi0r', 'mx2447m2']`.

- [ ] **Step 1:** Write `test/api/prepare.test.ts`: (a) `gameDir` with no `index.html` → `GAME_NOT_FOUND` naming the folder; (b) `gameDir: 'mirror'`, `cacheDir: 'data/game-knowledge'` returns `{ build: 'mx2447m2', version: '0.10.46' }` in under 5 s (the cache hit, no export); (c) an `index.html` naming a build whose registries are missing (a temp copy of `mirror/index.html` pointing at a renamed main chunk) → `GAME_BUILD_UNKNOWN` with the build in the message and `docs/game-updates.md` named (Review Focus 3).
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
  export function parseTarget(input: TargetInput, pokemon: number, knowledge: Knowledge, decode?: (code: string) => unknown): TargetBuild;
  export function planOverrides(t: TargetBuild): { builds: Record<number, SpeciesBuild>; vitaminsFinal: string[] };
  ```
  Favourites: the first four kit moves in the record's order (spec §8). A fusion `fu-<id>` resolves to its two parts from `knowledge`.

- [ ] **Step 1:** Write `test/api/target.test.ts`: `test/fixtures/leaderboard/mewtwo-coast-29m.json` with `pokemon: 150` gives `fuse: ['psycho-boost', 'psystrike']` (in the knowledge's order), `kit` `['trick-room', 'future-sight', 'perish-song', 'mist', 'encore']`, `favourites` the first four of those, five vitamins, the items with counts, three relics; the Nidoking record with `pokemon: 150` → `TARGET_INVALID` naming 34 and 150 (Review Focus 4); a record whose kit holds a move not in Mewtwo's kit → `TARGET_MOVE_NOT_IN_KIT` naming the move; `{ buildCode }` → Task 0's result (decoded, or `BUILD_CODE_NEEDS_SERVER`); `planOverrides` of the Mewtwo record equals `{ builds: { 150: { fuse, kit, favourites } }, vitaminsFinal }`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`; expect PASS.
- [ ] **Step 5:** Commit: `git commit -m "API: a target build from a run record (and the game's build code)"`.

### Task 6: The engine

**Files:**
- Create: `packages/api/src/engine.ts`, `packages/api/src/measured.ts`
- Test: `test/api/engine.test.ts`

**Interfaces:**
- Consumes: `playerAdvisor` (`src/player/policy.ts`), `planWith`, Tasks 3–5.
- Produces:
  ```ts
  export type Mode = 'ranked-kos';
  export interface Measured { pokemon: boolean; map: boolean; tier: boolean; account: boolean; target: boolean }
  export interface Meta { api: string; plan: string; gameBuild: string; mode: Mode; measured: Measured }
  export interface EngineOptions { game: GameHandle; pokemon: number; map: string; tier: number; account: Record<string, unknown>;
    target?: TargetInput; mode?: Mode; route?: (x: number, z: number) => Nav | null }
  export interface Decision { action: Action; reason: string; intent: { kind: string; note: string }; meta: Meta }
  export interface Engine { reset(seed: number): void; decide(observation: Observation): Decision; readonly meta: Meta }
  export function createEngine(o: EngineOptions): Engine;
  export function measuredFor(o: Pick<EngineOptions, 'pokemon' | 'map' | 'tier' | 'account' | 'target'>): Measured;
  ```
  Measured today: pokemon 150, map `forest`, tier 2, no target; `account` true only for a profile equal to the unlocked preset with `stack-7`, `kit-1` and the three boosts.

- [ ] **Step 1:** Write `test/api/engine.test.ts`:
  - **Same play:** an environment on seed 1 for 300 s of game time, stepped with `playerPolicy()`'s action; at every step `createEngine({ …, account: the preset profile }).decide(observation).action` is `deepEqual` to that action.
  - **Retry (Review Focus 1):** `decide(o)` twice with the same `o.step` returns `deepEqual` responses and the next observation's response equals the policy's.
  - **Order:** an observation whose `step` is lower than the last → `OBSERVATION_OUT_OF_ORDER`.
  - **Over (Review Focus 2):** `phase: 'over'` → `RUN_OVER`.
  - **Meta:** `meta.plan` is `PLAN.version`, `meta.gameBuild` `mx2447m2`, `measured` all true for Mewtwo/forest/2/preset/no target, `pokemon` false for 34.
  - **Mode:** `mode: 'speedrun'` → `OPTION_INVALID`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement: `playerAdvisor({ plan: planOverrides(target) ?? undefined, build: game.build, knowledgeDir: game.knowledgeDir, planRoute: route })`; `decide` does what `playerPolicy.act` does, caches the last `{ step, response }`, maps the player's `UnknownSituationError` to `UNKNOWN_SITUATION`.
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
  One game per child process (`node runner-child.ts`, messages over IPC); the child builds the environment with `gameDir`, `account`, `ranked: true`, and the engine with the environment's `planRoute`. `maxGameTime` default 9000.

- [ ] **Step 1:** Write `test/api/runner.test.ts`: `createRunner` with the preset profile plays seed 1 to `maxGameTime: 300` and its `rankedKos`, `level` and the count of `decision` events equal those of the existing runner (`src/runner`) on the same seed and cap with `playerPolicy`; `step()` after the end returns `null`; a child that dies (kill it in the test) rejects `play` with `ApiError('UNKNOWN_SITUATION')` naming the exit.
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
- Produces: `scripts/api-examples.ts` writes `docs/api/examples/<name>.json` as `{ request, response }` pairs from one runner run (seed 1, preset profile, the Mewtwo record as target), one for each of: `play-tick`, `levelup`, `shop`, `item` (an altar), `overtimeOffer`, `forget`, `fusion`, `seals`, `sanctuaryPath`; plus `run-record.json`, `profile.json` (the preset's, until Task 10), `run-result.json`, and one per error code.

- [ ] **Step 1:** Write `test/api/examples.test.ts`: for each `{ request, response }` example of an engine step, a fresh engine replayed to that example's step (the examples carry the seed and step) returns `response` field for field; each error example's `request` raises its `code`.
- [ ] **Step 2:** Write `test/api/docs-coverage.test.ts`: every exported name of `packages/api/src/index.ts`, every field of `EngineOptions`, `RunnerOptions`, `Decision`, `Meta`, `Measured`, `RunResult`, `TargetBuild`, every `ApiErrorCode`, every `DecisionKind` and every name in `PROFILE_FIELDS_READ` appears in `docs/api/*.md` (read the types with the TypeScript compiler API).
- [ ] **Step 3:** Run both; expect FAIL.
- [ ] **Step 4:** Run `node scripts/api-examples.ts`; write the docs (spec §5: what each file holds; the offline boundary and the sentence on live Ranked runs in `README.md`; how a player copies their profile in `inputs.md`; `measured.md` from docs/results.md).
- [ ] **Step 5:** Run `npm test`; expect PASS.
- [ ] **Step 6:** Commit: `git commit -m "API: documentation, with every example checked by a test"`.
- [ ] **Step 7:** In a separate pull request (the owner merges REVIEW.md changes by hand): add to `REVIEW.md` "A pull request that changes play, an API input or an API output updates `docs/api/` and its examples in the same pull request."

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
- [ ] **Step 5:** Commit, then attach the tarball to a GitHub release `api-v0.1.0` with `gh release create`.

### Task 10: The owner's profile (when it arrives)

**Files:**
- Create: `test/fixtures/api/profile-owner.json` (sanitised)
- Modify: `docs/api/inputs.md`, `docs/api/examples/profile.json`, `packages/api/src/profile.ts` (any field the real profile has that Task 3 did not)
- Test: `test/api/profile.test.ts` (one more case)

- [ ] **Step 1:** Remove the name, ids, tokens, email, clan, friends and anything else personal; list what was removed in the fixture's `source` field (as `test/fixtures/leaderboard/` does).
- [ ] **Step 2:** Add a test: `validateProfile(owner, 150, k)` passes; a 60 s run with it starts and plays.
- [ ] **Step 3:** Update `PROFILE_FIELDS_READ`, `inputs.md` and the example from the real profile; run `npm test`; commit.
