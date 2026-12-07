// The match: kick-off, the clock, goals, restarts, full time, and the stats.
// One fixed step advances the controlled player, the AI, the ball and the
// scoreboard; the renderer only ever paints what is here.
import {
  BALL, COUNTDOWN_SECONDS, DIFFICULTY, FEED_MAX, GOAL_CELEBRATION_SECONDS,
  GOAL_Y0, GOAL_Y1, MATCH_SECONDS, PITCH, PITCH_CENTRE, PLAYER,
  RESTART_SECONDS, TEAMS,
} from './config.js';
import { decidePlayer, bestPassTarget, playerPassTarget, playerShotTarget } from './ai.js';
import {
  EVENT_CORNER, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_GOAL_KICK,
  EVENT_POST, EVENT_THROW_IN, distance, dribbleBall, formationSpot, lineEvent,
  movePlayer, passBall, shootBall, stepBall, tryTackle, tryTrap,
} from './physics.js';

const HOME_NUMBERS = [1, 4, 2, 8, 9];
const AWAY_NUMBERS = [1, 3, 5, 6, 10];

function makePlayer(teamKey, index) {
  const team = TEAMS[teamKey];
  const spot = formationSpot(team, index, teamKey === 'away');
  return {
    team: teamKey,
    index,
    role: ['GK', 'DF', 'DF', 'MF', 'FW'][index],
    num: (teamKey === 'home' ? HOME_NUMBERS : AWAY_NUMBERS)[index],
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    faceX: team.attacks,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    kickTimer: 0,
    tackleTimer: 0,
    thinkTimer: 0,
    pendingAction: null,
    holdTimer: 0,
    controlled: false,
  };
}

export function createWorld(random, difficultyKey = 'pro') {
  const difficulty = DIFFICULTY[difficultyKey] ?? DIFFICULTY.pro;
  const world = {
    random,
    difficulty,
    difficultyKey,
    phase: 'title',
    paused: false,
    clock: 0,
    countdown: COUNTDOWN_SECONDS,
    goalTimer: 0,
    restartTimer: 0,
    restartKind: null,
    restartTeam: null,
    restartSpot: null,
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: PITCH_CENTRE.x, y: PITCH_CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 'home' },
    controlled: null,
    kickoffTeam: 'home',
    scorer: null,
    feed: [],
    stats: {
      home: { shots: 0, passes: 0, possession: 0 },
      away: { shots: 0, passes: 0, possession: 0 },
    },
    events: [],
    charge: 0,
  };

  world.reset = function reset(difficultyKeyNext) {
    if (difficultyKeyNext) {
      world.difficultyKey = difficultyKeyNext;
      world.difficulty = DIFFICULTY[difficultyKeyNext] ?? DIFFICULTY.pro;
    }
    world.phase = 'title';
    world.paused = false;
    world.clock = 0;
    world.countdown = COUNTDOWN_SECONDS;
    world.score = { home: 0, away: 0 };
    world.players = [];
    for (const teamKey of ['home', 'away']) {
      for (let i = 0; i < 5; i += 1) world.players.push(makePlayer(teamKey, i));
    }
    world.ball = { x: PITCH_CENTRE.x, y: PITCH_CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 'home' };
    world.kickoffTeam = 'home';
    world.scorer = null;
    world.feed = [];
    world.stats = {
      home: { shots: 0, passes: 0, possession: 0 },
      away: { shots: 0, passes: 0, possession: 0 },
    };
    world.passLog = [];
    world.events = [];
    world.charge = 0;
    placeKickoff(world, 'home');
    world.controlled = world.players.find((p) => p.team === 'home' && p.role === 'FW');
    world.controlled.controlled = true;
  };

  world.reset();
  return world;
}

function pushFeed(world, text) {
  world.feed.push(text);
  while (world.feed.length > FEED_MAX) world.feed.shift();
}

