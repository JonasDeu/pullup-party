// The trailer, drawn from the time alone: window.renderAt(ms) puts every element where it belongs
// at that moment. No timers and no CSS transitions, and the CSS animations inside Krampus are set
// to the frame time, so the same time always gives the same picture. render.mjs steps through it
// frame by frame; in a normal browser tab it plays along with soundtrack.wav.

import { T, a, b, BEAT, DURATION, POSTER_T, HITS, FORM_AT, CREW, TICKS, GEAR_AT, LANDMARKS, metersAt, hangSecAt, hpAt } from './timeline.js';
import { KRAMPUS_CSS, krampusSvg } from './assets/krampus.js';
import { identicon, PALETTE, person, hanger, GEAR, sackBack, sackFront, barSvg, chainSvg, boltSvg, garlandSvg, landmarkSvg, landmarkColor } from './assets/art.js';

const W = 1080;
const H = 1920;
const CX = W / 2;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- easing, keyframes, randomness ----------

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (x, y, p) => x + (y - x) * p;
const mod = (n, m) => ((n % m) + m) % m;
const EASE = {
  lin: (p) => p,
  in: (p) => p * p * p,
  out: (p) => 1 - (1 - p) ** 3,
  inout: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
};
const prog = (t, t0, dur, e = 'lin') => EASE[e](clamp((t - t0) / dur));

// kf(t, [[t0, v0], [t1, v1, ease], ...]): the value at time t between keyframes.
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e = 'inout'] = keys[i];
    const [t0, v0] = keys[i - 1];
    if (t <= t1) return lerp(v0, v1, EASE[e](clamp((t - t0) / ((t1 - t0) || 1))));
  }
  return keys[keys.length - 1][1];
}

function rng(seed) {
  let s = (Math.imul((seed | 0) + 0x9e3779b9, 0x85ebca6b) >>> 0) || 1;
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  next(); next();
  return next;
}

// ---------- placing things ----------

let ALL = [];
const E = {};

