// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// sector is scaled to fit the window and centred, the margin filled with deep space. The
// sector, its planets, the ship and every HUD element are drawn with canvas shapes and text —
// no images, so a screenshot is always a true render of the game's own code.
import { FIELD, FONT, MISSION, PALETTE } from './config.js';
import { distance, legFuelCost } from './map.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LOG_PANEL = { x: 1004, y: 104, width: 252, line: 21 };
const BAR = { x: 24, width: 230, height: 15 };
const MINIMAP = { x: 1052, y: 586, width: 204, height: 114 };

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Deterministic surface marks for a body, from its position — same every frame. */
function surfaceMarks(body) {
  const marks = [];
  const seed = Math.floor(body.x * 7 + body.y * 13);
  for (let i = 0; i < 4; i += 1) {
    const a = ((seed + i * 97) % 628) / 100;
    const d = body.radius * (0.25 + (((seed + i * 31) % 100) / 100) * 0.55);
    marks.push({
      x: body.x + Math.cos(a) * d,
      y: body.y + Math.sin(a) * d,
      r: body.radius * (0.1 + (((seed + i * 17) % 50) / 100) * 0.14),
    });
  }
  return marks;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Client (mouse) coordinates into sector coordinates. */
  function fieldPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
    };
  }

  function drawBackground(state) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.sector.nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(5, 7, 15, 0)');
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of state.sector.stars) {
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(state.elapsed * 0.7 + star.twinkle));
      context.globalAlpha = twinkle;
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawStorm(state) {
    const storm = state.sector.storm;
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 1.4);
    const gradient = context.createRadialGradient(storm.x, storm.y, 0, storm.x, storm.y, storm.radius);
    gradient.addColorStop(0, `rgba(229, 83, 75, ${0.10 + pulse * 0.06})`);
    gradient.addColorStop(0.8, `rgba(160, 60, 180, ${0.10 + pulse * 0.05})`);
    gradient.addColorStop(1, 'rgba(160, 60, 180, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(storm.x, storm.y, storm.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(229, 83, 75, 0.55)';
    context.setLineDash([8, 10]);
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(storm.x, storm.y, storm.radius * 0.82, state.elapsed * 0.25, state.elapsed * 0.25 + Math.PI * 1.4);
    context.stroke();
    context.setLineDash([]);
    // Label under the storm: the storm sits near the top edge, so a label above it clips.
    text('ION STORM', storm.x, storm.y + storm.radius + 20, 13, '#e58a85', 'center');
  }

  function drawHome(state) {
    const home = state.sector.home;
    const spin = state.elapsed * 0.3;
    context.save();
    context.translate(home.x, home.y);
    context.rotate(spin);
    context.strokeStyle = PALETTE.home;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, home.radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(123, 224, 163, 0.5)';
    context.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * home.radius, Math.sin(a) * home.radius);
      context.lineTo(Math.cos(a) * (home.radius + 12), Math.sin(a) * (home.radius + 12));
      context.stroke();
    }
    context.restore();
    const core = context.createRadialGradient(home.x, home.y, 0, home.x, home.y, home.radius * 0.7);
    core.addColorStop(0, '#d8ffe8');
    core.addColorStop(1, '#2e8f5b');
    context.fillStyle = core;
    context.beginPath();
    context.arc(home.x, home.y, home.radius * 0.62, 0, Math.PI * 2);
    context.fill();
    text('HOME STATION', home.x, home.y + home.radius + 30, 13, PALETTE.home, 'center');
  }

  function drawBody(state, body) {
    // A ring for ice worlds and the relic: they read as special at a glance.
    if (body.kind === 'ice' || body.kind === 'relic') {
      context.save();
      context.translate(body.x, body.y);
      context.rotate(-0.4);
      context.strokeStyle = body.kind === 'relic' ? 'rgba(199, 139, 240, 0.75)' : 'rgba(168, 216, 232, 0.55)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(0, 0, body.radius * 1.7, body.radius * 0.5, 0, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    const gradient = context.createRadialGradient(
      body.x - body.radius * 0.35, body.y - body.radius * 0.35, body.radius * 0.1,
      body.x, body.y, body.radius,
    );
    gradient.addColorStop(0, shade(body.color, 1.35));
    gradient.addColorStop(0.6, body.color);
    gradient.addColorStop(1, shade(body.color, 0.45));
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(body.x, body.y, body.radius, 0, Math.PI * 2);
    context.fill();
    for (const mark of surfaceMarks(body)) {
      context.fillStyle = body.kind === 'volcanic' ? 'rgba(255, 180, 60, 0.8)' : shade(body.color, 0.6);
      context.beginPath();
      context.arc(mark.x, mark.y, mark.r, 0, Math.PI * 2);
      context.fill();
    }
    if (body.kind === 'ocean') {
      context.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(body.x, body.y, body.radius * 0.62, 0.4, 2.4);
      context.stroke();
      context.beginPath();
      context.arc(body.x, body.y, body.radius * 0.4, 3.6, 5.2);
      context.stroke();
    }
    if (body.scanned) {
      context.strokeStyle = 'rgba(127, 227, 255, 0.8)';
      context.lineWidth = 2;
      context.setLineDash([5, 5]);
      context.beginPath();
      context.arc(body.x, body.y, body.radius + 6, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      text('✓', body.x, body.y - body.radius - 8, 16, '#7fe3ff', 'center');
    } else {
      text(body.name, body.x, body.y + body.radius + 18, 13, PALETTE.muted, 'center');
    }
    if (body.kind === 'relic' && !body.scanned) {
      text('✦', body.x, body.y - body.radius - 10, 18, '#c78bf0', 'center');
    }
    if (body.kind === 'depot' && !body.scanned) {
      text('⛽', body.x, body.y - body.radius - 10, 15, '#f2c94c', 'center');
    }
  }

  function drawRocks(state) {
    context.fillStyle = '#8b93a3';
    for (const rock of state.sector.rocks) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.spin);
      context.beginPath();
      context.moveTo(-rock.radius, -rock.radius * 0.4);
      context.lineTo(0, -rock.radius);
      context.lineTo(rock.radius, -rock.radius * 0.3);
      context.lineTo(rock.radius * 0.7, rock.radius * 0.7);
      context.lineTo(-rock.radius * 0.6, rock.radius * 0.8);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    // Fading wake behind the ship.
    const trail = ship.trail;
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i += 1) {
        const alpha = (i / trail.length) * 0.4;
        context.strokeStyle = `rgba(255, 209, 102, ${alpha})`;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(trail[i - 1].x, trail[i - 1].y);
        context.lineTo(trail[i].x, trail[i].y);
        context.stroke();
      }
    }
    // Nav line to the target, dashed so it reads as a plan, not a path.
    if (ship.target) {
      context.strokeStyle = 'rgba(127, 227, 255, 0.45)';
      context.setLineDash([6, 8]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(ship.target.x, ship.target.y);
      context.stroke();
      context.setLineDash([]);
      const t = ship.target;
      context.strokeStyle = '#7fe3ff';
      context.lineWidth = 2;
      const r = t.radius + 10;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        context.beginPath();
        context.moveTo(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r);
        context.lineTo(t.x + Math.cos(a) * (r + 8), t.y + Math.sin(a) * (r + 8));
        context.stroke();
      }
    }
    // The ship itself: a sharp triangle with a flickering flame while it burns.
    if (ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1) {
      context.save();
      context.translate(ship.x, ship.y);
      context.rotate(ship.angle);
      if (ship.thrusting) {
        const flicker = 12 + Math.random() * 8;
        context.fillStyle = PALETTE.shipFlame;
        context.beginPath();
        context.moveTo(-12, 6);
        context.lineTo(-12 - flicker, 0);
        context.lineTo(-12, -6);
        context.closePath();
        context.fill();
      }
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(-12, 10);
      context.lineTo(-6, 0);
      context.lineTo(-12, -10);
      context.closePath();
      context.fill();
      context.fillStyle = '#7fe3ff';
      context.beginPath();
      context.arc(4, 0, 3.5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    // Scan ring closing on the body being scanned.
    const scan = state.scan;
    if (scan && scan.body) {
      const body = scan.body;
      const sweep = scan.progress * Math.PI * 2;
      context.strokeStyle = PALETTE.scanRing;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(body.x, body.y, body.radius + 16, -Math.PI / 2, -Math.PI / 2 + sweep);
      context.stroke();
      context.strokeStyle = 'rgba(127, 227, 255, 0.35)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(body.x, body.y, body.radius + 16 + (1 - scan.progress) * 26, 0, Math.PI * 2);
      context.stroke();
      text('SCANNING…', body.x, body.y - body.radius - 26, 14, PALETTE.scanRing, 'center', true);
    }
  }

  function drawBar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(0, 0, 0, 0.55)';
    context.fillRect(x - 1, y - 1, width + 2, height + 2);
    context.fillStyle = '#1a2238';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
    text(label, x, y - 6, 13, PALETTE.text, 'left', true);
  }

  function drawHud(state, best) {
    context.textBaseline = 'alphabetic';
    drawBar(BAR.x, 34, BAR.width, BAR.height, state.hull / MISSION.hullStart, PALETTE.hull, `HULL ${Math.ceil(state.hull)}`);
    drawBar(BAR.x, 72, BAR.width, BAR.height, state.fuel / MISSION.fuelStart, PALETTE.fuel, `FUEL ${Math.ceil(state.fuel)}`);
    if (state.warpCharges > 0) {
      text(`WARP ×${state.warpCharges}  (press J)`, BAR.x, 106, 14, '#c78bf0', 'left', true);
    }
    // Score, big and centred so it survives a thumbnail.
    text(`SCORE ${state.points}`, FIELD.width / 2, 44, 34, PALETTE.text, 'center', true);
    text(`SURVEY ${state.points}/${MISSION.goalPoints} pts — dock home to finish`, FIELD.width / 2, 68, 14, PALETTE.muted, 'center');
    // Clock and best, top right.
    const seconds = Math.max(0, Math.ceil(state.timeLeft));
    const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    const clockColor = seconds <= 60 ? PALETTE.danger : PALETTE.text;
    text(`STAR-DATE ${clock}`, FIELD.width - 24, 40, 24, clockColor, 'right', true);
    text(`BEST ${Math.max(best, state.points)}`, FIELD.width - 24, 66, 15, PALETTE.muted, 'right');

    // Discovery log, right side.
    const panel = LOG_PANEL;
    const height = 34 + panel.line * 5 + 12;
    context.fillStyle = PALETTE.panel;
    context.fillRect(panel.x, panel.y, panel.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(panel.x, panel.y, panel.width, height);
    text('DISCOVERY LOG', panel.x + 12, panel.y + 24, 14, PALETTE.gold, 'left', true);
    const lines = state.log.slice(-5);
    for (let i = 0; i < 5; i += 1) {
      const line = lines[i] ?? '';
      text(line, panel.x + 12, panel.y + 50 + i * panel.line, 12.5, i === lines.length - 1 && line ? PALETTE.text : PALETTE.muted, 'left');
    }

    // Nav target readout, bottom left: the route decision at a glance.
    const target = state.ship.target;
    if (target) {
      const d = Math.round(distance(state.ship.x, state.ship.y, target.x, target.y));
      const fuel = legFuelCost(d);
      const name = target.name ?? 'Home Station';
      context.fillStyle = PALETTE.panel;
      context.fillRect(24, 640, 330, 56);
      context.strokeStyle = PALETTE.panelEdge;
      context.strokeRect(24, 640, 330, 56);
      text(`TARGET  ${name}`, 36, 664, 15, '#7fe3ff', 'left', true);
      text(`${d} units away  ·  ≈ ${fuel} fuel  ·  autopilot on`, 36, 686, 13, PALETTE.muted, 'left');
    } else {
      text('Click a planet to set a nav target — Space to scan nearby', 24, 668, 13, PALETTE.muted, 'left');
    }

    // Minimap, bottom right.
    const map = MINIMAP;
    const kx = map.width / FIELD.width;
    const ky = map.height / FIELD.height;
    context.fillStyle = PALETTE.panel;
    context.fillRect(map.x, map.y, map.width, map.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(map.x, map.y, map.width, map.height);
    context.fillStyle = PALETTE.home;
    context.fillRect(map.x + state.sector.home.x * kx - 2, map.y + state.sector.home.y * ky - 2, 4, 4);
    for (const body of state.sector.bodies) {
      context.fillStyle = body.scanned ? '#7fe3ff' : body.color;
      context.beginPath();
      context.arc(map.x + body.x * kx, map.y + body.y * ky, body.scanned ? 2 : 3, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.arc(map.x + state.ship.x * kx, map.y + state.ship.y * ky, 3.5, 0, Math.PI * 2);
    context.fill();
    text('SECTOR', map.x + 6, map.y + 14, 11, PALETTE.muted, 'left');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 30 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 72, 44, accent ?? PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * 30, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 20, PALETTE.gold, 'center');
  }

  function drawField(state) {
    drawBackground(state);
    drawStorm(state);
    drawHome(state);
    for (const body of state.sector.bodies) drawBody(state, body);
    drawRocks(state);
    drawShip(state);
  }

  /** Paint one frame: the sector, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      const titleLines = [
        'Pilot the survey ship SS Lantern across a seeded star sector.',
        'Scan planets and relics, mind your fuel and the star-date clock,',
        'then dock home once the survey is complete.',
        `Best score: ${best}`,
        '',
        'WASD / arrows — thrust    ·    Click a planet — autopilot    ·    Space — scan',
        'P pause    ·    M mute    ·    J warp (after the relic)',
      ];
      // Dim the sector behind the title so the words stay readable.
      context.fillStyle = 'rgba(5, 7, 15, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      text('STARLIGHT VOYAGE', FIELD.width / 2, 190, 64, PALETTE.text, 'center', true);
      text('A space exploration game', FIELD.width / 2, 228, 22, PALETTE.gold, 'center');
      const panelY = 268;
      context.fillStyle = PALETTE.panel;
      context.fillRect((FIELD.width - 640) / 2, panelY, 640, 300);
      context.strokeStyle = PALETTE.panelEdge;
      context.strokeRect((FIELD.width - 640) / 2, panelY, 640, 300);
      for (let i = 0; i < titleLines.length; i += 1) {
        text(titleLines[i], FIELD.width / 2, panelY + 44 + i * 32, i === 3 ? 20 : 18, i === 3 ? PALETTE.gold : PALETTE.muted, 'center');
      }
      text('Press Space or click to launch', FIELD.width / 2, panelY + 300 - 34, 20, PALETTE.gold, 'center');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The sector waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const title = state.won ? 'MISSION COMPLETE' : 'MISSION FAILED';
      const accent = state.won ? PALETTE.home : PALETTE.danger;
      const lines = [
        state.reason,
        '',
        `Survey points  ${state.points}   ·   Scans  ${state.scansDone}`,
        `Fuel left  ${Math.round(state.fuel)}   ·   Hull  ${Math.round(state.hull)}   ·   Time left  ${Math.max(0, Math.round(state.timeLeft))}s`,
        `Final score  ${state.finalScore}`,
        '',
      ];
      for (const d of state.discoveries.slice(0, 4)) {
        lines.push(`${d.name} · ${d.label}  +${d.points}`);
      }
      lines.push(`Best score: ${Math.max(best, state.finalScore)}`);
      drawPanel(title, lines, 'Press Space or click to fly again', accent);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, fieldPoint };
}
