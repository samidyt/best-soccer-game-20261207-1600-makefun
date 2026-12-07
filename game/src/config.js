// Stadium Strikers — tuning, teams, pitch and difficulty.
// All numbers are in pitch units: the pitch is 1000 x 640, goals on the
// left (x = 0, defended by the home side) and right (x = 1000).

export const PITCH_W = 1000;
export const PITCH_H = 640;
export const GOAL_HALF = 85; // half the width of the goal mouth
export const GOAL_DEPTH = 36; // how far the net sticks out past the line
export const CROSSBAR = 64; // ball height that still counts as under the bar
export const POST_R = 7;
export const BALL_R = 9;
export const PLAYER_R = 16;
export const MATCH_SECONDS = 180; // a 3-minute match
export const COUNTDOWN_SECONDS = 1.8;
export const GOAL_BANNER_SECONDS = 1.6;
export const RESTART_SECONDS = 1.0;
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Crimson Comets',
    short: 'CRI',
    color: '#e63946',
    dark: '#8d0801',
    trim: '#ffd166',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Azure Arrows',
    short: 'AZU',
    color: '#4361ee',
    dark: '#14213d',
    trim: '#90e0ef',
    attacksRight: false,
  },
};

// Base formation for the home side (attacks right). The away side mirrors x.
export const FORMATION = [
  { role: 'GK', x: 56, y: 320 },
  { role: 'DF', x: 268, y: 168 },
  { role: 'DF', x: 268, y: 472 },
  { role: 'MF', x: 468, y: 320 },
  { role: 'FW', x: 636, y: 320 },
];

export const DIFFICULTY = {
  amateur: {
    key: 'amateur',
    label: 'Amateur',
    blurb: 'Gentle keepers, slower rivals',
    aiSpeed: 0.84,
    aiReact: 0.65,
    keeperSkill: 0.68,
    aiShot: 0.5,
    aiPass: 0.75,
    tackle: 0.38,
  },
  pro: {
    key: 'pro',
    label: 'Pro',
    blurb: 'A fair fight, end to end',
    aiSpeed: 0.96,
    aiReact: 0.9,
    keeperSkill: 0.9,
    aiShot: 0.72,
    aiPass: 0.9,
    tackle: 0.52,
  },
  legend: {
    key: 'legend',
    label: 'Legend',
    blurb: 'Ruthless AI, brick-wall keepers',
    aiSpeed: 1.08,
    aiReact: 1.15,
    keeperSkill: 1.14,
    aiShot: 0.92,
    aiPass: 1.0,
    tackle: 0.66,
  },
};

export const TUNING = {
  gravity: 900, // ball vertical pull, units / s^2
  walkSpeed: 214, // outfield walk speed, units / s
  keeperSpeed: 208,
  carrySpeed: 0.93, // carrier moves a little slower with the ball
  sprintMult: 1.42,
  staminaDrain: 30, // per second while sprinting
  staminaRegen: 17, // per second while not sprinting
  staminaMin: 100,
  ballGroundFriction: 250, // deceleration while rolling
  ballAirDrag: 46,
  trapRadius: 32,
  trapBallSpeed: 430, // a ball slower than this can be trapped
  tackleRadius: 27,
  tackleCooldown: 0.95,
  tackleNoTrap: 0.7, // carrier cannot re-trap right after losing the ball
  passNoTrap: 0.45, // passer cannot catch their own pass straight back
  passSpeed: 560,
  shotBaseSpeed: 520,
  shotExtraSpeed: 380, // added at full charge
  shootRange: 330, // AI starts thinking about shooting inside this
  chargeSeconds: 0.85, // hold K/X this long for a full-power shot
};

// Title-screen buttons, in canvas coordinates (1280 x 720).
export const TITLE_BUTTONS = [
  { key: 'amateur', x: 250, y: 428, w: 240, h: 62 },
  { key: 'pro', x: 520, y: 428, w: 240, h: 62 },
  { key: 'legend', x: 790, y: 428, w: 240, h: 62 },
];
export const TITLE_START_BUTTON = { x: 490, y: 522, w: 300, h: 64 };
export const PLAY_AGAIN_BUTTON = { x: 490, y: 596, w: 300, h: 60 };
