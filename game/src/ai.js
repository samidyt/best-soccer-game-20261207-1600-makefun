// Stadium Strikers — team AI: shape, pressing, keeper, carrier decisions.
// The AI only sets movement targets and wants (wantPass / wantShoot); the
// world module executes them. It never imports the world, so there is no
// import cycle, and the same code drives the away side, the home side's
// team-mates, and both sides in autopilot screenshot mode.

import { GOAL_HALF, PITCH_H, PITCH_W, TUNING } from './config.js';
import { clamp, dist } from './physics.js';

function setMove(p, tx, ty, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 14) {
    p.moveX = 0;
    p.moveY = 0;
  } else {
    p.moveX = dx / d;
    p.moveY = dy / d;
  }
  p.wantSprint = !!sprint;
}

function formationAnchor(state, p) {
  const ball = state.ball;
  const dir = p.team === 'home' ? 1 : -1;
  const base = { x: p.anchorX, y: p.anchorY };
  // Anchors drift with the ball and push up when the team has it.
  const hasBall = ball.owner && ball.owner.team === p.team;
  const shift = hasBall ? 95 : -55;
  const ax = clamp(base.x + (ball.x - PITCH_W / 2) * 0.3 + shift * dir, 40, PITCH_W - 40);
  const ay = clamp(base.y + (ball.y - PITCH_H / 2) * 0.28, 40, PITCH_H - 40);
  return { x: ax, y: ay };
}

function nearestOpponent(state, p, maxD) {
  let best = null;
  let bd = maxD;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const d = dist(q.x, q.y, p.x, p.y);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

function bestPassTarget(state, p) {
  const gx = p.team === 'home' ? PITCH_W : 0;
  const dir = p.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== p.team || mate === p || mate.role === 'GK') continue;
    const d = dist(mate.x, mate.y, p.x, p.y);
    if (d < 50 || d > 520) continue;
    let nearestOpp = Infinity;
    for (const opp of state.players) {
      if (opp.team === p.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, mate.x, mate.y));
    }
    const score = ((mate.x - p.x) * dir) / 260 + clamp(nearestOpp / 150, 0, 1) * 1.5 - d * 0.001;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function decideCarrier(state, p) {
  const ball = state.ball;
  const oppGoalX = p.team === 'home' ? PITCH_W : 0;
  const cy = PITCH_H / 2;
  const dir = p.team === 'home' ? 1 : -1;
  const dGoal = dist(p.x, p.y, oppGoalX, cy);
  const rng = state.rng;
  const diff = state.diff;

  if (p.role === 'GK') {
    // A keeper with the ball plays it out to a defender, not upfield.
    const mate = bestPassTarget(state, p) || state.players.find((q) => q.team === p.team && q.role === 'DF');
    if (mate) p.wantPass = mate;
    setMove(p, p.x, p.y, false);
    return;
  }

  // Shoot when close, more often the closer and the better the difficulty.
  const shootChance = (dGoal < 150 ? 0.42 : 0.24) * diff.aiShot;
  if (dGoal < TUNING.shootRange && rng.chance(shootChance)) {
    p.wantShoot = 0.55 + rng.next() * 0.45;
    setMove(p, oppGoalX, cy, false);
    return;
  }

  // Pass when pressed, or sometimes just to keep the move flowing.
  const presser = nearestOpponent(state, p, 55);
  if (presser || (dGoal < 420 && rng.chance(0.14 * diff.aiPass))) {
    const mate = bestPassTarget(state, p);
    if (mate && rng.chance(0.55)) {
      p.wantPass = mate;
      setMove(p, p.x, p.y, false);
      return;
    }
  }

  // Otherwise dribble at goal down a lane, sprinting when there is space.
  if (p.lane === undefined) p.lane = rng.range(-150, 150);
  const ahead = nearestOpponent(state, p, 110);
  setMove(p, oppGoalX - dir * 30, clamp(cy + p.lane, 60, PITCH_H - 60), !ahead);
}

