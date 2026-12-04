// The WebSocket: every screen gets the full state when something changes, the live effects (fx)
// as they happen, and the bar cam's frames. Screens send taps, cheers, votes and host commands.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { MEDIA, HOST_PIN, clean } from './config.js';
import { newId } from './game/game.js';
import { hostCommand } from './host.js';

export function createSockets(app, { server, tlsServer }) {
  const { game } = app;
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 * 1024 });
  const wssTls = tlsServer ? new WebSocketServer({ server: tlsServer, path: '/ws', maxPayload: 1024 * 1024 }) : null;
  const clients = () => (wssTls ? [...wss.clients, ...wssTls.clients] : [...wss.clients]);

  const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  function broadcast(msg, filter) {
    const data = JSON.stringify(msg);
    for (const ws of clients()) if (ws.readyState === 1 && (!filter || filter(ws))) ws.send(data);
  }

  // State goes out at most every 150 ms, and every 10 s anyway (timers on the screens re-sync).
  let stateTimer = null;
  let lastStateAt = 0;
  function scheduleState() {
    if (stateTimer) return;
    const wait = Math.max(0, 150 - (Date.now() - lastStateAt));
    stateTimer = setTimeout(() => {
      stateTimer = null;
      lastStateAt = Date.now();
      broadcast({ type: 'state', state: app.fullState() });
    }, wait);
  }
  setInterval(() => { if (Date.now() - lastStateAt > 10000) scheduleState(); }, 2000).unref?.();

  // ---------- the bar cam ----------

  // The camera tablet at the bar sends JPEG frames; they go straight on to the screens that watch
  // (the TV, host phones). A screen that falls behind skips frames instead of lagging.
  const cam = { lastAt: 0, frame: null, live: false, shotAt: 0 };
  app.camInfo = () => ({ live: cam.live, shots: app.house.camShots !== false });

  function camFrame(ws, buf) {
    if (ws.screen !== 'cam' || buf.length < 200 || buf[0] !== 0xff || buf[1] !== 0xd8) return; // JPEG only
    cam.lastAt = Date.now();
    cam.frame = buf;
    if (!cam.live) { cam.live = true; scheduleState(); }
    for (const c of clients()) {
      if (c !== ws && c.watchCam && c.readyState === 1 && c.bufferedAmount < 400 * 1024) c.send(buf, { binary: true });
    }
  }
  setInterval(() => {
    if (cam.live && Date.now() - cam.lastAt > 5000) { cam.live = false; scheduleState(); }
  }, 2000).unref?.();

  // Big moments get saved from the bar cam as a photo for the wall: "caught on camera".
  function camShot(pid, why) {
    const now = Date.now();
    if (app.house.camShots === false || !cam.frame || now - cam.lastAt > 2500 || now - cam.shotAt < 40000 || !game.players.has(pid) || game.simMode) return;
    cam.shotAt = now;
    const file = `${pid}-cam-${crypto.randomBytes(3).toString('hex')}.jpg`;
    try { fs.writeFileSync(path.join(MEDIA, file), cam.frame); } catch { return; }
    game.commit({ e: 'snap', sid: newId(), pid, url: `/media/${file}`, thumb: `/media/${file}`, mission: 'cam', cam: true, why });
  }

  game.on('fx', (fx) => {
    broadcast({ type: 'fx', fx });
    if (fx.fx === 'pb' || (fx.fx === 'combo' && fx.combo >= 10) || fx.fx === 'redeemed') setTimeout(() => camShot(fx.pid, fx.fx), 350);
  });

  // ---------- messages ----------

  const tapGuard = new Map();
  const cheerGuard = new Map();

  function handle(ws, m) {
    switch (m.t) {
      case 'hello':
        ws.screen = clean(m.screen, 12);
        return;
      case 'cam_watch':
        ws.watchCam = Boolean(m.on);
        if (ws.watchCam && cam.live && cam.frame) ws.send(cam.frame, { binary: true });
        return;
      case 'rep': {
        if (!game.players.has(m.pid)) return;
        const now = Date.now();
        if (now - (tapGuard.get(m.pid) ?? 0) < 120) return; // a double tap on the tablet
        tapGuard.set(m.pid, now);
        game.commit({ e: 'rep', pid: m.pid, src: 'tap' });
        return;
      }
      case 'undo':
        if (game.players.has(m.pid)) game.undoLast(m.pid);
        return;
      case 'run_end':
        if (game.run?.pid === m.pid) game.commit({ e: 'run_end', pid: m.pid });
        return;
      // The dead hang, timed by the server: the bar tablet starts and stops it.
      case 'hang_start': {
        const err = game.hangs.start(String(m.pid ?? ''));
        if (err) send(ws, { type: 'error', message: err });
        return;
      }
      case 'hang_stop': {
        const err = game.hangs.stop();
        if (err) send(ws, { type: 'error', message: err });
        return;
      }
      case 'hang_cancel':
        game.hangs.cancel();
        return;
      case 'cheer': {
        const now = Date.now();
        if (now - (cheerGuard.get(m.pid) ?? 0) < 300) return;
        cheerGuard.set(m.pid, now);
        game.cheer(m.pid);
        return;
      }
      case 'vote': {
        const err = game.votes.check(m.cat, m.voter, m.target);
        if (err) return send(ws, { type: 'error', message: err });
        game.commit({ e: 'vote', cat: m.cat, voter: m.voter, target: m.target });
        return;
      }
      case 'snap_like': {
        const s = game.photos.snaps.get(m.sid);
        if (!s || !game.players.has(m.voter)) return;
        if (m.voter === s.pid) return send(ws, { type: 'error', message: 'No liking your own photo.' });
        const on = Boolean(m.on);
        if (s.likes.has(m.voter) !== on) game.commit({ e: 'snap_like', sid: s.id, voter: m.voter, on });
        return;
      }
      case 'snap_remove': {
        // Guests can take back their own photos (hosts can remove any, in the host panel).
        const s = game.photos.snaps.get(m.sid);
        if (!s || s.pid !== m.pid) return;
        game.commit({ e: 'snap_del', sid: s.id });
        app.removeMediaFiles([s.url, s.thumb]);
        return;
      }
      case 'auth':
        ws.isHost = String(m.pin) === HOST_PIN;
        send(ws, { type: 'auth', ok: ws.isHost });
        return;
      case 'host':
        if (!ws.isHost) return send(ws, { type: 'auth', ok: false });
        return hostCommand(app, ws, m.cmd, m.args ?? {});
      default:
    }
  }

  function onConnection(ws) {
    ws.isHost = false;
    ws.screen = 'unknown';
    ws.watchCam = false;
    send(ws, { type: 'state', state: app.fullState() });
    send(ws, { type: 'lights', lights: app.lastPreview });
    ws.on('message', (raw, isBinary) => {
      if (isBinary) { camFrame(ws, raw); return; }
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      Promise.resolve(handle(ws, m)).catch((err) => {
        console.error('[ws]', err);
        send(ws, { type: 'error', message: err.message });
      });
    });
  }
  wss.on('connection', onConnection);
  wssTls?.on('connection', onConnection);

  return { broadcast, scheduleState, send };
}
