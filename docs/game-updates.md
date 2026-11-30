# Taking a new version of the game

The player runs on one build of the game at a time: the local copy in `mirror/`, the data export in
`data/game-knowledge/<build>/`, the numbers in docs/game.md §8, and the measured results. Builds so far: `mwsewi0r`
(0.10.26), then `mx2447m2` (0.10.46) from 2026-11-30.

**Run once,** from 0.10.26 to 0.10.46. What that update found is written under each step ("In 0.10.46").

The game lists its own patch notes in the `news-*.js` chunk of the bundle: `[{version, build, date, notes}]`, the
text in Spanish keys that the English chunk translates. Read every entry since the old version before step 3: a
note about the rules a run plays by (the collapse, rescues, a move, a map point) says where to look.

## 1. A new local copy (you run this, never Claude)

`npm run mirror` and `node scripts/mirror-sprites.ts` are the only commands in the repository that contact the
public game site. They issue plain GETs for static files: no login, no API call. Nothing else may contact it, and
an assistant working in this repository does not run them.

```sh
cp -R mirror mirror-mwsewi0r         # keep the old build: the copy is one folder, and the new files go into it
npm run mirror -- --deep             # page shell, code, data, sprites, portraits, cries
node scripts/mirror-sprites.ts       # every sprite sheet the game can spawn (an enemy's size comes from its sheet)
```

- `mirror/` is git-ignored and must never be published: it is someone else's game.
- Two builds side by side: the environment loads whatever `mirror/index.html` names, from the working copy's
  `mirror`. A second working copy (`git worktree`) whose `mirror` is a link to the kept old copy plays the old build
  while the main one plays the new.
- In 0.10.46: the old copy was kept as `data/mirror-0.10.26/` (`data/` is git-ignored too). The first mirror run left
  `version.json` and the data files from the old build in place, because a file already on disk was not fetched
  again; the mirror now fetches again the page, the fixed-name files (`version.json`, the manifest) and every data
  file the bundle names with a version hash (`test/env/mirror-crawl.test.ts`). Hashed chunks are still kept.

## 2. The data export

```sh
node scripts/export-knowledge.ts            # writes data/game-knowledge/<new build>/{species,moves,items}.json
node scripts/export-knowledge.ts --check    # repeats it in memory and compares with the files
```

The export finds the game's tables by their shape (`src/knowledge/registries.ts`). A table that changed shape stops
it with an error that names the table: fix the shape there, never by hand in the output. docs/game-knowledge.md
describes the files.

- In 0.10.46: no table changed shape, and `species`, `moves` and `items` are identical to 0.10.26's apart from the
  header (138 League members, 759 moves, 165 fusions).

## 3. The environment

```sh
npm test                                    # the environment's tests name what no longer fits
node scripts/env-determinism.ts             # the same seed gives the same episode
node scripts/fidelity/compare.ts --seed=1 --map=forest --steps=3600 --script=walk   # against a real local Chrome
```

- The environment finds the game's own functions by what their source does, because names are minified and change
  with every build (`src/environment/profile.ts`, `dialogs.ts`, `gamefns.ts`). A function it cannot find is refused
  by name, at reset: nothing is guessed.
- A new dialog, a new map point or a new run state stops an episode with an `UnknownSituationError` that says what
  was met. Each needs a decision kind (`src/environment/dialogs.ts`) and a rule in the player's chooser.
- Tests pin facts of the build (its id, the number of moves and items, a few values). A pinned value that changed is
  a fact to re-read, not a test to loosen.
- docs/fidelity.md lists where the headless environment is known to differ from a browser, and why each is left.
- In 0.10.46: the environment refused to start with `game registry "legendShinies": expected exactly one matching
  export… found 3`: the bundle now also exports the lists of the legendary birds and beasts. The list is now the one
  that the game's own membership test (`id => list.includes(id)`) answers for (`legendShinyCandidates` in
  `src/environment/profile.ts`, `test/env/legend-shinies.test.ts`). `npm test` and `env-determinism.ts` pass; the
  fidelity comparison against Chrome was not run.

## 4. The numbers

Every **[C]** number in docs/game.md §8 was read in the old build's code. Read each again: the Overtime settings
(one object: search the code for `roundSecs`), the final swarm and collapse (`finalSwarm`, `hordeHp`), Bill's
machine and Hypno, the level-up offer chances, the altar tiers (`charge:8`), the blessing list (`+{n}% daño`).
A number that changed changes what the plan should do.

- In 0.10.46: every one of them is the same; only the minified names around them changed. The patch notes change
  rules around them instead: the collapse and the tide wait a moment after a revive or a survived hit (0.10.36;
  read in the code: up to 2 s, docs/game.md §8.2), Rock Slide does at most a third of max HP a rock (0.10.39),
  Vortex no longer pulls the horde onto the player (0.10.41). The last two are from the patch notes only.

## 5. The player

1. The runner hands the player the running game's build, and the player reads that build's data export. Tests and
   `DEFAULT_BUILD` in `src/player/policy.ts` still name the old one: point them at the new one.
2. Check every build in `plan.builds` against the new export: a move that was renamed or removed is an error at
   start-up (`kit.ts`), a move whose numbers changed is not.
3. Play the current plan on the tuning seeds. **Results of two builds are not comparable**: this batch is the new
   baseline, and docs/results.md starts a new table for the build.
   - In 0.10.46: the same seed is not the same run on the two builds. The first choices come at nearly the same
     moments, then the runs part within the first minutes. Compare two builds as two samples (unpaired), never seed
     by seed, and on more than one seed set.
4. Then the loop of docs/player.md §7, with the new meta.
