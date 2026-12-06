# Inputs

Set once, when an engine or runner is made: the game copy (`game`, [prepare.md](prepare.md)), the Pokémon, the map and
tier, the account, an optional target build, and the mode.

## The account

`account` is either `'preset'` or a player's own account.

- **`'preset'`**: the unlocked account every figure of the plan was measured on: every League member, every Lab upgrade
  at its top level, every Stardust-shop item, every map at its top tier, the alternative forms, friendship and research
  at their top, the complete shiny collection.
- **A player's own account**: the `profile` object of the game's response to `GET /profile`, exactly as the game sends
  it when the player signs in. **How a player copies their own:** open the game in a desktop browser and sign in; open the
  developer tools (F12), tab Network; reload the page; select the request named `profile`; in its Response, the object
  under `"profile"` is the account (the outer object also has a field `now`, which is not needed).

### Every field the package reads

`PROFILE_FIELDS_READ` (exported) lists them. Every other field of the profile is passed to the game untouched, and the game fills in any missing field with its
own default. Of these, only `league` is required.

| Field | Shape | What the package does with it |
|---|---|---|
| `league` | list of whole numbers | The League members the account has. The chosen `pokemon` must be one of them: otherwise `PROFILE_INVALID`, `field: "league"` (the account has not unlocked it). |
| `unlocked` | list of whole numbers | The Pokédex families unlocked. Checked for shape; passed to the game. |
| `lab` | object: upgrade id → level (number ≥ 0) | Lab upgrades. `lab.archive` gives 5 archive slots per level (see the setup below). The game's view of every level is checked at the start of each run. |
| `itemsOwned` | list of item keys | The Stardust-shop items bought: each adds one archive slot, and only bought shop items can be found or archived. |
| `itemsOff` | list of item keys | The item archive as the player saved it. Replaced for the run by the player's archive (the setup below), unless no archive is asked for. |
| `movesOff` | object: family number → list of move keys | Moves switched off per family. The chosen Pokémon's family's entry is replaced for the run by the player's build plan. |
| `bag` | object: boost id → count (number ≥ 0) | The run boosts held. A run starts with the plan's boosts that the bag holds, one of each. |
| `biomes` | object: map id → tier (number ≥ 0) | The highest tier reached on each map. |
| `friendship` | object: League member → points (number ≥ 0) | Friendship points. |
| `research` | object: family → progress (number ≥ 0) | Research progress per family. |
| `shinies` | list of whole numbers | The shinies caught. |
| `johtoForms` | list of whole numbers | The alternative forms unlocked. |

The profile's `settings` are left out of the run (the game's defaults are used, so its frame-rate governor keeps its
default thresholds). A profile that is not an object, or a read field of another shape, is `PROFILE_INVALID` with the
field named (for a value inside an object, its path: `lab.hp`, `bag.amulet-coin`).

