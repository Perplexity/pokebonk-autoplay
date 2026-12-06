# Autoplay Console Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop app that plays runs of a local copy of the game, set up from the user's own exported account, with the `autoplay-player` engine deciding
every step, the game running inside the app, with a Watch view of it live.

**Architecture:** Electron. The game page runs in a `WebContentsView` for the whole session (attached to the window only
while Watch is open) with the app's own page script injected, which reads the game's state into an `Observation`
and carries `Action`s out; the main process hosts the engine, the run controller, the narrator, the account store and
the tables; the renderer is React with the Autoplay Console design system. The app is a
pure integration of the API: it adds no play logic.

**Tech Stack:** Electron (whose bundled Node is ≥ 24), TypeScript (strict), Vite + React, Vitest, Playwright for
Electron; `autoplay-player` from its release tarball.

**Spec:** [autoplay-console-design.md](autoplay-console-design.md) (read it first: sections 2, 4, 5 and 6 decide most
calls in this plan). The API's docs are `docs/api/` of the `pokebonk-autoplay` repository; they ship in the package
(`node_modules/autoplay-player/docs/`).

## Global Constraints

- **Never a control over the game's speed**: no speed switch, no fast-forward, on any screen, ever. The game view runs
  with `backgroundThrottling: false` so hiding it never slows the game.
- **Never `account: 'preset'`**: every engine is made with the user's own profile. Nothing the account has not unlocked
  is listed.
- **Nothing on screen names how the app is built**: no seed, batch, plan, plan version, measured, training, engine,
  observation, decision, raw action, direction or id. Game words only (spec section 6).
- **Every action comes from `engine.decide`** unchanged; the app never overrides, filters or delays one beyond the
  interval it was asked for.
- **Local copy only.** The game view loads only the app's local origin serving the game copy's folder; the game's
  service requests are answered by the app's local stand-in; every other request is refused. The app never loads the
  live game, never signs in, never reads a session and never sends a run anywhere. It ships no game files, no sprites,
  and loads no font or asset from the network.
- **The profile never leaves the machine**: stored encrypted (`safeStorage`), never logged, never sent.
- **Copy rules:** sentence case, no exclamation marks, no emoji; figures with separators (`20,864,296`), HP `487/487`,
  `Lv. 1695`, `2,213 ₽`, times `12:46`.
- **Design:** tokens and component classes of the Autoplay Console design system (spec section 7); Pixelify Sans and
  Nunito; Day and Night themes, the system's at first start, the user's choice remembered; visible focus ring; layouts
  hold at 360 px wide with a 16 px edge.
- `autoplay-player` 0.5.0 exactly, pinned (pull request #36 of `pokebonk-autoplay`, a hard prerequisite: no task starts
  before its tarball is released, and no step targets 0.4.0): the app gives a build to aim for or none, feeds the state and carries the action out; the player decides everything else. `npm test` and `npm run typecheck` green at every commit.

## Review Focus

1. **A hidden game view slows down.** Chromium throttles hidden pages only after minutes, and a detached view may draw
   no frames at all, so the check is long and reads the game's own clock: close Watch, wait 10 minutes of wall time:
   over the spans where `snapshot.state` is `play` (dialogs and loading stop `simStep`), `simStep` advances 60 per
   second of wall time, ± 1 %. Test in Task 2.
2. **The controller falls behind.** When `decide` returns after the next interval began, the controller must answer the
   newest observation, never a queued older one, and must not raise `OBSERVATION_OUT_OF_ORDER`. Test in Task 6.
3. **A stray key plays.** While Autoplay plays, keyboard and mouse input to the game view are dropped; after Stop
   Autoplay they reach the game. Test in Task 6.
4. **The game updates under the app.** A new game build: tables missing → prepare again with progress; tables
   unreadable (`GAME_BUILD_UNKNOWN`) → "The game was updated. Autoplay needs an update to play it." and no run starts.
   Test in Task 4.
5. **No account loaded.** The user starts a run before any profile file was loaded: the Party screen shows
   "Load your account first" with the way to do it, never an empty League or a preset. Test in Task 3.

---

### Task 0: Reading the game and carrying actions out (the app's page script)

The app feeds the engine: it reads the running game page into an `Observation` and carries each `Action` out there.
The exact shape is `docs/api/observation.md` (every field), `actions.md` and `decisions.md` (the 23 dialogs);
`docs/api/examples/` holds recorded observations to check against.

