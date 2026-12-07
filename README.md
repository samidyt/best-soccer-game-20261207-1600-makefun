# Stadium Strikers

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/samidyt/best-soccer-game-20261207-1600-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/samidyt/best-soccer-game-20261207-1600-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Five-a-side football in a desktop browser — no build step, no network, no
files beyond this repo. You are the **Crimson Comets** (red) against the
**Azure Arrows** (blue, AI). One 3-minute match; most goals wins.

## How to play

Serve it locally with `node serve.ts`, then open http://localhost:8080.

- **Move:** WASD or arrow keys. The gold ring marks the player you control;
  it switches to whoever is nearest the ball when you are defending.
- **Pass:** J or Space.
- **Shoot:** hold K or X to charge, release to shoot — a fuller charge is a
  harder, rising shot.
- **Sprint:** hold Shift. Sprinting drains the stamina bar under your
  player; ease off to recover it.
- **Pause:** P. **Mute:** M.
- **Difficulty:** pick Amateur, Pro or Legend on the title screen (or press
  1 / 2 / 3), then Space or KICK OFF.

## What is in the game

- Full match flow: kick-off, goals, throw-ins, corners, goal kicks, keeper
  saves, and a full-time screen with match stats and a Play Again button.
- Keepers who read the shot and dive at where the ball will cross the line
  (and sometimes guess wrong), defenders who press and tackle the ball
  loose, and team-mates who make runs and take passes.
- Synthesised crowd noise, whistles and kicks (WebAudio — no audio files),
  an event feed, and a live scoreboard with the match clock.
- Screenshot scenes at `?shot=start|play|goal|end&seed=7` simulate the real
  rules forward with both teams on AI autopilot.

## Layout

- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` — tiny static server for local play.
- `game/index.html` + `game/src/` — the game, plain ES modules, no library:
  `config.js` (tuning, teams, difficulty), `world.js` (match, clock, goals,
  restarts, stats), `physics.js` (ball flight, dribble, tackle, posts, goal
  line), `ai.js` (team shape, pressing, keeper, carrier decisions),
  `render.js` (stadium, pitch, players, HUD, screens), `audio.js`
  (synthesised sounds), `input.js` (keyboard and mouse), `shots.js`
  (screenshot scenes), `main.js` (boot and fixed-step loop), `random.js`
  (seeded RNG).
- `screenshots/` — four real renders of the game, 1280x720 JPEG.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
