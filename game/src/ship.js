// The survey ship: thrust with real drift, a gentle drag, and an autopilot that flies a
// chosen nav target. The ship never steers itself — autopilot only adds thrust toward the
// target and brakes as it closes in, so the player still feels the momentum.
import { FIELD, SHIP } from './config.js';

/** The trail is a short history of past positions, drawn as a fading wake. */
const TRAIL_LENGTH = 26;

export function createShip(home) {
  const ship = {
    x: home.x,
    y: home.y + 70,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    target: null,
    invulnerable: 0,
    trail: [],
  };

  function reset() {
    ship.x = home.x;
    ship.y = home.y + 70;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.target = null;
    ship.invulnerable = 0;
    ship.trail.length = 0;
  }

  /** Clamp a vector's length without changing its direction. */
  function clampSpeed(vx, vy, max) {
    const speed = Math.hypot(vx, vy);
    if (speed <= max) return { vx, vy };
    const k = max / speed;
    return { vx: vx * k, vy: vy * k };
  }

  /**
   * One step. `thrust` is the player's stick vector (0 when idle); when the autopilot has a
   * target and the player is not steering, it thrusts toward the target instead. Returns the
   * fuel the step burned, so the world can charge for it.
   */
  function step(dt, thrust, accel, autoRate, burnRate) {
    let ax = thrust.x * accel;
    let ay = thrust.y * accel;
    let burning = thrust.x !== 0 || thrust.y !== 0;

    if (!burning && ship.target) {
      const dx = ship.target.x - ship.x;
      const dy = ship.target.y - ship.y;
      const dist = Math.hypot(dx, dy);
      const arrive = ship.target.radius + 26;
      if (dist <= arrive) {
        // Close enough: coast in and clear the target.
        ship.target = null;
      } else {
        // Fly at the target, braking as the gap closes so we do not overshoot it.
        const want = Math.min(SHIP.maxSpeed * 0.85, dist * 0.9);
        const tx = (dx / dist) * want;
        const ty = (dy / dist) * want;
        ax = (tx - ship.vx) * 1.6;
        ay = (ty - ship.vy) * 1.6;
        const a = Math.hypot(ax, ay);
        if (a > autoRate) {
          ax = (ax / a) * autoRate;
          ay = (ay / a) * autoRate;
        }
        burning = true;
      }
    }

    ship.vx += ax * dt;
    ship.vy += ay * dt;
    // Drag: space is not quite empty here, and it keeps drift readable.
    const dragK = Math.exp(-SHIP.drag * dt);
    ship.vx *= dragK;
    ship.vy *= dragK;
    const clamped = clampSpeed(ship.vx, ship.vy, SHIP.maxSpeed);
    ship.vx = clamped.vx;
    ship.vy = clamped.vy;

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The sector edge is a soft wall: bounce back in, slowly.
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.4; }

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 12) ship.angle = Math.atan2(ship.vy, ship.vx);
    ship.thrusting = burning;

    ship.trail.push({ x: ship.x, y: ship.y });
    if (ship.trail.length > TRAIL_LENGTH) ship.trail.shift();

    // Fuel burn follows the thrust actually applied, not the throttle: gentle
    // corrections and coasting cost little, full burns cost the full rate.
    const applied = Math.hypot(ax, ay);
    return burning && applied > 0 ? (applied / accel) * burnRate * dt : 0;
  }

  /** Jump the ship beside a body: the one-shot warp the ancient relic grants. */
  function warpTo(body) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const d = Math.hypot(dx, dy) || 1;
    ship.x = body.x + (dx / d) * (body.radius + 46);
    ship.y = body.y + (dy / d) * (body.radius + 46);
    ship.vx = 0;
    ship.vy = 0;
    ship.target = null;
    ship.trail.length = 0;
  }

  return { ship, reset, step, warpTo };
}