// Every moving element is positioned by its center. Hidden unless placed in this frame.
function place(el, { x = CX, y = H / 2, s = 1, sx = 1, sy = 1, r = 0, o = 1 } = {}) {
  if (!(o > 0.002) || Math.abs(s * sx) < 1e-4 || Math.abs(s * sy) < 1e-4) { el.style.visibility = 'hidden'; return; }
  el.style.visibility = 'visible';
  el.style.opacity = o >= 0.998 ? '1' : o.toFixed(3);
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${r.toFixed(2)}deg) scale(${(s * sx).toFixed(4)}, ${(s * sy).toFixed(4)})`;
}

// Falls in from `from` times its size, lands at tLand, then wobbles a little.
function slam(t, tLand, { from = 2.4, dur = 0.12, wobble = 0.07 } = {}) {
  if (t < tLand - dur) return { s: from, o: 0 };
  if (t < tLand) {
    const p = prog(t, tLand - dur, dur, 'in');
    return { s: lerp(from, 1, p), o: clamp(p * 2.5) };
  }
  const q = t - tLand;
  return { s: 1 - wobble * Math.exp(-q * 10) * Math.sin(q * 34), o: 1 };
}

// Grows out of nothing at t0, with a little overshoot.
function pop(t, t0, dur = 0.22) {
  if (t < t0) return { s: 0, o: 0 };
  const p = clamp((t - t0) / dur);
  return { s: Math.max(0.001, EASE.back(p)), o: clamp(p * 4) };
}

// Text that types itself: data-type holds the text ("\n" for a new line).
function typeSetup(el) {
  const text = el.dataset.type;
  el.textContent = '';
  el.chars = [];
  for (const ch of text) {
    if (ch === '\n') { el.append(document.createElement('br')); continue; }
    const s = document.createElement('span');
    s.textContent = ch;
    s.style.visibility = 'hidden';
    el.append(s);
    el.chars.push(s);
  }
}
function typeShow(el, n) {
  el.chars.forEach((s, i) => { s.style.visibility = i < n ? 'inherit' : 'hidden'; });
}

let bgNow = null;
let glowNow = null;
let beamsNow = null;
let dimLevel = 0;
let snowAlpha = 1;
const setBg = (v) => { if (v !== bgNow) { E.bg.style.background = v; bgNow = v; } };
const setGlow = (v) => { if (v !== glowNow) { E.glow.style.background = v; glowNow = v; } };
const setBeams = (v) => { if (v !== beamsNow) { E.beams.style.background = v; beamsNow = v; } };

// ---------- Krampus ----------

let KR = null; // the big one (Krampus scene, Power Hour)
let KP = null; // the one peeking up on the title card

function makeKrampus(el, uid) {
  el.innerHTML = krampusSvg(uid);
  const svg = el.querySelector('svg');
  return {
    el, svg, cls: '',
    body: svg.querySelector('.b-body'),
    flash: svg.querySelector('.b-flash'),
    rage: svg.querySelector('.b-rage'),
    cracks: [...svg.querySelectorAll('.b-crack')],
  };
}

// His look: form 1 to 4 (like the game: unchained, enraged, Ur-Krampus), K.O., HP for the cracks.
function krampusLook(k, { form = 1, ko = false, hp = 1, flash = 0, body = '' } = {}) {
  const cls = `boss form${form}${form === 3 ? ' enraged' : ''}${ko ? ' ko' : ''}${hp > 0 && hp < 0.25 ? ' low' : ''}`;
  if (cls !== k.cls) { k.svg.setAttribute('class', cls); k.cls = cls; }
  k.cracks.forEach((c, i) => { c.style.opacity = hp < 0.75 - i * 0.25 ? '1' : '0'; });
  k.rage.style.opacity = form === 3 ? '0.5' : '0';
  k.flash.style.opacity = clamp(flash).toFixed(3);
  k.body.style.transform = body;
}

// size: his width in px. He floats up and down like in the game.
const bob = (t, size) => -(9 / 300) * size * (0.5 - 0.5 * Math.cos((t / 3.2) * 2 * Math.PI));
const showKrampus = (k, { x, y, size, sx = 1, sy = 1, r = 0, o = 1 }) => place(k.el, { x, y, s: size / 1000, sx, sy, r, o });

// The chains he hangs from, down to the tips of his horns.
function showChains(x, y, size, o = 1) {
  const k = size / 300;
  place(E.chainL, { x: x - 96 * k, y: y - 146 * k - 1516 / 2 + 14, o });
  place(E.chainR, { x: x + 96 * k, y: y - 146 * k - 1516 / 2 + 14, o });
}

// ---------- snow ----------

const FLAKES = [];
{
  const R = rng(1234);
  for (let i = 0; i < 230; i++) {
    const z = R();
    FLAKES.push({ x: R() * 1200, y: R() * 2000, z, r: 1.5 + z * z * 7.5, v: 45 + z * 165, amp: 8 + R() * 26, f: 0.12 + R() * 0.3, ph: R() * 6.283, a: 0.3 + z * 0.6 });
  }
  FLAKES.sort((p, q) => p.z - q.z);
}

// How fast the snow falls and blows, over the trailer (a gust right before Krampus).
function snowSpeed(t) {
  if (t < T.build) return 0.85;
  if (t < T.krampus) return 0.85 + 3.4 * prog(t, T.build, T.krampus - T.build, 'in');
  if (t < T.everybody) return 1.7;
  if (t < T.hang) return 1.25;
  return 1;
}
function wind(t) {
  if (t >= T.build && t < T.krampus) return -40 - 1100 * prog(t, T.build, T.krampus - T.build, 'in');
  if (t >= T.krampus && t < T.rule) return -40 - 500 * (1 - prog(t, T.krampus, 1.2, 'out'));
  return -40;
}

const STEP = 1 / 240;
const FALL = new Float64Array(Math.ceil((DURATION + 2) / STEP) + 2);
const DRIFT = new Float64Array(FALL.length);
for (let k = 1; k < FALL.length; k++) {
  FALL[k] = FALL[k - 1] + snowSpeed(k * STEP) * STEP;
  DRIFT[k] = DRIFT[k - 1] + wind(k * STEP) * STEP;
}
function table(arr, t) {
  const x = clamp(t, 0, DURATION + 1) / STEP;
  const k = Math.floor(x);
  return lerp(arr[k], arr[k + 1], x - k);
}

function drawSnow(ctx, t) {
  ctx.clearRect(0, 0, W, H);
  const fall = table(FALL, t);
  const drift = table(DRIFT, t);
  ctx.fillStyle = '#eef7ff';
  for (const f of FLAKES) {
    const y = mod(f.y + f.v * fall, 2000) - 40;
    const x = mod(f.x + drift * (0.35 + f.z) + Math.sin(t * f.f * 6.283 + f.ph) * f.amp, 1200) - 60;
    ctx.globalAlpha = f.a * snowAlpha;
    ctx.beginPath();
    ctx.arc(x, y, f.r, 0, 6.2832);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- effects: shakes, flashes, particle bursts, "+1" popups ----------

const SHAKES = [];
const FLASHES = [];
const BURSTS = [];
const POPS = [];
const shake = (t0, amp, dur) => SHAKES.push({ t0, amp, dur });
const flash = (t0, color, peak, dur) => FLASHES.push({ t0, color, peak, dur });
const burst = (t0, x, y, kind, o = {}) => BURSTS.push({
  t0, x, y, kind, n: 30, speed: 800, dir: -Math.PI / 2, spread: Math.PI * 2, g: 900, drag: 2.4, life: 0.9, size: 14,
  w: 0, h: 0, colors: ['#ffcc4d'], seed: BURSTS.length * 7919 + 17, ...o,
});
const popup = (t0, x, y, text, color, size = 64, life = 0.55) => POPS.push({ t0, x, y, text, color, size, life });

function shakeAt(t) {
  let x = 0;
  let y = 0;
  let r = 0;
  for (const s of SHAKES) {
    const dt = t - s.t0;
    if (dt < 0 || dt > s.dur) continue;
    const k = (1 - dt / s.dur) ** 2 * s.amp;
    x += k * Math.sin(dt * 71 + s.t0 * 13);
    y += k * Math.sin(dt * 53 + 1.7 + s.t0 * 7);
    r += k * 0.025 * Math.sin(dt * 37 + s.t0);
  }
  if (t > T.build && t < T.krampus) { // the rumble before Krampus
    const k = 9 * prog(t, T.build, T.krampus - T.build, 'in');
    x += k * Math.sin(t * 97);
    y += k * Math.sin(t * 83 + 1);
  }
  return { x, y, r };
}

function flashAt(t) {
  let best = { a: 0, color: '255,255,255' };
  for (const f of FLASHES) {
    const dt = t - f.t0;
    if (dt < 0 || dt > f.dur) continue;
    const al = f.peak * (1 - dt / f.dur) ** 2;
    if (al > best.a) best = { a: al, color: f.color };
  }
  return best;
}

function drawFx(c, t) {
  c.clearRect(0, 0, W, H);
  for (const B of BURSTS) {
    const dt = t - B.t0;
    if (dt < 0 || dt > B.life) continue;
    const R = rng(B.seed);
    c.globalCompositeOperation = B.kind === 'ember' ? 'lighter' : 'source-over';
    for (let i = 0; i < B.n; i++) {
      const ang = B.dir + (R() - 0.5) * B.spread;
      const sp = B.speed * (0.3 + 0.7 * R());
      const life = B.life * (0.55 + 0.45 * R());
      const size = B.size * (0.55 + 0.9 * R());
      const col = B.colors[Math.floor(R() * B.colors.length)];
      const spin = (R() - 0.5) * 14;
      const ox = (R() - 0.5) * B.w;
      const oy = (R() - 0.5) * B.h;
      const ph = R() * 6.283;
      if (dt > life) continue;
      const d = (1 - Math.exp(-B.drag * dt)) / B.drag;
      const x = B.x + ox + Math.cos(ang) * sp * d;
      const y = B.y + oy + Math.sin(ang) * sp * d + 0.5 * B.g * dt * dt;
      const fade = 1 - dt / life;
      c.globalAlpha = clamp(fade * 1.5);
      c.fillStyle = col;
      if (B.kind === 'spark') {
        star4(c, x, y, size * (0.5 + 0.5 * fade), spin * dt + ph);
      } else if (B.kind === 'confetti') {
        c.save();
        c.translate(x, y);
        c.rotate(spin * dt + ph);
        c.scale(1, Math.cos(dt * 9 + ph));
        c.fillRect(-size / 2, -size * 0.3, size, size * 0.6);
        c.restore();
      } else if (B.kind === 'shard') {
        c.save();
        c.translate(x, y);
        c.rotate(spin * dt + ph);
        c.beginPath();
        c.moveTo(0, -size);
        c.lineTo(size * 0.45, size * 0.6);
        c.lineTo(-size * 0.45, size * 0.6);
        c.closePath();
        c.fill();
        c.restore();
      } else if (B.kind === 'puff') {
        c.globalAlpha = clamp(fade) * 0.8;
        c.beginPath();
        c.arc(x, y, size * (1 + dt * 2.2), 0, 6.2832);
        c.fill();
      } else { // ember
        c.beginPath();
        c.arc(x, y, size * (0.4 + 0.6 * fade), 0, 6.2832);
        c.fill();
      }
    }
  }
  c.globalCompositeOperation = 'source-over';
  for (const P of POPS) {
    const dt = t - P.t0;
    if (dt < 0 || dt > P.life) continue;
    const p = dt / P.life;
    const s = dt < 0.1 ? Math.max(0.01, EASE.back(dt / 0.1)) : 1;
    c.save();
    c.translate(P.x, P.y - 110 * EASE.out(p));
    c.scale(s, s);
    c.globalAlpha = clamp((1 - p) * 2.5);
    c.font = `${P.size}px Bungee`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = P.size * 0.18;
    c.strokeStyle = '#05030a';
    c.strokeText(P.text, 0, 0);
    c.fillStyle = P.color;
    c.fillText(P.text, 0, 0);
    c.restore();
  }
  c.globalAlpha = 1;
}

function star4(c, x, y, r, rot) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  for (let k = 0; k < 8; k++) {
    const rr = k % 2 ? r * 0.36 : r;
    const ang = (k * Math.PI) / 4;
    c.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
  }
  c.closePath();
  c.fill();
  c.restore();
}

// ---------- the scenes ----------

const CROWD = [];
const LMS = [];
const CREWS = [];
const CARDS = [];
let BULBS = [];

// The climb: three landmarks, small to tall, standing on one ground line; the party below.
const GROUND = 1446;
const LM_X = [222, 536, 852];
const LM_H = [330, 470, 650];
const crowdX = (i) => CX + (i - 6.5) * 72;
const cardCenter = (i) => ({ x: CX + ((i % 4) - 1.5) * 254, y: 836 + Math.floor(i / 4) * 340 });
const crewX = (i) => CX + (i - 3.5) * 114;
// The dead hang: the bar, and the fighter hanging from it (the 300 x 510 fighter's hands are
// 132 px above its top; the bar's middle is 4 px below the center of its drawing).
const HANG_BAR = 598;
const HANG_Y = HANG_BAR + 4 + 132 + 255;

// 1. Every pull-up lifts us all: the meters run up past the Christmas tree, the Eiffel Tower and
// the Burj Khalifa. How high will we climb?
function s1(t) {
  setBg('radial-gradient(ellipse 80% 55% at 50% 42%, #12283f 0%, #09131f 55%, #060b12 100%)');
  typeShow(E['s1-every'], Math.floor((t - 0.04) / 0.036) + 1);
  place(E['s1-every'], { y: 236 });
  place(E['s1-lifts'], { y: 384, ...pop(t, T.lifts, 0.24) });

  // The party: hops every time it passes a landmark.
  const hop = LANDMARKS.reduce((sum, l) => sum + (t >= l.t && t < l.t + 0.28 ? Math.sin(((t - l.t) / 0.28) * Math.PI) : 0), 0);
  CROWD.forEach((el, i) => {
    const hi = hop * (30 + 14 * Math.abs(Math.sin(i * 1.7)));
    place(el, { x: crowdX(i), y: 1606 - hi, ...pop(t, T.lifts + 0.06 + i * 0.022, 0.2) });
  });

  if (t >= T.countFrom - 0.02) {
    const txt = `${Math.round(metersAt(t))} M`;
    if (E['s1-meters'].textContent !== txt) E['s1-meters'].textContent = txt;
    const q = t - T.countTo;
    const land = q >= 0 ? 1 + 0.16 * Math.exp(-q * 9) * Math.cos(q * 24) : 1;
    const ap = pop(t, T.countFrom, 0.18);
    place(E['s1-meters'], { y: 594, s: ap.s * land, o: ap.o });
  }
  place(E['s1-ground'], { y: GROUND + 4, sx: Math.max(0.001, prog(t, T.countFrom - 0.12, 0.24, 'out')) });

  // Each landmark grows out of the ground as the counter reaches its height.
  LMS.forEach((L, i) => {
    const p = pop(t, L.t - 0.08, 0.26);
    place(L.el, { x: LM_X[i], y: GROUND - (LM_H[i] / 2) * p.s, sy: p.s, o: p.o });
    place(L.label, { x: LM_X[i], y: GROUND + 54, ...pop(t, L.t, 0.2) });
  });
  place(E['s1-howhigh'], { y: 1742, ...pop(t, T.howHigh, 0.22) });
}

// 2. This December... the bar returns.
function s2(t) {
  setBg('radial-gradient(ellipse 80% 55% at 50% 45%, #10253b 0%, #09131f 55%, #060b12 100%)');
  const dp = prog(t, T.returns, 0.4, 'out');
  place(E['s2-dec'], { y: 690 + 50 * (1 - dp), o: dp });
  const ts = T.barSlam;
  if (t >= ts - 0.16) {
    const y = kf(t, [[ts - 0.16, -150], [ts, 975, 'in'], [ts + 0.07, 1000, 'out'], [ts + 0.22, 975, 'inout']]);
    place(E['s2-bar'], { y, r: kf(t, [[ts, 0], [ts + 0.06, -1.2, 'out'], [ts + 0.3, 0, 'inout']]) });
  }
  place(E['s2-the'], { y: 1212, ...slam(t, ts + 0.04, { from: 2, dur: 0.1 }) });
  place(E['s2-returns'], { y: 1395, ...slam(t, a(4, 0.5), { from: 2.6, dur: 0.12 }) });
  if (t >= T.build) {
    const bp = prog(t, T.build, T.gap - T.build, 'in');
    setGlow(`radial-gradient(ellipse 95% 50% at 50% 100%, rgba(232,38,63,${(0.85 * bp).toFixed(3)}) 0%, rgba(232,38,63,0) 72%)`);
    dimLevel = t < T.gap ? 0.5 * bp : 0.94;
  }
}

// 3. Krampus on his chains; then the rule: 1 pull-up every 30 minutes, or into the sack.
function s3(t) {
  const tk = T.krampus;
  if ((t >= tk && t < tk + 0.07) || (t >= tk + 0.13 && t < tk + 0.18)) place(E.bolt, { x: 236, y: 470, r: 6 });
  const pulse = 0.3 + 0.32 * Math.exp(-mod((t - tk) / BEAT, 1) * 5);
  if (t < T.rule) {
    setBg('radial-gradient(ellipse 85% 60% at 50% 52%, #4c0817 0%, #1c040c 50%, #070207 100%)');
    const size = 840;
    const y = kf(t, [[tk, -760], [tk + 0.18, 1000, 'in'], [tk + 0.25, 1036, 'out'], [tk + 0.42, 1000, 'inout']]) + bob(t - tk, size);
    const sy = kf(t, [[tk + 0.18, 1], [tk + 0.23, 0.86, 'out'], [tk + 0.33, 1.05, 'inout'], [tk + 0.46, 1, 'inout']]);
    krampusLook(KR, { form: 1 });
    showKrampus(KR, { x: CX, y, size, sy, sx: 2 - sy });
    showChains(CX, y, size);
    setGlow(`radial-gradient(circle at 50% ${(y / H * 100).toFixed(1)}%, rgba(232,38,63,${pulse.toFixed(3)}) 0%, rgba(232,38,63,0) 42%)`);
    place(E['s3-name'], { y: 300, ...slam(t, T.name, { from: 2.8, dur: 0.12 }) });
    typeShow(E['s3-lazy'], Math.floor((t - T.lazy) / 0.024) + 1);
    place(E['s3-lazy'], { y: 1650 });
    return;
  }

  setBg('radial-gradient(ellipse 85% 60% at 50% 62%, #3c0613 0%, #17030a 55%, #070207 100%)');
  // Krampus steps back behind his sack.
  const k = prog(t, T.rule, 0.32, 'inout');
  const size = lerp(840, 580, k);
  const kx = lerp(CX, 800, k);
  const ky = lerp(1000, 1030, k) + bob(t - tk, size);
  krampusLook(KR, { form: 1 });
  showKrampus(KR, { x: kx, y: ky, size });
  if (k < 1) showChains(kx, ky, size, 1 - k);
  setGlow(`radial-gradient(circle at 72% 52%, rgba(232,38,63,${(pulse * 0.8).toFixed(3)}) 0%, rgba(232,38,63,0) 38%)`);

  place(E['s3-one'], { y: 268, ...slam(t, T.rule + 0.08, { from: 2.2, dur: 0.08 }) });
  place(E['s3-every'], { y: 410, ...slam(t, T.every, { from: 2.2, dur: 0.1 }) });

  // The clock runs out.
  if (t >= T.every) {
    const left = Math.round(1800 * (1 - prog(t, T.timerFrom, T.yank - T.timerFrom, 'in')));
    const txt = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    const timer = E['s3-timer'];
    if (timer.textContent !== txt) timer.textContent = txt;
    const zero = t >= T.yank;
    timer.classList.toggle('zero', zero);
    const tp = pop(t, T.every, 0.2);
    const blink = zero && mod((t - T.yank) / 0.15, 2) >= 1;
    place(timer, { y: 560, s: tp.s * (zero ? 1 + 0.12 * Math.exp(-(t - T.yank) * 8) : 1), o: tp.o * (blink ? 0.4 : 1) });
  }

  // The lazy one dozes until the clock runs out, then Krampus pulls him into the sack.
  const face = E['s3-face'];
  const fp = pop(t, T.rule + 0.12, 0.24);
  let fx = 470;
  let fy = 815;
  let fs = 1;
  let fr = 0;
  if (t >= T.yank) {
    fx += t < T.yank + 0.12 ? 12 * Math.sin((t - T.yank) * 90) : 0;
    const fall = prog(t, T.yank + 0.1, 0.22, 'in');
    fy = lerp(815, 1290, fall);
    fs = lerp(1, 0.48, fall);
    fr = lerp(0, 170, fall);
  }
  if (t < T.yank + 0.34) place(face, { x: fx, y: fy, s: fp.s * fs, o: fp.o, r: fr });
  const zp = mod(t, 0.9) / 0.9;
  E.zz.style.display = t < T.yank ? '' : 'none';
  E.zz.style.transform = `translate(${-104 - 26 * zp}px, ${24 - 50 * zp}px) rotate(-12deg)`;
  E.zz.style.opacity = Math.min(1, 2.5 * (1 - zp)).toFixed(3);
  E.bang.style.display = t >= T.yank && t < T.yank + 0.3 ? '' : 'none';

  // The sack: rises in, swallows him, gets tied shut and kicks.
  const shut = t >= T.sackShut;
  const sp = prog(t, T.rule, 0.32, 'out');
  let ssy = 1;
  let ssr = 0;
  if (shut) {
    const q = t - T.sackShut;
    ssy = kf(q, [[0, 0.84], [0.1, 1.07, 'out'], [0.24, 1, 'inout']]);
    ssr = q > 0.2 ? 4.5 * Math.sin(q * 15) * (0.6 + 0.4 * Math.sin(q * 5.3)) : 0;
  }
  const sackY = lerp(2400, 1300, sp);
  place(E['s3-sackback'], { x: 470, y: sackY, sy: ssy, r: ssr, o: shut ? 0 : 1 });
  place(E['s3-sackfront'], { x: 470, y: sackY, sy: ssy, r: ssr });
  E.sackOpen.style.display = shut ? 'none' : '';
  E.sackShut.style.display = shut ? '' : 'none';

  place(E['s3-sacktxt'], { y: 1722, ...pop(t, T.yank, 0.2) });
  place(E['s3-stamp'], { x: 500, y: 1330, r: -11, ...slam(t, T.stamp, { from: 3, dur: 0.1, wobble: 0.05 }) });
}

// 4. EVERYBODY UP!
function s4(t) {
  const lt = t - T.everybody;
  const ph = 0.5 + 0.5 * Math.cos((lt / (2 * BEAT)) * 2 * Math.PI);
  snowAlpha = 0.6;
  setBg('radial-gradient(ellipse 90% 65% at 50% 42%, #800d22 0%, #3c0611 55%, #14030a 100%)');
  setGlow(`rgba(255, 36, 66, ${(0.26 * ph).toFixed(3)})`);
  const ang = (lt / (2 * BEAT)) * 360;
  setBeams(`conic-gradient(from ${ang.toFixed(1)}deg at 50% 5%, rgba(255,255,255,.16) 0deg 15deg, rgba(255,255,255,0) 15deg 180deg, rgba(255,90,110,.2) 180deg 195deg, rgba(255,90,110,0) 195deg 360deg)`);
  place(E['s4-siren'], { y: 92 });
  place(E['s4-every'], { y: 560, ...slam(t, T.everybody + 0.08, { from: 2.2, dur: 0.08 }) });
  const up = slam(t, T.up, { from: 3.2, dur: 0.12 });
  const beatBump = t > T.up ? 1 + 0.05 * Math.exp(-mod(t - T.up, BEAT) * 10) : 1;
  place(E['s4-up'], { y: 868, s: up.s * beatBump, o: up.o, r: -3 });
  place(E['s4-bar'], { y: 1238, ...pop(t, T.everybody + 0.1, 0.2) });
  CREW.forEach((tc, i) => {
    const el = CREWS[i];
    const hang = t >= tc;
    el.classList.toggle('up', hang);
    let y = 1452;
    let pull = 0;
    if (hang) {
      y = kf(t, [[tc, 1452], [tc + 0.08, 1326, 'out']]);
      pull = kf(t, [[tc + 0.08, 0], [tc + 0.2, 52, 'inout'], [tc + 0.34, 0, 'inout']]);
      y -= pull;
    } else {
      y -= 12 * Math.abs(Math.sin(lt * 7 + i * 1.3));
    }
    el.arms.setAttribute('transform', `translate(0 92) scale(1 ${((86 - pull) / 86).toFixed(3)}) translate(0 -92)`);
    place(el, { x: crewX(i), y, ...pop(t, T.everybody + 0.12 + i * 0.03, 0.2) });
  });
  place(E['s4-cap'], { y: 1655, ...pop(t, T.crewFrom, 0.22) });
}

// 5. POWER HOUR: every pull-up a hit, four forms, K.O.
const FORM_LOOK = {
  1: { color: '#ff4d64', dark: '#3c0710', name: 'FULL POWER' },
  2: { color: '#8fd8ff', dark: '#082a42', name: 'UNCHAINED', shout: 'UNCHAINED!' },
  3: { color: '#ff8a2a', dark: '#451404', name: 'ENRAGED', shout: 'ENRAGED!' },
  4: { color: '#b98bff', dark: '#22083f', name: 'FINAL FORM', shout: 'UR-KRAMPUS!' },
};
function s5(t) {
  const hp = hpAt(t);
  const form = t >= FORM_AT[4] ? 4 : t >= FORM_AT[3] ? 3 : t >= FORM_AT[2] ? 2 : 1;
  const ko = t >= T.ko;
  const look = FORM_LOOK[form];
  snowAlpha = 0.7;
  setBg(`radial-gradient(ellipse 85% 58% at 50% 50%, ${ko ? '#3d2c06' : look.dark} 0%, #0b0812 64%, #050308 100%)`);
  place(E['s5-title'], { y: 196, ...slam(t, T.power + 0.08, { from: 2, dur: 0.08 }) });

  E.hpFill.style.width = `${(hp * 100).toFixed(2)}%`;
  E.hpFill.style.background = ko ? '#ffcc4d' : look.color;
  E.hpGhost.style.width = `${(hpAt(t - 0.28) * 100).toFixed(2)}%`;
  const fname = ko ? 'K.O.' : look.name;
  if (E['s5-formname'].textContent !== fname) E['s5-formname'].textContent = fname;
  E['s5-formname'].style.color = ko ? '#ffcc4d' : look.color;
  place(E['s5-hp'], { y: 352, ...pop(t, T.power + 0.1, 0.2) });

  // Hits: a white flash and a knock, like the game.
  let hitIdx = -1;
  HITS.forEach((h, i) => { if (h <= t) hitIdx = i; });
  const dh = hitIdx >= 0 ? t - HITS[hitIdx] : 9;
  // The final form takes a hit every half beat: shorter, softer flashes keep its face visible.
  const rapid = hitIdx >= 0 && HITS[hitIdx] >= FORM_AT[4];
  const flDur = rapid ? 0.09 : 0.16;
  const fl = dh < flDur ? (rapid ? 0.5 : 0.9) * (1 - dh / flDur) : 0;
  const knock = dh < 0.4 ? Math.exp(-dh * 14) : 0;
  const dir = hitIdx % 2 ? 1 : -1;
  const size = 800;
  const x = CX + dir * 26 * knock * Math.sin(dh * 40 + 1);
  let y = 980 + bob(t, size);
  let sx = 1 + 0.06 * knock;
  let sy = 1 - 0.06 * knock;
  let r = dir * 3 * knock;
  const dm = form > 1 ? t - FORM_AT[form] : 9;
  if (dm >= 0 && dm < 0.55) { // the change of form (b-mutate in the game)
    const p = dm / 0.55;
    sx *= kf(p, [[0, 1], [0.2, 1.22], [0.4, 0.86], [0.6, 1.12], [1, 1]]);
    sy *= kf(p, [[0, 1], [0.2, 0.82], [0.4, 1.18], [0.6, 1], [1, 1]]);
    r += kf(p, [[0, 0], [0.4, -5], [0.6, 4], [1, 0]]);
  }
  if (ko) {
    const q = t - T.ko;
    r = kf(q, [[0, 0], [0.22, -14, 'out'], [0.5, 10], [0.9, -4], [1.3, 0]]);
    y += kf(q, [[0, 0], [0.3, 50, 'out']]);
  }
  krampusLook(KR, { form, ko, hp, flash: fl, body: knock > 0.01 ? `translate(${(-6 * dir * knock).toFixed(2)}px, ${(2 * knock).toFixed(2)}px)` : '' });
  showKrampus(KR, { x, y, size, sx, sy, r });

  if (form > 1 && !ko) {
    const el = E['s5-form'];
    if (el.textContent !== look.shout) { el.textContent = look.shout; el.style.color = look.color; }
    place(el, { y: 1532, r: -3, ...slam(t, FORM_AT[form] + 0.04, { from: 2.2, dur: 0.08 }) });
  }
  const cap = t < FORM_AT[3] ? 'EVERY PULL-UP = 1 HIT' : 'THE WHOLE PARTY VS. KRAMPUS';
  if (E['s5-cap'].textContent !== cap) E['s5-cap'].textContent = cap;
  place(E['s5-cap'], { y: 1702, o: prog(t, T.power + 0.2, 0.15) });
  if (t >= T.ko - 0.12) place(E['s5-ko'], { y: 940, r: -6, ...slam(t, T.ko, { from: 3.4, dur: 0.12 }) });
}

