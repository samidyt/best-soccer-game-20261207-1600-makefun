// Team AI: every outfield player has a role, a home spot that shifts with the
// ball, and a job that flips with possession. The keeper guards the line and
// dives at shots; the nearest defender presses; the carrier dribbles, passes
// under pressure and shoots when the goal is in range.
import { BALL, GOAL_Y0, GOAL_Y1, PITCH, PITCH_CENTRE, PLAYER } from './config.js';
import { distance, formationSpot, passBall, shootBall } from './physics.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** The goal a team attacks: the far line from their own end. */
function attackGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x + PITCH.width : PITCH.x;
}

function ownGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.width;
}

/** How open a teammate is: distance to the nearest opponent, in pixels. */
function openness(player, opponents) {
  let best = Infinity;
  for (const opp of opponents) best = Math.min(best, distance(player, opp));
  return best;
}

/** The best pass: the most open teammate ahead of the carrier, preferring forward.
 * The keeper is never the target: passing back to them under no pressure is
 * how a team ends up playing keep-ball with its own goalkeeper forever. */
export function bestPassTarget(carrier, teammates, opponents) {
  const dir = carrier.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier || mate.role === 'GK') continue;
    const dx = (mate.x - carrier.x) * dir;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) continue;
    const forward = clamp(dx / (dist || 1), -1, 1);
    const score = openness(mate, opponents) * 1.4 + forward * 220 + Math.min(dist, 420) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where a shot should go: the far post from the keeper, with a little error. */
function aimAtGoal(carrier, random, difficulty) {
  const goalX = attackGoalX(carrier.team);
  const nearPost = carrier.y < PITCH_CENTRE.y ? GOAL_Y1 : GOAL_Y0;
  const farPost = carrier.y < PITCH_CENTRE.y ? GOAL_Y0 : GOAL_Y1;
  const pickFar = random.chance(0.75);
  const post = pickFar ? farPost : nearPost;
  const inset = 14 + random.range(0, 26) * (1.6 - difficulty.aiShoot);
  const y = post + (post === GOAL_Y0 ? inset : -inset);
  return { x: goalX, y: clamp(y, GOAL_Y0 + 8, GOAL_Y1 - 8) };
}

/** Steer a point with a top speed, as a velocity the physics can apply. */
function seek(player, tx, ty, speed) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) return { vx: 0, vy: 0 };
  return { vx: (dx / len) * speed, vy: (dy / len) * speed };
}

/**
 * One AI decision for a single player. Returns `{ vx, vy, action }` where
 * action is 'pass', 'shoot' or null; the world performs the action so the
 * cooldowns and stats stay in one place.
 */
export function decidePlayer(player, world, dt) {
  const { ball, players, random, difficulty } = world;
  const teamKey = player.team;
  const teammates = players.filter((p) => p.team === teamKey);
  const opponents = players.filter((p) => p.team !== teamKey);
  const hasBall = ball.owner === player;
  const ourBall = ball.owner && ball.owner.team === teamKey;
  const speed = PLAYER.walkSpeed * difficulty.aiSpeed;
  const react = difficulty.aiReact;

  player.thinkTimer -= dt;
  player.settleTimer = Math.max(0, (player.settleTimer || 0) - dt);
  if (player.role === 'GK') return decideKeeper(player, world, speed);
  if (hasBall) return decideCarrier(player, world, teammates, opponents, speed, react);
  if (ourBall) return decideSupport(player, world, teammates, opponents, speed);
  return decideDefend(player, world, teammates, opponents, speed);
}

