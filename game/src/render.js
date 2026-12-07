// Stadium Strikers — all drawing: stadium, pitch, players, ball, HUD and
// screens (title, pause, goal banner, full time). Canvas 2D only, no assets.

import {
  BALL_R,
  CANVAS_H,
  CANVAS_W,
  GOAL_DEPTH,
  GOAL_HALF,
  PITCH_H,
  PITCH_W,
  PLAY_AGAIN_BUTTON,
  TEAMS,
  TITLE_BUTTONS,
  TITLE_START_BUTTON,
} from './config.js';
import { createRng } from './random.js';
import { clockText } from './world.js';

const SCALE = Math.min(
  (CANVAS_W - 110) / (PITCH_W + GOAL_DEPTH * 2),
  (CANVAS_H - 165) / PITCH_H,
);
const OX = (CANVAS_W - PITCH_W * SCALE) / 2;
const OY = 96 + ((CANVAS_H - 96 - 16) - PITCH_H * SCALE) / 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, font, color, align = 'center') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

// Deterministic crowd dots in the stands, drawn once per frame from a fixed
// precomputed list so they never shimmer.
const crowdRng = createRng(20261207);
const CROWD_COLORS = ['#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f', '#e8e8e8', '#c77dff', '#ffb703'];
const CROWD = [];
for (let i = 0; i < 900; i++) {
  const x = crowdRng.range(8, CANVAS_W - 8);
  const y = crowdRng.range(92, CANVAS_H - 8);
  const inPitch = x > OX - 16 && x < OX + PITCH_W * SCALE + 16
    && y > OY - 16 && y < OY + PITCH_H * SCALE + 16;
  if (inPitch) continue;
  CROWD.push({ x, y, c: CROWD_COLORS[Math.floor(crowdRng.next() * CROWD_COLORS.length)], r: crowdRng.range(1.6, 3.4) });
}

function drawStadium(ctx) {
  ctx.fillStyle = '#0a2e22';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Stands.
  ctx.fillStyle = '#123f31';
  ctx.fillRect(0, 86, CANVAS_W, CANVAS_H - 86);
  for (const d of CROWD) {
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Floodlight glow in the corners.
  for (const fx of [70, CANVAS_W - 70]) {
    const g = ctx.createRadialGradient(fx, 96, 8, fx, 96, 190);
    g.addColorStop(0, 'rgba(255,244,200,0.20)');
    g.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 190, 86, 380, 200);
  }
  // Hoardings.
  ctx.fillStyle = '#0d1b2a';
  ctx.fillRect(OX - 26, OY - 26, PITCH_W * SCALE + 52, 18);
  ctx.fillRect(OX - 26, OY + PITCH_H * SCALE + 8, PITCH_W * SCALE + 52, 18);
  text(ctx, 'STADIUM STRIKERS  •  CRIMSON COMETS  •  AZURE ARROWS', CANVAS_W / 2, OY - 17, 'bold 11px Arial', '#e0e1dd');
  text(ctx, 'FIVE-A-SIDE  •  THREE MINUTES  •  MOST GOALS WINS', CANVAS_W / 2, OY + PITCH_H * SCALE + 17, 'bold 11px Arial', '#e0e1dd');
}

function drawPitch(ctx) {
  ctx.save();
  ctx.translate(OX, OY);
  ctx.scale(SCALE, SCALE);
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect((i * PITCH_W) / 10, 0, PITCH_W / 10, PITCH_H);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(0, 0, PITCH_W, PITCH_H);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_W / 2, 0);
  ctx.lineTo(PITCH_W / 2, PITCH_H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_W / 2, PITCH_H / 2, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(PITCH_W / 2, PITCH_H / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, goal areas and spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : PITCH_W;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH_H / 2 - 175, 150, 350);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH_H / 2 - 118, 62, 236);
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, PITCH_H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs (only the quarter inside the pitch).
  for (const [cx, cy, a0, a1] of [
    [0, 0, 0, Math.PI / 2],
    [0, PITCH_H, -Math.PI / 2, 0],
    [PITCH_W, 0, Math.PI / 2, Math.PI],
    [PITCH_W, PITCH_H, Math.PI, Math.PI * 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a1);
    ctx.stroke();
  }
  drawGoal(ctx, 0, 1);
  drawGoal(ctx, PITCH_W, -1);
  ctx.restore();
}

