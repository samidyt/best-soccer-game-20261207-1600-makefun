// Ball and player physics: one fixed step of movement, dribble, tackling,
// kicks, bounces off the posts, and the goal line. Nothing here knows about
// the score — the world decides what a crossing means.
import { BALL, FORMATION, GOAL, GOAL_Y0, GOAL_Y1, PITCH, PITCH_CENTRE, PLAYER } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_THROW_IN = 4;
export const EVENT_GOAL_KICK = 8;
export const EVENT_CORNER = 16;
export const EVENT_POST = 32;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Where a player stands at kick-off: `flip` mirrors the spot for the team defending the right goal. */
export function formationSpot(team, index, flip) {
  const f = FORMATION[index];
  const x = flip ? PITCH.x + PITCH.width - f.x * PITCH.width : PITCH.x + f.x * PITCH.width;
  return { x, y: PITCH.y + f.y * PITCH.height, face: team.attacks };
}

/** Move a player toward `target` velocity with acceleration, clamped to the pitch. */
export function movePlayer(player, vx, vy, dt) {
  const speed = Math.hypot(vx, vy);
  const max = player.sprinting && player.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const scale = speed > max ? max / speed : 1;
  const wantX = vx * scale;
  const wantY = vy * scale;
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
  player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  if (Math.hypot(player.vx, player.vy) > 12) {
    player.faceX = player.vx / Math.hypot(player.vx, player.vy);
    player.faceY = player.vy / Math.hypot(player.vx, player.vy);
  }
  if (player.sprinting && speed > 40) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }
}

/**
 * One step of ball flight. Returns an event flag when the ball crosses a line:
 * a goal, a post, a throw-in, a corner or a goal kick. The ball is left where
 * the event found it; the world restarts play from there.
 */
export function stepBall(ball, dt) {
  if (ball.noTrapTimer > 0) ball.noTrapTimer -= dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  const keep = ball.z > 1 ? BALL.airKeep : Math.pow(BALL.groundKeep, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ball.z > 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * BALL.bounce;
      if (Math.abs(ball.vz) < 60) ball.vz = 0;
    }
  } else {
    ball.z = 0;
    ball.vz = 0;
  }
  if (Math.hypot(ball.vx, ball.vy) < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const leftGoal = PITCH.x;
  const rightGoal = PITCH.x + PITCH.width;
  const inMouth = ball.y > GOAL_Y0 && ball.y < GOAL_Y1;
  const underBar = ball.z < GOAL.crossbar;

  // Goal posts: the ball pings off them instead of slipping through the frame.
  for (const postY of [GOAL_Y0, GOAL_Y1]) {
    for (const postX of [leftGoal, rightGoal]) {
      const d = Math.hypot(ball.x - postX, ball.y - postY);
      if (d < BALL.radius + 5 && ball.z < GOAL.crossbar + 20) {
        const nx = (ball.x - postX) / (d || 1);
        const ny = (ball.y - postY) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.82;
          ball.vy *= 0.82;
        }
        ball.x = postX + nx * (BALL.radius + 5);
        ball.y = postY + ny * (BALL.radius + 5);
        return EVENT_POST;
      }
    }
  }

  if (ball.x < leftGoal - GOAL.depth && inMouth && underBar) return EVENT_GOAL_AWAY;
  if (ball.x > rightGoal + GOAL.depth && inMouth && underBar) return EVENT_GOAL_HOME;
  if (ball.x < leftGoal || ball.x > rightGoal) {
    // Crossed a goal line. Inside the mouth and under the bar it is a goal
    // the moment the ball is properly over the line; over the bar, or outside
    // the mouth, it is dead — a goal kick or a corner by who touched it last.
    if (inMouth && underBar) {
      if (ball.x < leftGoal - 4) return EVENT_GOAL_AWAY;
      if (ball.x > rightGoal + 4) return EVENT_GOAL_HOME;
      return EVENT_NONE;
    }
    if (inMouth && !underBar) {
      if (ball.x < leftGoal - 4 || ball.x > rightGoal + 4) {
        const attacking = ball.x < leftGoal ? 'away' : 'home';
        return ball.lastTouch === attacking ? EVENT_GOAL_KICK : EVENT_CORNER;
      }
      return EVENT_NONE;
    }
    if (ball.x < leftGoal) return ball.lastTouch === 'home' ? EVENT_CORNER : EVENT_GOAL_KICK;
    return ball.lastTouch === 'away' ? EVENT_CORNER : EVENT_GOAL_KICK;
  }
  if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.height) return EVENT_THROW_IN;
  return EVENT_NONE;
}

/**
 * The same line check for a ball being dribbled: a carrier can walk the ball
 * over the line, and that is a goal (or a dead ball) just as a shot is.
 * Called after dribbleBall; the ball does not move in this check.
 */
