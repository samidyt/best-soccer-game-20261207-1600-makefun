// Stadium Strikers — screenshot scenes (?shot=start|play|goal|end&seed=N).
// Each scene is the real match simulated forward with both teams on AI
// autopilot, deterministic for a given seed. The scene searches nearby
// seeds until the match produces the shot it needs (a 1-0 lead in open
// play, a goal banner, or a 3-3 full-time draw), so the pictures always
// show real play under the real rules.

import { createMatch, startMatch, update } from './world.js';

const STEP = 1 / 60;

function freshAutopilot(seed) {
  const state = createMatch(seed, 'pro');
  state.autopilot = true;
  startMatch(state);
  return state;
}

function stepUntil(state, cond, maxSteps) {
  for (let i = 0; i < maxSteps; i++) {
    update(state, null, STEP);
    if (cond(state)) return true;
  }
  return false;
}

// Kick-off, 0-0, ball live at the centre spot.
function sceneStart(seed) {
  const state = freshAutopilot(seed);
  state.phase = 'play';
  state.countdown = 0;
  return state;
}

// Simulate matches from nearby seeds until one satisfies `cond`.
function sceneUntil(seed, cond, maxTries) {
  for (let t = 0; t < maxTries; t++) {
    const state = freshAutopilot(seed + t);
    if (stepUntil(state, cond, 24000)) return state;
  }
  // Fallback so a picture still renders even if no seed cooperated.
  return freshAutopilot(seed);
}

export function runShotScene(params) {
  const shot = params.get('shot') || 'start';
  const seed = Number(params.get('seed') || 7) || 7;
  if (shot === 'play') {
    return sceneUntil(seed, (s) => s.scoreH === 1 && s.scoreA === 0
      && s.phase === 'play' && s.time - s.lastGoalTime > 2, 80);
  }
  if (shot === 'goal') {
    return sceneUntil(seed, (s) => s.scoreH === 1 && s.scoreA === 0 && s.phase === 'goal'
      && s.lastScorer === 'home', 80);
  }
  if (shot === 'end') {
    return sceneUntil(seed, (s) => s.phase === 'fulltime'
      && s.scoreH === 3 && s.scoreA === 3, 200);
  }
  return sceneStart(seed);
}
