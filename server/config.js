// Where things live and how this PC is set up: ports, folders, the .env file and house.json
// (which Home Assistant device plays which role in the light shows).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const ENV_FILE = path.resolve(ROOT, process.env.ENV_FILE || '.env'); // ENV_FILE: only for tests
try { process.loadEnvFile(ENV_FILE); } catch { /* no .env yet: Home Assistant runs in preview mode */ }

export const PORT = Number(process.env.PORT) || 1992;
// The bar cam needs https (browsers only open the camera on secure pages), so the server also
// listens on this port with a self-made certificate. Every page works on it.
export const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 1443;
export const HOST_PIN = String(process.env.HOST_PIN || '666');
export const DATA = path.resolve(ROOT, process.env.DATA_DIR || 'data');
export const MEDIA = path.join(DATA, 'media');
export const PUBLIC = path.join(ROOT, 'public');
export const CERT_DIR = path.resolve(ROOT, process.env.CERT_DIR || 'certs');
fs.mkdirSync(MEDIA, { recursive: true });

// ---------- house mapping (which device plays which role) ----------

const HOUSE_FILE = path.join(DATA, 'house.json');
const DEFAULT_HOUSE = {
  barLight: null,         // the lamp next to the bar: glows in the color of whoever pulls
  hallBulbs: [],          // a row of color bulbs: progress bars and light shows
  ceiling: null,          // the room light that goes dark during big shows
  fan: null,              // a plug: the fan runs during the Power Hour
  darkLights: [],         // more room lights that go dark during light shows (like the ceiling)
  notify: [],             // Home Assistant notify services (host phones)
  notifyEnabled: true,
  sensorsEnabled: true,
  camShots: true,         // the bar cam saves a photo at big moments (new best, set of 10)
  fxEnabled: false,       // remembered, so a restart mid-party keeps the real lights in the game
};

export function loadHouse() {
  try { return { ...DEFAULT_HOUSE, ...JSON.parse(fs.readFileSync(HOUSE_FILE, 'utf8')) }; } catch { return { ...DEFAULT_HOUSE }; }
}

export function saveHouse(house) {
  fs.writeFileSync(HOUSE_FILE, JSON.stringify(house, null, 2));
}

// Writes values (HA_URL, HA_TOKEN) into .env, keeping everything else in it.
export function writeEnv(values) {
  let text = '';
  try { text = fs.readFileSync(ENV_FILE, 'utf8'); } catch {
    try { text = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8'); } catch { text = ''; }
  }
  for (const [k, v] of Object.entries(values)) {
    const re = new RegExp(`^${k}=.*$`, 'm');
    text = re.test(text) ? text.replace(re, () => `${k}=${v}`) : `${text.replace(/\n*$/, '\n')}${k}=${v}\n`;
  }
  fs.writeFileSync(ENV_FILE, text);
}

// ---------- network ----------

export function lanAddress() {
  if (process.env.PUBLIC_HOST) return process.env.PUBLIC_HOST;
  const skip = /vethernet|virtual|vmware|loopback|bluetooth|wsl|docker/i;
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (skip.test(name)) continue;
    for (const a of addrs ?? []) if (a.family === 'IPv4' && !a.internal) found.push(a.address);
  }
  return found.find((a) => a.startsWith('192.168.')) ?? found.find((a) => a.startsWith('10.')) ?? found[0] ?? 'localhost';
}

export const baseUrl = () => `http://${lanAddress()}:${PORT}`;

// Removes control characters and angle brackets and cuts to length: for anything a guest types.
export const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
