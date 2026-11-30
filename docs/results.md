# Results so far

Game build `mwsewi0r` (0.10.26). Mewtwo, forest, tier 2, Ranked rules, one episode per game process, no cheat, no
learning.

**Every figure here is ranked KOs:** a run's own KOs plus its Overtime bonus when Overtime is cashed, which is the
number the game's KO leaderboard shows (the owner, 2026-11-28; a saved leaderboard record holds 6.52 million KOs
of its own and is shown as 29.4 million). The game's "score" is another, larger number (docs/game.md §8) and is not
used. **The goal is the top of that leaderboard: 30 to 32 million. The best run so far is 15.0 million.** 20 million
is a waypoint.

The episodes behind every figure are in `data/pokebonk.sqlite` (batch numbers in brackets; docs/storage.md). The
plans before the current one are no longer in the code: their figures are kept here, and the code that played them
is in the repository's history.

## 1. Where the player stands

| Plan | What it added | Seeds | Median | Mean | p90 | Best |
|---|---|---|---|---|---|---|
| plan-3 | errands, seals, the final swarm by the portal, Rhydon's roars | 100 first development [54] | 1,465,290 | 1,964,935 | 4,158,466 | 8,031,427 |
| | | 50 held-out | 1,528,620 | 2,114,671 | 4,034,675 | 9,052,797 |
| plan-5 | items valued by what the KO count follows: luck, experience, Pokédollars | 100 first development | 4,821,770 | | 8,287,315 | 11,201,881 |
| plan-6 | an item pool that stacks (`stack-2`), a later cash-out, a later leave | 100 first development [71] | 7,430,752 | 7,087,624 | 9,221,229 | 10,899,768 |
| | | 50 held-out | 7,780,684 | | 9,619,558 | 10,299,849 |
| | | 100 second development [87] | 7,838,016 | 7,514,490 | 9,514,985 | 11,345,601 |
| plan-7 | vitamins by phase, changed at Hypno before the final stage | 100 second development [86] | 11,373,575 | 10,572,553 | 12,446,802 | 12,979,411 |
| | | 1–30 [84] | 11,396,169 | 10,588,606 | 12,373,286 | 12,946,200 |
| plan-8 | the build: one fusion, two linked pairs, Encore; the account's build plan | 1–30 [89] | 13,854,144 | 11,875,904 | 14,414,348 | 14,539,765 |
| | | 100 second development [92, 95] | 13,803,730 | 12,888,057 | 14,467,683 | 15,039,733 |
| plan-9 | a cleared zone is left on low HP only once its final swarm has begun | 1–30 [96] | 14,067,070 | 13,632,461 | 14,510,817 | 14,792,507 |
| | | 100 second development [98] | 13,884,013 | 13,525,227 | 14,560,342 | 15,039,733 |

- plan-8 against plan-7 on the second development set, seed by seed: ×1.19 (95 %: 1.06 to 1.32), better on 87 of
  100; on seeds 1–30 ×1.13 (0.87 to 1.53), better on 23 of 30. 85 of the 100 runs end with the whole build, every
  linked pair at level 10; they kill at the Overtime ceiling through round 16 (plan-7: round 14), and one run in 89
  still does in round 17. Three of the 100 bring no bonus (two fainted in zone 2, one in Overtime).
- plan-9 against plan-8 on the second development set, played once: 90 of 100 runs have the same ranked KOs, 10
  are higher (by 2.0 to 12.3 million) and none is lower; seed by seed ×1.08 (95 %: 1.03 to 1.14). The 10 are
  exactly the runs that left zone 2 or 3 in its first minutes under plan-8. 94 of 100 end with the whole build
  (plan-8: 85). Two runs bring no bonus, the same two as under plan-8: they faint in zone 2.
- On seeds 1–30: 21 runs are the same, the other 9 are all higher (7 of them were runs under 10.5 million and
  reach 12.8 to 14.7 million). 29 of 30 end with the whole build. One run faints in Overtime's round 19 and loses
  a bonus of 10.9 million, under plan-8 and plan-9 alike.