function drawGoal(ctx, x, dir) {
  const cy = PITCH_H / 2;
  ctx.save();
  // Net box sticking out past the line.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(Math.min(x, x + dir * GOAL_DEPTH), cy - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const gx = x + (dir * GOAL_DEPTH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, cy - GOAL_HALF);
    ctx.lineTo(gx, cy + GOAL_HALF);
    ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    const gy = cy - GOAL_HALF + (GOAL_HALF * 2 * i) / 6;
    ctx.beginPath();
    ctx.moveTo(Math.min(x, x + dir * GOAL_DEPTH), gy);
    ctx.lineTo(Math.max(x, x + dir * GOAL_DEPTH), gy);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, cy - GOAL_HALF);
  ctx.lineTo(x + dir * GOAL_DEPTH, cy - GOAL_HALF);
  ctx.lineTo(x + dir * GOAL_DEPTH, cy + GOAL_HALF);
  ctx.lineTo(x, cy + GOAL_HALF);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, cy - GOAL_HALF, 6, 0, Math.PI * 2);
  ctx.arc(x, cy + GOAL_HALF, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayers(ctx, state) {
  ctx.save();
  ctx.translate(OX, OY);
  ctx.scale(SCALE, SCALE);
  for (const p of state.players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 15, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = team.dark;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.fx * 13, p.y + p.fy * 13);
    ctx.stroke();
    // Number.
    ctx.font = 'bold 12px Arial';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Controlled player: gold ring, marker and stamina bar.
    if (state.screen === 'game' && p.idx === state.controlled && state.phase !== 'fulltime') {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30);
      ctx.lineTo(p.x - 7, p.y - 40);
      ctx.lineTo(p.x + 7, p.y - 40);
      ctx.closePath();
      ctx.fill();
      const w = 36;
      const frac = Math.max(0, p.stamina / 100);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + 24, w, 5);
      ctx.fillStyle = frac > 0.45 ? '#80ed99' : frac > 0.2 ? '#ffd166' : '#ef476f';
      ctx.fillRect(p.x - w / 2, p.y + 24, w * frac, 5);
    }
  }
  // Ball, with its shadow on the ground and the ball itself lifted by z.
  const b = state.ball;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 7, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - b.z * 0.85;
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#222';
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(b.x - 2.5, by - 2, 2.2, 0, Math.PI * 2);
  ctx.arc(b.x + 3.5, by + 2.5, 2.2, 0, Math.PI * 2);
  ctx.arc(b.x + 1, by - 4.5, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Charge ring while the controlled player winds up a shot.
  if (state.charging && state.charge > 0) {
    const c = state.players[state.controlled];
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.charge);
    ctx.stroke();
  }
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  const w = 470;
  const h = 56;
  const x = (CANVAS_W - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(5,20,14,0.85)';
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 12);
  ctx.stroke();
  text(ctx, TEAMS.home.short, x + 52, y + h / 2 + 1, 'bold 24px Arial', TEAMS.home.color);
  text(ctx, `${state.scoreH}  –  ${state.scoreA}`, x + w / 2 - 28, y + h / 2 + 1, 'bold 30px Arial', '#ffffff');
  text(ctx, TEAMS.away.short, x + w - 118, y + h / 2 + 1, 'bold 24px Arial', TEAMS.away.color);
  text(ctx, clockText(state), x + w - 52, y + h / 2 + 1, 'bold 22px Arial', '#ffd166');
  if (state.muted) text(ctx, 'MUTED (M)', CANVAS_W - 70, y + h / 2, 'bold 13px Arial', '#adb5bd');
  // Difficulty sits top-left, clear of the scoreboard.
  text(ctx, state.difficulty.toUpperCase(), 18, y + h / 2, 'bold 13px Arial', '#adb5bd', 'left');
}

