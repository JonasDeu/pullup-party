// Bar cam: the spare tablet films the pull-up bar for the living-room TV. It sends small JPEG
// frames over the party server's socket; a frame waits while the network is still busy, so the
// TV never lags behind. Browsers only open the camera on https pages, hence the second port.
import { connect } from '/shared/net.js';
import { $, h } from '/shared/util.js';
import { krampusImage } from '/shared/boss.js';

const view = $('#view');
const bottom = $('#bottom');
const pill = $('#pill');
const stat = $('#stat');
const net = connect('cam', {});

const QUALITY = {
  smooth: { width: 640, q: 0.6, fps: 12, label: 'Smooth' },
  sharp: { width: 960, q: 0.68, fps: 8, label: 'Sharp' },
};
let quality = 'smooth';
try { quality = localStorage.getItem('vdop-cam-quality') || 'smooth'; } catch { /* ignore */ }
let facing = 'environment';
try { facing = localStorage.getItem('vdop-cam-facing') || 'environment'; } catch { /* ignore */ }

let stream = null;
let video = null;
let timer = null;
let wake = null;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');
const meter = { frames: 0, bytes: 0, at: performance.now(), skipped: 0 };

function intro() {
  const secure = window.isSecureContext && navigator.mediaDevices?.getUserMedia;
  if (!secure) {
    // Plain http: the browser refuses the camera. Send the tablet to the https address.
    fetch('/api/info').then((r) => r.json()).then((info) => {
      const url = info.secureUrl ? `${info.secureUrl}/cam` : null;
      view.replaceChildren(h('div.intro',
        h('h1.t-spice', 'One more step'),
        h('p', 'Browsers only open the camera on a secure (https) page. Open this address on the tablet:'),
        url ? h('a', { href: url }, url) : h('p.err', 'The server has no certificate yet: restart it once (start-party.cmd).'),
        h('ol',
          h('li', 'The browser warns that the connection is not private. That is expected: it is your own PC.'),
          h('li', 'Tap Advanced (or Show details), then Proceed / visit this website.'),
          h('li', 'Allow the camera.'))));
      bottom.replaceChildren(url ? h('a.btn.btn-fire.big', { href: url }, 'Open the secure page') : null);
    });
    return;
  }
  view.replaceChildren(h('div.intro',
    h('img.kr', { src: krampusImage(1), alt: '' }),
    h('h1.t-spice', 'Point me at the bar'),
    h('p', "This tablet is Krampus' eye: it films the pull-up bar for the TV in the living room. Put it on a shelf or a stand a few meters from the bar, sideways, so the whole person fits."),
    h('p', "Plug it in: streaming uses the battery fast. The picture goes only to the screens at this party and nothing is recorded, except a photo at big moments (a new best set, a set of 10, escaping Krampus' sack) for the photo wall.")));
  bottom.replaceChildren(h('button.btn.btn-fire.big', { type: 'button', onclick: start }, 'Start the bar cam'));
}

async function start() {
  stop();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } },
    });
  } catch (e) {
    view.replaceChildren(h('div.intro', h('h1.t-spice', 'No camera'), h('p.err', `The browser said: ${e.message || e.name}`),
      h('p', 'Allow the camera for this page in the browser settings, then try again.')));
    bottom.replaceChildren(h('button.btn.btn-fire.big', { type: 'button', onclick: start }, 'Try again'));
    return;
  }
  video = h('video', { autoplay: true, muted: true, playsInline: true });
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  const hint = h('div.hint', '');
  view.replaceChildren(video, hint);
  await video.play().catch(() => {});
  controls();
  keepAwake();
  loop();
  const orient = () => { hint.textContent = innerHeight > innerWidth ? 'Turn the tablet sideways for the TV' : ''; hint.hidden = !hint.textContent; };
  orient();
  window.addEventListener('resize', orient);
}

function stop() {
  clearTimeout(timer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  pill.textContent = 'off';
  pill.classList.remove('live');
}

function controls() {
  bottom.replaceChildren(
    h('button.btn.btn-cyan', { type: 'button', onclick: () => { facing = facing === 'environment' ? 'user' : 'environment'; save('vdop-cam-facing', facing); start(); } }, 'Flip camera'),
    ...Object.entries(QUALITY).map(([k, v]) => h(`button.btn${k === quality ? '.btn-gold' : '.btn-ghost'}`, { type: 'button', onclick: () => { quality = k; save('vdop-cam-quality', k); controls(); } }, v.label)),
    h('button.btn.btn-red', { type: 'button', onclick: () => { stop(); intro(); } }, 'Stop'));
}

function save(k, v) {
  try { localStorage.setItem(k, v); } catch { /* ignore */ }
}

// One frame, then wait: at most fps per second, and never while the last one is still on its way.
function loop() {
  const qv = QUALITY[quality] ?? QUALITY.smooth;
  const t0 = performance.now();
  const next = () => { timer = setTimeout(loop, Math.max(10, 1000 / qv.fps - (performance.now() - t0))); };
  if (!stream || !video?.videoWidth) { next(); return; }
  if (!net.open || net.buffered > 120 * 1024) { meter.skipped += 1; next(); return; }
  const w = Math.min(qv.width, video.videoWidth);
  const hgt = Math.round((video.videoHeight / video.videoWidth) * w);
  if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
  ctx.drawImage(video, 0, 0, w, hgt);
  canvas.toBlob(async (blob) => {
    if (blob) {
      const buf = await blob.arrayBuffer();
      if (net.sendBinary(buf)) { meter.frames += 1; meter.bytes += buf.byteLength; }
    }
    next();
  }, 'image/jpeg', qv.q);
}

setInterval(() => {
  const now = performance.now();
  const secs = (now - meter.at) / 1000;
  const fps = meter.frames / secs;
  const kb = meter.frames ? meter.bytes / meter.frames / 1024 : 0;
  const live = stream && fps > 0.5;
  pill.textContent = live ? 'Live on the TV' : stream ? 'Waiting for the server' : 'off';
  pill.classList.toggle('live', Boolean(live));
  stat.textContent = stream ? `${fps.toFixed(0)} fps · ${kb.toFixed(0)} KB per frame${net.open ? '' : ' · reconnecting'}` : '';
  meter.frames = 0;
  meter.bytes = 0;
  meter.at = now;
}, 2000);

// The tablet must not go to sleep while it films.
async function keepAwake() {
  try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not supported: set the screen timeout to max */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && stream) keepAwake();
});

intro();