// 6. The dead hang: a fighter grabs the bar and hangs on, shaking more and more, while the clock
// races up to 1:30. How long can you hang on?
function s6(t) {
  setBg('radial-gradient(ellipse 85% 60% at 50% 45%, #123c52 0%, #081a26 58%, #040a10 100%)');
  place(E['s6-dead'], { y: 206, ...slam(t, T.hang + 0.08, { from: 2, dur: 0.08 }) });
  place(E['s6-hang'], { y: 392, r: -3, ...slam(t, T.hangWord, { from: 2.6, dur: 0.1 }) });
  place(E['s6-bar'], { y: HANG_BAR, ...pop(t, T.hang + 0.06, 0.2) });

  // The fighter drops onto the bar, sags, then trembles harder the longer it takes (it swings
  // from its hands, see #s6-fighter).
  const k = prog(t, T.clockFrom, T.clockTo - T.clockFrom);
  const amp = 0.3 + 3.2 * k * k;
  const shiver = amp * (0.6 * Math.sin(t * 151) + 0.4 * Math.sin(t * 97 + 1.3));
  const grab = kf(t, [[T.hang + 0.12, HANG_Y - 70], [T.hang + 0.24, HANG_Y + 16, 'in'], [T.hang + 0.4, HANG_Y, 'inout']]);
  const sway = 3 * Math.sin((t - T.hang) * 3.6) * (1 - k * 0.6);
  place(E['s6-fighter'], { x: CX + shiver * 1.5, y: grab, r: sway + shiver, o: prog(t, T.hang + 0.12, 0.06) });

  if (t >= T.clockFrom - 0.12) {
    const sec = Math.floor(hangSecAt(t));
    const txt = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const clock = E['s6-clock'];
    if (clock.textContent !== txt) clock.textContent = txt;
    const done = t >= T.clockTo;
    clock.classList.toggle('done', done);
    let tick = 9;
    for (const tk of TICKS) if (tk <= t) tick = t - tk;
    const bump = done ? 1 + 0.18 * Math.exp(-(t - T.clockTo) * 8) * Math.cos((t - T.clockTo) * 20) : 1 + 0.05 * Math.exp(-tick * 24);
    const cp = pop(t, T.clockFrom - 0.12, 0.2);
    place(clock, { y: 1404, s: cp.s * bump, o: cp.o });
  }
  place(E['s6-cap'], { y: 1680, ...pop(t, T.hangCap, 0.22) });
}

