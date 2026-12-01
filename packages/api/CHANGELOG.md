# Changelog

## 0.1.0 (2026-12-01)

The first release.

- **Plan:** `plan-12`. Measured on Mewtwo, forest, tier 2, game build `mx2447m2` (0.10.46), the unlocked preset with
  the item archive `stack-7`, the build plan `kit-1` and three run boosts, the game's own route. Ranked KOs on the 100
  development seeds 3000001–3000100 (checked once, nothing chosen on them): median 19,724,340, mean 19,701,812,
  p90 20,419,133, best 21,249,857 (docs/api/measured.md).
- **Interface:** `prepare`, `createEngine`, `createRunner`, `measuredFor`, `ApiError` with 11 codes,
  `PROFILE_FIELDS_READ`, `MODES`, `DEFAULT_MAX_GAME_TIME`, `API_VERSION`, and their types (docs/api/).
- **Inputs:** a player's own account (the game's `GET /profile` object) or the unlocked preset; a target build from a
  leaderboard run record or the game's build code; the mode `ranked-kos`.
