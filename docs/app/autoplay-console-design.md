# Autoplay Console: design

Date: 2026-12-06. Status: proposed, for an agent that builds the app. The implementation plan is
[autoplay-console-plan.md](autoplay-console-plan.md).

## 1. What it is, and why

Autoplay Console is a desktop app that plays whole Ranked runs of the game for its user, on the user's own account,
with the rule-based player of the `autoplay-player` package deciding every step. The user loads their account, picks a
Pokémon from their League and, if they like, a build to aim for, then lets Autoplay play. They can follow the run in a
battle-log style text box or watch it in the game itself, live.

The game runs inside the app (an embedded browser view), always. Autoplay reads the game's state from that page 20
times a second of the game's clock, asks the package's engine what to do, and carries the answer out in the page.

**Who owns what.** This repository provides only the API: the `autoplay-player` package (the engine, the runner,
`prepare`, the route maps, the docs in `docs/api/`). The app is a separate product built on it. Which game the app
points at is the app user's choice: a copy of the game on their disk, or the live game. Targeting the live game is
outside this repository's remit, and the API neither blocks nor helps it: it never contacts any game or service
itself; it works on the state it is given and returns an action.

## 2. Goals, non-goals, anti-goals

**Goals**

- A full GUI app for desktop (macOS, Windows, Linux), with a Day (light) and Night (dark) theme and a toggle.
- Strictly an integration of the API: every decision comes from `engine.decide`; the app adds no play logic.
- Strictly the user's own account: the League, items, Lab, vitamins and run boosts come from the user's profile.
- Watch: the user can see the run in the game itself, live, or keep the game in the background.
- The look of a classic monster-RPG client (framed windows, title bars, pixel type for names and figures, HP bars,
  party cards, a battle-log text box), from the Autoplay Console design system.

**Non-goals (v1)**

- A phone app. The engine needs Node and the game needs a browser engine; a narrow window gets the one-column layout
  of the phone design, nothing more.
- Speedrun and Progression modes (the API has only `ranked-kos` today; the app shows no mode choice until it has two).
- Playing several runs at once, batches, comparisons of runs, statistics across runs.
- Fetching leaderboards or anything else from the game's services on the app's behalf (the user pastes what they want
  to aim for; section 5.3).

**Anti-goals: the app fails if it does any of these, even if it works**

- **It offers a control over the game's speed.** Never: no speed switch, no fast-forward, on any screen, ever. The game
  runs at its own speed. (Speed is only for this repository's own test runs.)
- **It offers the unlocked preset** (`account: 'preset'`) or any account but the user's own.
- **It shows how it is built:** no seeds, batches, plans, plan versions, "measured" figures, training, "engine",
  "observation", "decision", raw actions, directions or ids on screen. It speaks the game's language (section 6).
- **It plays differently from the engine's answer:** no app-side rule overrides, filters or "improves" an action.

## 3. Constraints

- **The package:** `autoplay-player` 0.4.0 or later, Node 24 or later, installed from the tarball of a GitHub
  release of this repository (`docs/api/versions.md`). It is private: the app bundles the tarball it was built with.
- **The engine's contract** (`docs/api/engine.md`): one engine per run; observations in order (`step` up by one per
  decision); the same observation again returns the same decision; `phase: 'over'` ends the run; errors by code
  (`docs/api/errors.md`).
- **The decision interval** is 1/20 s of the game's clock (3 simulation steps at 60 Hz). A play action is held for one
  interval; every button in it is pressed once.
- **The route maps** (`docs/api/observation.md#the-route-map`): the whole map on the run's first observation and
  whenever it changes, by id when one sent before comes back; `routeMapFeed` does this.
- **The tables** (items, moves, species) come from `prepare()` and are made once per game build (minutes the first
  time). A game update can make them unreadable (`GAME_BUILD_UNKNOWN`): the app then says an update is needed.
- **The account is private.** The profile is stored only on the user's machine, encrypted at rest, and never sent
  anywhere by the app.

## 4. What the API gives, and what the app does

The API is the decision side only: state in, action out. Nothing in this section asks the API for more.

| The API (`autoplay-player`) | The app |
|---|---|
| `createEngine`, `engine.reset`, `engine.decide(observation)` → `{ action, reason, intent, meta }` | Runs the game in its game view, always. |
| The `Observation` and `Action` types, documented field by field (`docs/api/observation.md`, `actions.md`, `decisions.md`) | **Reads the game's state into an `Observation`** from the running page, 20 times a second of the game's clock (`readObservation()` in `docs/api/README.md`), route map included. |
| `routeMapFeed`: adds the route map to an observation only when it changed | **Carries the `Action` out** in the page: the keys of a `PlayAction`, turned by the camera's yaw (`actions.md`); the answer to the open dialog in the game's own dialog for a `ChoiceAction` (`decisions.md`) (`carryOut()`). |
| `prepare({ gameDir })`: the tables (items, moves, species) from a folder of the game's files | Gives `prepare` a folder holding the files of the game build it runs (`index.html` and `assets/`). |
| Recorded requests and responses (`docs/api/examples/`), replayed by the API's tests | Tests its reader and its executor against those recordings. |