// 7. Dress up your fighter: on the phone, nothing to bring. Not pulling tonight? Come as an elf.
function s7(t) {
  setBg('radial-gradient(ellipse 85% 60% at 50% 40%, #1c2a52 0%, #0b1226 58%, #060b12 100%)');
  place(E['s7-dress'], { y: 236, ...slam(t, T.outfit + 0.08, { from: 2, dur: 0.08 }) });
  place(E['s7-fighter'], { y: 404, r: -3, ...slam(t, T.fighter, { from: 2.4, dur: 0.1 }) });
  place(E['s7-nothing'], { y: 570, ...pop(t, T.gearFrom, 0.22) });
  CARDS.forEach((el, i) => {
    const { x, y } = cardCenter(i);
    const p = pop(t, GEAR_AT[i], 0.24);
    const r = lerp(-16, 0, prog(t, GEAR_AT[i], 0.24, 'out')) + 2 * Math.sin(t * 3 + i * 1.7);
    place(el, { x, y, s: p.s, o: p.o, r });
  });
  place(E['s7-elf'], { y: 1580, ...pop(t, T.elf, 0.22) });
}

// 8. The title card.
function s8(t) {
  setBg('linear-gradient(180deg, #0e2448 0%, #0a1830 40%, #070e1a 75%, #060b12 100%)');
  setGlow('radial-gradient(ellipse 70% 38% at 50% 40%, rgba(255,204,77,.13) 0%, rgba(255,204,77,0) 100%)');
  place(E['s8-lights'], { y: 150 });
  const step = Math.floor((t - T.title) / BEAT);
  BULBS.forEach((g, i) => { g.style.opacity = t >= T.final || (i + step) % 3 !== 0 ? '1' : '0.12'; });

  typeShow(E['s8-presents'], Math.floor((t - T.title) / 0.03) + 1);
  place(E['s8-presents'], { y: 418 });
  place(E['s8-revival'], { y: 590, ...slam(t, T.title + 0.08, { from: 2.4, dur: 0.08 }) });
  place(E['s8-ofthe'], { y: 754, ...slam(t, T.ofThe, { from: 2, dur: 0.1 }) });
  place(E['s8-klimmzug'], { y: 914, ...slam(t, T.klimmzug, { from: 2.8, dur: 0.12 }) });
  place(E['s8-rule'], { y: 1054, sx: prog(t, T.klimmzug + 0.25, 0.35, 'out') });
  place(E['s8-date'], { y: 1178, ...slam(t, T.date, { from: 2.2, dur: 0.1 }) });
  place(E['s8-back'], { y: 1348, ...slam(t, T.back, { from: 2.4, dur: 0.1 }) });

  // A shine runs over the title on "jingle all the way" and on the last note.
  const t0 = t >= T.final ? T.final : T.shine;
  for (const [el, delay] of [[E['s8-revival'], 0], [E['s8-klimmzug'], 0.12]]) {
    const p = prog(t, t0 + delay, 0.6, 'inout');
    el.shine.style.backgroundPosition = `${((p > 0 && p < 1 ? 1 - p : 0) * 100).toFixed(1)}% 0, 0 0`;
  }

  // Krampus peeks up from below: he will be there.
  if (t >= T.shine - 0.2) {
    const size = 640;
    const hop = t >= T.final ? kf(t, [[T.final, 0], [T.final + 0.1, -44, 'out'], [T.final + 0.36, 0, 'inout']]) : 0;
    const y = kf(t, [[T.shine - 0.2, 2300], [T.shine + 0.4, 1800, 'out']]) + hop + bob(t, size);
    krampusLook(KP, { form: 1 });
    showKrampus(KP, { x: CX, y, size });
  }
}

