# Results so far

Game build `mwsewi0r` (0.10.26) up to plan-11; `mx2447m2` (0.10.46) from 2026-11-30 (§1, the last table). Mewtwo,
forest, tier 2, Ranked rules, one episode per game process, no cheat, no
learning.

**Every figure here is ranked KOs:** a run's own KOs plus its Overtime bonus when Overtime is cashed, which is the
number the game's KO leaderboard shows (the owner, 2026-11-28; a saved leaderboard record holds 6.52 million KOs
of its own and is shown as 29.4 million). The game's "score" is another, larger number (docs/game.md §8) and is not
used. **The goal is the top of that leaderboard: 30 to 32 million. The best run so far is 23.0 million, and the median
of plan-14 is 20.6 million.** The 100th place of the leaderboard was about 17 million on 2026-11-29 (the owner).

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
| plan-10 | rifts, Unown altars and every curse; the swarm and Overtime fought at the portal, two more offerings; the godroll with a sink; an item pool with what a leaderboard build holds; the owner's three run boosts | 1–30 [153] | 19,446,340 | 19,325,951 | 19,980,961 | 20,702,061 |
| | | 100 second development [154] | 19,442,594 | 18,852,717 | 19,988,760 | 20,805,725 |
| | | the same without its three spent seeds | 19,463,722 | 19,435,785 | 19,991,802 | 20,805,725 |
| plan-11 | no rift before level 30 | 1–30 [162] | 19,615,106 | 19,572,824 | 20,038,561 | 20,564,400 |
| | | 100 second development [163] | 19,413,285 | 19,372,593 | 20,067,023 | 20,562,894 |
| | | the same without its three spent seeds | 19,407,942 | 19,368,834 | 20,085,263 | 20,562,894 |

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
- plan-10 against plan-9 on the second development set, played once: 97 of 100 runs are higher and 3 lower; the
  mean difference is 5.33 million. 94 runs end in Overtime's round 20 or 21 (plan-9: none past 19), about 590 s
  into Overtime, at level 3,850 with a max HP of 6,860 and 224 items in 69 minutes. The two runs that fainted in
  zone 2 under plan-8 and plan-9 (seeds 3000004 and 3000018) reach 19.6 and 19.2 million.
- **Three runs of the 100 are lost in the first minute** (seeds 3000002, 3000020 and 3000093: 138 to 174 KOs).
  The account starts a run with Incense and the game opens a rift at second 0: the plan walks in at level 1 with
  205 HP, the rift's Alpha hits for 42 to 70, and the run faints at second 50 with its revive spent. None of seeds
  1–30 does; 2 of 100 runs on seeds 2000001–2000100 do (their first 90 s, batch 156). The three seeds were
  traced to find this, so they are spent: the set's figures are given with and without them.
- plan-11 against plan-10 on the second development set, played once: the three runs lost in the first minute
  reach 19.0 to 19.9 million, and no run is lost (plan-10: 3); the mean rises by 0.52 million. Over the other 97
  seeds plan-11 is no better and no worse: 45 higher, 52 lower, a mean difference of −0.07 million. Its gain is
  the three runs, as intended. The level was chosen on seeds 2000001–2000100 (their first 300 s, batches 157 to
  159: from level 30 no run faints, and as many rifts are cleared by second 300 as from level 0) and checked on
  seeds 1–30 [160 against 153: 19 higher, 11 lower]. plan-11 in the code replays batch 160: 30 of 30 episodes,
  25,674 decisions [162].
- The lowest run of plan-11 on the second development set (seed 3000033, 15.3 million) ends at level 2,280;
  every other is above 17 million.
- How plan-10 was put together, each step one batch on seeds 1–30 with the rules given as plan options (median,
  ranked KOs): plan-9 14.07 million [97]; rifts with relics by rank and a revive kept for them, altars from zone
  2, blessings by worth, the swarm and Overtime within a few metres of the portal, Pleamar and Corriente 16.36
  [122]; the godroll with Nugget as the sink and four skips kept for the final vitamins 16.53 [133]; the item
  pool `stack-6` 17.61 [137] and `stack-7` 18.34 [143]; every curse 19.04 [147]; the three run boosts 19.45
  [151]. plan-10 in the code replays that last batch on seeds 1–30: 30 of 30 episodes, 25,865 decisions [151,
  153], and again at the head with the review's code points [155].
