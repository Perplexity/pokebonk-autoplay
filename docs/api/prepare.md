# prepare

```ts
function prepare(o: { gameDir: string; cacheDir?: string }): Promise<GameHandle>;

interface GameHandle {
  dir: string;           // the game copy's folder, absolute
  build: string;         // the game's build id, from the copy's own index.html, e.g. "mx2447m2"
  version: string;       // the game's version, e.g. "0.10.46"
  knowledgeDir: string;  // the folder of the tables exported from this copy
}
```

`prepare` checks a copy of the game and makes the tables the player reads (items, moves, species). Every engine and
runner takes its `GameHandle`.

| Option | Type | Default | Meaning |
|---|---|---|---|
| `gameDir` | string | (required) | The folder holding the copy's `index.html` and `assets/`: the files the game's own site serves. It is only read. |
| `cacheDir` | string | `autoplay-cache` next to `gameDir` | Where the tables are written, one folder per game build: `<cacheDir>/<build>/`. |

## What it does

1. Reads `<gameDir>/index.html` and the game's main module named in it (`assets/main-<hash>-<build>.js`): the build id
   is the last part of that name.
2. Checks that the copy's build-code chunk (`assets/buildshare-*-<build>.js`) still uses the code format the package
   reads (`PBB1.`: docs/api/notes/build-code.md in the repository).
3. If `<cacheDir>/<build>/` holds `species.json`, `moves.json` and `items.json` for that build, returns at once. Otherwise
   it exports them: it boots the game headless in a process of its own, starts one run per League member to read the
   game's own values (no step is played), and writes the three files. **This takes minutes** (about 5 on an 18-core
   Mac) and happens once per build.
4. `version` is the version the export read from the game's own release list (the copy's `version.json` is not
   used: it can be stale).

## Returns

```json
{
  "dir": "/Users/me/game-copy",
  "build": "mx2447m2",
  "version": "0.10.46",
  "knowledgeDir": "/Users/me/autoplay-cache/mx2447m2"
}
```

## Errors

| Code | When | What to do |
|---|---|---|
| `GAME_NOT_FOUND` | `gameDir` has no `index.html`, or it names no main module | Point `gameDir` at the folder holding the game's `index.html`. `field`: `gameDir`. |
| `GAME_BUILD_UNKNOWN` | the main module named in `index.html` is missing; the export could not read the game's tables; the build-code format changed | The game was updated to a build the package cannot read. A new package release is needed (the repository's `docs/game-updates.md` is the procedure). `value`: the build id. |

## Example

```js
const game = await prepare({ gameDir: './game', cacheDir: './cache' });
// first time: about 5 minutes; afterwards: milliseconds
```