const SCENES = [
  { id: 's1', from: 0, to: T.returns, render: s1 },
  { id: 's2', from: T.returns, to: T.krampus, render: s2 },
  { id: 's3', from: T.krampus, to: T.everybody, render: s3 },
  { id: 's4', from: T.everybody, to: T.power, render: s4 },
  { id: 's5', from: T.power, to: T.hang, render: s5 },
  { id: 's6', from: T.hang, to: T.outfit, render: s6 },
  { id: 's7', from: T.outfit, to: T.title, render: s7 },
  { id: 's8', from: T.title, to: DURATION + 1, render: s8 },
];

// ---------- one frame ----------

function renderAt(ms) {
  const t = clamp(ms / 1000, 0, DURATION);
  for (const el of ALL) el.style.visibility = 'hidden';
  setGlow('none');
  setBeams('none');
  dimLevel = 0;
  snowAlpha = 1;
  for (const sc of SCENES) {
    const on = t >= sc.from && t < sc.to;
    if (sc.on !== on) { sc.el.style.display = on ? 'block' : 'none'; sc.on = on; }
    if (on) sc.render(t);
  }
  E.dim.style.opacity = dimLevel.toFixed(3);
  drawSnow(E.snowCtx, t);
  drawFx(E.fxCtx, t);
  const sh = shakeAt(t);
  E.world.style.transform = sh.x || sh.y ? `translate(${sh.x.toFixed(1)}px, ${sh.y.toFixed(1)}px) rotate(${sh.r.toFixed(3)}deg)` : '';
  const fl = flashAt(t);
  E.flash.style.background = `rgb(${fl.color})`;
  E.flash.style.opacity = fl.a.toFixed(3);
  // The CSS animations inside Krampus (tongue, bells, flames, frost): to the frame time.
  for (const an of document.getAnimations()) { an.pause(); an.currentTime = t * 1000; }
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(true); } };
    requestAnimationFrame(finish);
    setTimeout(finish, 250);
  });
}