- The item pool is where most of it came from, and neither half works alone: on top of the godroll, the four
  survival items of a leaderboard Mewtwo (Assault Vest, Oran Berry, Big Root, Soothe Bell) gave +0.22 million,
  Choice Specs and Binding Band +0.04 million, the six together +1.13 million [138, 139, 137 against 133], and
  the eight damage multipliers held one to four times a further +0.72 million at the median [143].
- p90 is interpolated between the two nearest runs.
- plans 1, 2 and 4 were steps on the way to plan-3 and plan-5 and were never the best plan.
- The held-out seeds have not been played since plan-6.

### Build `mx2447m2` (0.10.46), from 2026-11-30

The player moved to the game's 0.10.46 (docs/game-updates.md). Its data and the numbers of docs/game.md §8 are the
same as 0.10.26's; what changed is rules around them (the collapse and the tide stop for up to 2 s after a saved
fall, docs/game.md §8.2; Rock Slide and Vortex weaker, from the patch notes). The same seed is not the same run on the two builds: the runs part within the first minutes, so the
two builds are compared as two samples, on two seed sets. Seeds 31–60 were played for this only; nothing is chosen
on them.

| Plan | Build | Seeds | Median | Mean | p90 | Best |
|---|---|---|---|---|---|---|
| plan-11 | 0.10.26 | 1–30 [162] | 19,615,106 | 19,572,824 | 20,038,561 | 20,564,400 |
| plan-11 | 0.10.46 | 1–30 [167] | 19,344,704 | 19,262,060 | 19,940,344 | 20,196,134 |
| plan-11 | 0.10.26 | 31–60 [170] | 19,246,076 | 19,234,599 | 19,957,918 | 20,228,669 |
| plan-11 | 0.10.46 | 31–60 [169] | 19,381,163 | 19,358,514 | 19,997,704 | 20,360,175 |
| plan-11 | 0.10.26 | 1–60 [162, 170] | 19,435,402 | 19,403,711 | 19,999,755 | 20,564,400 |
| plan-11 | 0.10.46 | 1–60 [167, 169] | 19,377,812 | 19,310,287 | 19,997,704 | 20,360,175 |
| plan-11 | 0.10.46 | 100 second development [172] | 19,432,660 | 19,463,371 | 20,065,990 | 20,562,651 |
| | | the same without its three spent seeds | 19,430,459 | 19,455,824 | 20,097,132 | 20,562,651 |
| plan-12 | 0.10.46 | 1–30 [168, 173] | 19,802,840 | 19,603,814 | 20,264,015 | 20,400,950 |
| plan-12 | 0.10.46 | 100 second development [171] | 19,724,340 | 19,701,812 | 20,419,133 | 21,249,857 |
| | | the same without its three spent seeds | 19,713,871 | 19,693,304 | 20,421,042 | 21,249,857 |
| | | the same without its five spent seeds | 19,726,021 | 19,735,461 | 20,422,315 | 21,249,857 |
| plan-12 | 0.10.46 | 99 of 2000001–2000100 (tuning) [174] | 19,815,723 | 19,776,955 | 20,428,151 | 20,902,657 |
| plan-13 | 0.10.46 | 2000001–2000100 (tuning) [189] | 20,601,150 | 20,517,353 | 21,361,753 | 22,477,862 |
| plan-13 | 0.10.46 | 100 second development [190] | 20,418,188 | 20,334,241 | 21,311,562 | 22,888,802 |
| | | the same without its five spent seeds | 20,418,497 | 20,376,922 | 21,289,237 | 22,888,802 |
| plan-14 | 0.10.46 | 2000001–2000100 (tuning) [195] | 20,751,683 | 20,675,743 | 21,509,459 | 22,860,687 |
| plan-14 | 0.10.46 | 100 second development [196] | 20,560,539 | 20,518,665 | 21,458,762 | 23,003,722 |
| | | the same without its five spent seeds | 20,566,442 | 20,566,973 | 21,467,534 | 23,003,722 |

