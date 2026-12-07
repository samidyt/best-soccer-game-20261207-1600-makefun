// Stadium Strikers — the match: clock, goals, restarts, full time, stats.
// Owns the state object and the fixed-step update. Rendering, sound and
// input live in their own modules; the AI lives in ai.js.

import {
  COUNTDOWN_SECONDS,
  DIFFICULTY,
  FORMATION,
  GOAL_BANNER_SECONDS,
  MATCH_SECONDS,
  PITCH_H,
  PITCH_W,
  RESTART_SECONDS,
  TEAMS,
  TUNING,
} from './config.js';
import { createRng } from './random.js';
import {
  ballSpeed,
  clamp,
  dist,
  glueBallToCarrier,
  kickBall,
  stepBall,
  tryTackles,
  tryTrap,
} from './physics.js';
import { updateAI } from './ai.js';

function makePlayer(team, idx, role, x, y) {
  return {
    team,
    idx,
    role,
    num: idx + 1,
    x,
    y,
    vx: 0,
    vy: 0,
    fx: team === 'home' ? 1 : -1, // facing: toward the goal they attack
    fy: 0,
    stamina: TUNING.staminaMin,
    gassed: false,
    tackleCd: 0,
    noTrapUntil: 0,
    moveX: 0,
    moveY: 0,
    wantSprint: false,
    wantPass: null,
    wantShoot: 0,
    diveX: 0,
    diveY: 0,
    diveT: 0,
    thinkT: 0,
    anchorX: x,
    anchorY: y,
  };
}

export function createMatch(seed, difficultyKey) {
  const diff = DIFFICULTY[difficultyKey] || DIFFICULTY.pro;
  const state = {
    seed,
    rng: createRng(seed),
    difficulty: diff.key,
    diff,
    screen: 'title',
    phase: 'title',
    paused: false,
    muted: false,
    autopilot: false,
    tackleGraceUntil: 0,
    time: 0,
    clock: MATCH_SECONDS,
    countdown: 0,
    bannerT: 0,
    restartT: 0,
    restartKind: null,
    scoreH: 0,
    scoreA: 0,
    kickoffTeam: 'home',
    lastScorer: null,
    lastGoalTime: -100,
    controlled: 4,
    charge: 0,
    charging: false,
    stats: {
      shotsH: 0, shotsA: 0, onTargetH: 0, onTargetA: 0,
      savesH: 0, savesA: 0, passesH: 0, passesA: 0,
      cornersH: 0, cornersA: 0, possH: 0, possA: 0,
    },
    players: [],
    ball: {
      x: PITCH_W / 2, y: PITCH_H / 2, z: 0,
      vx: 0, vy: 0, vz: 0,
      owner: null, lastTouch: 'home', kickedBy: null,
      passTarget: null, shot: false, shotTeam: null,
    },
    feed: [],
    events: [],
  };
  for (let i = 0; i < 5; i++) {
    const f = FORMATION[i];
    state.players.push(makePlayer('home', i, f.role, f.x, f.y));
    state.players.push(makePlayer('away', i + 5, f.role, PITCH_W - f.x, f.y));
  }
  // Players are interleaved home/away above; re-sort so home is 0-4.
  state.players.sort((a, b) => (a.team === b.team ? a.idx - b.idx : a.team === 'home' ? -1 : 1));
  state.players.forEach((p, i) => { p.idx = i; });
  resetPositions(state, 'home');
  addFeed(state, 'Crimson Comets vs Azure Arrows — pick a difficulty and kick off');
  return state;
}

export function resetPositions(state, kickoffTeam) {
  for (const p of state.players) {
    const f = FORMATION[p.idx % 5];
    p.x = p.team === 'home' ? f.x : PITCH_W - f.x;
    p.y = f.y;
    p.vx = 0;
    p.vy = 0;
    p.fx = p.team === 'home' ? 1 : -1;
    p.fy = 0;
    p.diveT = 0;
    p.wantPass = null;
    p.wantShoot = 0;
    p.stamina = TUNING.staminaMin;
    p.gassed = false;
  }
  // The kick-off taker stands beside the ball at the centre spot.
  const taker = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  taker.x = PITCH_W / 2 + (kickoffTeam === 'home' ? -16 : 16);
  taker.y = PITCH_H / 2;
  const ball = state.ball;
  ball.x = PITCH_W / 2;
  ball.y = PITCH_H / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = taker;
  ball.lastTouch = kickoffTeam;
  ball.kickedBy = null;
  ball.passTarget = null;
  ball.shot = false;
  state.controlled = kickoffTeam === 'home' ? taker.idx : 3;
}

