// Every tuning number and colour in one place. The sector is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** The mission: survey points needed, then dock home before the star-date runs out. */
export const MISSION = {
  goalPoints: 100,
  timeLimit: 300,
  fuelStart: 120,
  hullStart: 100,
  /** Survey points per scan by body class, before the body's own value multiplier. */
  scanBase: 10,
};

/** Ship handling: thrust acceleration, top speed, gentle space drag, turn feel. */
export const SHIP = {
  radius: 13,
  thrust: 260,
  maxSpeed: 320,
  drag: 0.22,
  /** Autopilot thrust is gentler than the player's hand on the stick. */
  autoThrust: 170,
  /** Seconds of no damage after a hit. */
  invulnerable: 1.2,
};

/** Fuel: what a second of thrust costs, what a scan costs, what the depot gives back. */
export const FUEL = {
  thrustPerSecond: 2.2,
  scanCost: 1.5,
  depotRefill: 45,
};

/** Scan: how close you must be, and how long the scan ring takes to close. */
export const SCAN = {
  range: 130,
  seconds: 1.4,
  cooldown: 0.6,
};

/** Hazards: asteroid hit damage and knockback, storm drain per second inside. */
export const HAZARD = {
  rockHit: 12,
  rockKnock: 190,
  stormDrain: 7,
};

/** Score: survey points are the core; leftovers and damage adjust the total. */
export const SCORE = {
  fuelBonusPerUnit: 2,
  timeBonusPerSecond: 1,
  damagePenaltyPerHull: 1,
  rescuePenalty: 60,
  completionBonus: 50,
};

/** The star sector: home station at the centre, rings of bodies around it. */
export const SECTOR = {
  home: { x: 640, y: 360 },
  innerRadius: 170,
  midRadius: 300,
  outerRadius: 440,
  /** How many drifting rocks seed each belt. */
  beltRocks: 18,
  storm: { x: 1020, y: 130, radius: 120 },
};

/** Body classes: name pool, colour, ring, value multiplier, radius range. */
export const BODY_CLASSES = [
  { kind: 'rocky', label: 'Rocky World', color: '#b08968', ring: 'inner', value: 1, rMin: 22, rMax: 30 },
  { kind: 'ocean', label: 'Ocean World', color: '#4fa8d8', ring: 'inner', value: 1, rMin: 24, rMax: 32 },
  { kind: 'desert', label: 'Desert World', color: '#d8a24a', ring: 'mid', value: 2, rMin: 24, rMax: 32 },
  { kind: 'jungle', label: 'Jungle World', color: '#5da85d', ring: 'mid', value: 2, rMin: 26, rMax: 34 },
  { kind: 'ice', label: 'Ice World', color: '#a8d8e8', ring: 'outer', value: 3, rMin: 24, rMax: 32 },
  { kind: 'volcanic', label: 'Volcanic World', color: '#d85a3a', ring: 'outer', value: 3, rMin: 26, rMax: 34 },
  { kind: 'relic', label: 'Ancient Relic', color: '#c78bf0', ring: 'outer', value: 4, rMin: 20, rMax: 24 },
  { kind: 'depot', label: 'Fuel Depot', color: '#f2c94c', ring: 'mid', value: 1, rMin: 20, rMax: 24 },
];

export const PALETTE = {
  backdrop: '#05070f',
  deep: '#0a0f22',
  nebulaA: '#1c2a55',
  nebulaB: '#3a1c55',
  nebulaC: '#123a3a',
  star: '#e8ecff',
  ship: '#ffd166',
  shipFlame: '#ff7b2f',
  trail: 'rgba(255, 209, 102, 0.35)',
  hull: '#4fc3f7',
  fuel: '#f2c94c',
  danger: '#e5534b',
  panel: 'rgba(10, 16, 34, 0.82)',
  panelEdge: '#2c3a5e',
  text: '#eef1f5',
  muted: '#9aa5bd',
  gold: '#f2c94c',
  scanRing: '#7fe3ff',
  home: '#7be0a3',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-voyage.best';

/** How many log lines the discovery panel keeps on screen. */
export const LOG_LINES = 5;