**Files:** Create `src/main/game/page/reader.ts` (runs in the game page), `src/main/game/page/executor.ts` (runs in the
game page), `src/main/game/page/host.ts` (main process side), `src/main/game/recorded.ts`; Test:
`test/page/reader.test.ts`, `test/page/executor.test.ts`, `test/page/host.test.ts`.

**Interfaces:** Produces `GamePage`, implemented by `host.ts` (the real page) and `recorded.ts` (serves the observations
of the recorded example requests in `docs/api/examples/`, `step` renumbered from 0, for tests that pair it with a
stub engine; it records what is carried out and every call in order, and answers `findable` with the keys it is given):

```ts
interface GamePage {
  on(event: 'due', f: (o: { simStep: number; dialog: number | null }) => void): void;
      // an answer is due: a decision interval of play began (every 3 simulation steps), or a dialog is open and
      // unanswered (`dialog`: its serial); fired once per dialog shown, again after an answer that leaves one open
  readObservation(): Promise<Observation>;                       // step numbered by the host; map added by routeMapFeed
  carryOut(action: Action): Promise<void>;
  findable(itemKeys: string[]): Promise<string[]>;             // the keys for which the game's meta.itemInPool is true
  applySetup(setup: RunSetup): Promise<void>;                    // design 5.4 step 1.4: serve, write the build-plan store, reload
  reload(): Promise<void>;                                       // the game view reloads and reads the account again
  startRun(o: { pokemon: number; map: string; tier: number; boosts: string[] }): Promise<void>;
  pause(): Promise<void>; resume(): Promise<void>;
  close(): void;
}
```

- [ ] **Step 1: Failing tests.**
  - `reader.test.ts`: every field group of `observation.md` is present with its documented type on a recorded
    observation's page state; `mask` agrees with `phase`; `decision.kind` is one of the 23; `step` rises by one
    per read; the route map is sent whole on the first read, by id when it comes back, and left out when unchanged
    (`routeMapFeed`).
  - `executor.test.ts`: `{ type: 'play', move: 'n' }` with `camYaw` 0 presses up, with `camYaw` π/2 the key the docs' formula gives;
    `jump`, `dash` and the other buttons are one press each; `{ type: 'choice', option: 1 }` selects the second
    option in the game's dialog; `{ type: 'choice', extra: 'banish', target: 2 }` banishes the third;
    a `due` event fires when a dialog opens, though `simStep` does not move.
  - `host.test.ts`, with a game copy in `GAME_FOLDER` (skipped when unset): served with `itemsOff: []` and reloaded,
    `findable(all item keys)` returns exactly the keys `meta.itemInPool` accepts in the page; `applySetup` makes the
    stand-in's next `GET /profile` answer carry the setup's `itemsOff` and `movesOff[family]`, writes
    `pokebonk.buildPlan.<account id>` with `moves` and `favs`, and reloads, after which the game's profile has that
    archive; `startRun({ …, boosts })` sends those boosts in `POST /runs`.
  - `host.test.ts`: the page script never changes the game's clock, its random source or its speed (the page's
    `timeScale` before and after a run of reads is the same; `Date.now`, `performance.now` and `Math.random` are the
    page's own functions).
- [ ] **Step 2:** FAIL. **Step 3:** Implement: the reader and the executor are injected before the game's scripts
  (`webContents.debugger`, CDP `Page.addScriptToEvaluateOnNewDocument`) and talk to `host.ts` over a binding. The
  observation's docs say where each part comes from in the game (e.g. "Reading it from the game" for the route map).
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat: read the game, carry actions out`.

### Task 1: Scaffold, design system, themes

**Files:** Create `package.json`, `electron.vite.config.ts`, `src/main/index.ts`, `src/renderer/main.tsx`,
`src/renderer/styles/tokens.css`, `src/renderer/styles/bundle.css`, `src/renderer/components/ThemeToggle.tsx`,
`src/main/settings.ts`; Test: `test/settings.test.ts`, `test/e2e/theme.spec.ts`.

**Interfaces:** Produces `Settings` (`theme: 'light' | 'dark' | null`, `watchOnStart: boolean | null`,
`gameFolder: string | null`, `runSetup: { map: string; tier: number } | null`) via `getSettings()` /
`setSettings(patch)` in the main process, exposed to the renderer over a typed `ipc` bridge.

- [ ] **Step 1: Failing tests.** `settings.test.ts`: a fresh store returns `theme: null`; `setSettings({ theme: 'dark' })`
  persists across a reload. `theme.spec.ts`: with the system dark, the root has `data-theme="dark"`; pressing Day sets
  `data-theme="light"` and `aria-pressed="true"` on Day; after a restart it is still light.
- [ ] **Step 2:** Run `npm test` and `npx playwright test test/e2e/theme.spec.ts`: both FAIL.
- [ ] **Step 3:** Implement: tokens from the design system's `tokens.json` as CSS custom properties on
  `[data-theme=light]` and `[data-theme=dark]`; `bundle.css` copied as is; fonts Pixelify Sans (400–700) and Nunito (400–800) bundled with the app (their OFL licences included), never
  loaded from the network; the top bar with the four sections and the toggle.
- [ ] **Step 4:** Both tests PASS. **Step 5:** Commit `feat: app shell, design system, Day and Night`.

### Task 2: The game view and Watch

**Files:** Create `src/main/game/gameView.ts`, `src/renderer/screens/Watch.tsx`, `src/renderer/screens/WatchIntro.tsx`;
Test: `test/e2e/watch.spec.ts`, `test/gameView.test.ts`.

**Interfaces:** Consumes `Settings.gameFolder`, `watchOnStart`. Produces `GameView` with `webContents`,
`attach(bounds)`, `detach()`, `fullScreen(on)`, `setInputBlocked(on)`; the folder is served by a `protocol.handle`
on `game://local/`.