export function startMatch(state) {
  state.scoreH = 0;
  state.scoreA = 0;
  state.clock = MATCH_SECONDS;
  state.kickoffTeam = 'home';
  state.lastScorer = null;
  state.lastGoalTime = -100;
  state.charge = 0;
  state.charging = false;
  state.paused = false;
  state.stats = {
    shotsH: 0, shotsA: 0, onTargetH: 0, onTargetA: 0,
    savesH: 0, savesA: 0, passesH: 0, passesA: 0,
    cornersH: 0, cornersA: 0, possH: 0, possA: 0,
  };
  state.feed = [];
  resetPositions(state, 'home');
  state.screen = 'game';
  state.phase = 'countdown';
  state.countdown = COUNTDOWN_SECONDS;
  addFeed(state, 'Kick-off — Crimson Comets');
  state.events.push({ type: 'whistle', kind: 'short' });
}

export function addFeed(state, text) {
  state.feed.push({ text, t: state.time });
  if (state.feed.length > 6) state.feed.shift();
}

export function clockText(state) {
  const s = Math.max(0, Math.ceil(state.clock));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function teamName(team) {
  return TEAMS[team].name;
}

function goalScored(state, team, x, y) {
  if (team === 'home') state.scoreH += 1;
  else state.scoreA += 1;
  state.lastScorer = team;
  state.lastGoalTime = state.time;
  state.phase = 'goal';
  state.bannerT = GOAL_BANNER_SECONDS;
  state.kickoffTeam = team === 'home' ? 'away' : 'home';
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = null;
  addFeed(state, `GOAL! ${teamName(team)} — ${state.scoreH}-${state.scoreA}`);
  state.events.push({ type: 'goal', team });
}

function startRestart(state, kind, team, x, y) {
  state.phase = 'restart';
  state.restartKind = kind;
  state.restartT = kind === 'corner' ? 1.2 : RESTART_SECONDS;
  const ball = state.ball;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.shot = false;
  ball.lastTouch = team;
  if (kind === 'throwin') {
    const spotY = y <= 0 ? 12 : PITCH_H - 12;
    const taker = nearestOutfielder(state, team, x, spotY);
    ball.x = clamp(x, 30, PITCH_W - 30);
    ball.y = spotY;
    ball.owner = taker;
    addFeed(state, `Throw-in — ${teamName(team)}`);
  } else if (kind === 'corner') {
    const cx = x <= 0 ? 16 : PITCH_W - 16;
    const cy = y < PITCH_H / 2 ? 16 : PITCH_H - 16;
    const taker = nearestOutfielder(state, team, cx, cy);
    ball.x = cx;
    ball.y = cy;
    ball.owner = taker;
    if (team === 'home') state.stats.cornersH += 1;
    else state.stats.cornersA += 1;
    addFeed(state, `Corner — ${teamName(team)}`);
  } else {
    // Goal kick: the keeper takes it from inside the box.
    const keeper = state.players.find((p) => p.team === team && p.role === 'GK');
    ball.x = team === 'home' ? 78 : PITCH_W - 78;
    ball.y = PITCH_H / 2;
    ball.owner = keeper;
    addFeed(state, `Goal kick — ${teamName(team)}`);
  }
  state.events.push({ type: 'whistle', kind: 'short' });
}

function nearestOutfielder(state, team, x, y) {
  let best = null;
  let bd = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best || state.players.find((p) => p.team === team);
}

function endMatch(state) {
  state.clock = 0;
  state.phase = 'fulltime';
  const result = state.scoreH === state.scoreA
    ? 'DRAW'
    : state.scoreH > state.scoreA ? 'COMETS WIN' : 'ARROWS WIN';
  addFeed(state, `Full time — ${state.scoreH}-${state.scoreA} (${result})`);
  state.events.push({ type: 'whistle', kind: 'fulltime' });
}

// Pick the best team-mate to pass to, favouring the direction the passer is
// aiming (or moving), forward runs, and team-mates with space around them.
export function issuePass(state, player, aimX, aimY) {
  const ball = state.ball;
  if (ball.owner !== player) return false;
  const gx = player.team === 'home' ? PITCH_W : 0;
  let aimDx = aimX;
  let aimDy = aimY;
  const aimLen = Math.hypot(aimDx, aimDy) || 1;
  aimDx /= aimLen;
  aimDy /= aimLen;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 40) continue;
    const dirScore = (dx / d) * aimDx + (dy / d) * aimDy;
    const forward = ((mate.x - player.x) * (gx > player.x ? 1 : -1)) / 260;
    let nearestOpp = Infinity;
    for (const opp of state.players) {
      if (opp.team === player.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, mate.x, mate.y));
    }
    const openness = clamp(nearestOpp / 150, 0, 1);
    const score = dirScore * 2 + forward * 1.1 + openness * 1.4 - d * 0.0012
      + (mate.role === 'GK' ? -2.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  const leadX = best.x + best.vx * 0.3;
  const leadY = best.y + best.vy * 0.3;
  kickBall(ball, player.x, player.y, leadX, leadY, TUNING.passSpeed, 0, state.time, player);
  ball.passTarget = best;
  if (player.team === 'home') state.stats.passesH += 1;
  else state.stats.passesA += 1;
  state.events.push({ type: 'pass' });
  return true;
}