- No zone is left before its final swarm on either set. The best run does not move (15.04 million for both
  plans on the second development set): the runs sit in a band of 13 to 15 million under the wall of section 2.
- The second development set was played by this repository's present code (`src/player`). That code replays
  plan-9 on seeds 1–30 identically to the code before the cleanup: 30 of 30, every episode and every decision
  [96, 97].
- p90 is interpolated between the two nearest runs.
- plans 1, 2 and 4 were steps on the way to plan-3 and plan-5 and were never the best plan.
- The held-out seeds have not been played since plan-6.

## 2. What ends a run today

- **The game's own wall at Overtime's second 480.** From there enemy HP grows ×48 a minute and the tide ×4
  (docs/game.md §8.1). Runs with the whole build hold the ceiling through round 16, kill 75,000 in round 17 (median)
  and end 515 to 547 s into Overtime, most with a full HP bar: at second 535 the tide takes about 1,400 HP a second
  against a max HP of 1,500 to 2,200.
- **Expected, not measured:** 20 million is round 21 or 22 at the ceiling, and 30 million is the ceiling held through
  round 23 or 24 with four to five million KOs made before Overtime (ours: about two). That asks for a max HP of 15,000 to
  30,000 and for damage 16,000 to 110,000 times what is enough at second 480. A leaderboard Mewtwo did it with 96
  minutes (ours: 60), level 6,293 (ours: 2,558), 313 items, max HP 19,650. What is carried into Overtime decides,
  and it is made in the fifty minutes before.
- **A zone left in its first minutes** (plan-7 and plan-8): the rule "leave a cleared zone under 40 % HP" counted
  from the moment the guardian fell, and fired when the guardian itself had emptied the bar, ten minutes before the
  final swarm. 8 of 30 runs of plan-8 on seeds 1–30 (10 of 100 on the second development set) lost a zone that
  way, and with it the zone's machine and often the change of vitamins; those 8 reach a median of 6.8 million.
  plan-9 counts the HP bar only once the final swarm has begun, and no run loses a zone that way on either set.

## 3. What was learned on the way

**What the ranked KOs follow** (probes that multiplied one stat of the build from the first second; never a result):
luck ×3 gave ×2.8 of the ranked KOs, experience ×5 gave ×2.4, Pokédollars ×5 gave ×1.8, damage ×10 gave ×1.5; armor ×3
and healing ×5 gave nothing. The direction in `values.ts` is those weights.

**Things that were tried and were worse or no better:**

- Leaving a final swarm on the HP bar's lowest value of the last seconds, or on one heavy hit: in zones 2 and 3 an
  ordinary hit takes 20 to 33 % of max HP, so those rules left at the swarm's first second (median 1.30 million
  against 2.08 without them).
- Cashing Overtime early: when the tide takes 6 % of max HP a second (rounds 10 or 11 for runs that go to 13 to 16
  without it), or under 75 % HP or on half a bar lost in four seconds (cashing under 30 % HP alone was ×1.13,
  better on 29 of 30, with no bonus lost).
- The five farm vitamins for the whole run, without the change before the final stage: more levels (2,586 for
  1,570), harder enemies, the same ranked KOs.
- Fusing every pair of moves at the cap: ×0.74. The slots it freed filled with borrowed moves that did no damage.
  What works is one fusion and links, with every move chosen (plan-8).
- A reinforcement-learning manager on top of the player (PPO over the player's proposals). Two runs of 500,000
  decisions each changed none of the player's choices. At about 1,000 episodes a day, each with a noise of
  ±75 %, the signal was too weak, and the gains here came from facts about the game that reading its code gives in
  minutes. It was removed on 2026-11-28.

**Rules measured on seeds 1–30 for plan-10 and not adopted** (ranked KOs; each one batch of 30 against the batch
named, the rule given as a plan option; the seeds are tuning seeds):

- Items by phase, `directionLate: 'overtime-1'` from zone 3, on plan-9 [104 against 97]: median 14,038,576 for
  14,067,070; 9 higher, 21 lower.
- Trades and challenge altars [111 against 110]: 11 higher, 19 lower.
- The guide's bundle (blessings in the owner's order, relics at sight, altars after ten Comet Shards, the slot
  machine at 300 luck) [123 against 117]: 14 higher, 16 lower, two runs lost (a rift Alpha at minute 9, zone 1's
  swarm at minute 22).
