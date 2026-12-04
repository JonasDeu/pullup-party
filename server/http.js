// HTTP: the screens (static files), fonts, uploaded media, QR codes, voice files and the uploads
// from the phones (new players, photos). Everything else goes over the WebSocket (sockets.js).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import QRCode from 'qrcode';
import { ROOT, PUBLIC, MEDIA, CERT_DIR, PORT, HTTPS_PORT, lanAddress, baseUrl, clean } from './config.js';
import { PALETTE, GEAR_IDS, ROLES, identiconSvg, missionById } from './content.js';
import { newId } from './game/game.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
const PAGES = new Set(['bar', 'pit', 'hall', 'join', 'host', 'cam']);
const FONT_PKGS = new Set(['bungee', 'bungee-spice', 'press-start-2p', 'barlow-condensed']);
const PHOTO_LIMIT = 40; // per guest and night

export function sendFile(res, file, cache = 'no-cache') {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache });
    fs.createReadStream(file).pipe(res);
  });
}

export function safeJoin(base, rel) {
  let p;
  try { p = path.resolve(base, `.${path.sep}${decodeURIComponent(rel)}`); } catch { return null; }
  return p === base || p.startsWith(base + path.sep) ? p : null;
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

export function saveDataUrl(dataUrl, base) {
  const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const file = `${base}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(MEDIA, file), Buffer.from(m[2], 'base64'));
  return `/media/${file}`;
}

export function writeIdenticon(pid, color) {
  const file = `${pid}-head.svg`;
  fs.writeFileSync(path.join(MEDIA, file), identiconSvg(pid, color));
  return `/media/${file}`;
}

export function removeMediaFiles(urls) {
  for (const u of new Set(urls)) {
    const f = u?.startsWith('/media/') ? safeJoin(MEDIA, u.slice(7)) : null;
    if (f) fs.rmSync(f, { force: true });
  }
}

const gearOf = (list) => (Array.isArray(list) ? [...new Set(list.filter((g) => GEAR_IDS.has(g)))] : []);
const roleOf = (r) => (ROLES.includes(r) ? r : 'puller');

// ---------- https for the bar cam ----------

// A self-signed certificate made once with openssl (Git for Windows ships it). The tablet's
// browser warns once ("not private"): Advanced, Proceed. Then the camera works.
function loadCert() {
  const key = path.join(CERT_DIR, 'vdop-key.pem');
  const cert = path.join(CERT_DIR, 'vdop-cert.pem');
  if (!fs.existsSync(key) || !fs.existsSync(cert)) {
    const candidates = ['openssl', 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe', 'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe'];
    fs.mkdirSync(CERT_DIR, { recursive: true });
    for (const bin of candidates) {
      const out = spawnSync(bin, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '825',
        '-subj', '/CN=vdop.party', '-addext', `subjectAltName=DNS:localhost,IP:127.0.0.1,IP:${lanAddress()}`], { stdio: 'ignore', windowsHide: true });
      if (out.status === 0) break;
    }
  }
  try { return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) }; } catch { return null; }
}

// ---------- the server ----------

export function createHttp(app) {
  const { game } = app;
  const snapGuard = new Map();

  const nextColor = () => {
    const used = new Set([...game.players.values()].map((p) => p.color));
    return PALETTE.find((c) => !used.has(c)) ?? PALETTE[game.players.size % PALETTE.length];
  };
  const playerView = (pid) => game.snapshot().players.find((x) => x.id === pid);

  async function createPlayer(req, res) {
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'Could not read the upload. Try a smaller photo.' }); }
    const name = clean(body.name, 24);
    if (!name) return json(res, 400, { error: 'Enter a name first.' });
    if ([...game.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase())) return json(res, 409, { error: `${name} is already here. Add a letter, or pick your player in the list.` });
    const color = PALETTE.includes(body.color) ? body.color : nextColor();
    const pid = newId();
    const photo = saveDataUrl(body.photo, `${pid}-photo`);
    const head = saveDataUrl(body.head, `${pid}-head`) ?? writeIdenticon(pid, color);
    game.commit({ e: 'player', pid, name, color, photo, head, gear: gearOf(body.gear), role: roleOf(body.role) });
    json(res, 200, { player: playerView(pid) });
  }

  async function updatePlayer(req, res, pid) {
    if (!game.players.has(pid)) return json(res, 404, { error: 'Unknown player' });
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'Could not read the upload.' }); }
    const upd = { e: 'player_upd', pid };
    if (body.photo) upd.photo = saveDataUrl(body.photo, `${pid}-photo`);
    if (body.head) upd.head = saveDataUrl(body.head, `${pid}-head`);
    if (body.name) upd.name = clean(body.name, 24) || undefined;
    if (body.color && PALETTE.includes(body.color)) upd.color = body.color;
    if (body.gear) upd.gear = gearOf(body.gear);
    if (ROLES.includes(body.role)) upd.role = body.role;
    game.commit(upd);
    json(res, 200, { player: playerView(pid) });
  }

  // A photo from a guest's phone (and a small thumbnail for the phones' photo wall).
  async function createSnap(req, res) {
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'Could not read that photo. Try again.' }); }
    const pid = String(body.pid ?? '');
    if (!game.players.has(pid)) return json(res, 404, { error: 'Pick your player first.' });
    const now = Date.now();
    if (now - (snapGuard.get(pid) ?? 0) < 4000) return json(res, 429, { error: 'One photo at a time. Try again in a few seconds.' });
    if ([...game.photos.snaps.values()].filter((s) => s.pid === pid && !s.cam).length >= PHOTO_LIMIT) return json(res, 429, { error: `That makes ${PHOTO_LIMIT} photos from you: the limit for tonight.` });
    const url = saveDataUrl(body.photo, `${pid}-snap`);
    if (!url) return json(res, 400, { error: 'That was not a photo.' });
    const thumb = saveDataUrl(body.thumb, `${pid}-snapthumb`) ?? url;
    snapGuard.set(pid, now);
    const mission = missionById[body.mission] && body.mission !== 'cam' ? body.mission : 'free';
    game.commit({ e: 'snap', sid: newId(), pid, url, thumb, mission });
    json(res, 200, { ok: true });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (p === '/api/state') return json(res, 200, app.fullState());
      if (p === '/api/info') return json(res, 200, { url: baseUrl(), secureUrl: app.secureUrl(), port: PORT, ha: app.ha.info() });
      if (p === '/api/qr.svg') {
        // abs: the bar cam's https address (only our own), everything else is a page on this server.
        const abs = url.searchParams.get('abs');
        const secure = app.secureUrl();
        const target = abs && secure && abs.startsWith(secure) ? abs : baseUrl() + (url.searchParams.get('path') || '/join');
        const svg = await QRCode.toString(target, { type: 'svg', margin: 1, color: { dark: '#000000', light: '#ffffff' } });
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' });
        return res.end(svg);
      }
      if (p === '/api/tts') {
        try {
          const file = await app.tts.file(url.searchParams.get('t'), url.searchParams.get('v') || 'announcer');
          return sendFile(res, file, 'public, max-age=86400');
        } catch (e) {
          return json(res, 503, { error: e.message });
        }
      }
      if (p === '/api/players' && req.method === 'POST') return createPlayer(req, res);
      if (p === '/api/snaps' && req.method === 'POST') return createSnap(req, res);
      const upd = /^\/api\/players\/([\w-]+)$/.exec(p);
      if (upd && req.method === 'POST') return updatePlayer(req, res, upd[1]);

      if (p.startsWith('/media/')) {
        const f = safeJoin(MEDIA, p.slice(7));
        return f ? sendFile(res, f, 'public, max-age=31536000, immutable') : json(res, 400, { error: 'bad path' });
      }
      if (p.startsWith('/fonts/')) {
        const [, , pkg, file] = p.split('/');
        if (!FONT_PKGS.has(pkg) || !/^[\w.-]+\.woff2?$/.test(file || '')) return json(res, 404, { error: 'no font' });
        return sendFile(res, path.join(ROOT, 'node_modules', '@fontsource', pkg, 'files', file), 'public, max-age=86400');
      }
      const first = p.split('/')[1];
      if (p === '/' || p === '/index.html') return sendFile(res, path.join(PUBLIC, 'index.html'));
      if (PAGES.has(first) && (p === `/${first}` || p === `/${first}/`)) return sendFile(res, path.join(PUBLIC, first, 'index.html'));
      const f = safeJoin(PUBLIC, p.slice(1));
      if (f) return sendFile(res, f);
      json(res, 404, { error: 'not found' });
    } catch (err) {
      console.error('[http]', err);
      json(res, 500, { error: err.message });
    }
  }

  const server = http.createServer(handle);
  const tls = loadCert();
  const tlsServer = tls ? https.createServer(tls, handle) : null;
  return { server, tlsServer, listen() {
    tlsServer?.on('error', (e) => console.error(`  Bar cam https port ${HTTPS_PORT}: ${e.code ?? e.message}`));
    tlsServer?.listen(HTTPS_PORT, '0.0.0.0');
    return new Promise((resolve) => server.listen(PORT, '0.0.0.0', resolve));
  } };
}