The observation's docs say how each part is read from the game (for example "Reading it from the game" for the route
map). The app's reader runs in the game page at the game's own speed: it never touches the game's clock, randomness,
speed or dialogs.

## 5. How the app works

### 5.1 Parts

```
┌──────────────── Electron main process (Node ≥ 24) ────────────────┐
│ account store (encrypted) · settings · tables (prepare)           │
│ run controller: readObservation ─► engine.decide ─► carryOut      │
│ narrator: decision + observation ─► log lines in game language    │
└───────────────▲─────────────────────────────────────▲─────────────┘
                │ IPC (typed)                         │ page script: state out, keys in
┌───────────────┴──────────────┐     ┌────────────────┴──────────────┐
│ App window (renderer)        │     │ Game view (WebContentsView)   │
│ the screens, the design      │     │ the game page: a URL or a     │
│ system, Day/Night            │     │ local folder; the app's       │
│                              │     │ reader injected               │
└──────────────────────────────┘     └───────────────────────────────┘
```

- **Electron** because the game is a web page and the engine is a Node package: one runtime holds both. The game view
  is a `WebContentsView` that lives for the whole session and is attached to the window only while Watch is open.
  It runs with `backgroundThrottling: false`, so a hidden game keeps its own speed (a throttled page would slow the
  game, which the app must never do).