- On seeds 1–30 the new build looked 0.31 million lower; on seeds 31–60 it is 0.12 million higher. Over the 60
  runs the difference of the means is −0.09 million (bootstrap 95 %: −0.31 to +0.11): no change that these runs
  can show. Every run on both builds wins and cashes Overtime.
- plan-12 is plan-11 with every zone left 120 s into its collapse (`leaveBySec` 1200, 1200, 1320; plan-11 left
  every zone at 1060: 20 s before the collapse in zones 1–2, 140 s before it in zone 3). Chosen on seeds 1–30 on both builds: on 0.10.26 higher on 26 of 30 seeds, median
  19,935,610, mean 19,867,051, ×1.01 (95 %: 1.01 to 1.02) [165 against 162]; 240 s into the collapse was worse
  [166]; on 0.10.46 higher on 27 of 30, ×1.02 (1.01 to 1.03) [168 against 167]. Checked once on the second
  development set on 0.10.46: higher on 80 of 100 seeds (78 of 97 without the spent ones), a mean difference of
  +0.24 million, ×1.01 (1.01 to 1.02) [171 against 172]. Runs last 7 minutes longer and end about 60 levels higher
  [171 against 172].
  plan-12 in the code replays batch 168: 30 of 30 episodes, 25,272 decisions [173].
- **What the later leave costs:** 13 of plan-12's 100 runs on the development set reach the sanctuary on a few HP
  and wait 67 to 1,956 s before they wake the legendary, which plan-11 never does; they include its lowest runs
  (seed 3000004, 17.3 million; 3000063, 18.1 million). Seed 3000063 was traced and 3000004's zone times read, so
  both are spent (§4). Traced on seed 3000063: 120 s into zone 3's collapse one
  hit of the horde takes the bar from 6,429 to 1 on the walk to the portal; the sanctuary is entered with 2 HP,
  which comes back at about 2 a second, and the legendary is woken at 70 % only (`wakeHp`). The run clock runs on
  through the wait, the Overtime tide grows with it, and Overtime is cashed a round early.
- **plan-13** is plan-12 with Overtime never cashed on the tide alone (`cashDrain` 0). plan-12 cashed once the tide
  took a whole HP bar a second (`cashDrain` 1), however full the bar was; plan-13 cashes on the bar (under 30 %,
  `cashHp`), a spent Max Revive, or after round 24. Chosen on the tuning set 2000001–2000100 [189 against 174]:
  higher on 89 of 99 seeds and lower on none (10 equal), ×1.037 (95 %: 1.033 to 1.042), a mean difference of +0.74
  million, Overtime's round 20.51 for 19.95. Checked once on the second development set [190 against 171]: higher on
  87 of 100 and lower on none (13 equal), ×1.032 (1.027 to 1.036), +0.63 million (84 of 95 and ×1.032 without the
  five spent seeds), round 20.42 for 19.96. Every run on both sets wins and cashes Overtime. Batches 189 and 190 were
  played by plan-12's code given `cashDrain` 99, which the tide never reaches; plan-13 in the code replays seeds
  3000001–3000003 of batch 190: the same KOs, Overtime bonus and number of decisions on all three, 287,407 decisions [191].
- **plan-14** is plan-13 with Overtime cashed under 5 % of the HP bar (`cashHp` 0.05; plan-13 cashed under 30 %).
  With the tide rule gone the bar alone decides, and the plan's runs hold a revive: the lower the threshold, the
  more of the round is fought. Chosen on the tuning set, each against plan-13 [189]:

  | `cashHp` | Batch | Higher / lower / equal | Seed by seed | Median | Mean | Overtime's round |
  |---|---|---|---|---|---|---|
  | 0.3 (plan-13) | 189 | | | 20,601,150 | 20,517,353 | 20.51 |
  | 0.2 | 192 | 54 / 6 / 40 | ×1.003 (1.002 to 1.004) | 20,614,076 | 20,583,465 | 20.61 |
  | 0.15 | 193 | 63 / 6 / 31 | ×1.005 (1.003 to 1.007) | 20,678,327 | 20,622,203 | 20.67 |
  | 0.1 | 194 | 69 / 6 / 25 | ×1.007 (1.005 to 1.009) | 20,705,782 | 20,656,466 | 20.70 |
  | 0.05 | 195 | 74 / 2 / 24 | ×1.008 (1.006 to 1.010) | 20,751,683 | 20,675,743 | 20.73 |

  Each step lower gained less; 0.05 was taken over 0 (which would cash on a spent revive or the last round only, and
  lose the whole bonus of a run without one). No run of these batches lost its bonus. Checked once on the second
  development set [196 against 190]: higher on 75 of 100 seeds and lower on 1 (24 equal), ×1.009 (1.007 to 1.012),
  a mean difference of +0.18 million (73 of 95 and ×1.009 without the five spent seeds), round 20.68 for 20.42;
  every run cashes. Batches 192 to 196 were played by plan-13's code given `cashHp`; plan-14 in the code replays
  seeds 3000001–3000003 of batch 196: the same KOs, Overtime bonus and number of decisions on all three, 287,793 decisions [197].
