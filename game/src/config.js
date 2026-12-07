// Stadium Strikers — every tuning number, colour and dimension in one place.
// The play area is a fixed 1280x720 logical pitch; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

// The pitch itself, inside the stadium surround.
export const PITCH = { x: 70, y: 108, width: 1140, height: 552 };
export const PITCH_CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

// Goals sit on the pitch's left and right edges. The mouth is the opening;
// the crossbar is low on purpose so a rising shot can still fly over it.
export const GOAL = { mouth: 168, depth: 30, crossbar: 92 };
export const GOAL_Y0 = PITCH_CENTRE.y - GOAL.mouth / 2;
export const GOAL_Y1 = PITCH_CENTRE.y + GOAL.mouth / 2;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One period, in match seconds. A full match is a single 3-minute period. */
export const MATCH_SECONDS = 180;

/** Seconds the referee holds the whistle before kick-off, and after a goal. */
export const COUNTDOWN_SECONDS = 3;
export const GOAL_CELEBRATION_SECONDS = 2.6;
/** Seconds a throw-in / goal-kick / corner restart banner shows. */
export const RESTART_SECONDS = 1.1;

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 2600,
  staminaMax: 100,
  sprintDrain: 34,
  staminaRegen: 22,
  kickCooldown: 0.28,
  tackleCooldown: 0.9,
};

export const BALL = {
  radius: 9,
  // Rolling friction: velocity kept per second while on the ground.
  groundKeep: 0.42,
  airKeep: 0.985,
  gravity: 1500,
  bounce: 0.42,
  // A dribbled ball rides this far ahead of its owner's feet.
  dribbleGap: 19,
  passSpeed: 560,
  shootMin: 560,
  shootMax: 880,
  maxSpeed: 1150,
};

export const TEAMS = {
  home: { key: 'home', name: 'COMETS', full: 'Crimson Comets', colour: '#e23b3b', dark: '#8f1d1d', trim: '#ffd23e', attacks: 1 },
  away: { key: 'away', name: 'ARROWS', full: 'Azure Arrows', colour: '#2f6fe0', dark: '#173a7d', trim: '#ffffff', attacks: -1 },
};

/** Formation spots, as fractions of the pitch from the team's own goal line. */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.24 },
  { role: 'DF', x: 0.24, y: 0.76 },
  { role: 'MF', x: 0.48, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.82, aiReact: 0.55, aiShoot: 0.5, gkReach: 0.8 },
  pro: { label: 'Pro', aiSpeed: 0.95, aiReact: 0.8, aiShoot: 0.75, gkReach: 1.0 },
  legend: { label: 'Legend', aiSpeed: 1.06, aiReact: 1.0, aiShoot: 0.95, gkReach: 1.18 },
};

export const PALETTE = {
  surround: '#0d1f14',
  stand: '#12291b',
  board: '#0a0f0c',
  stripeA: '#3da35a',
  stripeB: '#35854b',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  hud: '#101820',
  hudEdge: '#2a3a46',
  text: '#f4f7f2',
  muted: '#aebfb2',
  gold: '#ffd23e',
  banner: '#101820',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Event-feed lines kept on screen, newest last. */
export const FEED_MAX = 3;

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'stadium-strikers.best';
