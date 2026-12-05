# The player

A rule-based player for whole runs: `src/player`. It is deterministic, sees only what the environment's observation
holds (plus a read-only route planner and the game's exported data tables), and every number it plays by is in one
object, the plan. This page says how it works and how to change it.

## 1. A run under the plan

| Where | What the player does |
|---|---|
| A zone, guardian asleep | Errands: the nearest map point whose condition holds (free and paid Poké Balls, cages, the shop, slot machines, Ditto, Snorlax, Magnemite, curses while the horde can grow, Hypno, Bill's machine). When the wake is due, Rhydon's three roars first, then the guardian with the plan's seals. |
| A zone, guardian fallen | The portal stays closed. Errands go on until the final swarm (zone second 600); the swarm is fought within a few metres of the portal. The run leaves 120 s into the zone's collapse (zone second 1200; 1320 in zone 3), or earlier in the swarm when HP is low, a Max Revive is spent, or one hit of the horde would take a whole HP bar. |
| The sanctuary | The classic path, the legendary, a short rest, Overtime. |
| Overtime | Fought by the portal with the plan's offerings. Cashed under 5 % HP (plan-14, `cashHp`), when a Max Revive is spent, or after the last round; never on the tide alone (plan-13, `cashDrain` 0). |

With today's builds the level that wakes a guardian early is passed in zone 1, so from zone 2 on the guardian is
woken on arrival and a zone is ten minutes of errands and eight of final swarm.

## 2. The files

| File | What is in it |
|---|---|
| `plan.ts` | The plan: every threshold and list, in sections (a zone, Overtime, dialogs, the build). One current version. |
| `kit.ts` | A Pokémon's build as rules over the moves held: what a free slot takes, what Bill's machine fuses or links, what Hypno forgets. And the account's build plan (favourites, moves switched off) generated from it. |
| `chooser.ts` | The answer to every dialog. |
| `policy.ts` | The lifecycle above, the errands, and what the player remembers between dialogs. |
| `values.ts` | What an item or a vitamin is worth to a build, computed from the game's own effect data and a set of weights per stat (the direction); the item archive generated from it. |
| `brain/` | Movement and fighting: sixteen headings scored at every decision (dodging, terrain, goals), the ultimate, jumps and dashes. The lifecycle gives it orders (`goto`, a leash, keep the portal closed). |
| `adapter.ts` | The brain's heading and buttons as an action of the environment. |

## 3. The build

- **Per Pokémon** (`plan.builds`, by Pokédex number): the two moves to fuse, the other moves in order of preference,
  and up to four favourites. Mewtwo's is the leaderboard build: the fusion of Psystrike and Psycho Boost; Future
  Sight, Perish Song, Trick Room and Mist linked two by two; Encore. Nothing in `kit.ts` names a move, a slot or a
  zone: the same rules build whatever a plan lists. A Pokémon without an entry plays its own four moves.
- **The account** the runs are played on is part of the build: the item archive `stack-7` (what is taken out of the
  item pool, generated for the Pokémon's kit, with fourteen items a leaderboard build holds left in) and the build plan `kit-1` (the favourites, and the rest of the move
  pool switched off as far as the game allows). Both are options of the environment and are checked against what
  the game itself reports at every reset. The plan names them (`plan.account`), and the runner and the trace play
  on them unless told otherwise (`--archive`, `--build-plan`; `none` plays without). The account can also carry
  run boosts (`plan.account.boosts`, `--boosts`): plan-10 to plan-14 start every run with Lucky Egg, Amulet Coin and Clover
  Sweet (the owner's decision of 2026-11-29); plan-9 was measured with none.
- **Vitamins by phase:** experience, the two that make the horde bigger, Pokédollars and luck while the run farms;
  from zone 3's second 720 damage and max HP, with the others forgotten at Hypno.
- **Items** are taken, bought and copied by worth (`values.ts`): damage is the yardstick; luck, experience and
  Pokédollars stand at what they were measured to be worth against it; taking hits stands at a fraction.

## 4. Dialogs

| Dialog | Answer |
|---|---|
| Level-up | With a build: only its moves, the fusion's two first; the Pokémon's other own moves are banished. Vitamins by phase. A weak offer is refreshed, a worthless one skipped. |
| Hypno | Forgets a move the build has no place for, takes the zone's lesson for a move of the build, forgets the farm vitamins in the final phase. |
| Bill's machine | The build's fusion, else a link of two of its moves, else nothing. |
| Found item, item choice, shop, Ditto | By worth; a new shop stock while it is cheap. |
| Slot machine | Spun while a spin costs at most a tenth of the Pokédollars held. |
| Seals | As many of the plan's list as are offered. |
| Overtime offering | The plan's list in order, else none. |
| Blessing | The one whose text scores best for the build (an older text scorer, `brain/choices.ts`). |
| Evolution, sanctuary path, Overtime start | Evolve; the classic path; start. |
| Relic | The first one, while a slot is free. With the plan's `relics: 'rank'` (off): the best by rarity, then by what its stats are worth; with three held it replaces the worst for a better one. |
| Party | The weakest ally makes room for a stronger newcomer. |
| Trade, shiny swap, dojo | Declined. No rule uses them yet. |

## 5. What it does not do yet

- **Altars.** Under the current plan Unown altars are stood in only when the movement code passes near one, and
  challenge altars, the dojo, fossil ruins and the Porygon altar are not used (the rules for them are written and
  off, §6). The nest and Power Altars have no rule. Two
  traced runs took 7 and 8 blessings and left altars unused in every zone. The dojo's prize is a blessing of a
  chosen stat (docs/game.md §8.6): up to +32 % experience a zone that the player never takes.
- **Support Alphas.** A fallen Alpha is recruited only when it happens to lie within 9 m: 2 of 9 in one run
  watched, the team never full. Nothing walks to one, values its type, or holds the items that double a
  recruit's bonus (docs/game.md §8.6).
- **A crowd.** When the horde stops dying in a swarm's last minutes it gathers on the player and pushes it; the
  player does not jump over it or use a Max form to get out. At least one run of thirty with rifts on (seed 15)
  died short of the portal that way; the batch's other faint (seed 27) was inside a rift.
- **Blessings and relics are not valued.** A blessing is picked by an old text scorer and a relic is the first
  offered.
- **Rifts** are never opened by the current plan. The rule is written and off (`rifts`): an Incense is burned as soon
  as the game allows and the HP bar is at `riftHp`, the rift is entered, its waves are called, its prizes opened and
  it is left. Fused rifts (three Incense at once) are never opened. Not measured yet.
- **The collapse.** A zone is left 120 s into its collapse (plan-12); leaderboard runs stay far longer. A walk to
  the portal that late can take a hit the horde makes lethal, and a run that reaches the sanctuary on a few HP
  waits there until 70 % before it wakes the legendary: 13 of 100 runs of the check set, up to 33 minutes
  (docs/results.md).
- **Max HP.** Runs enter Overtime with 1,500 to 2,200 max HP; what ends them there is the tide at a whole bar a
  second, at about Overtime's second 535.
- **One direction for the whole run.** Items are valued for farming (luck, experience, Pokédollars) to the last
  second. A leaderboard build holds ten Assault Vests, five Choice Specs, ten Big Roots and five Binding Bands;
  all are in the player's item pool and its runs end with none (docs/game.md §8.1). Vitamins change by phase;
  items do not yet.
- **Where the levels are made.** One run looked at (plan-9, seed 20, level 2,727; from the levels its dialogs
  record, so to about ten levels): 470 in zone 1's first ten minutes, 1,070 in its final swarm, about 790 in zone
  2's swarm, 260 in zone 3's, about 100 in the twenty minutes before those two swarms and 28 in Overtime. Zone
  3's swarm was then left at second 1060, 140 s before its collapse begins.
- **One Pokémon has a build.** The rules are general; only Mewtwo's data is written and measured.
- **The wake by level** (999) is an accident of older, weaker builds that today's builds trip in zone 1. It is kept
  because every measurement includes it; it should become a choice.

## 6. Rules that are written and off in the current plan

Each is data of the plan (`src/player/plan.ts`) and plays nothing until a plan turns it on. They come from the
owner's account of top play, from a guide for zone 1 the owner gave on 2026-11-29 and from a saved leaderboard
build. plan-10 turns these on: the altars (from zone 2), rifts with relics by rank and a revive kept (plan-11: from
level 30), blessings by
worth, the godroll with Nugget as the sink, Overtime at the portal, four skips for the final vitamins and the item
pool `stack-7`. The others are part of no plan (docs/results.md §3 has what each measured).

| Rule | Plan keys | What it does |
|---|---|---|
| Unown altars as errands | `errands` with `altar`, `altarFromZone`, `errandProgress` | walks to every altar from a zone on; gives an errand up when it stops getting nearer |
| Altars after the luck items | `altarItems`, `altarBySec` | altars and Snorlax wait for the items named (ten Comet Shards), or the zone's second 480 |
| Blessings by an order | `blessings: 'order'`, `blessingOrder` | the first stat of the list that is offered: crit damage, special or physical damage, damage, elite damage, experience, area, max HP |
| Rifts | `rifts`, `riftHp`, `riftRevive`, `riftLevel`, `relics: 'rank'`, `relicFirst` | an Incense burned at once (with a Max Revive in hand, and not under the plan's level); relics by rarity; Chalice of Fortune and Engraved Coin at sight |
| The dojo | `errands` with `dojo`, `dojo`, `dojoPrize`, `dojoHordeLife` | once the guardian has fallen and an enemy lives a fifth of a second or less: the highest belt the plan takes, for crit damage |
| The godroll | `godroll` (`sink` with `sinkAt`, `startBy`, `refillBy`), `hypnoStay` | at 450 luck the farm vitamins are forgotten at Hypno and levelled again on legendary cards. With a `sink` (the owner's method): one target at a time takes legendary cards only, every other level-up goes to the sink or to whatever vitamin fills an open slot, that filler is forgotten again when it fills up, and the player stays at Hypno's side meanwhile |
| Challenge altars | `errands` with `challenge`, `challengeAfter` | once the luck vitamin is at its top level |
| The two trades | `errands` with `porygon`, `fossil`; `porygon`, `fossil` | Porygon for damage, speed or luck; the fossil ruins' Dome blessing |
| The slot machine at luck | `slotAllLuck` | from 300 luck every Pokédollar goes in |
| Overtime at the portal | `otLeash` | beyond this many metres from the portal the way back is an order: the brain's own leash let traced runs fight 20 to 30 m away, too far to cash when HP fell |
| An item pool with max HP | the account's `archive: 'stack-3'` | `stack-2` with Assault Vest and Oran Berry left in the pool: max HP is what the tide of Overtime is measured against |
| Item pools after a leaderboard build | the account's `archive: 'stack-4'`, `'stack-5'`, `'stack-6'`, `'stack-7'`, `'stack-8'` | more of what a leaderboard Mewtwo held is left in the pool: Big Root and Soothe Bell besides the max HP items (lifesteal is healed through the healing stat), Choice Specs and Binding Band, or all six; `stack-7` adds the damage multipliers held once to four times (Heavy Ball, Up-Grade, Level Ball, Reaper Cloth, Stick, Razor Fang, Bicycle, Full Heal), `stack-8` six more (Fast Ball, Lure Ball, Choice Scarf, Cell Battery, Sun Stone, Protector) |
| Skips for the final vitamins | `finalSkips` | this many skips are not spent before the final stage of the vitamins: with a slot open an offer can be four vitamins the plan does not want, and without a skip one of them takes the slot for good |
| The final swap, experience last | `swapHold`, `swapHoldSec` | vitamins of the farm that Hypno forgets only once every other slot holds a final vitamin at the top level (or `swapHoldSec` seconds in), the player at his side meanwhile: without the experience vitamin a level takes many times longer, and the final vitamins need sixty |
| Items by phase | `directionLate`, `directionLateFrom` | another direction for items late in the run. Measured once, `overtime-1` from zone 3 on plan-9 (batch 104 against 97, seeds 1–30): median 14,038,576 for 14,067,070, 9 seeds higher and 21 lower: no gain |

## 7. Changing it

The loop, whoever states the change (a new strategy seen on the leaderboard, a game update, an idea):

1. **State it** as what a good player does and why. A saved leaderboard build (`test/fixtures/leaderboard/`) says
   what a build ends with; it does not say how it was reached.
2. **Read the game** for the rule behind it (docs/game.md says how facts are marked). Most gains so far were facts:
   a machine works once a zone; a linked pair is two moves in one slot; favourites change what is offered.
3. **Write it as a rule and data**: a new key or list of the plan, a branch in `chooser.ts` or `policy.ts` that reads
   it, and a test. Nothing about one Pokémon, map or tier goes into a rule: that is data of the plan.
4. **Trace one seed** and read it: `node scripts/trace.ts --seed=1` prints the zone's state, every intent and every
   answer. Or watch it: `npm run watch -- --seed=1` plays the run at real-time speed (or `--speed=4`) and shows it
   on a local page: a top-down map with the enemies, the map points and the line to where the player is heading;
   the zone, HP and level; what it intends and why; every answered dialog; its items, vitamins and stats. Watching
   stores nothing. The speed and a pause change what is shown and when, not what is played
   (test/watch/game.test.ts). Does it do what was meant?
5. **Measure on the tuning seeds** (1–30) against the current plan, same code for both:
   ```sh
   node scripts/run-episodes.ts --policy=player --policy-options='{"plan":{"leaveHp":0.5}}' --episodes=30 --seed=1 \
     --workers=10 --species=150 --map=forest --tier=2 --max-time=7200 --label=my-change
   node scripts/baseline-report.ts --label=my-change
   ```
   Report median, mean, p90 and best, and look at what the runs did (time in each zone, the build at the end, the
   rounds of Overtime), not only at the ranked KOs.
6. **Check once** on seeds nothing was chosen on (docs/results.md names the current set), then a pull request.

Rules of the loop:

- **A new version, not an edit.** A change that is kept becomes a new plan version (`plan-10`, …) with the old one
  replaced in `plan.ts` and its figures kept in docs/results.md. A change to code that must not alter play (a
  refactor) is shown by a replay: the same seeds give the same episodes, decision for decision
  (`node scripts/compare-batches.ts --a=<before> --b=<after> --refactor`).
- **One run says nothing.** The standard deviation of a run's ranked KOs is about three quarters of their mean, and two runs of the
  same seed stop being comparable once play differs anywhere.
- **Do not edit `src/` while a batch runs** from the same checkout: every episode starts a fresh process that loads
  the source as it is then. A second working copy (`git worktree`) is how to keep working.