function placeKickoff(world, teamKey) {
  for (const player of world.players) {
    const spot = formationSpot(TEAMS[player.team], player.index, player.team === 'away');
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.faceX = TEAMS[player.team].attacks;
    player.faceY = 0;
    player.kickTimer = 0;
    player.tackleTimer = 0;
    player.holdTimer = 0;
    player.pendingAction = null;
  }
  // The kick-off taker stands on the ball; everyone else stays outside the
  // centre circle, as the laws require.
  const taker = world.players.find((p) => p.team === teamKey && p.role === 'FW');
  taker.x = PITCH_CENTRE.x - TEAMS[teamKey].attacks * 24;
  taker.y = PITCH_CENTRE.y;
  for (const player of world.players) {
    if (player === taker) continue;
    const dx = player.x - PITCH_CENTRE.x;
    const dy = player.y - PITCH_CENTRE.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 102 && dist > 0.01) {
      player.x = PITCH_CENTRE.x + (dx / dist) * 102;
      player.y = PITCH_CENTRE.y + (dy / dist) * 102;
    }
  }
  world.ball.x = PITCH_CENTRE.x;
  world.ball.y = PITCH_CENTRE.y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = taker;
  world.ball.lastTouch = teamKey;
  world.kickoffTeam = teamKey;
}

function doPass(world, player, target) {
  if (!target) return false;
  // No pass is perfect: a little error in the delivery, so a receiver has to
  // move for it and a defender in the lane can cut it out.
  const tx = target.x + world.random.range(-35, 35);
  const ty = target.y + world.random.range(-35, 35);
  passBall(world.ball, player, tx, ty);
  world.passLog.push({ clock: world.clock.toFixed(1), team: player.team, role: player.role, num: player.num });
  if (world.passLog.length > 400) world.passLog.shift();
  world.ball.passTo = target;
  world.stats[player.team].passes += 1;
  world.events.push({ type: 'pass', team: player.team });
  player.kickTimer = PLAYER.kickCooldown;
  return true;
}

function doShoot(world, player, target, power) {
  shootBall(world.ball, player, target.x, target.y, power);
  world.stats[player.team].shots += 1;
  world.events.push({ type: 'shoot', team: player.team, power });
  player.kickTimer = PLAYER.kickCooldown;
}

