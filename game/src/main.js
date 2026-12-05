// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the sector. ?shot=start|play|discover|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_DEPOT,
  EVENT_DOCK,
  EVENT_HIT,
  EVENT_OVER,
  EVENT_RELIC,
  EVENT_SCAN_DONE,
  EVENT_SCAN_START,
  EVENT_WARP,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, ACTION_WARP, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pendingScan = false;
  // A read-only handle for automated playtests (and curious players): the live world
  // and the current screen. It changes nothing about the game.
  window.__starlight = { world, screen: () => screen };

  // Screen readers (and anyone watching the page's text) hear the screen changes and finds.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey 100 points, then dock home before the star-date runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.thrustOff();
    const final = world.state.finalScore;
    if (final > best) {
      best = final;
      saveBest(best);
    }
    announce(`Mission over. Final score ${final}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.click();
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrustOff();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_SCAN) pendingScan = true;
    if (actions & ACTION_WARP) {
      const events = world.tryWarp();
      if (events & EVENT_WARP) audio.warp();
    }
  }

  function handleClicks() {
    if (screen !== SCREEN_PLAY) return;
    for (const click of input.takeClicks()) {
      const point = renderer.fieldPoint(click.clientX, click.clientY);
      const events = world.handleClick(point.x, point.y);
      if (events & EVENT_SCAN_START) audio.scanStart();
      else audio.click();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const thrust = input.thrust();
    const wantScan = pendingScan;
    pendingScan = false;
    const events = world.step(STEP, thrust, wantScan, false);
    const ship = world.state.ship;
    if (ship.thrusting && world.state.fuel > 0) audio.thrustOn();
    else audio.thrustOff();
    if (events & EVENT_SCAN_START) audio.scanStart();
    if (events & EVENT_SCAN_DONE) audio.scanDone();
    if (events & EVENT_DEPOT) audio.depot();
    if (events & EVENT_RELIC) audio.relic();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hull hit. Hull ${Math.ceil(world.state.hull)}.`);
    }
    if (events & EVENT_WARP) audio.warp();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_OVER) {
      audio.over();
      endGame();
    } else if (events & EVENT_SCAN_DONE) {
      const last = world.state.discoveries[world.state.discoveries.length - 1];
      if (last) announce(`${last.name} surveyed, ${last.points} points.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrustOff();
      announce('Paused.');
    }
  });

  announce('Starlight Voyage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
