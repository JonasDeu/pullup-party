// npm run demo: the whole party on this computer with fake guests, without touching the real data,
// .env or Home Assistant. It runs on port 1993, so it can run next to the real server (1992).
//   npm run demo             12 fake guests check in, pull, land in the sack and fight Krampus
//   npm run demo -- --empty  the same copy without fake guests
// Its data lives in .demo/ (delete the folder to start fresh).
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '..', '.demo');
fs.mkdirSync(dir, { recursive: true });
Object.assign(process.env, {
  PORT: process.env.DEMO_PORT || '1993',
  HTTPS_PORT: process.env.DEMO_HTTPS_PORT || '1994',
  DATA_DIR: path.join(dir, 'data'),
  CERT_DIR: path.join(dir, 'certs'),
  ENV_FILE: path.join(dir, '.env'),
  HA_URL: '',
  HA_TOKEN: '',
  HOST_PIN: '666',
  VDOP_NO_KEEPAWAKE: '1',
});

await import('../server/index.js');

if (!process.argv.includes('--empty')) {
  // Start the dry run over the same WebSocket the host panel uses.
  setTimeout(() => {
    const ws = new WebSocket(`ws://localhost:${process.env.PORT}/ws`);
    const send = (m) => ws.send(JSON.stringify(m));
    ws.onopen = () => {
      send({ t: 'auth', pin: '666' });
      send({ t: 'host', cmd: 'sim_clear', args: {} });
      send({ t: 'host', cmd: 'sim_start', args: { players: 12 } });
      setTimeout(() => ws.close(), 1000);
      console.log('  Dry run started: 12 fake guests. Host panel PIN: 666\n');
    };
    ws.onerror = () => console.log('  Could not start the dry run: start it in Host → Setup.');
  }, 1200);
}
