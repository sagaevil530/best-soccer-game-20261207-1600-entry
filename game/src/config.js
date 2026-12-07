// Pocket Soccer — Azure Cup: every tuning number and colour in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of playing time. */
export const MATCH_SECONDS = 120;

/** Pitch rectangle (the green area) inside the 1280x720 canvas. */
export const PITCH = { x: 48, y: 84, width: 1184, height: 556 };
export const GOAL_MOUTH = { top: 302, bottom: 418 };
export const GOAL_DEPTH = 30;
export const CROSSBAR_HEIGHT = 46;

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;
export const TEAM_SIZE = 5;

export const PLAYER = {
  accel: 2400,
  maxSpeed: 265,
  sprintSpeed: 335,
  dribbleSpeed: 225,
  tackleRange: 24,
  tackleCooldown: 0.9,
  staminaDrain: 34,
  staminaRegen: 16,
  lowStaminaSpeed: 0.78,
};

export const BALL = {
  friction: 1.15,
  rollFriction: 0.55,
  maxShotSpeed: 980,
  minShotSpeed: 420,
  passSpeed: 470,
  clearanceSpeed: 560,
  gravity: 620,
  bounce: 0.62,
  captureSpeed: 520,
};

export const AI = {
  shootRange: 360,
  passPressureRange: 90,
  chaseSpeed: 0.96,
  supportSpeed: 0.8,
  keeperRushRange: 150,
  decisionInterval: 0.25,
};

export const TEAMS = [
  {
    id: 0,
    name: 'AZURE SHARKS',
    short: 'AZU',
    shirt: '#2f7fe0',
    shirtDark: '#1d5cb0',
    shorts: '#f2f6ff',
    socks: '#2f7fe0',
    attackX: 1,
    kitLabel: 'Blue',
  },
  {
    id: 1,
    name: 'CRIMSON FOXES',
    short: 'CRI',
    shirt: '#e0403c',
    shirtDark: '#a92a28',
    shorts: '#ffffff',
    socks: '#e0403c',
    attackX: -1,
    kitLabel: 'Red',
  },
];

export const PALETTE = {
  backdrop: '#0d2b16',
  stand: '#12351d',
  grassA: '#2fa055',
  grassB: '#2a9249',
  line: '#eaf6ec',
  net: '#dfe9df',
  post: '#f5f5f5',
  ball: '#f8f8f2',
  ballPanel: '#222222',
  hud: '#0b1f12',
  hudEdge: '#2f7a45',
  text: '#f4f8f4',
  muted: '#b9d6bf',
  gold: '#ffd94d',
  white: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
