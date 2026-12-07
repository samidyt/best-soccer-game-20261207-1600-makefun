// Stadium Strikers — boot and fixed-step game loop.
// Builds the match, turns raw keyboard/mouse input into per-step actions,
// drains match events into sound, and draws every frame. In screenshot mode
// (?shot=...) the match is already simulated by shots.js and the loop only
// renders the frozen scene and flags it ready.

import { DIFFICULTY, PLAY_AGAIN_BUTTON, TITLE_BUTTONS, TITLE_START_BUTTON, TUNING } from './config.js';
import { createMatch, startMatch, toDebug, update } from './world.js';
import { draw } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { runShotScene } from './shots.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const debugEl = document.getElementById('debug');
const params = new URLSearchParams(location.search);
const audio = createAudio();
const input = createInput(canvas);

let state;
let shotMode = false;
if (params.has('shot')) {
  state = runShotScene(params);
  shotMode = true;
} else {
  state = createMatch(7, 'pro');
}

window.addEventListener('keydown', () => audio.ensure());
window.addEventListener('pointerdown', () => audio.ensure());

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function setDifficulty(key) {
  state.difficulty = key;
  state.diff = DIFFICULTY[key];
}

function handleClicks(clicks) {
  for (const c of clicks) {
    if (state.screen === 'title') {
      for (const b of TITLE_BUTTONS) {
        if (inRect(c.x, c.y, b)) setDifficulty(b.key);
      }
      if (inRect(c.x, c.y, TITLE_START_BUTTON)) startMatch(state);
    } else if (state.phase === 'fulltime') {
      if (inRect(c.x, c.y, PLAY_AGAIN_BUTTON)) startMatch(state);
    }
  }
}

function drainEvents() {
  for (const e of state.events) {
    if (e.type === 'goal') {
      audio.cheer();
      audio.whistle('goal');
    } else if (e.type === 'whistle') {
      audio.whistle(e.kind);
    } else if (e.type === 'kick') {
      audio.kick(e.power || 0.5);
    } else if (e.type === 'pass') {
      audio.pass();
    } else if (e.type === 'tackle' || e.type === 'block' || e.type === 'post' || e.type === 'save') {
      audio.thud();
    }
  }
  state.events.length = 0;
  audio.setMuted(state.muted);
}

function updateDebug() {
  debugEl.textContent = JSON.stringify(toDebug(state));
}

let last = performance.now();
let acc = 0;
let shotReadySet = false;

function frame(now) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (shotMode) {
    draw(state, ctx);
    updateDebug();
    if (!shotReadySet) {
      document.documentElement.dataset.shotReady = 'true';
      shotReadySet = true;
    }
    return;
  }

  const edges = input.consumeEdges();
  handleClicks(input.consumeClicks());

  if (state.screen === 'title') {
    if (edges.diff1) setDifficulty('amateur');
    if (edges.diff2) setDifficulty('pro');
    if (edges.diff3) setDifficulty('legend');
    if (edges.start) startMatch(state);
  } else if (state.phase === 'fulltime') {
    if (edges.start) startMatch(state);
  }

  // Shot charging: hold K/X while the controlled player has the ball.
  // The release is read before any reset, or the charge would be lost.
  const controlled = state.players[state.controlled];
  const canCharge = state.screen === 'game' && state.phase === 'play'
    && !state.paused && state.ball.owner === controlled;
  let shootPower = null;
  if (edges.shootReleased && canCharge && state.charge > 0.03) {
    shootPower = Math.max(0.15, state.charge);
    state.charge = 0;
    state.charging = false;
  } else if (canCharge && input.shootHeld()) {
    state.charging = true;
    state.charge = Math.min(1, state.charge + frameDt / TUNING.chargeSeconds);
  } else {
    state.charging = false;
    if (!input.shootHeld()) state.charge = 0;
  }

  acc += frameDt;
  let n = 0;
  let first = true;
  while (acc >= STEP && n < 5) {
    const axes = input.axes();
    update(state, {
      mx: axes.x,
      my: axes.y,
      sprint: input.sprinting(),
      pass: first && edges.pass,
      shootPower: first ? shootPower : null,
      togglePause: first && edges.pause,
      toggleMute: first && edges.mute,
    }, STEP);
    drainEvents();
    acc -= STEP;
    n += 1;
    first = false;
  }
  if (n === 5) acc = 0;

  draw(state, ctx);
  updateDebug();
}

requestAnimationFrame(frame);
