// The mission's rules and state, with no drawing and no browser in it: fuel, hull, the
// star-date clock, survey points, the discovery log, hazards and the win/lose conditions.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, announcements) without the world knowing about screens or sound.
import { FIELD, FUEL, HAZARD, LOG_LINES, MISSION, SCORE, SHIP } from './config.js';
import { createSector, distance, legFuelCost } from './map.js';
import { createShip } from './ship.js';
import { createScanner, EVENT_DEPOT, EVENT_RELIC, EVENT_SCAN_DONE, EVENT_SCAN_START } from './scan.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WARP = 4;
export const EVENT_DOCK = 8;

export { EVENT_SCAN_START, EVENT_SCAN_DONE, EVENT_DEPOT, EVENT_RELIC };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const sector = createSector(random);
  const shipCtl = createShip(sector.home);
  const scanner = createScanner();
  const state = {
    sector,
    ship: shipCtl.ship,
    fuel: MISSION.fuelStart,
    hull: MISSION.hullStart,
    points: 0,
    timeLeft: MISSION.timeLimit,
    elapsed: 0,
    log: [],
    discoveries: [],
    over: false,
    won: false,
    rescued: false,
    reason: '',
    warpCharges: 0,
    damageTaken: 0,
    scansDone: 0,
    targetBody: null,
    finalScore: 0,
    scan: scanner.scan,
  };

  function reset() {
    shipCtl.reset();
    scanner.reset();
    state.fuel = MISSION.fuelStart;
    state.hull = MISSION.hullStart;
    state.points = 0;
    state.timeLeft = MISSION.timeLimit;
    state.elapsed = 0;
    state.log.length = 0;
    state.discoveries.length = 0;
    state.over = false;
    state.won = false;
    state.rescued = false;
    state.reason = '';
    state.warpCharges = 0;
    state.damageTaken = 0;
    state.scansDone = 0;
    state.targetBody = null;
    state.finalScore = 0;
    for (const body of sector.bodies) body.scanned = false;
  }

  /** The live score shown in the HUD: survey points so far. */
  function liveScore() {
    return state.points;
  }

  /** The final tally once the run ends. */
  function computeFinal() {
    let total = state.points;
    total += Math.round(state.fuel) * SCORE.fuelBonusPerUnit;
    total += Math.round(Math.max(0, state.timeLeft)) * SCORE.timeBonusPerSecond;
    total -= state.damageTaken * SCORE.damagePenaltyPerHull;
    if (state.won) total += SCORE.completionBonus;
    if (state.rescued) total -= SCORE.rescuePenalty;
    return Math.max(0, total);
  }

  function addLog(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.shift();
  }

  function finish(won, reason, rescued) {
    if (state.over) return;
    state.over = true;
    state.won = won;
    state.rescued = rescued;
    state.reason = reason;
    state.finalScore = computeFinal();
  }

  /** Click in the field: a body becomes the nav target (and scans if in range), empty space clears it. */
  function handleClick(x, y) {
    if (state.over) return 0;
    let hit = null;
    for (const body of sector.bodies) {
      if (distance(x, y, body.x, body.y) <= body.radius + 20) { hit = body; break; }
    }
    if (!hit && distance(x, y, sector.home.x, sector.home.y) <= sector.home.radius + 20) {
      hit = { ...sector.home, name: 'Home Station', label: 'Home Station', radius: sector.home.radius, kind: 'home' };
    }
    if (hit) {
      shipCtl.ship.target = hit;
      state.targetBody = hit.kind === 'home' ? null : hit;
      const events = scanner.tryStart(sector.bodies, shipCtl.ship.x, shipCtl.ship.y);
      if (events & EVENT_SCAN_START) state.fuel = Math.max(0, state.fuel - FUEL.scanCost);
      return events;
    }
    shipCtl.ship.target = null;
    state.targetBody = null;
    return 0;
  }

  /** Warp to the nav target (or the farthest unscanned body) if a charge is held. */
  function tryWarp() {
    if (state.over || state.warpCharges <= 0) return 0;
    let target = shipCtl.ship.target;
    if (!target) {
      let farthest = null;
      let farthestDist = -1;
      for (const body of sector.bodies) {
        if (body.scanned) continue;
        const d = distance(shipCtl.ship.x, shipCtl.ship.y, body.x, body.y);
        if (d > farthestDist) { farthest = body; farthestDist = d; }
      }
      target = farthest;
    }
    if (!target) return 0;
    state.warpCharges -= 1;
    shipCtl.warpTo(target);
    addLog(`Warp jump — arrived at ${target.name ?? 'Home Station'}`);
    return EVENT_WARP;
  }

  /**
   * One fixed step. `thrust` is the stick vector, `wantScan` a scan request, `wantWarp` a
   * warp request. Returns event flags for the frame.
   */
  function step(dt, thrust, wantScan, wantWarp) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finish(false, 'Star-date expired — the window closed.', false);
      return EVENT_OVER;
    }

    // Ship and fuel.
    const burn = shipCtl.step(dt, thrust, SHIP.thrust, SHIP.autoThrust, FUEL.thrustPerSecond);
    state.fuel = Math.max(0, state.fuel - burn);
    if (state.fuel <= 0) {
      finish(false, 'Out of fuel — rescue tug hauled the Lantern home.', true);
      return EVENT_OVER;
    }

    // Scan requests and scan progress.
    if (wantScan) {
      const started = scanner.tryStart(sector.bodies, shipCtl.ship.x, shipCtl.ship.y);
      if (started & EVENT_SCAN_START) {
        state.fuel = Math.max(0, state.fuel - FUEL.scanCost);
        events |= EVENT_SCAN_START;
      }
    }
    const scanResult = scanner.step(dt, shipCtl.ship.x, shipCtl.ship.y);
    events |= scanResult.events;
    if (scanResult.discovery) {
      const { body, points, note } = scanResult.discovery;
      state.points += points;
      state.scansDone += 1;
      state.discoveries.push({ name: body.name, label: body.label, points, note });
      addLog(`${body.name} · ${note}`);
      if (scanResult.events & EVENT_DEPOT) {
        state.fuel = Math.min(MISSION.fuelStart, state.fuel + FUEL.depotRefill);
      }
      if (scanResult.events & EVENT_RELIC) {
        state.warpCharges += 1;
      }
    }

    if (wantWarp) events |= tryWarp();

    // Rocks drift; a hit costs hull and shoves the ship away.
    const ship = shipCtl.ship;
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    for (const rock of sector.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.spin += dt * 0.4;
      if (rock.x < 8) { rock.x = 8; rock.vx = Math.abs(rock.vx); }
      if (rock.x > FIELD.width - 8) { rock.x = FIELD.width - 8; rock.vx = -Math.abs(rock.vx); }
      if (rock.y < 8) { rock.y = 8; rock.vy = Math.abs(rock.vy); }
      if (rock.y > FIELD.height - 8) { rock.y = FIELD.height - 8; rock.vy = -Math.abs(rock.vy); }
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius && ship.invulnerable === 0) {
        state.hull = Math.max(0, state.hull - HAZARD.rockHit);
        state.damageTaken += HAZARD.rockHit;
        ship.invulnerable = SHIP.invulnerable;
        const push = Math.hypot(ship.x - rock.x, ship.y - rock.y) || 1;
        ship.vx += ((ship.x - rock.x) / push) * HAZARD.rockKnock;
        ship.vy += ((ship.y - rock.y) / push) * HAZARD.rockKnock;
        addLog(`Hull hit −${HAZARD.rockHit} hull`);
        events |= EVENT_HIT;
        if (state.hull <= 0) {
          finish(false, 'Hull breached — the Lantern broke apart.', false);
          return events | EVENT_OVER;
        }
      }
    }

    // The ion storm chews hull while the ship sits inside it.
    const storm = sector.storm;
    if (distance(ship.x, ship.y, storm.x, storm.y) < storm.radius) {
      const drain = HAZARD.stormDrain * dt;
      state.hull = Math.max(0, state.hull - drain);
      state.damageTaken += drain;
      if (state.hull <= 0) {
        finish(false, 'The ion storm tore the hull apart.', false);
        return events | EVENT_OVER;
      }
    }

    // Dock home to complete the mission once the survey goal is met.
    if (state.points >= MISSION.goalPoints && distance(ship.x, ship.y, sector.home.x, sector.home.y) <= sector.home.radius + SHIP.radius + 8) {
      finish(true, 'Survey complete — docked at Home Station.', false);
      return events | EVENT_OVER | EVENT_DOCK;
    }

    return events;
  }

  /** The nav-target readout for the HUD: name, distance and the fuel the leg roughly costs. */
  function targetInfo() {
    const target = shipCtl.ship.target;
    if (!target) return null;
    const d = distance(shipCtl.ship.x, shipCtl.ship.y, target.x, target.y);
    return {
      name: target.name ?? 'Home Station',
      label: target.label ?? '',
      distance: Math.round(d),
      fuel: legFuelCost(d),
    };
  }

  reset();
  return {
    state, sector, reset, step, handleClick, tryWarp, liveScore, computeFinal, addLog, targetInfo,
    logLines: LOG_LINES,
  };
}
