# What has figures (`meta.measured`)

Any Pokémon, map, tier and account plays. `meta.measured` says, part by part, whether the plan's figures were measured
with the setup of this engine or run. A part that is `false` has no figures behind it: the run plays all the same, but
nobody has measured how well.

```ts
interface Measured {
  pokemon: boolean;    // the Pokémon played is one the plan was measured with
  map: boolean;
  tier: boolean;
  gameBuild: boolean;  // the game build of the copy
  account: boolean;    // the unlocked preset with the plan's whole setup (its archive, its build plan, every one of its run boosts)
  target: boolean;     // no target: the plan's own build
  route: boolean;      // the package's route planner on the route maps (the runner, and an engine without an app `route`)
}
```

The rule reads the plan's own data (`plan.measured` and `plan.account` in the repository's `src/player/plan.ts`), so
a later plan measured on another setup says so itself. `measuredFor(setup)` is exported and computes it:

```ts
interface Setup {
  pokemon: number; map: string; tier: number; gameBuild: string;
  account: 'preset' | 'given';                                   // the unlocked preset, or a player's own account
  setup: { archive?: string; buildPlan?: string; boosts: string[] };   // the setup before the run as played
  target: boolean;
  route: 'planner' | 'app';                                     // the package's route planner, or the app's own `route`
}
```

## plan-12 (this release)

Measured with: **Mewtwo (150), forest, tier 2, game build `mx2447m2` (0.10.46), the unlocked preset with the item archive
`stack-7`, the build plan `kit-1` and the run boosts Lucky Egg, Amulet Coin and Clover Sweet, no target, the
package's route planner.** Ranked rules, one run per game process, runs capped at 9000 s of the run's clock.

Ranked KOs (a run's KOs plus its Overtime bonus when cashed: what the leaderboard shows):

| Seeds | Runs | Median | Mean | p90 | Best |
|---|---|---|---|---|---|
| 1–30 (tuning) | 30 | 19,802,840 | 19,603,814 | 20,264,015 | 20,400,950 |
| 3000001–3000100 (the check set: nothing chosen on them) | 100 | 19,724,340 | 19,701,812 | 20,419,133 | 21,249,857 |
| the same, without its three seeds spent before plan-12 | 97 | 19,713,871 | 19,693,304 | 20,421,042 | 21,249,857 |
| the same, without its five spent seeds | 95 | 19,726,021 | 19,735,461 | 20,422,315 | 21,249,857 |

Five seeds of the check set are spent: a fault was diagnosed on them, so they no longer check anything. 3000002,
3000020 and 3000093 (plan-10's opening rift) were spent before plan-12; 3000004 and 3000063 (plan-12's wait in the
sanctuary) after it. Figures are given with and without them (docs/results.md, the note on seeds).

One run's ranked KOs vary from seed to seed, so a single run says little: compare setups over many seeds. The top of the game's leaderboard is 30 to 32 million; its 100th place
was about 17 million on 2026-11-29.

Everything else has no figures today: any other Pokémon, map, tier or game build; any player's own account; any target;
an engine given the app's own `route`.
