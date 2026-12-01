# Changelog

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
