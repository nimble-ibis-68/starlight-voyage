// Take the game's screenshots with headless Chrome over CDP: open the game at a ?shot=
// scene, wait for window.__shotReady, capture a 1280x720 JPEG. Usage:
//   node shot.mjs --port 8080 --out screenshots
// Reads shots.json beside this file for the scene list. Chrome must already be running with
// --remote-debugging-port=9223 (this script starts it if it is not).
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from '/home/hatch/workspace/makefun/node_modules/ws/index.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = portIndex === -1 ? 8080 : Number(args[portIndex + 1]);
const outIndex = args.indexOf('--out');
const outDir = outIndex === -1 ? join(here, 'screenshots') : args[outIndex + 1];
const debugPort = 9223;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function devToolsUp() {
  try {
    const res = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
    return res.ok;
  } catch {
    return false;
  }
}

async function startChrome() {
  const chrome = spawn('/opt/meta-chromium/chrome', [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--no-proxy-server',
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1280,720',
    '--hide-scrollbars',
    '--mute-audio',
    '--user-data-dir=/tmp/chrome-space',
    '--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt',
    '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
    'about:blank',
  ], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 40; i += 1) {
    if (await devToolsUp()) return chrome;
    await sleep(500);
  }
  throw new Error('Chrome did not come up on the debugging port');
}

async function newTarget(url) {
  const res = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`new target failed: ${res.status}`);
  return res.json();
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, { perMessageDeflate: false });
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

async function capture(ws, url, name) {
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method) {
      events.push(msg);
    }
  });
  const send = (method, params) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params: params ?? {} }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  // Wait for the scene to paint itself twice and flag readiness.
  const deadline = Date.now() + 30000;
  let ready = false;
  while (Date.now() < deadline && !ready) {
    const res = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    ready = res?.result?.result?.value === true;
    if (!ready) await sleep(200);
  }
  if (!ready) throw new Error(`scene ${name} never became ready`);
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  const data = shot?.result?.data;
  if (!data) throw new Error(`no screenshot data for ${name}`);
  const file = join(outDir, name);
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}

const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
mkdirSync(outDir, { recursive: true });
let chrome = null;
if (!(await devToolsUp())) chrome = await startChrome();
try {
  for (const shot of shots) {
    // file:// avoids this Chrome build's Local Network Access block on loopback
    // navigation; the game code is identical to the HTTP-served copy.
    const url = `file://${join(here, 'game', 'index.html')}${shot.query}`;
    const target = await newTarget(url);
    const ws = await connect(target.webSocketDebuggerUrl);
    try {
      const file = await capture(ws, url, shot.name);
      console.log(`shot ${shot.name} -> ${file}`);
    } finally {
      ws.close();
    }
    // Close the tab so the next scene starts clean.
    await fetch(`http://127.0.0.1:${debugPort}/json/close/${target.id}`).catch(() => {});
  }
} finally {
  if (chrome) chrome.kill();
}
console.log('all shots done');
