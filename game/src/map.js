// The star sector: one seeded layout of a home station, survey bodies in three rings,
// two asteroid belts and an ion storm, plus the background stars and nebulae. Pure data —
// no drawing and no browser in here, so the same seed always builds the same sector.
import { BODY_CLASSES, FIELD, SECTOR } from './config.js';
import { pick } from './random.js';

/** Names for survey bodies, drawn from a pool so no two share a name in one sector. */
const NAME_POOL = [
  'Aurel', 'Boreas', 'Caelum', 'Dione', 'Eos', 'Fauna', 'Ganymede', 'Halcyon',
  'Iris', 'Juno', 'Kepler', 'Lyra', 'Mira', 'Nyx', 'Orion', 'Pallas',
  'Quilla', 'Rhea', 'Selene', 'Thalia', 'Umbra', 'Vega', 'Wren', 'Xanthe',
];

/** Place a body on a ring at a given angle, jittered so rings never look machined. */
function ringPoint(random, cx, cy, radius, angle, jitter) {
  const r = radius + (random() - 0.5) * jitter;
  return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
}

/** Build one sector from a seeded random. Returns plain objects the world and renderer share. */
export function createSector(random) {
  const cx = SECTOR.home.x;
  const cy = SECTOR.home.y;
  const names = [...NAME_POOL];
  const takeName = () => names.splice(Math.floor(random() * names.length), 1)[0];

  // Background: far stars and soft nebula blobs, fixed in the sector for the renderer's parallax.
  const stars = [];
  for (let i = 0; i < 190; i += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 0.6 + random() * 1.5,
      twinkle: random() * Math.PI * 2,
      depth: 0.25 + random() * 0.75,
    });
  }
  const nebulae = [];
  const nebulaColors = ['#1c2a55', '#3a1c55', '#123a3a', '#40204a'];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 120 + random() * 190,
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  // Survey bodies: inner ring (safe, low value), mid ring, outer ring (rich, far).
  const bodies = [];
  const layout = [
    { cls: BODY_CLASSES[0], ring: SECTOR.innerRadius, angle: -0.9 },
    { cls: BODY_CLASSES[1], ring: SECTOR.innerRadius, angle: 0.7 },
    { cls: BODY_CLASSES[0], ring: SECTOR.innerRadius, angle: 2.4 },
    { cls: BODY_CLASSES[2], ring: SECTOR.midRadius, angle: -1.8 },
    { cls: BODY_CLASSES[3], ring: SECTOR.midRadius, angle: -0.2 },
    { cls: BODY_CLASSES[7], ring: SECTOR.midRadius, angle: 1.3 },
    { cls: BODY_CLASSES[3], ring: SECTOR.midRadius, angle: 2.6 },
    { cls: BODY_CLASSES[4], ring: SECTOR.outerRadius, angle: -2.5 },
    { cls: BODY_CLASSES[5], ring: SECTOR.outerRadius, angle: -1.1 },
    { cls: BODY_CLASSES[6], ring: SECTOR.outerRadius, angle: 0.4 },
    { cls: BODY_CLASSES[4], ring: SECTOR.outerRadius, angle: 1.7 },
    { cls: BODY_CLASSES[5], ring: SECTOR.outerRadius, angle: 2.9 },
  ];
  for (const slot of layout) {
    const p = ringPoint(random, cx, cy, slot.ring, slot.angle, 46);
    // Keep bodies inside the field with room for their radius.
    const r = slot.cls.rMin + random() * (slot.cls.rMax - slot.cls.rMin);
    bodies.push({
      kind: slot.cls.kind,
      label: slot.cls.label,
      name: takeName(),
      color: slot.cls.color,
      value: slot.cls.value,
      x: Math.min(FIELD.width - r - 14, Math.max(r + 14, p.x)),
      y: Math.min(FIELD.height - r - 14, Math.max(r + 14, p.y)),
      radius: r,
      scanned: false,
      ring: slot.cls.ring,
      spin: random() * Math.PI * 2,
      spinSpeed: (random() - 0.5) * 0.25,
    });
  }

  // Asteroid belts: two arcs of drifting rocks between the rings.
  const rocks = [];
  const beltAngles = [0.3, 2.2];
  for (const baseAngle of beltAngles) {
    for (let i = 0; i < SECTOR.beltRocks; i += 1) {
      const angle = baseAngle + (random() - 0.5) * 2.0;
      const radius = 235 + random() * 60;
      const p = ringPoint(random, cx, cy, radius, angle, 10);
      rocks.push({
        x: p.x,
        y: p.y,
        radius: 5 + random() * 9,
        vx: (random() - 0.5) * 14,
        vy: (random() - 0.5) * 14,
        spin: random() * Math.PI * 2,
      });
    }
  }

  return {
    home: { ...SECTOR.home, radius: 26 },
    storm: { ...SECTOR.storm },
    stars,
    nebulae,
    bodies,
    rocks,
  };
}

/** Straight-line distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Fuel an autopilot leg roughly costs: distance times a per-unit rate, never below a floor. */
export function legFuelCost(dist) {
  return Math.max(2, Math.round(dist * 0.012));
}
