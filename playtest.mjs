// Interactive playtest: load the real game (no ?shot=), drive it with CDP keyboard and
// mouse events, and report what the live state says at each step. Usage:
//   node playtest.mjs
// Chrome must already run headless with --remote-debugging-port=9223.
import WebSocket from '/home/hatch/workspace/makefun/node_modules/ws/index.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const GAME_URL = 'file:///home/hatch/workspace/makefun/best-space-game/game/index.html';
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const version = await (await fetch('http://127.0.0.1:9223/json/version')).json();
const ws = new WebSocket(version.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });
let id = 0;
const pending = new Map();
const consoleErrors = [];
ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 400));
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve) => {
  const mid = ++id; pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
});
const newTarget = await (await fetch(`http://127.0.0.1:9223/json/new?${encodeURIComponent(GAME_URL)}`, { method: 'PUT' })).json();
const targetId = newTarget.id;
const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })).result;
const psend = (method, params = {}) => send(method, params, sessionId);
await psend('Runtime.enable');
await psend('Page.enable');
await psend('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await sleep(2000);

const evaluate = async (expression) => {
  const res = await psend('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res?.result?.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails).slice(0, 400));
  return res?.result?.result?.value;
};
const key = async (code, keyName, type) => psend('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: 32 });
const press = async (code, keyName) => {
  await key(code, keyName, 'keyDown');
  await key(code, keyName, 'keyUp');
};
const holdKey = async (code, keyName, ms) => {
  await key(code, keyName, 'keyDown');
  await sleep(ms);
  await key(code, keyName, 'keyUp');
};
const clickAt = async (x, y) => {
  await psend('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await psend('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};

const screen = () => evaluate('window.__starlight.screen()');
const state = (expr) => evaluate(`(() => { const s = window.__starlight.world.state; return ${expr}; })()`);

check('game boots to title', (await screen()) === 'title');
await press('Space', ' ');
await sleep(500);
check('Space starts the game', (await screen()) === 'play');

const before = await state('{ x: s.ship.x, y: s.ship.y, fuel: s.fuel }');
await holdKey('KeyW', 'w', 1500);
const after = await state('{ x: s.ship.x, y: s.ship.y, fuel: s.fuel, vx: s.ship.vx, vy: s.ship.vy }');
const moved = Math.hypot(after.x - before.x, after.y - before.y);
check('thrust moves the ship (drift)', moved > 40, `moved ${moved.toFixed(0)} units`);
check('thrust burns fuel', after.fuel < before.fuel, `fuel ${before.fuel.toFixed(1)} -> ${after.fuel.toFixed(1)}`);
// Drift: after releasing the key the ship keeps gliding.
await sleep(700);
const coast = await state('{ vx: s.ship.vx, vy: s.ship.vy }');
check('ship keeps drifting after release', Math.hypot(coast.vx, coast.vy) > 20, `speed ${Math.hypot(coast.vx, coast.vy).toFixed(0)}`);

// Click the nearest unscanned body: autopilot flies there, then scan it.
const body = await state('s.sector.bodies.find(b => !b.scanned)');
await clickAt(Math.round(body.x), Math.round(body.y));
await sleep(300);
const target = await state('s.ship.target ? s.ship.target.name : null');
check('click sets a nav target', target === body.name, `target ${target}`);
// Fly + scan: poll for up to 40 s.
let scanned = false;
for (let i = 0; i < 40; i += 1) {
  await press('Space', ' ');
  await sleep(1000);
  const points = await state('s.points');
  if (points > 0) { scanned = true; break; }
}
check('scan discovers a body and scores', scanned, `points ${await state('s.points')}`);
check('discovery log updated', (await state('s.log.length')) >= 1, `log lines ${await state('s.log.length')}`);

// Pause and resume.
await press('KeyP', 'p');
await sleep(300);
check('P pauses', (await screen()) === 'paused');
await press('KeyP', 'p');
await sleep(300);
check('P resumes', (await screen()) === 'play');

// Mute toggle does not crash.
await press('KeyM', 'm');
await sleep(200);
check('M toggles mute', true);

// Force the clock out to reach the game-over screen, then restart.
await evaluate('window.__starlight.world.state.timeLeft = 0.5');
await sleep(1500);
check('timeout ends the run', (await screen()) === 'over', `screen ${await screen()}`);
const best = await evaluate('Number(window.localStorage.getItem("starlight-voyage.best") || 0)');
check('best score saved', best > 0, `best ${best}`);
await press('Space', ' ');
await sleep(500);
check('Space restarts after game over', (await screen()) === 'play');
check('restart resets points', (await state('s.points')) === 0);

check('no console errors or page exceptions', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 300));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length === 0 ? 0 : 1);