- **Tried on the tuning set and not adopted** (2026-12-02 to 2026-12-04, each against plan-12 [174] unless named,
  seed by seed):

  | Batch | What changed | Higher / lower / equal | Seed by seed | Median | Mean |
  |---|---|---|---|---|---|
  | 177 | zone 3 left at 1260 s | 41 / 58 / 0 | ×1.002 (1.000 to 1.006) | 19,867,586 | 19,825,099 |
  | 178 | zone 3 left at 1200 s | 18 / 81 / 0 | ×1.000 (0.997 to 1.003) | 19,774,096 | 19,765,423 |
  | 180 | zones 1–2 left at 1260 s | 18 / 30 / 51 | ×0.997 (0.995 to 1.000) | 19,773,092 | 19,727,502 |
  | 181 | every zone left 180 s into its collapse | 15 / 67 / 17 | ×0.984 (0.980 to 0.988) | 19,533,436 | 19,461,712 |
  | 182 | a cleared zone left under 25 % HP (`leaveHp`) | 10 / 19 / 70 | ×0.998 (0.995 to 1.001) | 19,895,488 | 19,741,260 |
  | 183 | a shot that would take the HP left weighed more | 52 / 47 / 0 | ×0.999 (0.993 to 1.005) | 19,820,416 | 19,748,731 |
  | 184 | the swarm's way back to the portal minds threats within 30 m | 54 / 45 / 0 | ×1.002 (0.998 to 1.008) | 19,888,566 | 19,831,206 |
  | 185 | 184 with the pack herded 3 m wider while one hit takes the bar (against 184) | 35 / 65 / 0 | ×0.999 (0.995 to 1.002) | 19,843,623 | 19,803,091 |
  | 186 | the 29-million Mewtwo's final vitamins (Super Lure and Poké Radar for Ether and PP Up) | 53 / 46 / 0 | ×1.000 (0.992 to 1.008) | 19,853,597 | 19,780,452 |
  | 188 | plan-13's rule with Berry Juice kept in the pool and healing valued as damage (against 189) | 42 / 58 / 0 | ×0.997 (0.988 to 1.006) | 20,534,774 | 20,465,778 |

  plan-12 on the coast map [187], two samples (the plan was tuned on forest): median 18,124,671, mean 17,165,810,
  p90 18,916,606, best 19,517,688; 5 runs of 100 faint, the others end 14 minutes sooner.
- **Why zones 1–2 end before their clock** (plan-12, traced on seeds 2000001, 2000003 and 2000008; hits of half the
  bar or more read on twelve seeds): every one comes in a zone's final swarm, where an enemy hit is tens of times the
  bar. In the game a contact hit is capped (0.4 of max HP for an ordinary enemy, less for Alphas and bosses, then
  scaled down: about 15 % measured), but a plain enemy shot is not, and neither is a lunge: one empties the bar from
  full, the swarm's HP rule fires, and the zone is left. Zone 1 ends at its second 939 to 1,103 on ten of the twelve
  seeds; zone 2 reaches its clock anyway. Of sixteen such hits, eleven were contact and five shots; eight came while
  the pack was herded and eight on the walk back to the portal, which is an order that counts no threat
  (`FORCED_THREAT` in movement.ts). Batches 182 to 185 tried these causes; none changed the hits per run (91 to 95).
- No held-out seed has been played on 0.10.46 yet.

## 2. What ends a run today

