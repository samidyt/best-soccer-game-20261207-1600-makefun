// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by the same AI that plays the away team — the human side is autopiloted too
// — so every frame is what a real match looks like, and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { startMatch, stepWorld } from './world.js';
import { decidePlayer } from './ai.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;
const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 320;
const GOAL_HOLD_SECONDS = 1.1;

/** Drive the controlled player with the AI, as if a human were playing. */
function autopilotControl(world) {
  const controlled = world.controlled;
  if (!controlled) return { move: { x: 0, y: 0 }, sprint: false, passPressed: false, shootPressed: false, shootReleased: false, charge: 0 };
  const decision = decidePlayer(controlled, world, SAMPLE);
  const speed = Math.hypot(decision.vx, decision.vy);
  const move = speed > 1 ? { x: decision.vx / speed, y: decision.vy / speed } : { x: 0, y: 0 };
  return {
    move,
    sprint: false,
    passPressed: decision.action === 'pass',
    shootPressed: false,
    shootReleased: decision.action === 'shoot',
    charge: 0.7,
  };
}

function stepMatch(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase === 'fulltime') break;
    stepWorld(world, SAMPLE, autopilotControl(world));
  }
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset(world.difficultyKey);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    startMatch(world);
    stepMatch(world, START_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'play') {
    startMatch(world);
    stepMatch(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    startMatch(world);
    const limit = Math.floor(GOAL_LIMIT_SECONDS / SAMPLE);
    for (let i = 0; i < limit; i += 1) {
      if (world.phase === 'goal') break;
      if (world.phase === 'fulltime') break;
      stepWorld(world, SAMPLE, autopilotControl(world));
    }
    if (world.phase === 'goal') {
      // Hold the celebration mid-banner: the crowd, the score, the moment.
      const hold = Math.floor(GOAL_HOLD_SECONDS / SAMPLE);
      for (let i = 0; i < hold; i += 1) stepWorld(world, SAMPLE, autopilotControl(world));
      return { screen: SCREEN_GOAL };
    }
    return { screen: SCREEN_PLAY };
  }
  // end: play the whole match out to the final whistle.
  startMatch(world);
  const limit = Math.floor(END_LIMIT_SECONDS / SAMPLE);
  for (let i = 0; i < limit; i += 1) {
    if (world.phase === 'fulltime') break;
    stepWorld(world, SAMPLE, autopilotControl(world));
  }
  return { screen: world.phase === 'fulltime' ? SCREEN_FULLTIME : SCREEN_PLAY };
}
