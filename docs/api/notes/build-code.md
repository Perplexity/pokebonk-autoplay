# The game's build code, read in the code

**Decision: offline.** The code the game's "Import a build" dialog takes holds the whole build. Decoding it needs no
server. Read in game build `mx2447m2` (0.10.46), chunk `buildshare-CWhMNBm9-mx2447m2.js`.

## The format

`PBB1.` followed by the build as JSON, UTF-8, in base64url without padding (`+` → `-`, `/` → `_`, `=` dropped). The
game finds the prefix anywhere in the pasted text and reads the base64url characters after it.

| JSON key | What it holds | How the game's decoder checks it |
|---|---|---|
| `m` | the League member (species id, e.g. 150) | an integer that is a League member, or the code is refused |
| `p[0]` | the plan's moves, as move ids | integers kept |
| `p[1]` | vitamins, as keys | strings kept |
| `p[2]` | fusions, as keys (`fu-150`) | strings kept |
| `p[3]` | items, as keys | strings kept |
| `p[4]` | favourites, as move ids | integers kept |
| `p[5]` | linked pairs | checked against the moves and the machines left |
| `p[6]` | the item archive (optional) | item keys the game knows, at most 400 |
| `r` | relics (optional) | relic keys the game knows, at most 3, no repeats |
| `o` | moves switched off, as keys | at most 40 |
| `t` | types switched off (optional) | the game's own check |
| `n`, `s` | a note, the starting move (optional) | |
| `a` | **the author's display name** | at most 32 characters |
| `f` | **the author's account id** | `[\w-]{1,64}` |
| `i` | an item list | at most 400 |

A code that is not this (no prefix, not base64url, not JSON, no member, `p` not a list) decodes to nothing (`null`);
the game shows no build.

The chunk exports three functions this API cares about. Their export names are minified, so a test finds each one by
what its source does:
- the **encoder**, `(build, author, items = [], from = '') => 'PBB1.' + …`: its source builds
  `JSON.stringify({m: build.member, p: [...`;
- the **decoder**, `(text) => { build: { member, plan, off, types? }, author, items } | null`;
- the **run record → build plan** function the game uses to copy a leaderboard run into a plan (moves by damage,
  vitamins by level, items by count, three relics). The API does not use it today.

## What the API does with it

- `src/knowledge/buildcode.ts` reads the same format itself (`decodeBuildCode`). The game's decoder checks a code
  against the League, item and relic tables of the running game, so it can only be called inside a booted game. The
  package's engine has no game, so it reads the format with the exported tables (`data/game-knowledge`) instead.
  `test/knowledge/buildcode.test.ts` boots the game and requires both decoders to agree on codes made by the game's
  own encoder.
- **The author's name (`a`) and account id (`f`) are dropped.** The decoder never returns them, and nothing the API
  returns or records holds them.
- Linked pairs (`p[5]`), the note, types switched off and the item list `i` are not read: the target build (spec
  §4.6) has no use for them.
- The game's server lookups (`/builds/rental/…`, `/runs/{id}/build`) are other features (renting a build, copying a
  run). The API never calls them.