- **Overtime is cashed on the HP bar** (plan-13; under 5 % from plan-14), on a spent Max Revive, or after round 24. Until
  plan-12 it was also cashed once the tide took a whole bar a second, however full the bar was, which gave up about
  half a round (section 1).
- **The game's own wall at Overtime's second 480.** From there enemy HP grows ×48 a minute and the tide ×4
  (docs/game.md §8.1). Runs of plan-9 with the whole build hold the ceiling through round 16, kill 75,000 in round
  17 (median) and end 515 to 547 s into Overtime, most with a full HP bar: at second 535 the tide takes about
  1,400 HP a second against a max HP of 1,500 to 2,200. plan-10 ends 552 to 604 s in, in round 20, with a max HP
  of about 6,900.
- **Two limits at once, a round apart.** The tide outgrows the HP bar and the horde outgrows the damage at nearly
  the same second: more max HP and lifesteal alone gave 0.2 of a round, more special damage alone nothing, and the
  two together 0.7 of a round (section 1). A higher value on healing, the final vitamins that heal, and the final
  vitamins complete 450 s sooner each changed nothing (section 3): what binds after the item pool is damage.
- **The opening rift** (plan-10): 3 runs in 100 faint in a rift entered at second 0 (section 1). plan-11 enters
  no rift before level 30, and none of its 100 runs faints.
- **Expected, not measured:** 20 million is round 21 or 22 at the ceiling, and 30 million is the ceiling held through
  round 23 or 24 with four to five million KOs made before Overtime (plan-9: about two; plan-10 makes 4.0 million of its own with Overtime's counted in). That asks for a max HP of 15,000 to
  30,000 and for damage 16,000 to 110,000 times what is enough at second 480. A leaderboard Mewtwo did it with 96
  minutes (plan-10: 69), level 6,293 (plan-10: 3,850), 313 items (224), max HP 19,650 (6,900). What is carried into Overtime decides,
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
  30 runs); 16 higher, 14 lower, the same rounds and bonus. On plan-10 with rifts from level 30 [161 against 160]:
  68 prizes in 30 runs; 14 higher, 16 lower, mean difference −49,169.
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
  once. Its seeds 3000002, 3000020 and 3000093 are spent (plan-10's opening rift was diagnosed on them), and so
  are 3000004 and 3000063 (plan-12's wait in the sanctuary was diagnosed on them): from plan-13 its results are
  given over all 100 and over the other 95. Figures up to plan-12 leave out the first three only. 900001–900050: held out, never tuned on; seed 900038 is spent (a stall was diagnosed on it), so held-out
  results are given over all 50 and over the other 49.
- **Speed.** A full run is 60 game minutes and 17 to 20 minutes of wall time with ten game processes beside it (up
  to 34 measured); 30 seeds take about an hour on an Apple-silicon laptop and 100 about three and a half. Runs
  with the whole build are 1.9 times as slow as plan-7's were: a profile of one run puts 65 % of the time in the
  game's own code for moves (the build's area moves striking the horde) and about 4 % in the player. The runner
  kills an episode after 90 minutes of wall time (`--episode-timeout`); a limit of 30 cut 4 of 100 runs of plan-8,
  which were played again.
- **A refactor is shown by a replay:** the same seeds give the same episodes, decision for decision.

## 5. Not known

- Why two runs in 100 fainted in zone 2 under plan-8 and plan-9 (seeds 3000004 and 3000018; under plan-10 neither
  does), and why seed 13 fainted in Overtime's round 19 with its bonus under those plans.
- Whether a level other than 30 for the first rift is better over a whole run: only 0, 30 and 60 were played, and
  only to second 300.
- What the owner's final vitamins and the wider item pool `stack-8` are worth on plan-11: each was measured on an
  earlier configuration (section 3).
- What plan-8's settings would be if any had been varied: the build, the favourites and the order of the machine's
  uses were set once.
- Why one run in ten never changes its vitamins when no zone was lost.
- What the real service counts when Overtime is lost (docs/game.md §1).
- How plan-10's 4.0 million own KOs split between the zones and Overtime: not looked at.
- Any Pokémon but Mewtwo, any map but the forest, any tier but 2: the rules are written without them, and none has
  been measured since plan-3.