export function lineEvent(ball) {
  const leftGoal = PITCH.x;
  const rightGoal = PITCH.x + PITCH.width;
  const inMouth = ball.y > GOAL_Y0 && ball.y < GOAL_Y1;
  const underBar = ball.z < GOAL.crossbar;
  if (ball.x < leftGoal || ball.x > rightGoal) {
    if (inMouth && underBar) {
      if (ball.x < leftGoal - 4) return EVENT_GOAL_AWAY;
      if (ball.x > rightGoal + 4) return EVENT_GOAL_HOME;
      return EVENT_NONE;
    }
    if (inMouth && !underBar) {
      if (ball.x < leftGoal - 4 || ball.x > rightGoal + 4) {
        const attacking = ball.x < leftGoal ? 'away' : 'home';
        return ball.lastTouch === attacking ? EVENT_GOAL_KICK : EVENT_CORNER;
      }
      return EVENT_NONE;
    }
    if (ball.x < leftGoal) return ball.lastTouch === 'home' ? EVENT_CORNER : EVENT_GOAL_KICK;
    return ball.lastTouch === 'away' ? EVENT_CORNER : EVENT_GOAL_KICK;
  }
  if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.height) return EVENT_THROW_IN;
  return EVENT_NONE;
}

/** A dribbled ball rides at its owner's feet and matches their pace. */
export function dribbleBall(ball, owner) {
  ball.x = owner.x + owner.faceX * BALL.dribbleGap;
  ball.y = owner.y + owner.faceY * BALL.dribbleGap;
  ball.z = 0;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.vz = 0;
}

/** Ground pass toward a point: flat, quick, and catchable by the receiver.
 * The passer cannot catch their own pass straight back: a short window in
 * which they may not trap it, or a keeper would pass to themselves forever. */
export function passBall(ball, from, tx, ty) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(BALL.passSpeed + len * 0.35, 780);
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = from.team;
  ball.passTo = null;
  ball.noTrapPlayer = from;
  ball.noTrapTimer = 0.35;
}

/**
 * Shoot toward a point on the goal line. `power` 0..1 sets the pace; the ball
 * rises on the way — high enough to read as a rising shot, low enough to stay
 * under the crossbar when it reaches the line. The lift is worked out from
 * the flight time to the target, not guessed.
 */
export function shootBall(ball, from, tx, ty, power) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = BALL.shootMin + (BALL.shootMax - BALL.shootMin) * power;
  const flight = len / speed;
  // Height at the target: a rising shot that is still under the bar.
  const targetZ = 26 + power * 42;
  const vz = (targetZ + 0.5 * BALL.gravity * flight * flight) / Math.max(flight, 0.08);
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = Math.min(Math.max(vz, 200), 720);
  ball.owner = null;
  ball.lastTouch = from.team;
  ball.noTrapPlayer = from;
  ball.noTrapTimer = 0.35;
}

/** A loose ball near a player's feet is trapped: it becomes theirs to dribble.
 * A keeper may claim a rising shot, an outfield player only a ball on the deck.
 * A player just tackled off the ball cannot snatch it straight back. */
export function tryTrap(ball, player) {
  if (ball.owner) return false;
  if (ball.noTrapTimer > 0 && player === ball.noTrapPlayer) return false;
  const zLimit = player.role === 'GK' ? 62 : 30;
  const speedLimit = player.role === 'GK' ? 820 : 640;
  if (ball.z > zLimit) return false;
  if (distance(ball, player) > PLAYER.radius + BALL.radius + 6) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > speedLimit) return false;
  ball.owner = player;
  ball.lastTouch = player.team;
  // A first touch needs a moment to settle: the receiver gets a beat before
  // pressure can force a pass out of them.
  player.settleTimer = 0.6;
  return true;
}

/** A defender shoulder-to-shoulder with the carrier can win it back. The ball
 * pops loose and the carrier is barred from re-trapping it for a moment, so
 * a tackle is a real turnover and not a one-step hiccup. */
export function tryTackle(ball, defender, carrier) {
  if (ball.owner !== carrier) return false;
  if (defender.tackleTimer > 0) return false;
  if (distance(defender, carrier) > PLAYER.radius * 2 + 8) return false;
  defender.tackleTimer = PLAYER.tackleCooldown;
  ball.owner = null;
  // The ball spills loose slowly, in the direction of the challenge, so the
  // tackler — who is right there — usually comes away with it. A tackle is
  // a turnover, not a pass back to the team that had it.
  const away = Math.atan2(ball.y - defender.y, ball.x - defender.x);
  const challengeSpeed = Math.hypot(defender.vx, defender.vy);
  if (challengeSpeed > 30) {
    ball.vx = (defender.vx / challengeSpeed) * 90;
    ball.vy = (defender.vy / challengeSpeed) * 90;
  } else {
    ball.vx = Math.cos(away) * 90;
    ball.vy = Math.sin(away) * 90;
  }
  ball.lastTouch = defender.team;
  ball.noTrapPlayer = carrier;
  ball.noTrapTimer = 0.45;
  return true;
}