- [ ] **Step 1: Failing tests.** `gameView.test.ts`: the view is created with `backgroundThrottling: false`;
  `detach()` keeps the same `webContents` alive; a request from the game view to any origin but the app's own is
  refused, and the profile request is answered by the local stand-in with the loaded account; every call in the
  design's table (section 5.1) is answered; with `GAME_FOLDER` set, a whole run starts, plays and finishes with the
  log of requests off the machine empty and `POST /runs/:id/finish` kept in the run history.
  Boosts: a run asked to start with `setupFor(…).boosts` = `['lucky-egg', 'amulet-coin']` on an account whose bag holds
  only a Lucky Egg gets a ticket granting `['lucky-egg']` and the served bag one Lucky Egg fewer; the ticket's seed is
  the number given to `engine.reset` (a record only); every read-only call of the design's table gets an empty answer, not a refusal. `watch.spec.ts`, with a game copy
  folder given in `GAME_FOLDER` (skipped when unset; the app ships none): a run started, Watch closed for 10 minutes of
  wall time, the reader's `simStep` advances 60 per second of wall time ± 1 % over the spans where
  `snapshot.state` is `play`, and `requestAnimationFrame` keeps firing in the page
  (Review Focus 1; a slow test, run before each release);
  Close Watch keeps the page; the first run start shows Introducing Watch and stores the choice; "Open Watch when a
  run starts" opens Watch on the next run without asking.
- [ ] **Step 2:** FAIL. **Step 3:** Implement per spec 5.5 and the Watch screens (spec 7): Live badge, zone and time,
  HP over the view; Pause, Full screen, Close Watch; no speed control. **Step 4:** PASS. **Step 5:** Commit
  `feat: game view and Watch`.

### Task 3: The account

**Files:** Create `src/main/account/store.ts`, `src/main/account/import.ts`, `src/main/account/check.ts`,
`src/renderer/screens/Account.tsx`; Test: `test/account.test.ts`.

**Interfaces:** Consumes the exported profile file (or pasted text) the user gives; the local stand-in (Task 2) answers
the game's profile request with it. Produces `loadAccount(profile)`, `currentAccount(): Account | null`, where
`Account = { profile; league: number[]; loadedAt: string }`; `checkProfile(profile)` returns `{ ok: true }` or
`{ ok: false; field: string }` from `PROFILE_FIELDS_READ` and a trial `createEngine`.

- [ ] **Step 1: Failing tests** with the `profile` object inside `docs/api/examples/profile.json` from the package (the
  file is `{ source, profile }`; the account is `profile`): it loads; `league` has the
  example's members; the stored file is not plain JSON (encrypted); a profile with `league: "x"` gives
  `{ ok: false, field: 'league' }` and the message "This account file is damaged (league)."; with no account the Party
  screen shows "Load your account first" (Review Focus 5); the account passed to `createEngine` (spied) is the loaded profile object, never a string.
