// The screenshot scenes behind ?shot=start|play|discover|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (fly to the nearest unscanned
// body, scan it, move on; steer clear of the ion storm), so every frame is what a real game
// looks like and the same seed always gives the same frame.
import { MISSION, SCAN, STEP } from './config.js';
import { distance } from './map.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 15;
const END_LIMIT_SECONDS = 290;
/** How close a rock must be before the autopilot dodges it (closer while scanning). */
const ROCK_DODGE = 85;
const ROCK_DODGE_SCANNING = 55;

/** The nearest unscanned body to the ship, or null when the sector is fully surveyed. */
function nearestUnscanned(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const body of state.sector.bodies) {
    if (body.scanned) continue;
    const d = distance(ship.x, ship.y, body.x, body.y);
    if (d < bestDist) {
      best = body;
      bestDist = d;
    }
  }
  return best;
}

/**
 * One autopilot decision: which way to thrust this step and whether to ask for a scan.
 * The player stick stays at zero — the ship's own autopilot does the flying.
 */
function autopilot(world) {
  const state = world.state;
  const ship = state.ship;
  const storm = state.sector.storm;

  // Inside the storm's edge: get out first, whatever the plan was.
  if (distance(ship.x, ship.y, storm.x, storm.y) < storm.radius + 24) {
    const dx = ship.x - storm.x;
    const dy = ship.y - storm.y;
    const d = Math.hypot(dx, dy) || 1;
    return { thrust: { x: dx / d, y: dy / d }, scan: false };
  }

  // A rock closing in: dodge it first. Only rocks on a collision course count — the
  // belts are crossed on every long leg, and dodging every rock in sight used to burn
  // the whole tank in zigzags. Very close rocks are dodged whatever the course.
  let nearestRock = null;
  let rockDist = Infinity;
  for (const rock of state.sector.rocks) {
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rockDist) {
      rockDist = d;
      nearestRock = rock;
    }
  }
  const dodgeRange = state.scan.body ? ROCK_DODGE_SCANNING : ROCK_DODGE;
  if (nearestRock && rockDist < dodgeRange) {
    const toRockX = (nearestRock.x - ship.x) / (rockDist || 1);
    const toRockY = (nearestRock.y - ship.y) / (rockDist || 1);
    const closing = ship.vx * toRockX + ship.vy * toRockY;
    if (rockDist < 48 || closing > 20) {
      const dx = ship.x - nearestRock.x;
      const dy = ship.y - nearestRock.y;
      const d = Math.hypot(dx, dy) || 1;
      return { thrust: { x: dx / d, y: dy / d }, scan: false };
    }
  }

  // Pick a destination: the nearest unscanned body — or home, once the survey goal is met.
  let target = ship.target;
  const targetDone = !target || (target.kind !== 'home' && target.scanned);
  if (targetDone) {
    if (state.points >= MISSION.goalPoints) {
      world.handleClick(state.sector.home.x, state.sector.home.y);
    } else {
      const next = nearestUnscanned(state);
      if (next) world.handleClick(next.x, next.y);
      else world.handleClick(state.sector.home.x, state.sector.home.y);
    }
    target = ship.target;
  }

  // Close enough to the target body to scan it: ask for the scan.
  let scan = false;
  if (target && target.kind !== 'home') {
    const gap = distance(ship.x, ship.y, target.x, target.y) - target.radius;
    if (gap <= SCAN.range) scan = true;
  }
  return { thrust: { x: 0, y: 0 }, scan };
}

/** Run the autopilot for `seconds` of game time (or until the run ends). */
function playFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const move = autopilot(world);
    const events = world.step(STEP, move.thrust, move.scan, false);
    if (world.state.over) break;
    void events;
  }
}

/**
 * Set `world` to the named scene (start, play, discover or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'start') {
    return { screen: SCREEN_TITLE, best: 1240 };
  }
  if (name === 'play') {
    playFor(world, PLAY_SECONDS);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 1240 };
  }
  if (name === 'discover') {
    // Play until a rich (value 3+) body is mid-scan, so the frame shows the scan ring
    // closing on a prize find with earlier discoveries already in the log.
    const steps = Math.floor(END_LIMIT_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      const move = autopilot(world);
      world.step(STEP, move.thrust, move.scan, false);
      if (world.state.over) break;
      const scan = world.state.scan;
      if (scan.body && scan.body.value >= 3 && scan.progress >= 0.45) break;
    }
    return { screen: SCREEN_PLAY, best: 1240 };
  }
  // end: play a full run — survey to the goal, then dock home.
  playFor(world, END_LIMIT_SECONDS);
  return { screen: SCREEN_OVER, best: Math.max(1240, world.state.finalScore) };
}
