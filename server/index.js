// Revival of the Klimmzug: the party server. Serves the screens, keeps the game, runs the night
// and talks to Home Assistant. This file only wires the parts together:
//
//   config.js    ports, folders, .env, house.json      game/      the rules (event sourced)
//   http.js      pages, uploads, QR codes, voice       director.js  run of show and announcements
//   sockets.js   live state and effects to screens    host.js    host panel commands
//   lights.js    the light shows (Home Assistant)     sim.js     the dry run
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DATA, MEDIA, PORT, HTTPS_PORT, lanAddress, baseUrl, loadHouse, saveHouse } from './config.js';
import { EventStore } from './store.js';
import { Game } from './game/game.js';
import { HomeAssistant } from './ha.js';
import { Lights } from './lights.js';
import { Tts } from './tts.js';
import { Director } from './director.js';
import { Simulator } from './sim.js';
import { createHttp, removeMediaFiles, writeIdenticon } from './http.js';
import { createSockets } from './sockets.js';
import { PARTY } from './content.js';

// ---------- the parts ----------

const store = new EventStore(path.join(DATA, 'events.ndjson'));
store.load();
const game = new Game(store);
game.rebuild();

const house = loadHouse();
const ha = new HomeAssistant({ url: process.env.HA_URL || 'http://homeassistant:8123', token: process.env.HA_TOKEN });
const lights = new Lights(ha, game, house, { darkFile: path.join(DATA, 'dark.json') });
if (house.fxEnabled) lights.resume();

// The announcer's voice for the TV (its browser can't speak): this PC says the lines into sound files.
const tts = new Tts(path.join(DATA, 'tts'));
tts.start();
tts.warm([...['1', '2', '3', '4', '5'].map((n) => [n, 'count']), ['Everybody up!', 'announcer']]);

const app = {
  game, store, ha, lights, tts, house,
  media: MEDIA,
  lastPreview: lights.preview(lights.compute(Date.now())),
  removeMediaFiles,
  writeIdenticon,
  saveHouse: () => saveHouse(house),
  async setFx(on) {
    await lights.setEnabled(on);
    if (house.fxEnabled !== lights.enabled) { house.fxEnabled = lights.enabled; saveHouse(house); }
    app.sockets.scheduleState();
  },
  secureUrl: () => (web.tlsServer ? `https://${lanAddress()}:${HTTPS_PORT}` : null),
  fullState: () => ({
    ...game.snapshot(),
    url: baseUrl(),
    secureUrl: app.secureUrl(),
    house: { fxEnabled: lights.enabled, ha: ha.info(), sim: app.sim.status(), cam: app.camInfo?.() ?? null, voice: tts.info(), view: app.tvView ?? null },
  }),
};
app.director = new Director(app);
app.sim = new Simulator(app);
const web = createHttp(app);
app.sockets = createSockets(app, web);

// ---------- wiring ----------

game.on('changed', () => app.sockets.scheduleState());
game.on('fx', (fx) => {
  try { lights.handleFx(fx); } catch (err) { console.error('[lights]', err); }
});
game.on('notify', ({ title, message }) => {
  if (!house.notifyEnabled || game.simMode) return;
  for (const svc of house.notify ?? []) ha.call('notify', svc, { title, message }).catch(() => {});
});
lights.on('preview', (pv) => { app.lastPreview = pv; app.sockets.broadcast({ type: 'lights', lights: pv }); });
ha.on('status', () => app.sockets.scheduleState());

setInterval(() => {
  try { game.tick(); } catch (err) { console.error('[tick]', err); }
}, 250);

// ---------- Home Assistant sensor (for dashboards and the HA pull-up card) ----------

let lastSensor = '';
setInterval(() => {
  if (!ha.enabled || !house.sensorsEnabled || game.simMode) return;
  const s = game.snapshot();
  const onBar = s.live.run ? game.name(s.live.run.pid) : 'nobody';
  const key = `${s.totals.reps}|${s.boss.status}|${s.boss.damage}|${s.naughty.sack.length}|${onBar}`;
  if (key === lastSensor) return;
  lastSensor = key;
  ha.setSensor('sensor.vdop_total_reps', s.totals.reps, {
    friendly_name: 'Pull-ups tonight', unit_of_measurement: 'reps', icon: 'mdi:arm-flex',
    players: s.totals.players, on_bar: onBar, in_the_sack: s.naughty.sack.length,
    climb_m: s.climb.meters, next_landmark: s.climb.next?.name ?? 'the top', boss_status: s.boss.status, boss_damage: s.boss.damage, boss_hp_left: s.boss.hpLeft,
  }).catch(() => {});
}, 5000);

// ---------- keep this PC awake while the party runs ----------

// Windows would otherwise send the PC (and the kitchen monitor it drives) to sleep mid-party.
// This only holds while the server runs; nothing in the power settings changes.
function keepPcAwake() {
  if (process.platform !== 'win32' || process.env.VDOP_NO_KEEPAWAKE) return;
  const ps = [
    "$sig = '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint esFlags);'",
    '$k = Add-Type -MemberDefinition $sig -Name Power -Namespace Vdop -PassThru',
    'while ($true) {',
    '  [void]$k::SetThreadExecutionState([uint32]2147483651)',
    `  if (-not (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue)) { break }`,
    '  Start-Sleep -Seconds 30',
    '}',
  ].join('\n');
  try {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* not critical */ }
}

// ---------- start ----------

await web.listen();
const base = baseUrl();
console.log(`\n  ${PARTY.name.toUpperCase()}  (${PARTY.series}, ${PARTY.date})\n`);
console.log(`  Launcher   ${base}/`);
console.log(`  TV         ${base}/hall     (living room: the big screen)`);
console.log(`  Kitchen    ${base}/pit      (second screen)`);
console.log(`  Bar        ${base}/bar      (tablet at the pull-up bar)`);
console.log(`  Guests     ${base}/join     (phones, QR code on the TV)`);
console.log(`  Host       ${base}/host     (PIN from .env, default 666)`);
console.log(app.secureUrl() ? `  Bar cam    ${app.secureUrl()}/cam   (spare tablet or phone, https)\n` : '  Bar cam    not available: no certificate (openssl missing)\n');
if (ha.enabled) {
  const info = await ha.check();
  console.log(`  Home Assistant: ${info.status}${info.lastError ? ` (${info.lastError})` : ''}`);
} else {
  console.log('  Home Assistant: preview only. Connect it in Host → Lights & house.');
}
if (lights.enabled) console.log('  Real lights & plugs: on (remembered from before the restart)');
console.log(`  Data: ${DATA}  (port ${PORT})\n`);
keepPcAwake();

const shutdown = async () => {
  tts.stop();
  try { if (lights.enabled) await lights.setEnabled(false); } catch { /* exiting anyway */ }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown);