- [ ] **Step 2:** FAIL. **Step 3:** Implement the Account screen (spec 7: drop, choose or paste the exported
  file; then the account's figures; Load again; Choose a Pokémon). **Step 4:** PASS. **Step 5:** Commit
  `feat: the user's own account`.

### Task 4: Tables

**Files:** Create `src/main/game/tables.ts`, `src/renderer/components/PrepareProgress.tsx`; Test: `test/tables.test.ts`.

**Interfaces:** Produces `ensureTables(): Promise<GameHandle>` (folder source: `prepare({ gameDir: settings.gameFolder })`) and `names(handle)`: display names and types for species, moves and items from
`handle.knowledgeDir`.

- [ ] **Step 1: Failing tests:** cached tables return without preparing again; `GAME_BUILD_UNKNOWN` maps to "The game
  was updated. Autoplay needs an update to play it." and blocks Start run (Review Focus 4); `names` gives "Future
  Sight" for `future-sight`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; the first preparation shows a window "Getting ready for this version of
  the game" with an indeterminate HP-style bar. **Step 4:** PASS. **Step 5:** Commit `feat: game tables`.

### Task 5: Party and build

**Files:** Create `src/renderer/screens/Party.tsx`, `src/main/build/target.ts`, components `PartyCard.tsx`,
`MoveSlot.tsx`; Test: `test/target.test.ts`, `test/e2e/party.spec.ts`.

**Interfaces:** Consumes `currentAccount()`, `names()`. Produces `runSetupsFor(account): { map: string; tiers: number[] }[]`
(the maps in `profile.biomes`, each with tiers 0 to its value: what the account has unlocked), the chosen
`runSetup` saved in `Settings`, and `targetFor(choice): TargetInput | undefined` where
`choice` is `{ kind: 'auto' } | { kind: 'own'; moves; vitamins; items } | { kind: 'code'; buildCode } | { kind:
'record'; record }`, and saved builds per Pokémon.

- [ ] **Step 1: Failing tests:** `auto` gives `undefined`; `own` gives `{ species, build: { moves: [{k,lv}], vits, items } }`
  that `createEngine` accepts; the item picker offers only the account's items; `TARGET_MOVE_NOT_IN_KIT` (`psystrike` for Abra) becomes "Abra's line can't learn
  Psystrike."; the League shows only `account.league`; the move picker offers only moves of the Pokémon's line;
  `runSetupsFor` on `profile.json` gives exactly its `biomes` maps with tiers 0…n, and Start run is disabled with
  "Choose a map" until one is chosen.
- [ ] **Step 2:** FAIL. **Step 3:** Implement the screen (spec 7). **Step 4:** PASS. **Step 5:** Commit
  `feat: party and build`.

### Task 6: The run controller

**Files:** Create `src/main/run/controller.ts`; Test: `test/controller.test.ts`.

**Interfaces:** Consumes `GamePage` (Task 0; `recorded.ts` in tests), `makeEngine(o: EngineOptions): Pick<Engine,
'reset' | 'decide' | 'setupFor'>` (`createEngine` in the app, a stub in tests), `GameView.setInputBlocked`. Produces `RunController`
with `start({ pokemon, map, tier, target })` (passes map and tier to both `createEngine` and `GamePage.startRun`), `pause()`, `resume()`, `stopAutoplay()`, and events `tick({ observation, decision })`,
`handBack({ reason: 'stopped' | 'unknown' | 'page' | 'paused' })`, `over({ observation })`.

- [ ] **Step 1: Failing tests** with the recorded `GamePage` and a stub engine (the recorded examples cannot be
  replayed through a real engine without the whole run before them, and they were made with the preset):
  - every action the stub returns is carried out unchanged, in order, one per `due` event;
  - a `choice` observation with a frozen `simStep` (a `due` event with a `dialog` serial and no interval after it) is
    read and answered exactly once; a second dialog opened by that answer is answered too;
  - a `paused` state the controller did not ask for is resumed at once and logged; three within a minute →
    `handBack({ reason: 'paused' })`;
  - `start` passes the chosen `map` and `tier` to `makeEngine` and to `startRun`;
  - a slow `decide` (stubbed 80 ms) across two intervals: the controller answers the newest observation, no
    `OBSERVATION_OUT_OF_ORDER`, and the lag is logged (Review Focus 2);
  - input is blocked from `start` until `stopAutoplay`/`over`/`handBack` (Review Focus 3);
  - `UNKNOWN_SITUATION` → `handBack({ reason: 'unknown' })`, nothing more pressed;
  - `phase: 'over'` → `over`, and the engine is not asked again;
  - `makeEngine` receives the account's profile object, never `'preset'`;
  - `start` calls, in this order (design 5.4 step 1), on the recorded `GamePage` and the stub engine: `reload` with the
    account served with `itemsOff: []`, `findable(all item keys of the tables)`, `setupFor({ findable })` with that
    result, `applySetup(setup)`, then `startRun({ pokemon, map, tier, boosts: setup.boosts })`; the user's stored
    account is unchanged.
- [ ] **Step 2:** FAIL. **Step 3:** Implement per spec 5.4; the seed is drawn with `crypto.randomInt` and written only to
  the run's record file. **Step 4:** PASS. **Step 5:** Commit `feat: run controller`.

### Task 7: The narrator

**Files:** Create `src/main/run/narrator.ts`; Test: `test/narrator.test.ts`.

**Interfaces:** Consumes `tick` events and `names()`. Produces `narrate(prev: Observation | null, cur: Observation,
answered: ChoiceAction | null): LogLine | null`, reading only documented fields: the dialog and its chosen option
(`decisions.md`), and changes between two observations (`observation.md`); never `intent` or `reason` (their values
are the player's own and undocumented). Returns `LogLine = { time: string; text: string; gold?: string }`.

- [ ] **Step 1: Failing tests** (spec section 6), on observations built from `observation.md`'s shapes:
  `state.pointsUsed.challenge` up by one → "Alakazam uses a challenge altar."; a `levelup` dialog answered with a new move → "Alakazam learns Psybeam."; an `item`
  taken → "Alakazam takes Metronome."; a zone change → "Zone 2 begins."; an Overtime round → "Overtime round 21
  begins."; two observations with nothing new between them → `null`; no line ever contains `reason`, a key like
  `future-sight`, a number with more than its display precision, or any word of the Global Constraints' list.
- [ ] **Step 2:** FAIL. **Step 3:** Implement a table from `decision.kind` (23 kinds, `docs/api/decisions.md`) and
  from the observation changes (points used by kind, evolution, zone, guardian down, Overtime round, cash-out) to
  sentences. **Step 4:** PASS. **Step 5:** Commit `feat: narrator`.

### Task 8: The Play screen

**Files:** Create `src/renderer/screens/Play.tsx`, components `HPBar.tsx`, `ZoneTimer.tsx`, `OvertimeMeter.tsx`,
`ActionLog.tsx`, `Bag.tsx`; Test: `test/e2e/play.spec.ts`, `test/hud.test.ts`.

**Interfaces:** Consumes `tick` (observation fields: `snapshot.player.hp/maxHp/level/species`, `state.zone`,
`state.overtime`, `state.counters`, `state.build.moves/items`, `snapshot.gold`) and narrator lines.

- [ ] **Step 1: Failing tests:** HP fill class by share (above half, a fifth to half, under a fifth) with the figures
  always shown; zone phase "Exploring" before 10:00, "Final swarm" from 10:00, "Collapse" from 18:00 (20:00 in zone 3);
  KOs formatted `645,657`; the log keeps the last 50 lines; the buttons are Pause, Watch live, Stop Autoplay and nothing
  about speed.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (spec 7) with the narrow-window layout below 720 px. **Step 4:** PASS.
  **Step 5:** Commit `feat: play screen`.

### Task 9: Run summary

**Files:** Create `src/renderer/screens/Summary.tsx`, `src/main/run/summary.ts`; Test: `test/summary.test.ts`.

**Interfaces:** Produces `summarise(last: Observation, lines: LogLine[]): Summary` with `rankedKos = counters.kills +
counters.overtimeBonus`, `kos`, `overtimeBonus`, `cashedRound | null`, `runTime`, `zonesCleared`, final moves,
highlights (evolutions, guardians down, Overtime start, the cash-out).

- [ ] **Step 1: Failing test** on a final observation built in the test from `observation.md`'s `state` shape (no
  recorded example reaches the end of a run): `counters.kills` 4,555,884 and `counters.overtimeBonus` 16,308,412 give
  ranked KOs 20,864,296; `overtime.cashed` with `round` 21 gives "cashed out in round 21"; a run lost before Overtime
  gives `cashedRound: null`. **Step 2:** FAIL. **Step 3:** Implement (spec 7). **Step 4:** PASS. **Step 5:** Commit
  `feat: run summary`.

### Task 10: Packaging

**Files:** Create `electron-builder.yml`, `scripts/check-api.ts`; Test: `test/packaging.test.ts`.

- [ ] **Step 1: Failing test:** the packaged app contains `autoplay-player` at the pinned version (0.5.0), no game files, no
  sprites; `check-api` fails when the bundled package's `API_VERSION` differs from the pinned one.
- [ ] **Step 2:** FAIL. **Step 3:** Implement installers for macOS, Windows and Linux. **Step 4:** PASS. **Step 5:**
  Commit `chore: packaging`.
