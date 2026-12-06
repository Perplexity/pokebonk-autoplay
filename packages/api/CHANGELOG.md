# Changelog

## 0.5.0 (2026-12-06)

The account's settings before a run, for an app. Play does not change.

- **New (interface):** `engine.setupFor({ findable })` returns a `RunSetup`: the item archive, the build plan and the
  run boosts the player sets in a player's own account before a run, the same the runner gives the game
  (docs/api/inputs.md#setting-the-account-up-in-an-app). `findable` is the list of item keys the app's game counts in
  the account's pool. New types `RunSetup` and `SetupInput`. Nothing else changes: an engine without the call plays
  as in 0.4.0, and the plan is still `plan-14`.

## 0.4.0 (2026-12-06)

A new plan: the interface does not change.

- **Plan:** `plan-14`: plan-13 with Overtime cashed under 5 % of the HP bar (`cashHp` 0.05; plan-13 cashed under
  30 %). Measured as plan-13 was (docs/api/measured.md). Ranked KOs on the check set 3000001–3000100 (nothing chosen on
  them): over all 100 seeds, median 20,560,539, mean 20,518,665, p90 21,458,762, best 23,003,722; over the 95 not spent,
  median 20,566,442, mean 20,566,973, p90 21,467,534, best 23,003,722. Higher than plan-13 on 75 of the 100 seeds and
  lower on 1.

## 0.3.0 (2026-12-04)

A new plan: the interface does not change.

- **Plan:** `plan-13`: plan-12 with Overtime never cashed on the tide alone (`cashDrain` 0). It is cashed on the HP
  bar (under 30 %), a spent Max Revive or after round 24; plan-12 also cashed once the tide took a whole bar a second,
  however full the bar. Measured as plan-12 was (docs/api/measured.md). Ranked KOs on the check set 3000001–3000100
  (nothing chosen on them): over all 100 seeds, median 20,418,188, mean 20,334,241, p90 21,311,562, best 22,888,802;
  over the 95 not spent, median 20,418,497, mean 20,376,922, p90 21,289,237, best 22,888,802. Higher than plan-12 on
  87 of the 100 seeds and lower on none.

## 0.2.0 (2026-12-02)

The engine plans its own routes. The first published release (0.1.0 was built but never published).

- **Breaking (interface):** the observation takes the route map (`observation.map`, docs/api/observation.md#the-route-map):
  the ground and what blocks a walker over the whole map, sent whole when it changes and by its `id` when a map sent
  before comes back. An engine without the `route` option plans on it with the planner the plan's figures were
  measured with, so an app gives only the game's state and `meta.measured.route` is true. `route` stays, for an app
  that plans its own routes. A new error code, `MAP_INVALID` (12 codes). `snapshot.player` has `rawX` and `rawZ` (the
  position unrounded, where a route starts). `Setup.route` is `planner` or `app` (was `game`, `app` or `none`).
- **The runner** feeds its engine the route maps the same way (`routeMapFeed`), and its step events carry them.
- **Plan:** `plan-12`, play unchanged: the route planner moved out of the game page into `src/observations/route.ts`
  and gives the same routes (docs/api/measured.md has the figures, as in 0.1.0).

## 0.1.0 (2026-12-01)

The first release.

- **Plan:** `plan-12`. Measured on Mewtwo, forest, tier 2, game build `mx2447m2` (0.10.46), the unlocked preset with
  the item archive `stack-7`, the build plan `kit-1` and three run boosts, the game's own route. Ranked KOs on the check set
  3000001–3000100 (nothing chosen on them): over all 100 seeds, median 19,724,340, mean 19,701,812, p90 20,419,133,
  best 21,249,857; over the 95 not spent, median 19,726,021, mean 19,735,461, p90 20,422,315, best 21,249,857. Five
  seeds of the set were spent on diagnoses, three of them before plan-12 (docs/api/measured.md).
- **Interface:** `prepare`, `createEngine`, `createRunner`, `measuredFor`, `ApiError` with 11 codes,
  `PROFILE_FIELDS_READ`, `MODES`, `DEFAULT_MAX_GAME_TIME`, `API_VERSION`, and their types (docs/api/).
- **Inputs:** a player's own account (the game's `GET /profile` object) or the unlocked preset; a target build from a
  leaderboard run record or the game's build code; the mode `ranked-kos`.
