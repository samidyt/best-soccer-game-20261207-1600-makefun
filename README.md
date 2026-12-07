# Stadium Strikers

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/samidyt/best-soccer-game-20261207-1600-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/samidyt/best-soccer-game-20261207-1600-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Five-a-side football in a desktop browser, from static files, no network.
You are the Crimson Comets; beat the Azure Arrows in one 3-minute match.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **WASD / Arrows** — move (the gold-ringed player is yours; control switches to whoever is nearest the ball when you defend)
- **J / Space** — pass to the most open teammate
- **K / X** — shoot; hold to charge for a rising, harder shot
- **Shift** — sprint (drains stamina, shown under your player)
- **P / Esc** — pause · **M** — mute

Pick a difficulty on the title screen — Amateur, Pro or Legend — then kick off.
Goals, throw-ins, corners and goal kicks all work; the crowd cheers, the
whistle blows, and full time brings the result and the match stats.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `game/index.html` + `game/src/` — the game itself, plain ES modules:
  - `config.js` — tuning, pitch, teams, difficulties
  - `world.js` — the match: kick-off, clock, goals, restarts, full time, stats
  - `physics.js` — ball flight, dribbling, tackling, kicks, posts, goal line
  - `ai.js` — team shape, pressing, keeper, carrier decisions, passing and shooting
  - `render.js` — stadium, pitch, players, ball, scoreboard, screens
  - `audio.js` — synthesised kicks, whistles and crowd (WebAudio, no files)
  - `input.js` — keyboard and mouse
  - `shots.js` — the screenshot scenes (`?shot=start|play|goal|end`)
  - `main.js` — boot and the fixed-step loop
- `screenshots/` — four real renders of the game's own code
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `shots.json` — the four screenshot scenes and their seeds

## Entry

Built for the [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600)
“Make the best soccer game” bounty. MIT licensed.