function nearestPlayer(world, teamKey, x, y, role) {
  let best = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (p.team !== teamKey) continue;
    if (role && p.role !== role) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function pickControlled(world) {
  const ball = world.ball;
  if (ball.owner && ball.owner.team === 'home') return ball.owner;
  let best = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best ?? world.players.find((p) => p.team === 'home' && p.role === 'FW');
}

function handleGoal(world, teamKey) {
  world.score[teamKey] += 1;
  const scorer = teamKey === 'home' ? TEAMS.home.full : TEAMS.away.full;
  world.scorer = { team: teamKey, text: `GOAL! ${scorer}` };
  pushFeed(world, `GOAL — ${TEAMS[teamKey].name} ${world.score.home}–${world.score.away}`);
  world.events.push({ type: 'goal', team: teamKey });
  world.phase = 'goal';
  world.goalTimer = GOAL_CELEBRATION_SECONDS;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
}

function handleRestart(world, event, ballX, ballY) {
  const lastTouch = world.ball.lastTouch;
  if (event === EVENT_THROW_IN) {
    const team = lastTouch === 'home' ? 'away' : 'home';
    const y = ballY < PITCH_CENTRE.y ? PITCH.y + 4 : PITCH.y + PITCH.height - 4;
    const taker = nearestPlayer(world, team, ballX, y, null);
    world.restartKind = 'throw-in';
    world.restartTeam = team;
    world.restartSpot = { x: ballX, y, taker };
    pushFeed(world, `Throw-in — ${TEAMS[team].name}`);
  } else if (event === EVENT_GOAL_KICK) {
    const defending = ballX < PITCH_CENTRE.x ? 'home' : 'away';
    const gk = world.players.find((p) => p.team === defending && p.role === 'GK');
    const boxX = defending === 'home' ? PITCH.x + 150 : PITCH.x + PITCH.width - 150;
    world.restartKind = 'goal-kick';
    world.restartTeam = defending;
    world.restartSpot = { x: boxX, y: PITCH_CENTRE.y, taker: gk };
    pushFeed(world, `Goal kick — ${TEAMS[defending].name}`);
  } else if (event === EVENT_CORNER) {
    const attacking = ballX < PITCH_CENTRE.x ? 'away' : 'home';
    const cornerX = ballX < PITCH_CENTRE.x ? PITCH.x + 6 : PITCH.x + PITCH.width - 6;
    const cornerY = ballY < PITCH_CENTRE.y ? PITCH.y + 6 : PITCH.y + PITCH.height - 6;
    const taker = nearestPlayer(world, attacking, cornerX, cornerY, 'MF')
      ?? nearestPlayer(world, attacking, cornerX, cornerY, null);
    world.restartKind = 'corner';
    world.restartTeam = attacking;
    world.restartSpot = { x: cornerX, y: cornerY, taker };
    pushFeed(world, `Corner — ${TEAMS[attacking].name}`);
  }
  world.events.push({ type: 'whistle', blasts: 1 });
  world.phase = 'restart';
  world.restartTimer = RESTART_SECONDS;
}

function finishRestart(world) {
  const spot = world.restartSpot;
  if (!spot) {
    world.phase = 'play';
    return;
  }
  const taker = spot.taker;
  taker.x = spot.x;
  taker.y = spot.y;
  taker.vx = 0;
  taker.vy = 0;
  world.ball.x = spot.x;
  world.ball.y = spot.y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = taker;
  world.ball.lastTouch = taker.team;
  world.phase = 'play';
}

function endMatch(world) {
  world.phase = 'fulltime';
  world.ball.vx = 0;
  world.ball.vy = 0;
  const { home, away } = world.score;
  const result = home > away ? 'win' : home < away ? 'loss' : 'draw';
  world.result = result;
  pushFeed(world, `Full time — ${TEAMS.home.name} ${home}–${away} ${TEAMS.away.name}`);
  world.events.push({ type: 'whistle', blasts: 3 });
  world.events.push({ type: 'fulltime', result });
}

/** Start the match from the title screen. */
export function startMatch(world) {
  world.reset(world.difficultyKey);
  world.phase = 'countdown';
  world.countdown = COUNTDOWN_SECONDS;
  pushFeed(world, 'Kick-off — Comets vs Arrows');
  world.events.push({ type: 'whistle', blasts: 1 });
}

/**
 * One fixed step. `control` carries the human player's intent for this frame:
 * { move, sprint, passPressed, shootPressed, shootReleased, charge }.
 */
export function stepWorld(world, dt, control) {
  if (world.phase === 'countdown') {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.phase = 'play';
      world.events.push({ type: 'whistle', blasts: 1 });
    }
    return;
  }
  if (world.phase === 'goal') {
    world.goalTimer -= dt;
    if (world.goalTimer <= 0) {
      // The conceding team kicks off.
      placeKickoff(world, world.scorer.team === 'home' ? 'away' : 'home');
      world.phase = 'countdown';
      world.countdown = 1.4;
    }
    return;
  }
  if (world.phase === 'restart') {
    world.restartTimer -= dt;
    if (world.restartTimer <= 0) finishRestart(world);
    return;
  }
  if (world.phase !== 'play') return;

  world.clock += dt;
  if (world.clock >= MATCH_SECONDS) {
    world.clock = MATCH_SECONDS;
    endMatch(world);
    return;
  }

  const ball = world.ball;
  const controlled = world.controlled;

  // Possession time accrues to whoever holds the ball.
  if (ball.owner) world.stats[ball.owner.team].possession += dt;

  // --- Tackles first: a defender who is already on the carrier wins the
  // ball before the carrier's pass or shot for this step can happen. A
  // striker who runs into a set defence loses it; one with space shoots.
  if (ball.owner) {
    const carrier = ball.owner;
    let tackler = null;
    let tacklerDist = Infinity;
    for (const player of world.players) {
      // Anyone can win it back, the keeper included: a keeper smothering the
      // ball at a striker's feet is a save, and without it a carrier could
      // simply walk around the keeper and over the line.
      if (player.team === carrier.team) continue;
      const d = distance(player, carrier);
      if (d < tacklerDist) {
        tacklerDist = d;
        tackler = player;
      }
    }
    if (tackler && tryTackle(ball, tackler, carrier)) {
      pushFeed(world, `${TEAMS[tackler.team].name} win it back`);
    }
  }

  // --- The human player -------------------------------------------------
  if (controlled) {
    controlled.sprinting = Boolean(control.sprint) && controlled.stamina > 1;
    // Dribbling is slower than running free: a carrier who never passes
    // will be caught, so sprint and the pass are the escapes.
    const hasBall = ball.owner === controlled;
    const baseSpeed = controlled.sprinting ? 330 : 235;
    const speed = hasBall ? baseSpeed * 0.88 : baseSpeed;
    movePlayer(controlled, control.move.x * speed, control.move.y * speed, dt);
    if (control.passPressed && ball.owner === controlled && controlled.kickTimer <= 0) {
      const target = playerPassTarget(controlled, world);
      doPass(world, controlled, target);
    }
    if (control.shootReleased && ball.owner === controlled && controlled.kickTimer <= 0) {
      const target = playerShotTarget(controlled, world);
      doShoot(world, controlled, target, 0.35 + 0.65 * (control.charge ?? 0));
    }
    world.charge = control.shootPressed || control.charge > 0 ? control.charge : 0;
  }

  // --- Everyone else: AI -------------------------------------------------
  for (const player of world.players) {
    if (player === controlled) continue;
    if (player.kickTimer > 0) player.kickTimer -= dt;
    if (player.tackleTimer > 0) player.tackleTimer -= dt;
    const decision = decidePlayer(player, world, dt);
    movePlayer(player, decision.vx, decision.vy, dt);
    if (decision.action === 'pass' && ball.owner === player && player.kickTimer <= 0) {
      let target = null;
      if (player.passX !== undefined) target = { x: player.passX, y: player.passY };
      else {
        const mate = bestPassTarget(player, world.players.filter((p) => p.team === player.team), world.players.filter((p) => p.team !== player.team));
        if (mate) target = { x: mate.x, y: mate.y };
      }
      doPass(world, player, target);
    }
    if (decision.action === 'shoot' && ball.owner === player && player.kickTimer <= 0) {
      const target = { x: player.aimX ?? (player.team === 'home' ? PITCH.x + PITCH.width : PITCH.x), y: player.aimY ?? PITCH_CENTRE.y };
      doShoot(world, player, target, player.shotPower ?? 0.7);
    }
  }
  if (controlled) {
    if (controlled.kickTimer > 0) controlled.kickTimer -= dt;
    if (controlled.tackleTimer > 0) controlled.tackleTimer -= dt;
  }

  // --- The ball ----------------------------------------------------------
  if (ball.owner) {
    dribbleBall(ball, ball.owner);
    // A carrier can walk the ball over a line: that is a goal, or a dead
    // ball, exactly as a shot crossing it is.
    const ownedEvent = lineEvent(ball);
    if (ownedEvent === EVENT_GOAL_HOME) handleGoal(world, 'home');
    else if (ownedEvent === EVENT_GOAL_AWAY) handleGoal(world, 'away');
    else if (ownedEvent === EVENT_THROW_IN || ownedEvent === EVENT_GOAL_KICK || ownedEvent === EVENT_CORNER) {
      handleRestart(world, ownedEvent, ball.x, ball.y);
    }
  } else {
    // A loose ball is trapped by whoever can take it, nearest first: the
    // nearest player may be unable to (a pass too quick to kill), and a
    // keeper behind them still can — so every nearby player gets a try.
    const byDistance = [...world.players].sort((a, b) => distance(ball, a) - distance(ball, b));
    for (const player of byDistance) {
      if (tryTrap(ball, player)) break;
    }
    if (!ball.owner) {
      const event = stepBall(ball, dt);
      if (event === EVENT_GOAL_HOME) handleGoal(world, 'home');
      else if (event === EVENT_GOAL_AWAY) handleGoal(world, 'away');
      else if (event === EVENT_POST) world.events.push({ type: 'post' });
      else if (event === EVENT_THROW_IN || event === EVENT_GOAL_KICK || event === EVENT_CORNER) {
        handleRestart(world, event, ball.x, ball.y);
      }
    }
  }

  // --- Who does the human control now? -----------------------------------
  const next = pickControlled(world);
  if (next !== world.controlled) {
    if (world.controlled) world.controlled.controlled = false;
    world.controlled = next;
    world.controlled.controlled = true;
    world.charge = 0;
  }
}

/** Clock as MM:SS. */
export function clockText(world) {
  const total = Math.floor(world.clock);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Possession split, as a percentage for the home team. */
export function possessionSplit(world) {
  const home = world.stats.home.possession;
  const away = world.stats.away.possession;
  const total = home + away;
  return total <= 0 ? 50 : Math.round((home / total) * 100);
}