// Shoot at goal. `power` is 0..1 from the charge. Aim spreads with distance
// and power, so long hopeful shots miss more often than close ones.
export function issueShoot(state, player, power) {
  const ball = state.ball;
  if (ball.owner !== player) return false;
  const p = clamp(power, 0.15, 1);
  const goalX = player.team === 'home' ? PITCH_W : 0;
  const cy = PITCH_H / 2;
  const d = dist(player.x, player.y, goalX, cy);
  const speed = TUNING.shotBaseSpeed + p * TUNING.shotExtraSpeed;
  const lift = 12 + p * 46;
  // Long hopeful shots spray wider than close ones.
  const rangeFactor = d > 400 ? 1.5 : 1;
  const spread = state.rng.gauss() * (18 + d * 0.09) * (0.7 + p * 0.8) * rangeFactor;
  const aimY = cy + spread;
  if (player.team === 'home') {
    state.stats.shotsH += 1;
    if (Math.abs(aimY - cy) < 85) state.stats.onTargetH += 1;
  } else {
    state.stats.shotsA += 1;
    if (Math.abs(aimY - cy) < 85) state.stats.onTargetA += 1;
  }
  kickBall(ball, player.x, player.y, goalX, aimY, speed, lift, state.time, player);
  ball.shot = true;
  ball.shotTeam = player.team;
  state.events.push({ type: 'kick', power: p });
  return true;
}

function autoSwitch(state) {
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 'home') {
    state.controlled = ball.owner.idx;
    return;
  }
  // Defending, or the ball is loose: control the nearest outfielder.
  let best = null;
  let bd = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (best) state.controlled = best.idx;
}