function decideKeeper(state, p) {
  const ball = state.ball;
  const myGoalX = p.team === 'home' ? 0 : PITCH_W;
  const cy = PITCH_H / 2;
  const dir = p.team === 'home' ? 1 : -1;
  if (ball.owner === p) {
    decideCarrier(state, p);
    return;
  }
  // A dribbler bearing down on goal: come off the line to meet them.
  const carrier = ball.owner;
  if (carrier && carrier.team !== p.team) {
    const dGoal = dist(carrier.x, carrier.y, myGoalX, cy);
    if (dGoal < 175) {
      setMove(p, (carrier.x + myGoalX) / 2, (carrier.y + cy) / 2, true);
      return;
    }
  }
  // Hold a spot on the line between the posts and the ball.
  const kx = myGoalX + dir * 44;
  const ky = clamp(cy + (ball.y - cy) * 0.38, cy - 110, cy + 110);
  setMove(p, kx, ky, false);
}

// Every frame: if a free ball is flying at the keeper's goal, dive at the
// point it will cross the line — with a read error, so keepers guess wrong
// sometimes instead of saving everything.
function trackKeeper(state, p) {
  if (p.role !== 'GK' || p.diveT > 0) return;
  const ball = state.ball;
  if (ball.owner) return;
  const myGoalX = p.team === 'home' ? 0 : PITCH_W;
  const cy = PITCH_H / 2;
  const toward = myGoalX === 0 ? ball.vx < -60 : ball.vx > 60;
  if (!toward) return;
  const t = (myGoalX - ball.x) / ball.vx;
  if (t <= 0 || t > 1.4) return;
  const crossY = ball.y + ball.vy * t;
  if (Math.abs(crossY - cy) > GOAL_HALF + 70) return;
  if (t < 0.9) {
    const err = state.rng.gauss() * 48 * (2 - state.diff.keeperSkill);
    p.diveX = myGoalX + (p.team === 'home' ? 14 : -14);
    p.diveY = clamp(crossY + err, cy - GOAL_HALF - 40, cy + GOAL_HALF + 40);
    p.diveT = 0.55;
    return;
  }
  // Still time: shuffle across to cover the predicted crossing point.
  const dir = p.team === 'home' ? 1 : -1;
  setMove(p, myGoalX + dir * 44, clamp(crossY, cy - 120, cy + 120), true);
}

function decide(state, p) {
  const ball = state.ball;
  if (ball.owner === p) {
    decideCarrier(state, p);
    return;
  }
  if (p.role === 'GK') {
    decideKeeper(state, p);
    return;
  }
  if (!ball.owner) {
    // Loose ball: the closest outfielders chase it, the rest hold shape.
    let rank = 0;
    for (const q of state.players) {
      if (q.team === p.team && q.role !== 'GK' && dist(q.x, q.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) rank += 1;
    }
    if (rank < 2) {
      setMove(p, ball.x + ball.vx * 0.2, ball.y + ball.vy * 0.2, true);
    } else {
      const a = formationAnchor(state, p);
      setMove(p, a.x, a.y, false);
    }
    return;
  }
  if (ball.owner.team === p.team) {
    // Our ball: support the carrier, one runner getting ahead of it.
    const a = formationAnchor(state, p);
    const carrier = ball.owner;
    const ahead = p.role === 'FW' || p.role === 'MF';
    const tx = ahead ? clamp(carrier.x + (p.team === 'home' ? 150 : -150), 60, PITCH_W - 60) : a.x;
    const ty = ahead ? clamp(carrier.y + (p.idx % 2 === 0 ? -120 : 120), 50, PITCH_H - 50) : a.y;
    setMove(p, tx, ty, false);
    return;
  }
  // Their ball: the nearest press, the rest drop into shape.
  let rank = 0;
  for (const q of state.players) {
    if (q.team === p.team && q.role !== 'GK'
      && dist(q.x, q.y, ball.owner.x, ball.owner.y) < dist(p.x, p.y, ball.owner.x, ball.owner.y)) rank += 1;
  }
  const pressers = state.diff.key === 'legend' ? 2 : 1;
  if (rank < pressers) {
    const c = ball.owner;
    setMove(p, c.x + c.vx * 0.15, c.y + c.vy * 0.15, true);
  } else {
    const a = formationAnchor(state, p);
    setMove(p, a.x, a.y, false);
  }
}

export function updateAI(state, dt) {
  for (const p of state.players) {
    const humanControlled = !state.autopilot && p.idx === state.controlled;
    if (humanControlled) continue;
    p.thinkT -= dt;
    if (p.thinkT <= 0) {
      p.thinkT = 0.22 + state.rng.next() * 0.1;
      decide(state, p);
    }
    trackKeeper(state, p);
  }
}