// ---------- building the page ----------

function build() {
  for (const el of document.querySelectorAll('#stage [id]')) E[el.id] = el;
  const st = document.createElement('style');
  st.textContent = KRAMPUS_CSS;
  document.head.append(st);
  KR = makeKrampus(E.krampus, 'main');
  KP = makeKrampus(E['s8-krampus'], 'peek');
  E.chainL.innerHTML = chainSvg(44);
  E.chainR.innerHTML = chainSvg(44);
  E.bolt.innerHTML = boltSvg;
  E['s2-bar'].innerHTML = barSvg;
  E['s6-bar'].innerHTML = barSvg;
  E['s6-fighter'].innerHTML = hanger('hang-on', '#22d8ff');
  E['s3-sackback'].innerHTML = sackBack;
  E['s3-sackfront'].innerHTML = sackFront;
  E.sackOpen = E['s3-sackfront'].querySelector('.sack-open');
  E.sackShut = E['s3-sackfront'].querySelector('.sack-shut');
  E['s3-face'].querySelector('.face').innerHTML = identicon('sleepyhead', '#ffd23a');
  E.zz = E['s3-face'].querySelector('.zz');
  E.zz.textContent = 'Zzz';
  E.bang = E['s3-face'].querySelector('.bang');
  E.hpFill = document.querySelector('#s5-hp .fill');
  E.hpGhost = document.querySelector('#s5-hp .ghost');
  E['s8-lights'].innerHTML = garlandSvg();
  BULBS = [...E['s8-lights'].querySelectorAll('.bulb-glow')];
  E['s8-revival'].shine = E['s8-revival'].querySelector('.f');
  E['s8-klimmzug'].shine = E['s8-klimmzug'].querySelector('.f');
  E.snowCtx = E.snow.getContext('2d');
  E.fxCtx = E.fx.getContext('2d');
  for (const el of document.querySelectorAll('[data-type]')) typeSetup(el);

  // The party: 14 pixel faces (made-up seeds: no real guest).
  for (let i = 0; i < 14; i++) {
    const el = document.createElement('div');
    el.className = 'el av';
    el.innerHTML = identicon(`klimmzug-${i}`, PALETTE[(i * 5) % PALETTE.length]);
    E['s1-crowd'].append(el);
    CROWD.push(el);
  }
  // The landmarks of the climb, each 1 : 2 like its drawing, with its height below.
  LANDMARKS.forEach((l, i) => {
    const el = document.createElement('div');
    el.className = 'el lm';
    el.style.width = `${LM_H[i] / 2}px`;
    el.style.height = `${LM_H[i]}px`;
    el.style.filter = `drop-shadow(0 0 22px ${landmarkColor(l.id)})`;
    el.innerHTML = landmarkSvg(l.id);
    const label = document.createElement('div');
    label.className = 'el pixel lm-m';
    label.style.color = landmarkColor(l.id);
    label.textContent = `${l.m} M`;
    E['s1-landmarks'].append(el, label);
    LMS.push({ ...l, el, label });
  });
  // The Everybody Up! crew.
  for (let i = 0; i < 8; i++) {
    const el = document.createElement('div');
    el.className = 'el crew';
    el.innerHTML = person(`crew-${i}`, PALETTE[(i * 7 + 3) % PALETTE.length]);
    el.arms = el.querySelector('.arms-up');
    E['s4-crew'].append(el);
    CREWS.push(el);
  }
  // The outfit cards.
  GEAR.forEach((g) => {
    const el = document.createElement('div');
    el.className = 'el card';
    el.innerHTML = `${g.svg}<div class="label">${g.name}</div>`;
    E['s7-grid'].append(el);
    CARDS.push(el);
  });
  ALL = [...document.querySelectorAll('.el')];
}