function movePlayers(state, input, dt) {
  const controlled = state.players[state.controlled];
  for (const p of state.players) {
    let mx = 0;
    let my = 0;
    let sprint = false;
    if (p === controlled && input && !state.autopilot) {
      mx = input.mx || 0;
      my = input.my || 0;
      sprint = !!input.sprint;
    } else {
      mx = p.moveX || 0;
      my = p.moveY || 0;
      sprint = !!p.wantSprint;
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    // A diving keeper flies toward the predicted crossing point.
    if (p.diveT > 0) {
      const dx = p.diveX - p.x;
      const dy = p.diveY - p.y;
      const dd = Math.hypot(dx, dy) || 1;
      p.diveT -= dt;
      p.vx = (dx / dd) * 620;
      p.vy = (dy / dd) * 620;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.x = clamp(p.x, 16, PITCH_W - 16);
      p.y = clamp(p.y, 16, PITCH_H - 16);
      continue;
    }
    let speed = p.role === 'GK' ? TUNING.keeperSpeed : TUNING.walkSpeed;
    if (state.ball.owner === p) speed *= TUNING.carrySpeed;
    if (p.team === 'away') speed *= state.diff.aiSpeed;
    const wantsSprint = sprint && mag > 0.1 && !p.gassed;
    if (wantsSprint) {
      speed *= TUNING.sprintMult;
      p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
      if (p.stamina <= 0) p.gassed = true;
    } else {
      p.stamina = Math.min(TUNING.staminaMin, p.stamina + TUNING.staminaRegen * dt);
      if (p.gassed && p.stamina > 25) p.gassed = false;
    }
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x = clamp(p.x + p.vx * dt, 16, PITCH_W - 16);
    p.y = clamp(p.y + p.vy * dt, 16, PITCH_H - 16);
    if (mag > 0.1) {
      p.fx = mx / mag;
      p.fy = my / mag;
    }
  }
}

function consumeActions(state, input, dt) {
  const controlled = state.players[state.controlled];
  if (input && !state.autopilot) {
    if (input.pass) {
      issuePass(state, controlled, input.mx || controlled.fx, input.my || controlled.fy);
    }
    if (input.shootPower != null) {
      issueShoot(state, controlled, input.shootPower);
    }
  }
  for (const p of state.players) {
    if (p.wantPass) {
      const mate = p.wantPass;
      p.wantPass = null;
      if (state.ball.owner === p) {
        kickBall(state.ball, p.x, p.y, mate.x + mate.vx * 0.3, mate.y + mate.vy * 0.3,
          TUNING.passSpeed, 0, state.time, p);
        state.ball.passTarget = mate;
        if (p.team === 'home') state.stats.passesH += 1;
        else state.stats.passesA += 1;
        state.events.push({ type: 'pass' });
      }
    }
    if (p.wantShoot > 0) {
      const power = p.wantShoot;
      p.wantShoot = 0;
      if (state.ball.owner === p) issueShoot(state, p, power);
    }
  }
}

function handleTrap(state, trap) {
  if (!trap) return;
  if (trap.type === 'save') {
    const team = trap.player.team;
    if (team === 'home') state.stats.savesH += 1;
    else state.stats.savesA += 1;
    addFeed(state, `Save! ${teamName(team)} keeper holds on`);
    state.events.push({ type: 'save' });
  } else if (trap.type === 'block') {
    state.events.push({ type: 'block' });
  }
}

export function update(state, input, dt) {
  state.time += dt;

  if (input && input.toggleMute) state.muted = !state.muted;
  if (state.paused) {
    if (input && input.togglePause) state.paused = false;
    return;
  }
  if (input && input.togglePause) {
    if (state.phase === 'play' || state.phase === 'countdown' || state.phase === 'restart') {
      state.paused = true;
    }
    return;
  }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.ball.owner) glueBallToCarrier(state.ball, state.ball.owner);
    if (state.countdown <= 0) {
      state.phase = 'play';
      // Kick-off protection: the taker gets a beat to play the ball.
      state.tackleGraceUntil = state.time + 3.0;
      state.events.push({ type: 'whistle', kind: 'short' });
    }
    return;
  }
  if (state.phase === 'goal') {
    state.bannerT -= dt;
    if (state.bannerT <= 0) {
      resetPositions(state, state.kickoffTeam);
      state.phase = 'countdown';
      state.countdown = COUNTDOWN_SECONDS;
      addFeed(state, `Kick-off — ${teamName(state.kickoffTeam)}`);
    }
    return;
  }
  if (state.phase === 'restart') {
    state.restartT -= dt;
    if (state.ball.owner) glueBallToCarrier(state.ball, state.ball.owner);
    if (state.restartT <= 0) state.phase = 'play';
    return;
  }
  if (state.phase !== 'play') return;

  state.clock -= dt;
  if (state.clock <= 0) {
    endMatch(state);
    return;
  }

  updateAI(state, dt);
  movePlayers(state, input, dt);
  consumeActions(state, input, dt);

  const tackle = tryTackles(state);
  if (tackle) {
    addFeed(state, `${teamName(tackle.player.team)} win it back`);
    state.events.push({ type: 'tackle' });
  }

  // A keeper gets a chance to smother the ball just before it crosses the
  // line, not only on the steps after it has already gone in.
  handleTrap(state, tryTrap(state));

  const ballEvent = stepBall(state, dt);
  if (ballEvent) {
    if (ballEvent.type === 'goal') {
      goalScored(state, ballEvent.team, ballEvent.x, ballEvent.y);
      return;
    }
    if (ballEvent.type === 'post') state.events.push({ type: 'post' });
    else if (ballEvent.type === 'throwin') startRestart(state, 'throwin', ballEvent.team, ballEvent.x, ballEvent.y);
    else if (ballEvent.type === 'corner') startRestart(state, 'corner', ballEvent.team, ballEvent.x, ballEvent.y);
    else if (ballEvent.type === 'goalkick') startRestart(state, 'goalkick', ballEvent.team, ballEvent.x, ballEvent.y);
    return;
  }

  handleTrap(state, tryTrap(state));

  if (state.ball.owner) {
    if (state.ball.owner.team === 'home') state.stats.possH += dt;
    else state.stats.possA += dt;
  }
  autoSwitch(state);
}

export function toDebug(state) {
  const owner = state.ball.owner;
  return {
    screen: state.screen,
    phase: state.phase,
    scoreHome: state.scoreH,
    scoreAway: state.scoreA,
    clock: clockText(state),
    ball: `${Math.round(state.ball.x)},${Math.round(state.ball.y)}`,
    ballOwner: owner ? `${owner.team}-${owner.num}` : null,
    controlled: state.controlled,
    shotsHome: state.stats.shotsH,
    shotsAway: state.stats.shotsA,
    ballSpeed: Math.round(ballSpeed(state.ball)),
  };
}
