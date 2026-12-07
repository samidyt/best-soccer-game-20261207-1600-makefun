// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between six screens: title,
// countdown, play, goal, restart and full time, plus a pause overlay.
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and marks the page
// ready for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, startMatch, stepWorld } from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT,
  ACTION_SPRINT, createInput,
} from './input.js';
import {
  BUTTONS, SCREEN_COUNTDOWN, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PAUSED,
  SCREEN_PLAY, SCREEN_RESTART, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** Seconds of holding shoot for a full-power shot. */
const CHARGE_SECONDS = 0.9;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const difficultyParam = params.get('difficulty');
const difficultyKey = ['amateur', 'pro', 'legend'].includes(difficultyParam) ? difficultyParam : 'pro';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const debug = document.getElementById('debug');
const world = createWorld(createRandom(seed), difficultyKey);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let paused = false;
let charging = false;
let chargeTime = 0;
let shootWasHeld = false;
let best = readBest();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function inside(rect, mouse) {
  return mouse.x >= rect.x && mouse.x <= rect.x + rect.w && mouse.y >= rect.y && mouse.y <= rect.y + rect.h;
}

function drainEvents() {
  for (const event of world.events) {
    if (event.type === 'goal') {
      audio.goalCheer();
      audio.whistle(1);
    } else if (event.type === 'shoot') {
      audio.kick(event.power ?? 0.7);
    } else if (event.type === 'pass') {
      audio.pass();
    } else if (event.type === 'post') {
      audio.kick(0.9);
      audio.nearMiss();
    } else if (event.type === 'whistle') {
      audio.whistle(event.blasts ?? 1);
    } else if (event.type === 'fulltime') {
      const text = `Comets ${world.score.home}–${world.score.away} Arrows`;
      best = text;
      saveBest(text);
    }
  }
  world.events.length = 0;
}

function updateDebug() {
  if (!debug) return;
  debug.textContent = JSON.stringify({
    screen,
    phase: world.phase,
    clock: Math.round(world.clock * 10) / 10,
    scoreHome: world.score.home,
    scoreAway: world.score.away,
    ball: { x: Math.round(world.ball.x), y: Math.round(world.ball.y), z: Math.round(world.ball.z) },
    ballOwner: world.ball.owner ? `${world.ball.owner.team}#${world.ball.owner.num}` : null,
    controlled: world.controlled ? `#${world.controlled.num}` : null,
    shotsHome: world.stats.home.shots,
    shotsAway: world.stats.away.shots,
    possessionHome: Math.round(world.stats.home.possession),
    possessionAway: Math.round(world.stats.away.possession),
    difficulty: world.difficultyKey,
    muted: audio.isMuted(),
  });
  const live = screen === SCREEN_PLAY || screen === SCREEN_GOAL || screen === SCREEN_FULLTIME;
  status.textContent = live
    ? `Comets ${world.score.home}, Arrows ${world.score.away}, ${Math.floor(world.clock / 60)}:${String(Math.floor(world.clock % 60)).padStart(2, '0')}`
    : 'Stadium Strikers: five-a-side football';
}

function paint() {
  renderer.draw(world, paused && screen !== SCREEN_TITLE ? SCREEN_PAUSED : screen, {
    muted: audio.isMuted(),
    best,
    difficultyKey: world.difficultyKey,
  });
  updateDebug();
}

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  let painted = 0;
  function paintShot() {
    paint();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else {
      document.documentElement.dataset.shotReady = 'true';
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paintShot);
}

function titleClick() {
  const mouse = input.mouse();
  if (!mouse.clicked) return false;
  for (const [key, rect] of Object.entries(BUTTONS.title)) {
    if (!inside(rect, mouse)) continue;
    if (key === 'start') {
      audio.unlock();
      audio.click();
      startMatch(world);
      screen = SCREEN_COUNTDOWN;
      return true;
    }
    world.reset(key);
    audio.click();
    return true;
  }
  return false;
}

function fullTimeClick() {
  const mouse = input.mouse();
  if (!mouse.clicked) return false;
  if (inside(BUTTONS.fulltime.again, mouse)) {
    audio.click();
    startMatch(world);
    screen = SCREEN_COUNTDOWN;
    return true;
  }
  return false;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - (frame.last ?? now)) / 1000 || 0, MAX_FRAME);
  frame.last = now;

  if (input.pressed(ACTION_MUTE)) audio.toggleMute();

  if (screen === SCREEN_TITLE) {
    if (input.pressed(ACTION_CONFIRM) || input.pressed(ACTION_PASS)) {
      audio.unlock();
      audio.click();
      startMatch(world);
      screen = SCREEN_COUNTDOWN;
    } else {
      titleClick();
    }
    paint();
    input.endFrame();
    return;
  }

  if (screen === SCREEN_FULLTIME) {
    if (input.pressed(ACTION_CONFIRM) || input.pressed(ACTION_PASS)) {
      audio.click();
      startMatch(world);
      screen = SCREEN_COUNTDOWN;
    } else {
      fullTimeClick();
    }
    paint();
    input.endFrame();
    return;
  }

  if (input.pressed(ACTION_PAUSE) && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN || screen === SCREEN_RESTART)) {
    paused = !paused;
    audio.click();
  }
  if (paused) {
    paint();
    input.endFrame();
    return;
  }

  // Shooting: hold to charge, release to shoot. Charging only counts while
  // the controlled player actually has the ball. The release is read from
  // the previous frame's charging state, before this frame can clear it.
  const shootHeld = input.held(ACTION_SHOOT);
  const hasBall = world.ball.owner === world.controlled;
  const shootReleased = shootWasHeld && !shootHeld && charging;
  shootWasHeld = shootHeld;
  if (input.pressed(ACTION_SHOOT) && hasBall) {
    charging = true;
    chargeTime = 0;
  }
  if (charging) {
    if (!shootHeld || !hasBall) charging = false;
    else chargeTime = Math.min(chargeTime + dt, CHARGE_SECONDS);
  }

  const control = {
    move: input.moveDirection(),
    sprint: input.held(ACTION_SPRINT),
    passPressed: input.pressed(ACTION_PASS),
    shootPressed: false,
    shootReleased,
    charge: chargeTime / CHARGE_SECONDS,
  };

  // Fixed-step catch-up: the match never depends on the display's rate.
  frame.acc = (frame.acc ?? 0) + dt;
  let steps = 0;
  while (frame.acc >= STEP && steps < 8) {
    stepWorld(world, STEP, control);
    control.passPressed = false;
    control.shootReleased = false;
    frame.acc -= STEP;
    steps += 1;
  }
  if (steps === 8) frame.acc = 0;

  // The screen follows the match, except the title and full-time screens,
  // which the click handlers above own.
  if (world.phase === 'countdown') screen = SCREEN_COUNTDOWN;
  else if (world.phase === 'play') screen = SCREEN_PLAY;
  else if (world.phase === 'goal') screen = SCREEN_GOAL;
  else if (world.phase === 'restart') screen = SCREEN_RESTART;
  else if (world.phase === 'fulltime') screen = SCREEN_FULLTIME;

  drainEvents();
  audio.setCrowd(screen === SCREEN_PLAY ? 0.05 : 0.02);
  paint();
  input.endFrame();
}

if (shot) {
  runShot(shot);
} else {
  paint();
  requestAnimationFrame(frame);
}