// Long words shrink to their data-fit width.
function fitAll() {
  for (const s of document.querySelectorAll('.scene')) s.style.display = 'block';
  for (const el of document.querySelectorAll('[data-fit]')) {
    const max = Number(el.dataset.fit);
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const w = el.offsetWidth;
    if (w > max) el.style.fontSize = `${(fs * max / w).toFixed(1)}px`;
  }
  for (const s of document.querySelectorAll('.scene')) s.style.display = 'none';
  for (const sc of SCENES) { sc.el = $(sc.id); sc.on = false; }
}

function buildFx() {
  const PARTY = ['#ff2d55', '#ffcc4d', '#4be38a', '#22d8ff', '#ff7a1a', '#b98bff', '#ffffff'];
  // 1
  LANDMARKS.forEach((l, i) => {
    burst(l.t, LM_X[i], GROUND - LM_H[i] + 30, 'spark', { n: 16 + i * 6, speed: 650 + i * 150, colors: [landmarkColor(l.id), '#ffffff'], size: 16 + i * 3, life: 0.55, g: 300 });
    shake(l.t, 5 + i * 4, 0.2);
  });
  flash(T.countTo, '255,204,77', 0.22, 0.3);
  burst(T.countTo, CX, 594, 'spark', { n: 36, speed: 950, colors: ['#ffcc4d', '#fff3b0', '#4be38a'], size: 22, life: 0.8, g: 600 });
  // 2
  shake(T.barSlam, 26, 0.45);
  flash(T.barSlam, '255,255,255', 0.3, 0.22);
  burst(T.barSlam, CX, 940, 'puff', { n: 46, speed: 520, spread: 2.6, w: 860, h: 20, colors: ['#eef7ff', '#ffffff', '#cfe6ff'], size: 15, life: 0.9, g: 500 });
  shake(a(4, 0.5), 12, 0.25);
  // 3
  flash(T.krampus, '255,255,255', 1, 0.34);
  flash(T.krampus + 0.13, '220,235,255', 0.75, 0.16);
  shake(T.krampus, 34, 0.7);
  shake(T.krampus + 0.18, 22, 0.35);
  shake(T.name, 24, 0.35);
  flash(T.name, '232,38,63', 0.28, 0.25);
  burst(T.name, CX, 300, 'ember', { n: 50, speed: 650, colors: ['#ff8a1f', '#ffe14d', '#ff2d55'], size: 9, life: 1.1, g: -300, w: 800, h: 80 });
  shake(T.rule, 12, 0.25);
  shake(T.every, 8, 0.2);
  shake(T.sackShut, 16, 0.3);
  burst(T.sackShut, 470, 1110, 'puff', { n: 18, colors: ['#c9a27a', '#8f6a46'], size: 13, speed: 420, life: 0.6, g: 300 });
  shake(T.stamp, 28, 0.4);
  flash(T.stamp, '232,38,63', 0.3, 0.25);
  burst(T.stamp, 500, 1330, 'spark', { n: 30, colors: ['#e8263f', '#fff2e2'], size: 16, speed: 900, life: 0.6 });
  // 4
  flash(T.everybody, '255,255,255', 0.35, 0.2);
  shake(T.everybody, 14, 0.25);
  flash(T.up, '255,255,255', 0.45, 0.25);
  shake(T.up, 32, 0.45);
  burst(T.up, CX, 868, 'spark', { n: 40, colors: ['#ffcc4d', '#ffffff'], size: 22, speed: 1000, life: 0.7 });
  CREW.forEach((tc, i) => {
    popup(tc + 0.18, crewX(i), 1160, '+1', '#4be38a', 54, 0.5);
    burst(tc, crewX(i), 1238, 'spark', { n: 8, colors: ['#ffffff', '#ffcc4d'], size: 12, speed: 500, life: 0.35, g: 0 });
  });
  // 5
  flash(T.power, '255,255,255', 0.35, 0.22);
  shake(T.power, 16, 0.3);
  HITS.forEach((h, i) => {
    const R = rng(500 + i * 31);
    const x = CX + (R() - 0.5) * 560;
    const y = 800 + R() * 320;
    popup(h, x, y, '-1', '#4be38a', 78, 0.5);
    burst(h, x, y, 'spark', { n: 10, colors: ['#ffffff', '#ffcc4d'], size: 16, speed: 700, life: 0.4, g: 0 });
    shake(h, 9, 0.16);
  });
  flash(FORM_AT[2], '143,216,255', 0.55, 0.32);
  shake(FORM_AT[2], 20, 0.35);
  burst(FORM_AT[2], CX, 980, 'shard', { n: 54, colors: ['#e6f7ff', '#8fd8ff', '#ffffff'], size: 20, speed: 1300, life: 0.9, g: 400 });
  flash(FORM_AT[3], '255,122,26', 0.55, 0.32);
  shake(FORM_AT[3], 22, 0.35);
  burst(FORM_AT[3], CX, 1000, 'ember', { n: 70, colors: ['#ff7a1a', '#ffe14d', '#ff2d55'], size: 12, speed: 1100, life: 1, g: -500 });
  flash(FORM_AT[4], '155,92,255', 0.55, 0.32);
  shake(FORM_AT[4], 24, 0.35);
  burst(FORM_AT[4], CX, 980, 'spark', { n: 60, colors: ['#b98bff', '#efe2ff', '#5a1fd6'], size: 18, speed: 1200, life: 0.9 });
  flash(T.ko, '255,255,255', 0.9, 0.5);
  shake(T.ko, 46, 0.8);
  burst(T.ko, CX, 960, 'confetti', { n: 130, colors: PARTY, size: 22, speed: 1700, life: 1.6, g: 1300 });
  burst(T.ko, CX, 960, 'spark', { n: 50, colors: ['#ffcc4d', '#fff3b0'], size: 30, speed: 1400, life: 0.9 });
  // 6
  flash(T.hang, '255,255,255', 0.3, 0.2);
  shake(T.hangWord, 12, 0.25);
  shake(T.hang + 0.24, 10, 0.2);
  burst(T.hang + 0.22, CX, HANG_BAR, 'puff', { n: 22, speed: 420, spread: 2.6, w: 260, h: 10, colors: ['#eef7ff', '#ffffff', '#cfe6ff'], size: 12, life: 0.6, g: 500 });
  TICKS.forEach((tk, i) => { // sweat flies off
    if (i < 3) return;
    burst(tk, CX + (i % 2 ? 84 : -84), HANG_Y - 150, 'ember', { n: 3, colors: ['#7fe7ff', '#dff4ff'], size: 9, speed: 420, dir: i % 2 ? -0.5 : -Math.PI + 0.5, spread: 0.7, g: 1500, life: 0.5, drag: 1 });
  });
  flash(T.clockTo, '255,204,77', 0.3, 0.3);
  shake(T.clockTo, 18, 0.35);
  burst(T.clockTo, CX, 1404, 'spark', { n: 34, colors: ['#ffcc4d', '#fff3b0', '#ffffff'], size: 22, speed: 1000, life: 0.7 });
  // 7
  flash(T.outfit, '255,255,255', 0.25, 0.2);
  GEAR_AT.forEach((tg, i) => {
    const { x, y } = cardCenter(i);
    burst(tg + 0.04, x, y, 'spark', { n: 10, colors: ['#ffcc4d', '#ffffff', '#4be38a'], size: 16, speed: 700, life: 0.45, g: 200 });
  });
  burst(T.elf, CX, 1580, 'confetti', { n: 34, colors: ['#4be38a', '#e8263f', '#ffcc4d', '#ffffff'], size: 14, speed: 800, life: 0.8, g: 900 });
  // 8
  flash(T.title, '255,255,255', 0.45, 0.3);
  shake(T.title, 16, 0.3);
  shake(T.klimmzug, 26, 0.4);
  flash(T.klimmzug, '255,204,77', 0.3, 0.3);
  burst(T.klimmzug, CX, 914, 'ember', { n: 50, speed: 700, colors: ['#ff8a1f', '#ffe14d', '#ff2d55'], size: 9, life: 1.1, g: -300, w: 900, h: 80 });
  shake(T.date, 10, 0.25);
  burst(T.back, CX, 1348, 'spark', { n: 28, colors: ['#4be38a', '#ffffff'], size: 18, speed: 800, life: 0.6 });
  flash(T.final, '255,255,255', 0.4, 0.45);
  shake(T.final, 14, 0.4);
  burst(T.final, CX, 640, 'confetti', { n: 120, colors: PARTY, size: 20, speed: 1500, life: 1.7, g: 1000 });
}

