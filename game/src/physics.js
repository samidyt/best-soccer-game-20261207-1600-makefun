// Stadium Strikers — ball physics and on-pitch contests.
// Pure functions over the match state: no DOM, no canvas, no audio, so the
// same code runs the live game and the headless screenshot simulations.

import {
  BALL_R,
  CROSSBAR,
  GOAL_HALF,
  PITCH_H,
  PITCH_W,
  POST_R,
  TUNING,
} from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

// Kick a loose or owned ball toward a target point. `lift` is the height the
// ball should be at when it arrives: the vertical speed is solved from the
// flight time, so a charged shot rises and drops onto the goal instead of
// sailing over the bar.
export function kickBall(ball, fromX, fromY, targetX, targetY, speed, lift, now, byPlayer) {
  const d = Math.max(1, dist(fromX, fromY, targetX, targetY));
  const t = d / speed;
  ball.owner = null;
  ball.x = fromX;
  ball.y = fromY;
  ball.vx = ((targetX - fromX) / t);
  ball.vy = ((targetY - fromY) / t);
  // A rising shot solves for the height at arrival; a ground pass (lift 0)
  // just rolls, with no vertical speed at all.
  ball.vz = lift > 0 ? (lift - ball.z + 0.5 * TUNING.gravity * t * t) / t : 0;
  ball.lastTouch = byPlayer ? byPlayer.team : ball.lastTouch;
  ball.kickedBy = byPlayer || null;
  ball.passTarget = null;
  ball.shot = false;
  if (byPlayer) byPlayer.noTrapUntil = now + TUNING.passNoTrap;
}

// Keep the ball glued to its carrier's feet, a step ahead of them.
export function glueBallToCarrier(ball, carrier) {
  ball.x = carrier.x + carrier.fx * 17;
  ball.y = carrier.y + carrier.fy * 17;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

const POSTS = [
  { x: 0, y: PITCH_H / 2 - GOAL_HALF },
  { x: 0, y: PITCH_H / 2 + GOAL_HALF },
  { x: PITCH_W, y: PITCH_H / 2 - GOAL_HALF },
  { x: PITCH_W, y: PITCH_H / 2 + GOAL_HALF },
];

// Advance a free ball one step. Returns an event when the ball leaves the
// pitch or hits something notable, otherwise null. The goal-line check runs
// BEFORE the goal-kick/corner check, so a ball crossing inside the mouth
// always counts as a goal first.
export function stepBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    glueBallToCarrier(ball, ball.owner);
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= TUNING.gravity * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -70) ball.vz = -ball.vz * 0.45;
    else ball.vz = 0;
  }

  // Rolling friction on the ground, light drag in the air.
  const speed = ballSpeed(ball);
  if (speed > 0) {
    const decel = (ball.z === 0 ? TUNING.ballGroundFriction : TUNING.ballAirDrag) * dt;
    const next = Math.max(0, speed - decel);
    ball.vx *= next / speed;
    ball.vy *= next / speed;
  }

  // Posts: a low ball bounces off the woodwork instead of passing through.
  for (const post of POSTS) {
    if (ball.z >= 78) continue;
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const min = POST_R + BALL_R;
    if (d > 0 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.82;
        ball.vy *= 0.82;
      }
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
      return { type: 'post', x: ball.x, y: ball.y };
    }
  }

  const cy = PITCH_H / 2;
  // Goal lines first: inside the mouth and under the bar is a goal.
  if (ball.x <= 0 || ball.x >= PITCH_W) {
    const inMouth = Math.abs(ball.y - cy) < GOAL_HALF - 2;
    if (inMouth && ball.z < CROSSBAR) {
      return { type: 'goal', team: ball.x <= 0 ? 'away' : 'home', x: ball.x, y: ball.y };
    }
    // Over the line outside the mouth (or over the bar): corner if a
    // defender touched it last, otherwise a goal kick.
    const defending = ball.x <= 0 ? 'home' : 'away';
    const attacking = defending === 'home' ? 'away' : 'home';
    if (ball.lastTouch === defending) {
      return { type: 'corner', team: attacking, x: ball.x <= 0 ? 0 : PITCH_W, y: ball.y };
    }
    return { type: 'goalkick', team: defending, x: ball.x <= 0 ? 0 : PITCH_W, y: ball.y };
  }
  // Sidelines: a throw-in for the team that did not touch it last.
  if (ball.y <= 0 || ball.y >= PITCH_H) {
    const team = ball.lastTouch === 'home' ? 'away' : 'home';
    return { type: 'throwin', team, x: clamp(ball.x, 30, PITCH_W - 30), y: ball.y <= 0 ? 0 : PITCH_H };
  }
  return null;
}