function decideKeeper(player, world, speed) {
  const { ball } = world;
  const goalX = ownGoalX(player.team);
  const lineX = player.team === 'home' ? goalX + 26 : goalX - 26;
  // A carrier bearing down on the box gets closed down: cut off the lane a
  // step ahead of them, between them and the goal, or they will simply walk
  // around the keeper and over the line.
  const carrier = ball.owner;
  if (carrier && carrier.team !== player.team) {
    const inBox = player.team === 'home'
      ? ball.x < PITCH.x + 300
      : ball.x > PITCH.x + PITCH.width - 300;
    if (inBox && distance(ball, player) < 260) {
      const dx = goalX - ball.x;
      const dy = PITCH_CENTRE.y - ball.y;
      const len = Math.hypot(dx, dy) || 1;
      const v = seek(player, ball.x + (dx / len) * 45, ball.y + (dy / len) * 45, speed * 1.45);
      return { ...v, action: null };
    }
  }
  // Guard the line between the ball and the middle of the mouth. Close to
  // goal the keeper holds nearer the centre — tracking the ball all the way
  // leaves the far post open — and further out they shade toward the ball.
  const distGoal = Math.abs(ball.x - goalX);
  const t = clamp((ball.x - goalX) / (PITCH.width || 1), 0, 1);
  const track = distGoal < 380 ? 0.45 : 0.35 + 0.45 * Math.abs(t - 0.5) * 2;
  const guardY = clamp(
    PITCH_CENTRE.y + (ball.y - PITCH_CENTRE.y) * track,
    GOAL_Y0 + 10,
    GOAL_Y1 - 10,
  );
  const ballComing = ball.owner == null && Math.hypot(ball.vx, ball.vy) > 300;
  const ballNear = distance(ball, player) < 150;
  const headingToGoal = ballComing && Math.sign(ball.vx) === (player.team === 'home' ? -1 : 1);
  if (headingToGoal) {
    // A shot is coming in: dive at where the ball will cross the line, not
    // where it is now, or the far post is always open. The dive is a guess,
    // not a calculation — a keeper who always reads it perfectly never
    // concedes, so the read carries an error.
    const timeToLine = Math.abs((goalX - ball.x) / (ball.vx || 1));
    const readError = world.random.range(-48, 48);
    const crossY = clamp(ball.y + ball.vy * timeToLine + readError, GOAL_Y0 + 8, GOAL_Y1 - 8);
    const v = seek(player, lineX, crossY, speed * 1.5);
    return { ...v, action: null };
  }
  if ((ballComing || ballNear) && ball.owner == null) {
    // Rush out and smother a loose ball in the box.
    const v = seek(player, ball.x, ball.y, speed * 1.15);
    return { ...v, action: null };
  }
  if (ball.owner === player) {
    // Held it long enough: bowl it out to a defender.
    player.holdTimer = (player.holdTimer || 0) + 1 / 60;
    if (player.holdTimer > 0.9) {
      player.holdTimer = 0;
      return { vx: 0, vy: 0, action: 'pass' };
    }
    return { vx: 0, vy: 0, action: null };
  }
  player.holdTimer = 0;
  // A keeper is a step slower than an outfield player across the line.
  const v = seek(player, lineX, guardY, speed * 0.92);
  return { ...v, action: null };
}

function decideCarrier(player, world, teammates, opponents, speed, react) {
  const { ball, random, difficulty } = world;
  const goalX = attackGoalX(player.team);
  const distGoal = Math.hypot(goalX - player.x, PITCH_CENTRE.y - player.y);
  const nearestOpp = opponents.reduce((best, opp) => (distance(opp, player) < distance(best, player) ? opp : best), opponents[0]);
  const pressure = distance(nearestOpp, player);

  if (player.thinkTimer <= 0) {
    player.thinkTimer = 0.22 / react;
    // In the box with a sight of goal, shoot — but not every time: a
    // striker who shoots at the first sight of goal is easy to read, and
    // the keeper will swallow the weak ones. From further out, only with
    // space. Pressed hard closer in, lay it off instead of forcing it.
    if (distGoal < 150 && random.chance(0.7)) {
      player.pendingAction = 'shoot';
    } else if (distGoal < 230 && pressure > 35 && random.chance(0.45)) {
      player.pendingAction = 'shoot';
    } else if (distGoal < 380 && pressure > 85 && random.chance(0.2)) {
      player.pendingAction = 'shoot';
    } else if (pressure < 65 && player.settleTimer <= 0 && random.chance(0.25)) {
      player.pendingAction = 'pass';
    } else {
      player.pendingAction = null;
    }
  }
  if (player.pendingAction === 'shoot') {
    player.pendingAction = null;
    const aim = aimAtGoal(player, random, difficulty);
    player.aimX = aim.x;
    player.aimY = aim.y;
    player.shotPower = clamp(0.55 + (300 - distGoal) / 500 + random.range(-0.1, 0.2), 0.4, 1);
    return { vx: 0, vy: 0, action: 'shoot' };
  }
  if (player.pendingAction === 'pass') {
    player.pendingAction = null;
    const target = bestPassTarget(player, teammates, opponents);
    if (target) {
      player.passX = target.x;
      player.passY = target.y;
      return { vx: 0, vy: 0, action: 'pass' };
    }
  }
  // Dribble at the goal, steering away from the nearest defender. A player
  // with the ball is slower than one without it — the pressers are faster,
  // so a carrier who never passes will be caught. The sidestep is small and
  // only at close quarters: the carrier drives at the goal, and the pass is
  // the escape when a defender gets tight.
  let tx = goalX;
  let ty = PITCH_CENTRE.y + (player.y - PITCH_CENTRE.y) * 0.4;
  if (pressure < 45) {
    const away = Math.atan2(player.y - nearestOpp.y, player.x - nearestOpp.x);
    tx = player.x + Math.cos(away) * 40 + (goalX - player.x) * 0.4;
    ty = player.y + Math.sin(away) * 40;
  }
  ty = clamp(ty, PITCH.y + 30, PITCH.y + PITCH.height - 30);
  const v = seek(player, tx, ty, speed * 0.85);
  return { ...v, action: null };
}