- The owner's final vitamins on plan-9 (Calcium, HP Up, Enigma Berry, Stardust, Poké Radar) [113 against 97]: 9
  higher, 21 lower; with the item pool `stack-6` [144 against 137]: 10 higher, 20 lower. The runs last 0.2 of a
  round longer and kill less.
- The godroll without a sink [124 against 97]: 21 higher, 9 lower, median +0.17M; the sink method replaced it.
- The final swap with the experience vitamin held back, `swapHold` [135 against 133]: every run enters Overtime
  with its five final vitamins full, 450 s sooner than without; mean difference −1,300.
- A direction that values healing, lifesteal and max HP higher, as a plan option [141 against 137]: Big Roots held
  7.9 for 4.6; 14 higher, 16 lower.
- Item pools: `stack-3` (the max HP items alone) [118 against 108]: 12 higher, 18 lower, a third of the runs in
  round 20 and 150 levels fewer. `stack-4` [138 against 133]: mean +0.22M; `stack-5` [139 against 133]: +0.04M;
  the two together are `stack-6` [137 against 133]: +1.13M, 28 of 30 higher. `stack-8` [146 against 143]: 17
  higher, 12 lower without the seed 143 lost, mean −0.39M, Assault Vests held 5.8 for 8.4.
- The dojo at the hardest belt for crit damage, on plan-9 [149 against 97]: every run wins its trial (62 prizes in
  30 runs); 16 higher, 14 lower, the same rounds and bonus.
- The heal seal kept, and cashing later: not played. Runs already cash under 30 % HP before the tide rule fires.

**A stall rule in the movement code:** about one run in forty used to stand, or walk into a wall, in the sanctuary
until the time cap. After two seconds of walking that moves nothing, on the way to a portal with no enemy near, the player
takes another way.

## 4. How results are measured

- **A run's ranked KOs are noisy.** Their standard deviation is 0.7 to 0.8 of their mean. The median of 30 runs of the same player
  lies within ±30 % (95 %), of 100 runs within ±15 %.
- **A seed does not pair runs once play differs anywhere:** the same seed under two plans gives two unrelated runs.
  "Seed by seed" figures here are the geometric mean of the per-seed ratios with a bootstrap interval over the
  seeds: a summary of two batches, not a paired test.
- **Seeds.** 1–30: tuning (and a favourable draw: 30 fresh runs of plan-3 reach its median there one time in a
  hundred). 2000001–2000100: the first development set; a setting of plan-7 was chosen on it, so it is a tuning set
  since. 3000001–3000100: the second development set, on which nothing has been chosen: a plan is played there
  once. 900001–900050: held out, never tuned on; seed 900038 is spent (a stall was diagnosed on it), so held-out
  results are given over all 50 and over the other 49.
- **Speed.** A full run is 60 game minutes and 17 to 20 minutes of wall time with ten game processes beside it (up
  to 34 measured); 30 seeds take about an hour on an Apple-silicon laptop and 100 about three and a half. Runs
  with the whole build are 1.9 times as slow as plan-7's were: a profile of one run puts 65 % of the time in the
  game's own code for moves (the build's area moves striking the horde) and about 4 % in the player. The runner
  kills an episode after 90 minutes of wall time (`--episode-timeout`); a limit of 30 cut 4 of 100 runs of plan-8,
  which were played again.
- **A refactor is shown by a replay:** the same seeds give the same episodes, decision for decision.

## 5. Not known

- Why two runs in 100 faint in zone 2 (seeds 3000004 and 3000018, under plan-8 and plan-9 alike), and why seed 13
  faints in Overtime's round 19 with its bonus.
- What plan-8's settings would be if any had been varied: the build, the favourites and the order of the machine's
  uses were set once.
- Why one run in ten never changes its vitamins when no zone was lost.
- What the real service counts when Overtime is lost (docs/game.md §1).
- Any Pokémon but Mewtwo, any map but the forest, any tier but 2: the rules are written without them, and none has
  been measured since plan-3.
