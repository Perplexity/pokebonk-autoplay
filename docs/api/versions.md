# Versions

Every response's `meta` names what answered it:

| Field | Example | What it is |
|---|---|---|
| `meta.api` | `0.1.0` | The package's version (`API_VERSION`). |
| `meta.plan` | `plan-12` | The player's plan: its rules and data. Each plan has its own figures ([measured.md](measured.md)). |
| `meta.gameBuild` | `mx2447m2` | The game build of the copy the engine or runner was made for (`GameHandle.build`). |
| `meta.mode` | `ranked-kos` | The mode. |

## The package's version (semver)

- **A new plan is a minor version** (0.1 → 0.2 …): play changes, the interface does not. Its figures are in the
  CHANGELOG and in [measured.md](measured.md).
- **A change to any input or output shape is a major version** (and, before 1.0, a minor version marked as breaking
  in the CHANGELOG).
- A fix that changes neither play nor a shape is a patch.

## Game builds

The package reads the game build of the app's own copy. This release was made and tested on **`mx2447m2` (0.10.46)**,
the build plan-12 was measured on. A copy of another build is played if its tables can be exported and its build-code
format is the same (then `meta.measured.gameBuild` is false); otherwise it is refused (`GAME_BUILD_UNKNOWN`,
[errors.md](errors.md)) and reading it takes a new release.

## Releases

Each release is a tarball attached to a GitHub release of the repository, tagged `api-v<version>`, with a CHANGELOG
entry naming its plan, its figures and any interface change (`packages/api/CHANGELOG.md`).
