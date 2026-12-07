// Everything the eye sees: the stadium, the pitch, the players, the ball, the
// scoreboard and every screen. One canvas, one logical 1280x720 space, scaled
// to the window; the game underneath never knows the screen size.
import {
  FONT, GOAL, GOAL_Y0, GOAL_Y1, MATCH_SECONDS, PALETTE, PITCH,
  PITCH_CENTRE, PLAYER, TEAMS, VIEW,
} from './config.js';
import { createRandom } from './random.js';
import { clockText, possessionSplit } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_RESTART = 'restart';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

/** Clickable buttons, in logical pixels, shared with the input handling. */
export const BUTTONS = {
  title: {
    amateur: { x: 350, y: 452, w: 180, h: 54 },
    pro: { x: 550, y: 452, w: 180, h: 54 },
    legend: { x: 750, y: 452, w: 180, h: 54 },
    start: { x: 520, y: 536, w: 240, h: 60 },
  },
  fulltime: {
    again: { x: 510, y: 556, w: 260, h: 60 },
  },
};

const ADS = ['STADIUM STRIKERS', 'MAKEFUN COLA', 'PIXEL BOOTS', 'GOAL! ENERGY', 'COMET SPORTS', 'ARROW AIRLINES'];

/** The crowd is drawn from a fixed seed, so it never shimmers between frames. */
function makeCrowd() {
  const random = createRandom(20261207);
  const dots = [];
  const colours = ['#e8dcc0', '#c9d6e8', '#e8b0b0', '#b0e8c0', '#d8c9e8', '#f0e0a0', '#a8c8d8'];
  const regions = [
    { x: 16, y: 14, w: 1248, h: 62 },
    { x: 16, y: 676, w: 1248, h: 30 },
    { x: 8, y: 96, w: 44, h: 540 },
    { x: 1228, y: 96, w: 44, h: 540 },
  ];
  for (const region of regions) {
    const count = Math.floor((region.w * region.h) / 90);
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: region.x + random.range(0, region.w),
        y: region.y + random.range(0, region.h),
        r: random.range(1.4, 2.6),
        colour: random.pick(colours),
      });
    }
  }
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd();

  function drawStands() {
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(10, 8, 1260, 76);
    ctx.fillRect(10, 668, 1260, 44);
    ctx.fillRect(4, 92, 52, 536);
    ctx.fillRect(1224, 92, 52, 536);
    for (const dot of crowd) {
      ctx.fillStyle = dot.colour;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Advertising boards between the stands and the pitch.
    ctx.fillStyle = PALETTE.board;
    ctx.fillRect(PITCH.x - 6, PITCH.y - 16, PITCH.width + 12, 12);
    ctx.fillRect(PITCH.x - 6, PITCH.y + PITCH.height + 4, PITCH.width + 12, 12);
    ctx.fillStyle = '#dfe8df';
    ctx.font = `bold 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i += 1) {
      const x = PITCH.x + ((i + 0.5) / 6) * PITCH.width;
      ctx.fillText(ADS[i], x, PITCH.y - 10);
      ctx.fillText(ADS[(i + 3) % 6], x, PITCH.y + PITCH.height + 10);
    }
  }

  function drawPitch() {
    const stripeW = PITCH.width / 12;
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CENTRE.x, PITCH.y);
    ctx.lineTo(PITCH_CENTRE.x, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(x0, PITCH_CENTRE.y - 132, dir * 148, 264);
      ctx.strokeRect(x0, PITCH_CENTRE.y - 74, dir * 62, 148);
      ctx.beginPath();
      ctx.arc(x0 + dir * 148, PITCH_CENTRE.y, 66, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(x0 + dir * 104, PITCH_CENTRE.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(x0, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x0, GOAL_Y0, GOAL.depth, GOAL.mouth);
      // Net mesh.
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let y = GOAL_Y0; y <= GOAL_Y1; y += 12) {
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + GOAL.depth, y);
        ctx.stroke();
      }
      for (let x = x0; x <= x0 + GOAL.depth; x += 10) {
        ctx.beginPath();
        ctx.moveTo(x, GOAL_Y0);
        ctx.lineTo(x, GOAL_Y1);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0 + (side === 0 ? GOAL.depth : 0), GOAL_Y0);
      ctx.lineTo(x0 + (side === 0 ? GOAL.depth : 0), GOAL_Y1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, GOAL_Y0);
      ctx.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, GOAL_Y1);
      ctx.stroke();
    }
  }

  function drawPlayer(player, isControlled, charge) {
    const team = TEAMS[player.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 12, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player: gold ring and a marker above.
    if (isControlled) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER.radius - 14);
      ctx.lineTo(player.x - 7, player.y - PLAYER.radius - 24);
      ctx.lineTo(player.x + 7, player.y - PLAYER.radius - 24);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + player.faceX * (PLAYER.radius + 4), player.y + player.faceY * (PLAYER.radius + 4));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x, player.y + 0.5);
    // Stamina bar under the controlled player.
    if (isControlled) {
      const w = 44;
      const ratio = player.stamina / PLAYER.staminaMax;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      roundRect(ctx, player.x - w / 2, player.y + PLAYER.radius + 6, w, 6, 3);
      ctx.fill();
      ctx.fillStyle = ratio > 0.35 ? '#7ee081' : '#ffb020';
      roundRect(ctx, player.x - w / 2, player.y + PLAYER.radius + 6, w * ratio, 6, 3);
      ctx.fill();
      // Shot power meter while charging.
      if (charge > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        roundRect(ctx, player.x - w / 2, player.y - PLAYER.radius - 34, w, 8, 4);
        ctx.fill();
        ctx.fillStyle = charge > 0.66 ? '#ff5a4e' : charge > 0.33 ? '#ffd23e' : '#7ee081';
        roundRect(ctx, player.x - w / 2, player.y - PLAYER.radius - 34, w * charge, 8, 4);
        ctx.fill();
      }
    }
  }

  function drawBall(ball) {
    // Ground shadow stays where the ball will land; the ball itself rises.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 7, 10 - Math.min(ball.z * 0.04, 5), 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z * 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
    ctx.fill();
    for (const [dx, dy] of [[-6, -4], [6, -4], [0, 6]]) {
      ctx.beginPath();
      ctx.arc(ball.x + dx, by + dy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScoreboardClean(world) {
    const bar = { x: 400, y: 6, w: 480, h: 52 };
    ctx.fillStyle = PALETTE.hud;
    roundRect(ctx, bar.x, bar.y, bar.w, bar.h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 1.5;
    roundRect(ctx, bar.x, bar.y, bar.w, bar.h, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = TEAMS.home.colour;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(TEAMS.home.name, 512, bar.y + 18);
    ctx.fillStyle = TEAMS.away.colour;
    ctx.fillText(TEAMS.away.name, 768, bar.y + 18);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${world.score.home} – ${world.score.away}`, 640, bar.y + 19);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(clockText(world), 640, bar.y + 42);
  }

  function drawFeed(world) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `13px ${FONT}`;
    world.feed.forEach((line, i) => {
      const y = VIEW.height - 16 - (world.feed.length - 1 - i) * 20;
      ctx.fillStyle = 'rgba(10,16,12,0.72)';
      const w = ctx.measureText(line).width + 16;
      roundRect(ctx, 12, y - 14, w, 18, 5);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(line, 20, y);
    });
  }

  function drawControlsHint(muted) {
    ctx.textAlign = 'right';
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD / Arrows move · J pass · K shoot (hold to charge) · Shift sprint · P pause · M sound ' + (muted ? 'OFF' : 'ON'), VIEW.width - 14, VIEW.height - 8);
  }

  function drawBanner(title, sub, colour) {
    ctx.fillStyle = 'rgba(8,12,10,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText(title, VIEW.width / 2, VIEW.height / 2 - 30);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillText(sub, VIEW.width / 2, VIEW.height / 2 + 40);
    }
  }

  function drawButton(rect, label, active) {
    ctx.fillStyle = active ? PALETTE.gold : '#1d2b22';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = active ? '#8a6d00' : '#3a5244';
    ctx.lineWidth = 2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.stroke();
    ctx.fillStyle = active ? '#1a1a1a' : PALETTE.text;
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  }

  function drawTitleScreen(world, difficultyKey, best) {
    ctx.fillStyle = 'rgba(6,12,8,0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText('STADIUM STRIKERS', VIEW.width / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `26px ${FONT}`;
    ctx.fillText('Five-a-side football. You are the Comets — beat the Arrows.', VIEW.width / 2, 212);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('One 3-minute match. Most goals wins. Pass, sprint, shoot — and mind your stamina.', VIEW.width / 2, 246);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('CHOOSE YOUR OPPOSITION', VIEW.width / 2, 420);
    drawButton(BUTTONS.title.amateur, 'Amateur', difficultyKey === 'amateur');
    drawButton(BUTTONS.title.pro, 'Pro', difficultyKey === 'pro');
    drawButton(BUTTONS.title.legend, 'Legend', difficultyKey === 'legend');
    drawButton(BUTTONS.title.start, '▶  KICK OFF', false);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('WASD / Arrows — move    ·    J / Space — pass    ·    K / X — shoot (hold to charge)    ·    Shift — sprint', VIEW.width / 2, 624);
    ctx.fillText('Mouse — pick a difficulty and press Kick Off.  P pauses, M mutes.', VIEW.width / 2, 650);
    if (best) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(`Best result so far: ${best}`, VIEW.width / 2, 686);
    }
  }

  function drawFullTimeScreen(world) {
    const { home, away } = world.score;
    const result = home > away ? 'YOU WIN!' : home < away ? 'YOU LOSE' : 'DRAW';
    const colour = home > away ? PALETTE.gold : home < away ? '#ff6b5e' : PALETTE.text;
    ctx.fillStyle = 'rgba(6,12,8,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText(result, VIEW.width / 2, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(`Comets ${home} – ${away} Arrows`, VIEW.width / 2, 210);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FULL TIME', VIEW.width / 2, 256);
    // Match stats.
    const stats = [
      ['Shots', world.stats.home.shots, world.stats.away.shots],
      ['Passes', world.stats.home.passes, world.stats.away.passes],
      ['Possession', `${possessionSplit(world)}%`, `${100 - possessionSplit(world)}%`],
    ];
    ctx.font = `18px ${FONT}`;
    let y = 320;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('COMETS', 480, y - 8);
    ctx.fillText('ARROWS', 800, y - 8);
    for (const [label, h, a] of stats) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(label, 640, y + 22);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(String(h), 480, y + 22);
      ctx.fillText(String(a), 800, y + 22);
      y += 44;
    }
    drawButton(BUTTONS.fulltime.again, '↻  PLAY AGAIN', false);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Press Enter or click Play Again for a rematch.', VIEW.width / 2, 648);
  }

  function drawPauseScreen() {
    ctx.fillStyle = 'rgba(6,12,8,0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 20);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Esc to carry on.', VIEW.width / 2, VIEW.height / 2 + 30);
  }

  function draw(world, screen, extra) {
    const { muted = false, best = null, difficultyKey = 'pro' } = extra || {};
    drawStands();
    drawPitch();
    drawGoals();
    // Players furthest up the pitch paint first, so nearer ones overlap.
    const ordered = [...world.players].sort((a, b) => a.y - b.y);
    for (const player of ordered) {
      drawPlayer(player, player === world.controlled && screen !== SCREEN_TITLE, world.charge);
    }
    drawBall(world.ball);
    if (screen !== SCREEN_TITLE) drawScoreboardClean(world);
    if (screen === SCREEN_PLAY || screen === SCREEN_RESTART) drawFeed(world);
    if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN || screen === SCREEN_RESTART) drawControlsHint(muted);
    if (screen === SCREEN_TITLE) drawTitleScreen(world, difficultyKey, best);
    if (screen === SCREEN_COUNTDOWN) {
      const n = Math.max(1, Math.ceil(world.countdown));
      drawBanner(String(n), world.clock <= 0.1 ? 'Kick-off!' : '', PALETTE.text);
    }
    if (screen === SCREEN_GOAL && world.scorer) {
      const team = TEAMS[world.scorer.team];
      drawBanner('GOAL!', `${team.full} — ${world.score.home}–${world.score.away}`, team.colour);
    }
    if (screen === SCREEN_RESTART && world.restartKind) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 30px ${FONT}`;
      ctx.fillText(world.restartKind === 'throw-in' ? 'Throw-in' : world.restartKind === 'corner' ? 'Corner' : 'Goal kick', VIEW.width / 2, 150);
    }
    if (screen === SCREEN_FULLTIME) drawFullTimeScreen(world);
    if (screen === SCREEN_PAUSED) drawPauseScreen();
  }

  return { draw, canvas };
}
