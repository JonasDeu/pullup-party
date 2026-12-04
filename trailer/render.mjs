// Renders the trailer: opens index.html in headless Chrome, draws it frame by frame
// (window.renderAt), takes a screenshot of each frame and pipes them into ffmpeg together with
// soundtrack.wav. Needs Chrome (or Edge/Chromium; set CHROME_PATH if it is somewhere else).
//
//   node render.mjs                 revival-trailer.mp4 and poster.jpg
//   node render.mjs --stills 6,9.5  just these moments (seconds), as stills/still-6.00.jpg ...
//   node render.mjs --serve         serve this folder for a preview in the browser (with sound)

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { FPS, FRAMES, DURATION, POSTER_T } from './timeline.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'revival-trailer.mp4');
const POSTER = path.join(ROOT, 'poster.jpg');
const WAV = path.join(ROOT, 'soundtrack.wav');
const CRF = Number(process.env.CRF ?? 21);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json',
};

// A tiny static server for this folder (ES modules and fonts do not load from file://).
function serve(port = 0) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.join(ROOT, path.normalize(rel));
    if (!file.startsWith(ROOT + path.sep) || file.includes(`${path.sep}node_modules${path.sep}`)) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

function findChrome() {
  const local = process.env.LOCALAPPDATA ?? '';
  return [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    path.join(local, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].find((p) => p && existsSync(p));
}

// Just enough of the Chrome DevTools Protocol, over Node's built-in WebSocket.
class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.seq = 0;
    this.waiting = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('Could not connect to Chrome.'));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      const w = msg.id && this.waiting.get(msg.id);
      if (!w) return;
      this.waiting.delete(msg.id);
      if (msg.error) w.reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else w.resolve(msg.result);
    };
  }

  send(method, params = {}, sessionId = undefined) {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }
}

async function launchChrome() {
  const exe = findChrome();
  if (!exe) throw new Error('Chrome not found. Set CHROME_PATH to a Chrome, Edge or Chromium executable.');
  const profile = await mkdtemp(path.join(tmpdir(), 'trailer-chrome-'));
  const proc = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio',
    '--force-color-profile=srgb', '--force-device-scale-factor=1', '--window-size=1080,1920',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start.')), 30000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited (${code}).`)); });
  });
  const cdp = new Cdp(wsUrl);
  await cdp.open();
  const close = async () => {
    await cdp.send('Browser.close').catch(() => {});
    if (proc.exitCode == null) await new Promise((r) => { proc.once('exit', r); setTimeout(r, 3000); });
    if (proc.exitCode == null) proc.kill();
    for (let i = 0; i < 5; i++) {
      try { await rm(profile, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 400)); }
    }
  };
  return { cdp, close };
}

// Opens the trailer page and returns helpers to draw a moment and take its picture.
async function openTrailer(cdp, port) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (method, params) => cdp.send(method, params, sessionId);
  const evaluate = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
  await s('Page.navigate', { url: `http://127.0.0.1:${port}/index.html?render=1` });
  await evaluate('new Promise((ok, fail) => { const t0 = Date.now(); const check = () => window.trailerReady ? window.trailerReady.then(ok, (e) => fail(String(e))) : Date.now() - t0 > 20000 ? fail("trailer.js did not start") : setTimeout(check, 50); check(); })');
  return {
    draw: (seconds) => evaluate(`window.renderAt(${(seconds * 1000).toFixed(3)})`),
    shot: async (quality = 92) => Buffer.from((await s('Page.captureScreenshot', { format: 'jpeg', quality })).data, 'base64'),
  };
}

function encoder() {
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'image2pipe', '-thread_queue_size', '64', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-i', WAV,
    '-map', '0:v', '-map', '1:a',
    '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.0', '-preset', 'slow', '-crf', String(CRF),
    '-maxrate', '3000k', '-bufsize', '6000k', '-g', '60',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '44100',
    '-t', DURATION.toFixed(3), '-movflags', '+faststart', OUT,
  ];
  const proc = spawn(ffmpegPath, args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code}).`)))));
  return { proc, done };
}

async function main() {
  const argv = process.argv.slice(2);
  const server = await serve(argv.includes('--serve') ? 5180 : 0);
  const { port } = server.address();
  if (argv.includes('--serve')) {
    console.log(`Preview: http://localhost:${port}/  (add ?t=12.5 for one moment; Ctrl+C to stop)`);
    return;
  }
  const stillsAt = argv.includes('--stills') ? (argv[argv.indexOf('--stills') + 1] ?? '').split(',').filter(Boolean).map(Number) : null;
  if (!stillsAt && !existsSync(WAV)) throw new Error('soundtrack.wav is missing: run `node soundtrack.mjs` first (or `npm run render`).');

  const { cdp, close } = await launchChrome();
  try {
    const page = await openTrailer(cdp, port);
    if (stillsAt) {
      const dir = path.join(ROOT, 'stills');
      await mkdir(dir, { recursive: true });
      for (const t of stillsAt) {
        await page.draw(t);
        const file = path.join(dir, `still-${t.toFixed(2)}.jpg`);
        await writeFile(file, await page.shot(90));
        console.log(file);
      }
      return;
    }

    const { proc, done } = encoder();
    const started = Date.now();
    for (let i = 0; i < FRAMES; i++) {
      // The first two frames show the finished title card: chat apps use the first frame as the
      // video's thumbnail.
      await page.draw(i < 2 ? POSTER_T : i / FPS);
      const jpg = await page.shot();
      if (!proc.stdin.write(jpg)) await new Promise((r) => proc.stdin.once('drain', r));
      if (i % 60 === 0 || i === FRAMES - 1) process.stdout.write(`\rframe ${i + 1}/${FRAMES}  ${((Date.now() - started) / 1000).toFixed(0)} s`);
    }
    proc.stdin.end();
    await done;
    process.stdout.write('\n');

    await page.draw(POSTER_T);
    await writeFile(POSTER, await page.shot(92));
    const mb = (await stat(OUT)).size / 1e6;
    console.log(`${path.basename(OUT)}: ${DURATION.toFixed(1)} s, ${FRAMES} frames, ${mb.toFixed(2)} MB`);
    console.log(`${path.basename(POSTER)}: the title card`);
    if (mb > 12) console.log('Over 12 MB: render again with a higher CRF, e.g. CRF=24 node render.mjs');
  } finally {
    await close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