// ---------- start ----------

async function init() {
  build();
  await Promise.all([
    document.fonts.load('100px Bungee'),
    document.fonts.load('40px "Press Start 2P"'),
    document.fonts.load('800 60px "Barlow Condensed"'),
    document.fonts.load('600 60px "Barlow Condensed"'),
  ]);
  await document.fonts.ready;
  fitAll();
  buildFx();
  // Draw a few moments once, so the big gradients and drawings are ready before the first frame.
  for (const tt of [b(1), b(3), T.power + 1, T.title + 3, 0]) await renderAt(tt * 1000);
  return true;
}

function preview() {
  const stage = $('stage');
  const fit = () => {
    const k = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = `scale(${k})`;
    stage.style.marginLeft = `${Math.max(0, (innerWidth - W * k) / 2)}px`;
  };
  fit();
  addEventListener('resize', fit);
  const still = params.get('t');
  if (still != null) { renderAt(Number(still) * 1000); return; }
  renderAt(POSTER_T * 1000);
  const audio = new Audio('soundtrack.wav');
  audio.preload = 'auto';
  window.previewAudio = audio;
  const btn = $('play');
  btn.hidden = false;
  // The music is the clock (it holds at 0 while it loads); without sound, the wall clock.
  let clock = null;
  let start = 0;
  btn.onclick = () => {
    btn.hidden = true;
    audio.currentTime = 0;
    clock = 'audio';
    audio.play().catch(() => { clock = 'wall'; start = performance.now(); });
  };
  const loop = () => {
    if (clock) {
      const t = clock === 'audio' ? (audio.ended ? DURATION : audio.currentTime) : (performance.now() - start) / 1000;
      renderAt(Math.min(t, DURATION) * 1000);
      if (t >= DURATION) { clock = null; btn.hidden = false; }
    }
    requestAnimationFrame(loop);
  };
  loop();
}

window.DURATION = DURATION;
window.trailerReady = init().then(() => {
  window.renderAt = renderAt;
  if (!params.has('render')) preview();
  return true;
});
