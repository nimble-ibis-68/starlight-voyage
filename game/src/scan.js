// Scanning: hold still near a body, run the scan ring, and the body gives up what it hides.
// A scan always writes to the discovery log; some bodies also change the run — a fuel depot
// refills the tanks, an ancient relic grants one warp jump. Pure rules, no drawing.
import { FUEL, MISSION, SCAN } from './config.js';
import { distance } from './map.js';

export const EVENT_SCAN_START = 16;
export const EVENT_SCAN_DONE = 32;
export const EVENT_DEPOT = 64;
export const EVENT_RELIC = 128;

/** The closest unscanned body within scan range of the ship, or null. */
export function nearestScannable(bodies, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const body of bodies) {
    if (body.scanned) continue;
    const d = distance(x, y, body.x, body.y) - body.radius;
    if (d <= SCAN.range && d < bestDist) {
      best = body;
      bestDist = d;
    }
  }
  return best;
}

/** A scan in progress: which body, and how far through the ring it is (0..1). */
export function createScanner() {
  const scan = { body: null, progress: 0, cooldown: 0 };

  function reset() {
    scan.body = null;
    scan.progress = 0;
    scan.cooldown = 0;
  }

  /**
   * Try to begin a scan. Returns EVENT_SCAN_START when the ring starts, 0 when there is
   * nothing in range or the scanner is cooling down.
   */
  function tryStart(bodies, x, y) {
    if (scan.body || scan.cooldown > 0) return 0;
    const body = nearestScannable(bodies, x, y);
    if (!body) return 0;
    scan.body = body;
    scan.progress = 0;
    return EVENT_SCAN_START;
  }

  /**
   * Advance the scan. Returns event flags plus, on completion, the discovery made:
   * `{ body, points, note }`. Moving out of range breaks the scan.
   */
  function step(dt, x, y) {
    if (scan.cooldown > 0) scan.cooldown = Math.max(0, scan.cooldown - dt);
    if (!scan.body) return { events: 0, discovery: null };
    const body = scan.body;
    if (distance(x, y, body.x, body.y) - body.radius > SCAN.range + 30) {
      scan.body = null;
      scan.progress = 0;
      return { events: 0, discovery: null };
    }
    scan.progress += dt / SCAN.seconds;
    if (scan.progress < 1) return { events: 0, discovery: null };
    scan.body = null;
    scan.progress = 0;
    scan.cooldown = SCAN.cooldown;
    body.scanned = true;
    const points = MISSION.scanBase * body.value;
    let events = EVENT_SCAN_DONE;
    // Short notes: the discovery log panel is narrow, so every entry must fit one line.
    const shortKind = body.label.split(' ')[0];
    let note = `${shortKind} +${points} pts`;
    if (body.kind === 'depot') {
      events |= EVENT_DEPOT;
      note = `Depot +${FUEL.depotRefill} fuel`;
    } else if (body.kind === 'relic') {
      events |= EVENT_RELIC;
      note = 'Relic — warp ready';
    }
    return { events, discovery: { body, points, note } };
  }

  return { scan, reset, tryStart, step };
}