- **The game source** is a setting: a URL (any; the live game is the user's call) or a folder on disk that the app
  serves on a local origin.
- **The run controller** is the only part that talks to the engine. Each decision interval (every 3 simulation steps
  of the game): `readObservation()` → `engine.decide(observation)` → `carryOut(action)`. If `decide` returns after the next interval has begun,
  the controller answers the newest observation and logs the lag; it never queues stale observations.
- **The user's hands are off the game while Autoplay plays.** The game view takes no keyboard or mouse input during a
  run except through Pause and Stop; otherwise a stray key would play too.

### 5.2 The account

- **From the game, by default.** When the user signs in inside the game view, the game requests its profile
  (`GET /profile`); the app reads the `profile` object of that response from the game view (Chrome DevTools Protocol
  `Network.getResponseBody`) and offers to load it. This is the user's own account, read from their own session.
- **From a file or paste**, for a user who exported it (`docs/api/inputs.md#the-account` explains how).
- Checked against `PROFILE_FIELDS_READ` and by making an engine with it (`PROFILE_INVALID` names the field); stored
  encrypted (Electron `safeStorage`); "Load again" replaces it.
- No other account exists in the app. Nothing that the account has not unlocked is listed: the League is
  `profile.league`; items are those the game counts in the account's pool.

### 5.3 The build to aim for

Three choices on the Party and build screen, all ending as the engine's `target` (or none):

1. **Let Autoplay choose**: no target; the player's own build for that Pokémon.
2. **My own build**: the user picks moves (from the Pokémon's own four and its evolution line's, as `TARGET_MOVE_NOT_IN_KIT`
   enforces) and vitamins and items (from the account's); the app writes a run-record-shaped target
   (`{ species, build: { moves, vits, items } }`, `docs/api/inputs.md#a-run-record`). Or the user pastes a build code
   from the game's "Export a build".
3. **A leaderboard run's build**: the user pastes the run's record JSON or its build code. The app does not fetch
   leaderboards.

The build is saved per Pokémon. `TARGET_INVALID` and `TARGET_MOVE_NOT_IN_KIT` become messages in game words ("Abra's
line can't learn Psystrike").

### 5.4 A run

1. Start run (Party screen) → the controller makes the engine (`createEngine({ game, pokemon, map, tier, account,
   target })`), `engine.reset(seed)` with a seed the app draws (kept in the run's record file, never shown), and starts
   the run in the game view the way the game starts a Ranked run.
2. Each decision interval: read, decide, carry out; the narrator turns the decision into at most one log line when
   something worth saying happened (section 6); the screens update from the observation (HP, zone, time, KOs,
   Pokédollars, moves, bag, Overtime).
3. **Pause** presses the game's own pause and stops reading; **Resume** unpauses. **Stop Autoplay** hands the run back
   to the user: the app stops pressing anything and gives them the game view's input; the run is theirs from there.
4. `phase: 'over'` → the Summary screen.
5. Errors: `UNKNOWN_SITUATION` or a page that stops answering → Autoplay stops, the run is handed back, and the log
   says so in game words ("Autoplay doesn't know what to do here; the run is yours."). The details go to the app's
   own log file for a bug report.

### 5.5 Watch

- The game runs in the app whether or not anyone watches; Watch attaches the game view to the window (big, with the
  HP, zone, log and moves beside it), **Close Watch** detaches it and the run goes on.
- **Introducing Watch**: the first time a run starts, a window explains it and asks: "Open Watch when a run starts" or
  "Keep the game in the background". The answer is a setting in Account.
- Full screen shows the game view alone.

## 6. Content: speaking the game's language

- The log narrates in the third person, present tense, one short sentence a line: "Alakazam walks to the challenge
  altar." "Alakazam takes Metronome." "Overtime round 21 begins." The app speaks to the user in the second person.
- The narrator writes from the decision's `intent.kind` (`errand`, `altar`, `loot`, `heal`, `flee`, `farm`, `boss`,
  `rift`, `dojo`, `capture`, `cash`, `portal`, …), the dialog answered (`decision.kind`, 23 kinds:
  `docs/api/decisions.md`) and changes in the observation (evolution, zone, guardian down, Overtime round). The
  engine's `reason` is for the log file, never shown: it carries scores and internal names.
- Move, item and Pokémon names come from the tables in display form ("Future Sight", not `future-sight`).
- Figures exact: `20,864,296`, `487/487`, `Lv. 1695`, `2,213 ₽`, `12:46`. Ranked KOs = `counters.kills +
  counters.overtimeBonus` (what the leaderboard shows).

## 7. The screens

From the design artifacts (Autoplay Console design system and screens, shared by the owner). Every screen has the top
bar: the app name, the sections (Play, Watch, Party and build, Account), the account, the Day/Night toggle.

| Screen | What is on it |
|---|---|
| **Load your account** | "Load your account" window: sign in inside the game, or drop or choose an exported file; then "Your account": League count, items, Lab level, run boosts, vitamins, maps, Pokédollars; Load again, Choose a Pokémon. |
| **Party and build** | League list (party cards: sprite, name, level, type badges; a search); the chosen Pokémon's window (sprite, types, line); the three build choices as a menu with the ▶ cursor; Moves to aim for (move slots with ★ favourites); Items to aim for (bag grid from the account's items); Save build, Start run. |
| **Play** (follow the run) | The Pokémon's card with HP; the zone timer (Exploring 10:00, Final swarm 8:00, Collapse 2:00); the Overtime meter (24 rounds, the bonus); the Autoplay window (KOs, Pokédollars, run time; the log, newest last); Pause, Watch live, Stop Autoplay; Moves; Bag. |
| **Introducing Watch** | "New: Watch" window: a preview of the game view, what Watch is, the two choices, Not now, Watch the run. |
| **Watch** | The game view, big, with a Live badge, the zone and time, the Pokémon's HP over it; Pause, Full screen, Close Watch; beside it the zone timer, KOs, Pokédollars, log, moves, Stop Autoplay. |
| **Run summary** | Ranked KOs, big; KOs and the Overtime bonus; run time; zones cleared; the Overtime meter; the final moves; highlights; Change build, Play again. |
| **Narrow window** | One column: the Pokémon and HP, the zone, KOs and Pokédollars, the log; Pause and Stop pinned at the bottom. |

Changes to the screens since the artifacts were drawn: "Stop and cash out" becomes **Stop Autoplay** (the API has no
cash-out input; the player cashes Overtime itself); the Account screen adds "Sign in inside the game" above the file
drop.

**The design system** (tokens and component classes, to copy into the app): two themes with equal roles; tokens
`ground`, `window`, `window-alt`, `frame`, `bevel`, `titlebar`, `on-titlebar`, `ink`, `ink-muted`, `primary`,
`on-primary`, `cursor`, `cursor-fill`, `gold`, `hp-track`, `hp-high`, `hp-mid`, `hp-low`, `type-*`, `type-ink`,
`focus`; Pixelify Sans for titles, names, levels, buttons and figures, Nunito for running text; components Window,
Button and menu, HPBar, PartyCard, MoveSlot, ActionLog, ZoneTimer, OvertimeMeter, ThemeToggle. HP bars always show
their figures; the focus ring is never removed; motion steps, and respects reduced motion. Sprites come from the game
the app runs, never shipped with the app.

## 8. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **Electron, game in a `WebContentsView`, engine in the main process, the app's own reader and executor (chosen)** | One runtime for page and engine; the app feeds the state, as the API's contract asks. | Chosen. |
| Tauri + a Node sidecar for the engine | Smaller app; but the game page in the system webview (WebKit on macOS) behaves unlike Chromium, and every observation crosses two processes. | Not chosen. |
| The API's runner (headless) with no visible game | Works today, but the game never shows: no Watch, no own session, no sign-in. | Not chosen (it is for this repository's tests). |

## 9. Left to the builder

The front-end framework (the plan uses React), the IPC shapes, file layout, the narrator's wording beyond the examples,
error copy beyond the examples, the auto-update channel, installers and signing.

## 10. Open questions

1. How the app starts a Ranked run in the game view (the game's own menus, driven by the app), and where it takes the
   run's map and tier for `createEngine` (the user's choice on the Party screen, or the game's own last choice).