An example account (the owner's, keeping only the fields above and two the game needs) is in
[examples/profile.json](examples/profile.json).

### The setup before a run

Before every run the player sets the account up as it does on the preset, but only as far as the account allows (the
owner's rule: "We can't expect to find items we don't have unlocked, nor can we expect to archive items we don't have
unlocked"):

| Part | On the preset | On a player's account |
|---|---|---|
| **Item archive** (items kept out of every Poké Ball and shop) | the plan's archive (`stack-7`): the items the player values least for its Pokémon, within 105 slots | **without a target:** the plan's archive, made only of items the game counts in the account's pool, within the account's slots. **With a target:** every item of the account's pool that the target does not hold, the least valued first, within the slots. Slots: `5 × lab.archive + itemsOwned.length` (the limit the game enforces in its menu). Items the account cannot find are neither expected nor archived. |
| **Build plan** (favourite moves, offered more often; moves switched off) | the plan's (`kit-1`) for a Pokémon the plan has a build for; with a target, made from the target's build, for any Pokémon (the archive stays the plan's) | the same, made from the target's build when there is one, for any Pokémon |
| **Run boosts** | Lucky Egg, Amulet Coin, Clover Sweet | the same three, but only those the bag holds |

On a runner, the game's own view of the account is checked against what was given at the start of each run (League
members, Lab levels, the archive, the bag, the build plan).

### Setting the account up in an app

The runner sets the account up itself. An app that starts its runs in its own game asks the engine for the same
settings with `engine.setupFor({ findable })` and gives them to its game before the run:

```ts
interface SetupInput { findable: string[] }   // the item keys the app's game counts in the account's pool
interface RunSetup {
  itemsOff: string[] | null;                  // the item archive, for profile.itemsOff; null: keep the account's own
  buildPlan: { family: number; moves: number[]; favourites: number[]; movesOff: string[] } | null;   // null: none
  boosts: string[];                           // the run boosts to ask for when the run starts (sorted, each once)
}
```

| Part | Where the app puts it |
|---|---|
| `findable` | Read from the game, with nothing archived: every item key of the game build's tables for which the game's own `meta.itemInPool(key)` is true. The package cannot see it; an unknown key is ignored. |
| `itemsOff` | The account's `itemsOff`, as the game reads it at the start of the run. |
| `buildPlan` | `movesOff` into the account's `movesOff[family]`; `moves` and `favourites` (move ids) where the game keeps its build plans: the browser storage key `pokebonk.buildPlan.<account id>`, as `{ "<family>": { moves, vits: [], fus: [], items: [], relics: [], favs: favourites, links: [] } }`. |
| `boosts` | Asked for when the run starts (the run's start options); the game grants those its bag holds. |

The result is what the runner gives the game for the same account, target and pool: a test plays both and compares the
archive, the favourites, the moves switched off and the boosts the game holds (`test/api/setup.test.ts`). The family
is the game's own (`meta.family`), from the species table: Clefairy's (35) is Cleffa's, 173.

Two limits of the game, measured on the owner's account with build `mx2447m2` (`test/api/setup.test.ts`, "limits of
the game"): given three favourites for Abra (Barrier, Yawn, Twin Beam), the game keeps the first two (and every move switched off); given a build plan for
Clefairy filed under its family, 173, it keeps no favourites and no moves switched off. In both cases the runner stops
the run at its start (`UNKNOWN_SITUATION`, "the run does not have the favourites and the moves off of the build
plan"), as it did in 0.4.0; an app sees what the game kept.

Example: the owner's account (7 archive slots, one Amulet Coin in its bag; 69 items in its pool) with Abra, no target:

```json
{ "itemsOff": ["choice-band", "muscle-band", "toxic-orb", "flame-orb", "potion", "smoke-ball", "lax-incense"],
  "buildPlan": null, "boosts": ["amulet-coin"] }
```

With the target `{ "species": 63, "build": { "moves": [{ "k": "barrier", "lv": 5 }, { "k": "twin-beam", "lv": 3 }],
"items": { "twisted-spoon": 6, "wise-glasses": 5 } } }`: the same archive (neither of the two items is among the least
valued), and a build plan filed under Abra's family, 63: `{ "family": 63, "moves": [112, 888], "favourites": [112, 888],
"movesOff": [ …24 moves of the line… ] }`. A test checks both outputs against the game's pool for this account
(`test/api/setup.test.ts`, "the docs' example").

## The target build

`target` is the build the player aims for in place of the plan's own build for that Pokémon. How each offer is answered
stays the player's logic. The target's items and relics are recorded (`engine.target`, `runner.target`) and decide the
archive on a player's account, but the player does not steer toward them.

Two formats, one meaning:

### A run record

The game's leaderboard run-record JSON. The fields read:

| Field | Shape | Use |
|---|---|---|
| `species` | whole number | must equal `pokemon` (`TARGET_INVALID` otherwise, naming both) |
| `build.moves` | list of `{ k, lv, p? }` | the moves held: `k` the move key; a fusion is `fu-<id>` with its two parts in `p`. Required and not empty. |
| `build.vits` | list of `{ k, lv }` | the vitamins |
| `build.items` | object: item key → count | the items |
| `build.held.relics` (or `build.relics`) | list of relic keys | the relics |

An example is in [examples/run-record.json](examples/run-record.json).

### A build code

`{ buildCode: "PBB1.…" }`: the text the game's "Import a build" dialog takes. It holds the whole build. A code also carries its author's display name and account id: **they are never read into
anything the package returns.** Its items carry no counts (each counts 1). A code that does not decode is
`BUILD_CODE_INVALID`; one for another Pokémon `TARGET_INVALID`.

### What a target becomes

```ts
interface TargetBuild {
  pokemon: number;
  fuse: [string, string] | null;   // the two moves to fuse at Bill's machine (the game's order of the fusion's ingredients)
  kit: string[];                   // the moves held beyond the Pokémon's own four and the fusion's two, in the target's order (at most 8)
  favourites: string[];            // the build plan's favourites: the first four of kit (a build code's own favourites when it has them)
  vitamins: string[];              // the final vitamins, in the target's order
  items: Record<string, number>;   // recorded
  relics: string[];                // recorded
  source: 'run-record' | 'build-code';
}
```

- The fusion aimed for is the Pokémon's own signature fusion when the target holds it, otherwise the first one; the
  parts of any other fusion held go into `kit`.
- Every move, the parts of every fusion included, must be one the Pokémon can hold: one of its own four, or a move
  offered to its evolution line (an evolving Pokémon's line includes the moves of its evolved forms: Abra's Hypnosis is
  Kadabra's). Otherwise `TARGET_MOVE_NOT_IN_KIT`, naming the move.

Example, from the Mewtwo leaderboard record in [examples/run-record.json](examples/run-record.json):

```json
{ "pokemon": 150, "fuse": ["psystrike", "psycho-boost"],
  "kit": ["trick-room", "future-sight", "perish-song", "mist", "encore"],
  "favourites": ["trick-room", "future-sight", "perish-song", "mist"],
  "vitamins": ["super-lure", "calcium", "poke-radar", "hp-up", "stardust"],
  "items": { "assault-vest": 10, "…": 0 }, "relics": ["l-abyss", "l-chalice", "l-star"], "source": "run-record" }
```

What was read is `engine.target` (or `runner.target`), a `TargetBuild`, or null without a target.

## The mode

`mode: 'ranked-kos'` (the default and only value): the most ranked KOs, as the plan is measured. A speedrun mode and a
Progression mode (unlocks and achievements) are planned; any other value today is `OPTION_INVALID`, `field: "mode"`.
`MODES` lists the values the package plays.
