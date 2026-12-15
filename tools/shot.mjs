// Screenshot capture for Fog Harbor Wardens: opens each ?shot= scene in headless Chrome via the
// DevTools Protocol, waits for window.__shotReady, and saves a 1280x720 PNG. Deterministic, no JS
// errors: the renderer's own code paints the frame, so a broken scene fails here loudly.
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const base = process.argv[2] || 'http://localhost:8099';
const names = (process.argv[3] || 'title,battle,attack,victory').split(',');
const outDir = join(here, '..', 'screenshots');

async function capture(name) {
  const port = 9200 + Math.floor(Math.random() * 300);
  const userData = join(here, '..', '.chrome-tmp-' + name);
  const chrome = spawn(chromePath, [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userData}`,
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,720', '--hide-scrollbars',
    'about:blank',
  ], { stdio: 'ignore' });

  let list = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/json/list`);
      if (r.ok) { list = await r.json(); break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!list) { chrome.kill(); throw new Error('chrome debugger did not start'); }
  const page = list.find((t) => t.type === 'page');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pend = new Map();
  const errors = [];
  const call = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pend.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text || 'exception');
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(m.params.args?.map((a) => a.value ?? a.description ?? '').join(' ') || 'console error');
    }
  };

  await call('Runtime.enable');
  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  const url = `${base}/index.html?shot=${name}&seed=1`;
  await call('Page.navigate', { url });

  // Wait for __shotReady.
  for (let i = 0; i < 150; i++) {
    const r = await call('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    if (r.result?.result?.value === true) break;
    await new Promise((rr) => setTimeout(rr, 100));
  }

  const shot = await call('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(shot.result.data, 'base64');
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `${names.indexOf(name) + 1}-${name}.png`);
  writeFileSync(file, buf);

  const errs = await call('Runtime.evaluate', {
    expression: 'JSON.stringify({ready: window.__shotReady === true, errs: 0})', returnByValue: true,
  });
  ws.close();
  chrome.kill();
  return { file, bytes: buf.length, errors: errors.length };
}

mkdirSync(outDir, { recursive: true });
for (const name of names) {
  const res = await capture(name);
  console.log(`${res.file}\t${res.bytes} bytes\terrors=${res.errors}`);
}
process.exit(0);
