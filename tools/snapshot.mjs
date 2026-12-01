// tools/snapshot.mjs — drives headless Chrome over the DevTools protocol: loads a page, reports
// console/page errors, evaluates an expression and can save a screenshot. No dependencies.
//
//   node tools/snapshot.mjs --url "http://localhost:8080/?shot=village" --out shots/x.png
//   node tools/snapshot.mjs --url "http://localhost:8080/" --eval "window.__isekai.state" --wait 1500

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const url = arg('url', 'http://localhost:8080/');
const out = arg('out', null);
const evalExpr = arg('eval', null);
const wait = Number(arg('wait', '1800'));
const width = Number(arg('width', '1280'));
const height = Number(arg('height', '720'));
const PORT = 9400 + Math.floor(Math.random() * 300);
const profile = join(tmpdir(), `isekai-chrome-${PORT}`);

const CHROME = process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  : 'google-chrome';

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--mute-audio',
  '--hide-scrollbars',
  `--window-size=${width},${height}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch { /* not up yet */ }
    await sleep(150);
  }
  throw new Error('Chrome DevTools endpoint never came up');
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`${method} timed out`)); }
      }, 20000);
    });
  }
}

let exitCode = 0;
try {
  const target = await targets();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const cdp = new CDP(ws);
  const errors = [];
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.enable');
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push(`EXCEPTION: ${d.exception?.description || d.text}`);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`console.error: ${msg.params.args.map((a) => a.description || a.value).join(' ')}`);
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(`log: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
    }
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url });
  await sleep(wait);
  if (evalExpr) {
    const res = await cdp.send('Runtime.evaluate', { expression: evalExpr, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      console.log('EVAL ERROR:', res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      exitCode = 1;
    } else {
      console.log('EVAL:', JSON.stringify(res.result.value, null, 1));
    }
  }
  if (out) {
    await sleep(450);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, Buffer.from(shot.data, 'base64'));
    console.log('screenshot:', out);
  }
  if (errors.length) {
    console.log('PAGE ERRORS:');
    for (const e of errors) console.log(' ', e);
    exitCode = 1;
  } else {
    console.log('no page errors');
  }
  ws.close();
} catch (err) {
  console.error('harness failed:', err.message);
  exitCode = 1;
} finally {
  chrome.kill();
  await sleep(300);
  process.exit(exitCode);
}
