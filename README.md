# STARLIGHT VOYAGE

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/nimble-ibis-68/starlight-voyage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/nimble-ibis-68/starlight-voyage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete 2D space exploration game that plays offline in a desktop browser from static files. Pilot the survey ship **SS Lantern** across a seeded star sector, scan planets, ruins and anomalies, and make every light-year count: thrust burns fuel, the star-date clock never stops, and the richest finds sit in the far, storm-haunted outer ring.

## How to play

- **Fly:** WASD / arrow keys thrust (the ship drifts — plan your burns). Click a planet to set it as your nav target and let the autopilot fly you there.
- **Scan:** get close to a body and press **Space** (or click it) to scan. Scanning reveals resources and events, and writes the find into the discovery log.
- **Decide:** inner-ring worlds are safe but poor; the outer ring hides rich ore worlds, an ancient relic (one free warp jump) and a fuel depot — but also dense asteroid belts and an ion storm that eats hull.
- **Finish:** collect **100 survey points**, then dock at the home station to complete the mission before the star-date timer runs out. Hull at zero, or fuel at zero, ends the run early.
- **Keys:** P / Esc pause, M mute, J warp (once, after the relic is found).

## Scoring

Survey points + remaining fuel and time bonuses − hull damage. Your best score is kept in the browser.

## Run it locally

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no cookies. Sound is synthesized with WebAudio; there are no audio files.

## Files

- `game/` — the playable game (plain HTML + ES modules under `game/src/`)
- `screenshots/` — four real renders of the game's own code
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun library, copied from the kit unchanged

Built for the [make.fun bounty “Make the best space exploration game”](https://make.fun/bounty/best-space-exploration-game-20261204-1200) (`best-space-exploration-game-20261204-1200`).