function drawFeed(ctx, state) {
  const items = state.feed.slice(-5);
  let y = CANVAS_H - 18 - items.length * 24;
  for (const item of items) {
    const w = ctx.measureText(item.text).width + 22;
    ctx.font = '13px Arial';
    const tw = ctx.measureText(item.text).width + 22;
    ctx.fillStyle = 'rgba(5,20,14,0.72)';
    rr(ctx, 14, y, tw, 20, 6);
    ctx.fill();
    text(ctx, item.text, 25, y + 10, '13px Arial', '#e9ecef', 'left');
    y += 24;
  }
}

function drawHints(ctx) {
  text(ctx, 'WASD / arrows move   ·   J / Space pass   ·   K / X shoot (hold to charge)   ·   Shift sprint   ·   P pause   ·   M mute',
    CANVAS_W - 16, CANVAS_H - 10, '12px Arial', '#adb5bd', 'right');
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(4,20,12,0.82)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  text(ctx, 'STADIUM STRIKERS', CANVAS_W / 2, 132, 'bold 68px Arial', '#ffffff');
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(CANVAS_W / 2 - 190, 172, 380, 4);
  text(ctx, 'Crimson Comets  vs  Azure Arrows  ·  5-a-side  ·  3 minutes  ·  most goals wins',
    CANVAS_W / 2, 208, 'bold 19px Arial', '#e9ecef');
  text(ctx, 'CHOOSE YOUR DIFFICULTY', CANVAS_W / 2, 268, 'bold 17px Arial', '#adb5bd');
  for (const b of TITLE_BUTTONS) {
    const selected = state.difficulty === b.key;
    ctx.fillStyle = selected ? '#1d3557' : 'rgba(255,255,255,0.08)';
    rr(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.stroke();
    const diffKey = b.key;
    const label = diffKey.charAt(0).toUpperCase() + diffKey.slice(1);
    text(ctx, label, b.x + b.w / 2, b.y + 22, 'bold 20px Arial', selected ? '#ffd166' : '#ffffff');
    const blurb = { amateur: 'Gentle keepers', pro: 'A fair fight', legend: 'Ruthless AI' }[diffKey];
    text(ctx, blurb, b.x + b.w / 2, b.y + 44, '13px Arial', '#ced4da');
  }
  const s = TITLE_START_BUTTON;
  ctx.fillStyle = '#2f9e4f';
  rr(ctx, s.x, s.y, s.w, s.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, s.x, s.y, s.w, s.h, 12);
  ctx.stroke();
  text(ctx, 'KICK OFF', s.x + s.w / 2, s.y + s.h / 2 + 1, 'bold 24px Arial', '#ffffff');
  text(ctx, 'or press SPACE  ·  1 / 2 / 3 picks a difficulty',
    CANVAS_W / 2, s.y + s.h + 28, '15px Arial', '#adb5bd');
  text(ctx, 'Move WASD / arrows  ·  J or Space pass  ·  hold K or X to charge a shot  ·  Shift sprint  ·  P pause  ·  M mute',
    CANVAS_W / 2, s.y + s.h + 56, '14px Arial', '#e9ecef');
}

function drawCountdown(ctx, state) {
  const n = Math.max(1, Math.ceil(state.countdown));
  text(ctx, String(n), CANVAS_W / 2, CANVAS_H / 2 - 10, 'bold 110px Arial', 'rgba(255,255,255,0.92)');
  text(ctx, 'KICK-OFF', CANVAS_W / 2, CANVAS_H / 2 + 72, 'bold 22px Arial', '#ffd166');
}

function drawGoalBanner(ctx, state) {
  const team = TEAMS[state.lastScorer || 'home'];
  const pop = 1 + Math.max(0, (state.bannerT - 1.6)) * 0.12;
  ctx.save();
  ctx.translate(CANVAS_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(5,20,14,0.55)';
  rr(ctx, -330, -78, 660, 156, 18);
  ctx.fill();
  text(ctx, 'GOAL!', 0, -18, 'bold 84px Arial', team.color);
  text(ctx, `${team.name}  —  ${state.scoreH} - ${state.scoreA}`, 0, 48, 'bold 26px Arial', '#ffffff');
  ctx.restore();
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4,20,12,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  text(ctx, 'PAUSED', CANVAS_W / 2, CANVAS_H / 2 - 12, 'bold 56px Arial', '#ffffff');
  text(ctx, 'Press P to resume', CANVAS_W / 2, CANVAS_H / 2 + 44, 'bold 20px Arial', '#ffd166');
}

function drawFulltime(ctx, state) {
  ctx.fillStyle = 'rgba(4,20,12,0.86)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const w = 620;
  const h = 480;
  const x = (CANVAS_W - w) / 2;
  const y = 96;
  ctx.fillStyle = '#0d1b2a';
  rr(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 16);
  ctx.stroke();
  text(ctx, 'FULL TIME', CANVAS_W / 2, y + 44, 'bold 40px Arial', '#ffffff');
  const result = state.scoreH === state.scoreA
    ? 'DRAW'
    : state.scoreH > state.scoreA ? 'CRIMSON COMETS WIN' : 'AZURE ARROWS WIN';
  text(ctx, result, CANVAS_W / 2, y + 88, 'bold 22px Arial', '#ffd166');
  text(ctx, `${state.scoreH}  –  ${state.scoreA}`, CANVAS_W / 2, y + 138, 'bold 52px Arial', '#ffffff');
  text(ctx, 'Crimson Comets', x + 150, y + 138, 'bold 15px Arial', TEAMS.home.color, 'right');
  text(ctx, 'Azure Arrows', x + w - 150, y + 138, 'bold 15px Arial', TEAMS.away.color, 'left');
  const st = state.stats;
  const possTotal = Math.max(1, st.possH + st.possA);
  const possH = Math.round((st.possH / possTotal) * 100);
  const rows = [
    ['Shots', st.shotsH, st.shotsA],
    ['On target', st.onTargetH, st.onTargetA],
    ['Saves', st.savesH, st.savesA],
    ['Passes', st.passesH, st.passesA],
    ['Corners', st.cornersH, st.cornersA],
    ['Possession', `${possH}%`, `${100 - possH}%`],
  ];
  let ry = y + 196;
  text(ctx, 'CRI', x + 130, ry - 4, 'bold 14px Arial', TEAMS.home.color, 'left');
  text(ctx, 'AZU', x + w - 130, ry - 4, 'bold 14px Arial', TEAMS.away.color, 'right');
  for (const [label, a, b] of rows) {
    ry += 30;
    text(ctx, String(a), x + 130, ry, 'bold 17px Arial', '#ffffff', 'left');
    text(ctx, label, CANVAS_W / 2, ry, '15px Arial', '#adb5bd');
    text(ctx, String(b), x + w - 130, ry, 'bold 17px Arial', '#ffffff', 'right');
  }
  const pb = PLAY_AGAIN_BUTTON;
  ctx.fillStyle = '#2f9e4f';
  rr(ctx, pb.x, pb.y, pb.w, pb.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  rr(ctx, pb.x, pb.y, pb.w, pb.h, 12);
  ctx.stroke();
  text(ctx, 'PLAY AGAIN', pb.x + pb.w / 2, pb.y + pb.h / 2 + 1, 'bold 22px Arial', '#ffffff');
}

export function draw(state, ctx) {
  drawStadium(ctx);
  drawPitch(ctx);
  drawPlayers(ctx, state);
  if (state.screen === 'game') {
    drawScoreboard(ctx, state);
    drawFeed(ctx, state);
    drawHints(ctx);
  }
  if (state.screen === 'title') drawTitle(ctx, state);
  if (state.phase === 'countdown' && state.screen === 'game') drawCountdown(ctx, state);
  if (state.phase === 'goal') drawGoalBanner(ctx, state);
  if (state.paused) drawPause(ctx);
  if (state.phase === 'fulltime') drawFulltime(ctx, state);
}