function decideSupport(player, world, teammates, opponents, speed) {
  const { ball } = world;
  const dir = player.team === 'home' ? 1 : -1;
  // A loose ball is chased by whoever of the team is nearest to it — a
  // receiver moves for a pass instead of waiting on their spot.
  if (!ball.owner) {
    const nearest = teammates.reduce((best, p) => (distance(p, ball) < distance(best, ball) ? p : best), teammates[0]);
    if (player === nearest) {
      const v = seek(player, ball.x, ball.y, speed * 1.05);
      return { ...v, action: null };
    }
  }
  const spot = formationSpot({ attacks: dir }, player.index, player.team === 'away');
  // Push the shape up the pitch and toward the ball, and make a run ahead.
  const push = 0.32;
  let tx = spot.x + (ball.x - spot.x) * push;
  let ty = spot.y + (ball.y - spot.y) * 0.35;
  if (player.role === 'FW') {
    tx += dir * 70;
    ty += (PITCH_CENTRE.y - ty) * 0.2;
  }
  if (player.role === 'MF') tx += dir * 40;
  const v = seek(player, clamp(tx, PITCH.x + 20, PITCH.x + PITCH.width - 20), clamp(ty, PITCH.y + 20, PITCH.y + PITCH.height - 20), speed * 0.9);
  return { ...v, action: null };
}

function decideDefend(player, world, teammates, opponents, speed) {
  const { ball } = world;
  const carrier = ball.owner;
  const dir = player.team === 'home' ? 1 : -1;
  const spot = formationSpot({ attacks: dir }, player.index, player.team === 'away');
  // The closest outfield player presses the carrier; the second-closest cuts
  // off the dribble lane ahead of them, so a carrier cannot just run straight
  // at the goal with only a chaser behind. The rest hold a shape that drops
  // toward their own goal and squeezes toward the ball.
  const outfield = teammates.filter((p) => p.role !== 'GK');
  const sorted = [...outfield].sort((a, b) => distance(a, ball) - distance(b, ball));
  const nearest = sorted[0];
  const second = sorted[1];
  if (player === nearest && carrier) {
    // Jockey goal-side of the carrier at arm's length, rather than gluing
    // to their back: a presser who never gives the carrier room to move
    // just forces a pass a second later, and nobody ever gets a shot off.
    // The tackle lands when the carrier runs into the presser, or the
    // interceptor cuts the lane ahead.
    const gx = ownGoalX(player.team);
    const dx = gx - carrier.x;
    const dy = PITCH_CENTRE.y - carrier.y;
    const len = Math.hypot(dx, dy) || 1;
    const jx = carrier.x + (dx / len) * 55;
    const jy = carrier.y + (dy / len) * 55;
    const v = seek(player, jx, jy, speed * 1.22);
    return { ...v, action: null };
  }
  if (player === second && carrier) {
    // Cut off the lane: get between the carrier and the goal, a step ahead
    // of them, rather than chasing the spot they are about to leave.
    const gx = attackGoalX(carrier.team);
    const dx = gx - carrier.x;
    const dy = PITCH_CENTRE.y - carrier.y;
    const len = Math.hypot(dx, dy) || 1;
    const ix = carrier.x + (dx / len) * 130;
    const iy = clamp(carrier.y + (dy / len) * 130, PITCH.y + 30, PITCH.y + PITCH.height - 30);
    const v = seek(player, ix, iy, speed * 1.15);
    return { ...v, action: null };
  }
  if (player === nearest && !carrier) {
    const v = seek(player, ball.x, ball.y, speed * 1.05);
    return { ...v, action: null };
  }
  const drop = 0.25;
  const tx = spot.x + (ball.x - spot.x) * 0.3 - dir * 30 * drop;
  const ty = spot.y + (ball.y - spot.y) * 0.4;
  const v = seek(player, clamp(tx, PITCH.x + 20, PITCH.x + PITCH.width - 20), clamp(ty, PITCH.y + 20, PITCH.y + PITCH.height - 20), speed * 0.85);
  return { ...v, action: null };
}

/** What the controlled player's pass should do: pass to the best teammate. */
export function playerPassTarget(player, world) {
  const teammates = world.players.filter((p) => p.team === player.team);
  const opponents = world.players.filter((p) => p.team !== player.team);
  // Prefer a teammate in the direction the player is facing. The keeper is
  // never the target (see bestPassTarget).
  const fx = player.faceX;
  const fy = player.faceY;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === player || mate.role === 'GK') continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 26) continue;
    const facing = (dx * fx + dy * fy) / (dist || 1);
    const score = openness(mate, opponents) * 1.3 + facing * 160 + Math.min(dist, 420) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where the controlled player's shot should go: at the goal, far post first. */
export function playerShotTarget(player, world) {
  const aim = aimAtGoal(player, world.random, world.difficulty);
  // Bias the aim with the player's movement: pushing up aims high, down low.
  const y = clamp(aim.y + player.faceY * 30, GOAL_Y0 + 8, GOAL_Y1 - 8);
  return { x: aim.x, y };
}