// Loose-ball contests. Every nearby player gets a try, nearest first —
// never only the single nearest — so a keeper can still save a pass rolling
// at goal even when a defender is marginally closer.
export function tryTrap(state) {
  const ball = state.ball;
  // Above 74 no one can reach it — not even a diving keeper. Outfielders
  // are gated lower, inside the loop, so a rising shot can still be saved.
  if (ball.owner || ball.z > 74) return null;
  const now = state.time;
  const near = [];
  for (const p of state.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    // A diving keeper reaches a little further than a standing one.
    const reach = TUNING.trapRadius + (p.role === 'GK' ? (p.diveT > 0 ? 14 : 8) : 0);
    if (d < reach) near.push({ p, d });
  }
  if (near.length === 0) return null;
  near.sort((a, b) => a.d - b.d);
  const speed = ballSpeed(ball);
  for (const { p } of near) {
    if (now < p.noTrapUntil) continue;
    if (p.role === 'GK') {
      // A keeper smothers anything they can reach, diving or not. Shots
      // travel up to ~900, so the catch window has to cover full-power
      // efforts — positioning and the dive decide the save, not ball speed.
      if (speed < 1050 && ball.z < 74) {
        ball.owner = p;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        p.noTrapUntil = now + 0.2;
        return { type: ball.shot ? 'save' : 'trap', player: p };
      }
      continue;
    }
    // Outfielders can only trap a ball that is low enough to control.
    if (ball.z > 34) continue;
    if (speed < TUNING.trapBallSpeed) {
      ball.owner = p;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return { type: 'trap', player: p };
    }
    // A fast ball through a crowd: a defender may still get a foot to it.
    if (state.rng.chance(0.05)) {
      ball.vx = -ball.vx * 0.25 + state.rng.range(-90, 90);
      ball.vy = -ball.vy * 0.25 + state.rng.range(-90, 90);
      ball.vz = Math.abs(ball.vz) * 0.4 + 120;
      ball.lastTouch = p.team;
      p.noTrapUntil = now + 0.4;
      return { type: 'block', player: p };
    }
  }
  return null;
}

// Defenders (and a keeper closing down a dribbler) poke the ball loose.
// A successful tackle leaves the carrier unable to re-trap for a short
// window, so the ball genuinely turns over instead of bouncing straight back.
export function tryTackles(state) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier) return null;
  // Just after a kick-off the taker cannot be tackled yet: the other side
  // has to give them a beat to play the ball first.
  if (state.time < state.tackleGraceUntil) return null;
  const now = state.time;
  const diff = state.diff;
  for (const p of state.players) {
    if (p.team === carrier.team) continue;
    if (p.tackleCd > now) continue;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    const reach = TUNING.tackleRadius + (p.role === 'GK' ? 6 : 0);
    if (d > reach) continue;
    p.tackleCd = now + TUNING.tackleCooldown;
    if (!state.rng.chance(diff.tackle)) continue;
    // Poke it loose, away from the carrier, roughly toward the tackler's goal.
    const away = carrier.team === 'home';
    const gx = away ? PITCH_W : 0;
    const ang = Math.atan2(PITCH_H / 2 - carrier.y, gx - carrier.x) + state.rng.range(-0.7, 0.7);
    ball.owner = null;
    ball.x = carrier.x;
    ball.y = carrier.y;
    ball.z = 0;
    ball.vx = Math.cos(ang) * 280;
    ball.vy = Math.sin(ang) * 280;
    ball.vz = 60;
    ball.lastTouch = p.team;
    ball.kickedBy = p;
    carrier.noTrapUntil = now + TUNING.tackleNoTrap;
    p.noTrapUntil = now + 0.12;
    return { type: 'tackle', player: p, carrier };
  }
  return null;
}
