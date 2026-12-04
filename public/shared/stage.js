// The big moments on the TV (hall) and the kitchen screen (pit): one full-screen takeover at a
// time, plus small toasts for the small things. Few takeovers, but big ones: the intro, the red
// alert, Krampus putting people in his sack, Everybody Up! results, the Power Hour, every 1,000
// pull-ups, the landmarks of the climb, the dead hang, the awards and the credits. Each takeover
// returns how long it stays; the kitchen screen gets shorter ones and never covers someone
// mid-set for long.
import { h, byId, fmt, fmtClock, fmtHang, sayHang, wait } from './util.js';
import { sfx } from './sfx.js';
import { say, prefetch } from './voice.js';
import { HeadBar } from './heads.js';
import { Boss, FORMS } from './boss.js';
import { flash, shake } from './fx.js';
import { polaroid, rankPhotos, missionName } from './photos.js';
import { introTimeline, RULE_MS } from './timeline.js';
import { climbArt, ropeTeam, lean, silhouette } from './climbart.js';
import { BigHead } from './bighead.js';

const CSS = `
.st-big { font-size: clamp(54px, 9vw, 150px); margin: 0; line-height: .95; }
.st-mid { font-size: clamp(30px, 4.6vw, 76px); margin: 0; line-height: 1.05; }
.st-small { font-family: var(--f-pixel); font-size: clamp(11px, 1.3vw, 20px); color: var(--dim); text-transform: uppercase; letter-spacing: .08em; line-height: 1.5; }
.st-text { font-size: clamp(22px, 2.7vw, 46px); font-weight: 700; max-width: 74vw; line-height: 1.15; }
.st-col { display: grid; justify-items: center; gap: 2vh; max-width: 92vw; }
.st-head { width: clamp(150px, 22vw, 340px); height: auto; }
.st-loot { font-family: var(--f-display); font-size: clamp(22px, 2.8vw, 46px); color: var(--gold); background: #020507; border: 4px solid var(--gold); padding: .35em .7em; border-radius: 10px; box-shadow: 0 0 34px rgba(255,204,77,.35); }
.st-who { display: inline-flex; align-items: center; gap: 12px; font-size: clamp(20px, 2.4vw, 38px); color: var(--dim); }
.st-who img { width: clamp(50px, 5vw, 80px); }
.st-count { font-size: clamp(120px, 26vw, 380px); margin: 0; line-height: .9; }
.st-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 1.4vw; max-width: 90vw; }
.st-grid figure { margin: 0; display: grid; justify-items: center; gap: 4px; }
.st-grid img { width: var(--sz, clamp(64px, 7vw, 120px)); }
.st-grid figcaption { font-family: var(--f-display); font-size: clamp(13px, 1.3vw, 22px); max-width: 12vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.st-grid figcaption small { display: block; font-family: var(--f-pixel); font-size: 10px; color: var(--gold); }
.st-grid .gear { font-size: clamp(14px, 1.4vw, 24px); line-height: 1; min-height: 1em; }
.st-hb { width: min(86vw, 1500px); }
.st-boss { width: clamp(220px, 30vw, 460px); }
.st-boss.small { width: clamp(160px, 18vw, 300px); }
.st-boss-in { animation: boss-in 1.8s cubic-bezier(.2, .9, .3, 1.1) both; }
@keyframes boss-in { from { transform: translateY(40vh) scale(.15); opacity: 0; } to { transform: none; opacity: 1; } }
.st-cd { font-size: clamp(80px, 17vh, 240px); margin: 0; line-height: .9; min-height: 1em; }
.st-cd.go { font-size: clamp(120px, 30vh, 420px); }
.st-warn { background: radial-gradient(ellipse at center, rgba(90, 0, 18, .92) 0%, rgba(4, 6, 10, .97) 72%); }
.st-warn .st-col { gap: 1.4vh; }
.st-warn .st-boss { width: min(34vh, 30vw); }
.st-band { position: absolute; left: 0; right: 0; height: 6vh; display: flex; align-items: center; overflow: hidden; white-space: nowrap; background: #9e0d25; box-shadow: 0 0 4vh rgba(232, 38, 63, .6); }
.st-band.top { top: 3vh; }
.st-band.bottom { bottom: 3vh; }
.st-band::before, .st-band::after { content: ''; position: absolute; left: 0; right: 0; height: 1.1vh; background: repeating-linear-gradient(-45deg, #fff8ec 0 1.4vh, #e8263f 1.4vh 2.8vh); }
.st-band::before { top: 0; }
.st-band::after { bottom: 0; }
.st-band span { display: inline-block; font-family: var(--f-pixel); font-size: clamp(12px, 2.1vh, 26px); color: #fff; text-transform: uppercase; letter-spacing: .12em; animation: marquee 10s linear infinite; }
.st-band.bottom span { animation-direction: reverse; }
.st-alert { background: radial-gradient(ellipse at center, rgba(130, 0, 20, .93) 0%, rgba(30, 0, 6, .97) 70%); }
.st-alert .st-sign { font-size: clamp(110px, 24vh, 300px); line-height: .9; color: var(--red); animation: alert-pulse .9s ease-in-out infinite; }
.st-alert .st-big { color: #fff; }
@keyframes alert-pulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.12); opacity: .55; } }
body.alerting::after { content: ''; position: fixed; inset: 0; z-index: 700; pointer-events: none; box-shadow: inset 0 0 0 1.4vh var(--red), inset 0 0 14vh rgba(232, 38, 63, .55); animation: alert-pulse .9s ease-in-out infinite; }
.st-energy { background: radial-gradient(ellipse at center, rgba(110, 80, 0, .92) 0%, rgba(14, 10, 0, .97) 70%); }
.st-energy .st-bolt { font-size: clamp(100px, 22vh, 280px); line-height: 1; animation: alert-pulse .9s ease-in-out infinite; }
.st-energy .st-big { color: var(--gold); }
.st-when { font-size: clamp(34px, 5.4vw, 90px); color: var(--red); font-variant-numeric: tabular-nums; }
.st-sackov { background: radial-gradient(ellipse at 50% 70%, rgba(110, 0, 18, .94) 0%, rgba(4, 6, 10, .97) 70%); }
.st-sackov .st-big { color: var(--red); }
.st-sackov .st-grid img { animation: into-sack 1.6s cubic-bezier(.5, -.4, .7, 1) .9s both; }
.st-sackov .st-grid figure:nth-child(2n) img { animation-delay: 1.1s; }
@keyframes into-sack { 0% { transform: none; } 30% { transform: rotate(-14deg) translateY(-2vh); } 100% { transform: rotate(200deg) translateY(28vh) scale(.3); opacity: 0; } }
.st-sackbag { width: clamp(160px, 22vh, 260px); animation: jiggle .5s ease-in-out 2.4s 3 both; }
.st-raid-won { background: radial-gradient(ellipse at center, rgba(14, 90, 50, .92) 0%, rgba(4, 10, 8, .97) 72%); }
.st-raid-won .st-big { color: var(--lime); }
.st-snap { gap: 1.8vh; }
.st-pol { font-size: clamp(18px, 2.3vw, 42px); width: max-content; max-width: 84vw; }
.st-pol .pol-img { height: 56vh; width: auto; max-width: 80vw; object-fit: contain; }
.st-pol.prize .pol-img { height: 48vh; }
.st-photos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4vh 3vw; width: min(86vw, 1500px); align-items: start; font-size: clamp(14px, 1.35vw, 24px); }
.st-photos .pol-img { aspect-ratio: 4 / 3; object-fit: cover; }
.st-photos .pol:nth-child(odd) { transform: rotate(-2deg); }
.st-photos .pol:nth-child(even) { transform: rotate(1.6deg); }
.toast .toast-pic { width: 86px; height: 64px; object-fit: cover; border-radius: 3px; border: 4px solid #f6f1e7; box-shadow: 0 0 0 2px #020507; }
.st-rule { display: grid; grid-template-columns: auto 1fr; gap: 3vw; align-items: center; text-align: left; max-width: 84vw; }
.st-rule .n { font-size: clamp(90px, 13vw, 210px); color: var(--gold); line-height: .9; }
.st-rule h2 { margin: 0 0 1.4vh; font-size: clamp(40px, 5.4vw, 96px); line-height: 1; }
.st-rule p { margin: 0; font-size: clamp(24px, 3vw, 52px); font-weight: 700; color: var(--dim); line-height: 1.15; }
.st-qr { width: min(36vh, 60vw); background: #fff; padding: 14px; border-radius: 12px; border: 5px solid #000; }
.st-climb { font-family: var(--f-display); font-size: clamp(26px, 3.4vw, 60px); color: var(--cyan); max-width: 92vw; text-align: center; text-wrap: balance; }
.st-later { font-family: var(--f-display); font-size: clamp(20px, 2.4vw, 46px); color: var(--cyan); max-width: 92vw; text-align: center; text-wrap: balance; }
.st-credits { position: absolute; inset: 0; overflow: hidden; }
.st-credits .roll { position: absolute; left: 0; right: 0; top: 100%; display: grid; justify-items: center; gap: 6vh; padding-bottom: 20vh; }
.st-credit { display: grid; grid-template-columns: auto auto; gap: 2vw; align-items: center; text-align: left; }
.st-credit img { width: clamp(90px, 10vw, 170px); }
.st-credit b { font-family: var(--f-spice); font-weight: 400; font-size: clamp(30px, 3.6vw, 60px); display: block; }
.st-credit span { font-size: clamp(18px, 1.9vw, 32px); color: var(--dim); display: block; }
.st-cats { display: flex; flex-wrap: wrap; justify-content: center; gap: 1vw; max-width: 80vw; }
.st-cats span { font-family: var(--f-display); font-size: clamp(18px, 2vw, 34px); padding: .2em .6em; border: 3px solid var(--line); border-radius: 8px; background: var(--panel); }
.st-milestone .st-count { color: var(--gold); }
.st-intro { background: #03070b; }
.st-intro .st-big { color: var(--ink); }
.st-title-k { font-size: clamp(64px, 10.5vw, 190px); margin: 0; line-height: .9; }
.st-title-k span { display: block; font-size: .42em; color: var(--gold); font-family: var(--f-display); letter-spacing: .02em; }
.st-grid figure.elf figcaption small { color: var(--lime); }
.st-lms { display: flex; align-items: flex-end; justify-content: center; gap: 3vw; }
.st-lms figure { margin: 0; display: grid; justify-items: center; gap: .6vh; color: var(--cl); }
.st-lms svg { height: var(--h); width: auto; overflow: visible; filter: drop-shadow(0 0 1.2vh color-mix(in srgb, var(--cl) 60%, transparent)); }
.st-lms figcaption { font-family: var(--f-display); font-size: clamp(14px, 1.5vw, 26px); color: var(--ink); max-width: 16vw; text-align: center; line-height: 1.1; }
.st-lms small { font-family: var(--f-pixel); font-size: clamp(9px, .9vw, 15px); color: var(--cl); }
.st-lms .q { font-size: clamp(80px, 16vh, 200px); line-height: 1; color: var(--gold); animation: alert-pulse 1.4s ease-in-out infinite; }
.st-ready { background: radial-gradient(ellipse at center, rgba(110, 80, 0, .9) 0%, rgba(8, 6, 2, .97) 70%); }
.st-ready .st-count { color: var(--gold); font-variant-numeric: tabular-nums; }
.st-ready .st-count.last { color: var(--red); }
.st-hangov { background: radial-gradient(ellipse at center, rgba(0, 62, 84, .93) 0%, rgba(2, 8, 12, .97) 72%); }
.st-hangov .st-big { color: var(--cyan); }
.st-hangov .st-head { width: clamp(130px, 18vw, 280px); }
.st-time { font-size: clamp(100px, 20vw, 300px); margin: 0; line-height: .9; font-variant-numeric: tabular-nums; color: var(--cyan); }
.st-hangart { height: 26vh; }
.st-hangart .bighead { height: 100%; width: auto; }
.cl-ov { background: radial-gradient(ellipse at 28% 100%, color-mix(in srgb, var(--cl) 26%, transparent) 0%, transparent 55%), linear-gradient(180deg, #05030d 0%, #0d0820 60%, #160d24 100%); place-items: stretch; }
.cl-stars { position: absolute; inset: 0; overflow: hidden; }
.cl-stars i { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #fff; animation: cl-twinkle 2.6s ease-in-out infinite; }
@keyframes cl-twinkle { 0%, 100% { opacity: .15; } 50% { opacity: .9; } }
.cl-wrap { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 4vw; padding: 4vh 5vw 7vh; height: 100%; box-sizing: border-box; }
.cl-art { position: relative; height: 80vh; aspect-ratio: 1 / 2; color: var(--cl); }
.cl-art svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 0 1.6vh color-mix(in srgb, var(--cl) 70%, transparent)); }
.cl-out { stroke: var(--cl); stroke-width: 1.4; stroke-linejoin: round; fill: url(#cl-fill); fill-opacity: 0; stroke-dasharray: 1; stroke-dashoffset: 1; animation: cl-draw 2.4s ease-out .2s forwards, cl-fill 1.2s ease-out 1.8s forwards; }
@keyframes cl-draw { to { stroke-dashoffset: 0; } }
@keyframes cl-fill { to { fill-opacity: 1; } }
.cl-x { opacity: 0; animation: cl-in 1s ease-out 2.2s forwards; }
@keyframes cl-in { to { opacity: 1; } }
.cl-flag { opacity: 0; animation: cl-plant .7s cubic-bezier(.2, 1.6, .4, 1) 4.4s forwards; }
@keyframes cl-plant { from { opacity: 0; } to { opacity: 1; } }
.cl-flag .cloth { animation: cl-wave 1.4s ease-in-out infinite; transform-box: fill-box; transform-origin: left center; }
@keyframes cl-wave { 50% { transform: scaleX(.75) skewY(8deg); } }
.cl-face { position: absolute; width: var(--sz); transform: translate(-50%, -50%); animation: cl-climb 1.7s cubic-bezier(.3, .9, .3, 1) var(--d) both, cl-bob 2.8s ease-in-out calc(var(--d) + 1.7s) infinite; }
.cl-face.lead { filter: drop-shadow(0 0 1.4vh var(--gold)) drop-shadow(0 3px 0 rgba(0, 0, 0, .65)); }
@keyframes cl-climb { from { top: 104%; opacity: 0; } 20% { opacity: 1; } }
@keyframes cl-bob { 50% { transform: translate(-50%, calc(-50% - .8vh)); } }
.cl-info { display: grid; gap: 2.2vh; justify-items: start; text-align: left; min-width: 0; }
.cl-name { font-size: clamp(40px, 6vw, 112px); margin: 0; line-height: .95; }
.cl-m { font-family: var(--f-display); font-size: clamp(20px, 2.5vw, 44px); color: var(--cl); }
.cl-next { font-size: clamp(18px, 2vw, 34px); font-weight: 700; color: var(--dim); }
.cl-next b { color: var(--ink); }
.cl-team { display: flex; flex-wrap: wrap; gap: 1vh 1.2vw; max-width: 100%; }
.cl-team figure { margin: 0; display: grid; justify-items: center; width: clamp(54px, 5.4vw, 96px); animation: rise .6s cubic-bezier(.2, .9, .3, 1) both; }
.cl-team img { width: 100%; }
.cl-team figcaption { font-family: var(--f-display); font-size: clamp(11px, 1vw, 18px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.cl-team small { font-family: var(--f-pixel); font-size: clamp(8px, .7vw, 12px); color: var(--gold); }
.cl-time { position: absolute; left: 0; bottom: 0; height: 1.2vh; width: 100%; background: var(--cl); transform-origin: left; animation: cl-time var(--ms) linear forwards; opacity: .8; }
@keyframes cl-time { to { transform: scaleX(0); } }
`;

let cssDone = false;

const SACK_IMG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M38 30 Q60 40 82 30 L78 44 Q104 62 100 92 Q96 116 60 116 Q24 116 20 92 Q16 62 42 44 Z" fill="#7a5530" stroke="#020507" stroke-width="5" stroke-linejoin="round"/><path d="M40 44 Q60 52 80 44" fill="none" stroke="#c9a46a" stroke-width="6" stroke-linecap="round"/><path d="M48 70 q6 8 0 16 M72 66 q-5 9 2 18" fill="none" stroke="#5a3b22" stroke-width="4" stroke-linecap="round"/></svg>');

const clockTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const names = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const gearIcons = (s, p) => (p?.gear ?? []).map((g) => s?.gear?.find((x) => x.id === g)?.icon ?? '').join(' ');
const fmtM = (m) => (m < 10 ? m.toFixed(1) : fmt(m));

// A landmark of the climb as a small glowing silhouette (the intro).
function landmarkSvg(id, height) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 200');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.setProperty('--h', height);
  svg.innerHTML = silhouette(id);
  return svg;
}

export class Stage {
  constructor({ mode = 'hall', particles, voice = false, getState, now = Date.now }) {
    if (!cssDone) {
      const st = document.createElement('style');
      st.textContent = CSS;
      document.head.append(st);
      cssDone = true;
    }
    this.mode = mode;
    this.tv = mode === 'hall';
    this.p = particles;
    this.voice = voice;
    this.getState = getState;
    this.now = now;
    this.layer = h('div.ov-layer');
    this.toasts = h('div.toast-stack', { style: this.tv ? { right: '24px', bottom: '90px' } : { right: '24px', bottom: '10vh', flexDirection: 'column-reverse' } });
    document.body.append(this.layer, this.toasts);
    this.queue = [];
    this.busy = false;
    this.current = null;
  }

  say(text, opts) { if (this.voice) say(text, opts); }

  players() { return byId(this.getState()); }

  // Someone is mid-set on the kitchen screen: keep takeovers short there.
  pulling() { return !this.tv && Boolean(this.getState()?.live?.run); }

  // ---------- queue ----------

  // fallback: what to do instead if the takeover never gets its turn (an urgent one or a raid
  // clears the queue), e.g. a toast.
  push(fn, { urgent = false, fallback = null } = {}) {
    if (urgent) {
      this.dropQueued();
      this.closeCurrent();
    }
    this.queue.push({ fn, fallback, urgent });
    this.pump();
  }

  // Forget what is waiting (each one falls back to its toast, if it has one).
  dropQueued() {
    const dropped = this.queue;
    this.queue = [];
    for (const item of dropped) {
      try { item.fallback?.(); } catch (err) { console.error(err); }
    }
  }

  async pump() {
    if (this.busy) return;
    const item = this.queue.shift();
    if (!item) return;
    this.busy = true;
    try {
      const out = item.fn();
      if (out && out.el) {
        out.urgent = item.urgent;
        this.current = out;
        this.layer.append(out.el);
        await Promise.race([wait(out.ms ?? 4000), new Promise((r) => { out.abort = r; })]);
        out.el.classList.add('out');
        await wait(340);
        out.el.remove();
        out.onClose?.();
      }
    } catch (err) {
      console.error(err);
    }
    this.current = null;
    this.busy = false;
    this.pump();
  }

  closeCurrent() {
    this.current?.abort?.();
  }

  // Something live takes the screen (a dead hang): what is waiting becomes toasts, and the
  // takeover on screen goes unless it is urgent (the dead hang's own explanation gives way).
  makeRoom() {
    this.dropQueued();
    if (this.current && (!this.current.urgent || this.current.yields)) this.closeCurrent();
  }

  // pic: a photo thumbnail to show instead of the player's head.
  toast(player, title, sub, pic = null) {
    const img = pic ? h('img.toast-pic', { src: pic, alt: '' }) : player ? h('img.head', { src: player.head, alt: '' }) : null;
    const t = h('div.toast', img, h('div', h('b', title), sub ? h('small', sub) : null));
    this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, this.tv ? 7000 : 5500);
  }

  // ---------- arrivals ----------

  // Elves (no pull-ups, all the cheering) arrive as elves.
  challenger(p) {
    const elf = p.role === 'elf';
    const toast = () => { this.toast(p, elf ? `${p.name} joined as an elf` : `${p.name} checked in`, gearIcons(this.getState(), p)); sfx.badge(); };
    if (this.pulling()) return toast();
    this.push(() => {
      const s = this.getState();
      const queued = this.queue.length;
      const gear = (p.gear ?? []).map((g) => s.gear?.find((x) => x.id === g)).filter(Boolean);
      const el = h('div.ov', h('div.st-col',
        h('div.st-small.blink', elf ? 'Ho ho ho' : 'Warning'),
        h('h1.st-mid.t-spice.punch', elf ? 'A new elf approaches!' : 'A new challenger approaches!'),
        h('img.head.st-head.rise', { src: p.head, alt: '' }),
        h('h2.st-big.t-display.outline.rise', { style: { color: p.color, animationDelay: '.15s' } }, p.name),
        gear.length ? h('div.st-who.rise', { style: { animationDelay: '.3s' } }, `Wearing: ${gear.map((g) => `${g.icon} ${g.name}`).join(' · ')}`) : null,
        elf ? h('div.st-small.rise', { style: { animationDelay: '.45s' } }, 'Cheers the fighters on · safe from the sack') : null));
      sfx.challenger();
      setTimeout(() => this.p?.burst(innerWidth / 2, innerHeight * 0.45, { n: 70, colors: [p.color, '#fff', '#ffcc4d'], speed: 13 }), 300);
      this.say(queued ? p.name : elf ? `A new elf approaches. ${p.name}!` : `A new challenger approaches. ${p.name}!`);
      // Arrival rush at the door: keep the line moving.
      return { el, ms: queued >= 1 ? 3200 : this.tv ? 5500 : 4000 };
    }, { fallback: toast });
  }

  // ---------- the red alert, before every announcement ----------

  alert(fx) {
    const what = { intro: 'The show begins', raid: 'Everybody Up!', boss: 'Krampus is coming', hang: 'The dead hang', vote: 'Voting opens', awards: 'The Krampus Awards', test: 'This is a test' }[fx.kind] ?? fx.name ?? 'Announcement';
    sfx.alarm();
    const again = setTimeout(() => sfx.alarm(), 2700);
    document.body.classList.add('alerting');
    setTimeout(() => { document.body.classList.remove('alerting'); clearTimeout(again); }, fx.ms ?? 5000);
    this.say('Attention! Attention!', { urgent: true, loud: true });
    if (this.pulling()) return;
    this.push(() => {
      const el = h('div.ov.st-alert', h('div.st-col',
        h('div.st-sign.t-spice', '!'),
        h('h1.st-big.t-spice', 'Attention!'),
        h('div.st-mid.t-display.outline', what)));
      return { el, ms: (fx.ms ?? 5000) + 600 };
    }, { urgent: true });
  }

  // After the alarm before the intro: a minute (introReadySec) to get everybody in front of the
  // TV. (Everybody Up! and the Power Hour count down on their own screens.)
  ready(fx) {
    if (fx.kind !== 'intro') return;
    this.push(() => {
      const sec = Math.round((fx.ms ?? 60000) / 1000);
      const spoken = sec % 60 === 0 ? `${sec / 60} minute${sec === 60 ? '' : 's'}` : `${sec} seconds`;
      const num = h('div.st-count.t-spice', '');
      const el = h('div.ov.st-ready', h('div.st-col',
        h('div.st-small.blink', 'Krampus night · get ready'),
        h('h1.st-big.t-spice.punch', 'The show starts in'),
        num,
        h('div.st-mid.t-display.outline', 'Everybody to the TV!'),
        h('div.st-text', 'Grab a drink, find a spot, phones out.')));
      sfx.boom();
      flash('#ffcc4d');
      this.say(`The show starts in ${spoken}! Everybody to the TV. Grab a drink and find a spot!`, { urgent: true, loud: true });
      for (const n of ['1', '2', '3']) prefetch(n, 'count');
      let last = null;
      const timer = setInterval(() => {
        const left = Math.ceil((fx.startAt - this.now()) / 1000);
        if (left === last || left <= 0) return;
        last = left;
        num.textContent = String(left);
        num.classList.toggle('last', left <= 5);
        if (left === 30 && sec > 40) this.say('Thirty seconds!', { loud: true });
        if (left === 10) this.say('Ten seconds!', { loud: true });
        if (left <= 5) {
          num.classList.remove('punch'); void num.offsetWidth; num.classList.add('punch');
          sfx.countdown(left === 1);
          if (left <= 3) this.say(String(left), { urgent: true, loud: true, voice: 'count' });
        }
      }, 100);
      return { el, ms: Math.max(1000, fx.startAt - this.now()) + 300, onClose: () => clearInterval(timer) };
    }, { urgent: true });
  }

  // ---------- the Naughty List ----------

  naughty(fx) {
    if (fx.why === 'raid') return; // the raid's result screen shows them
    const s = this.getState();
    const P = byId(s);
    const list = (fx.pids ?? []).map((id) => P[id]).filter(Boolean);
    if (!list.length) return;
    const who = names(list.map((p) => p.name));
    const line = fx.why === 'host' ? `${who}! The host has spoken. Into the sack!` : `${who}! ${list.length === 1 ? 'No pull-up for' : 'No pull-ups for'} ${s.settings.niceMin} minutes. Into the sack!`;
    sfx.sack();
    const toast = () => this.toast(list[0], `Into the sack: ${who}`, 'One pull-up gets you out');
    if (this.pulling()) { toast(); this.say(line, { loud: true }); return; }
    this.push(() => {
      const el = h('div.ov.st-sackov', h('div.st-col',
        h('div.st-small.blink', fx.why === 'host' ? 'Krampus was told' : 'Krampus checked his list'),
        h('h1.st-big.t-spice.punch', 'Naughty!'),
        h('div.st-grid', { style: { '--sz': list.length > 6 ? 'clamp(54px, 6vw, 100px)' : 'clamp(90px, 11vw, 190px)' } },
          list.map((p) => h('figure', h('img.head', { src: p.head, alt: '' }), h('figcaption', { style: { color: p.color } }, p.name)))),
        h('img.st-sackbag', { src: SACK_IMG, alt: '' }),
        h('div.st-mid.t-display.outline', 'One pull-up gets you out')));
      flash('#e8263f');
      setTimeout(() => shake(el, 14, 500), 2300);
      this.say(line, { loud: true });
      return { el, ms: this.tv ? 7000 : 5000 };
    }, { fallback: toast });
  }

  redeemed(fx) {
    const p = this.players()[fx.pid];
    if (!p) return;
    const min = Math.max(1, Math.round((fx.ms ?? 0) / 60000));
    this.toast(p, `${p.name} is out of the sack!`, `after ${min} min`);
    sfx.freed();
    this.say(`${p.name} escaped the sack!`);
  }

  // ---------- Everybody Up! ----------

  raidEnd(fx) {
    if (fx.result === 'stopped') return;
    const s = this.getState();
    const P = byId(s);
    const won = fx.result === 'won';
    const missed = (fx.missed ?? []).map((id) => P[id]).filter(Boolean);
    const done = (fx.done ?? []).map((id) => P[id]).filter(Boolean);
    this.push(() => {
      const took = fx.tookMs != null ? fmtClock(fx.tookMs) : null;
      const el = won
        ? h('div.ov.st-raid-won', h('div.st-col',
          h('div.st-small', 'Everybody Up!'),
          h('h1.st-big.t-spice.punch', 'Everybody did it!'),
          h('div.st-mid.t-display.outline', `${done.length} pull-ups${took ? ` in ${took}` : ''}`),
          h('div.st-grid', { style: { '--sz': done.length > 14 ? 'clamp(44px, 5vw, 80px)' : 'clamp(60px, 7vw, 120px)' } }, done.map((p) => h('figure', h('img.head', { src: p.head, alt: '' })))),
          h('div.st-small', 'Krampus goes away empty-handed')))
        : h('div.ov.st-sackov', h('div.st-col',
          h('div.st-small', 'Everybody Up! · time is up'),
          h('h1.st-big.t-spice.punch', 'Too slow!'),
          h('div.st-mid.t-display.outline', `${done.length} of ${fx.need} made it. Krampus takes the rest:`),
          h('div.st-grid', { style: { '--sz': missed.length > 6 ? 'clamp(54px, 6vw, 100px)' : 'clamp(90px, 11vw, 180px)' } },
            missed.map((p) => h('figure', h('img.head', { src: p.head, alt: '' }), h('figcaption', { style: { color: p.color } }, p.name)))),
          h('img.st-sackbag', { src: SACK_IMG, alt: '' }),
          h('div.st-text', 'One pull-up gets you out of the sack')));
      if (won) {
        sfx.victory();
        this.p?.confetti(this.tv ? 160 : 120);
        this.say(`Everybody did it${took ? ` in ${fx.tookMs < 60000 ? `${Math.round(fx.tookMs / 1000)} seconds` : took.replace(':', ' minutes ')}` : ''}! Krampus goes away empty-handed.`, { urgent: true, loud: true });
      } else {
        sfx.sack();
        flash('#e8263f');
        this.say(`Time is up! ${names(missed.slice(0, 5).map((p) => p.name))}${missed.length > 5 ? ' and more' : ''}: into the sack!`, { urgent: true, loud: true });
      }
      return { el, ms: this.tv ? 9000 : 6000 };
    }, { urgent: true });
  }

  // ---------- the Power Hour ----------

  // 10 minutes before the Power Hour: energy shots at the bar. Stays up half a minute with a live
  // countdown to the fight, so the people in the other room see it too.
  energy(fx) {
    const ms = fx.ms ?? 30000;
    const line = 'Energy shots at the bar! The Power Hour starts in ten minutes. Krampus is coming. Grab a shot and warm up!';
    if (this.pulling()) { this.toast(null, '⚡ Energy shots at the bar!', 'Power Hour in 10 minutes'); this.say(line, { loud: true }); return; }
    this.push(() => {
      const left = h('span', '');
      const rise = (el, delay) => { el.style.animationDelay = `${delay}ms`; return el; };
      const el = h('div.ov.st-energy', h('div.st-col',
        h('div.st-bolt', '⚡'),
        h('h1.st-big.t-spice.punch', 'Energy shots!'),
        rise(h('div.st-mid.t-display.outline.rise', 'Everybody to the bar, grab a shot'), 700),
        rise(h('div.st-when.t-display.rise', 'Power Hour in ', left), 1400),
        rise(h('div.st-small.rise', 'Warm up those arms. Krampus is coming.'), 2100)));
      const tick = () => { left.textContent = fmtClock(Math.max(0, (fx.bossAt ?? this.now()) - this.now())); };
      tick();
      const timer = setInterval(tick, 500);
      sfx.boom();
      flash('#ffcc4d');
      this.p?.burst(innerWidth / 2, innerHeight / 3, { n: 90, speed: 14 });
      this.say(line, { urgent: true, loud: true });
      const again = setTimeout(() => this.say('Last call. Energy shots at the bar!', { loud: true }), ms / 2);
      return { el, ms, onClose: () => { clearInterval(timer); clearTimeout(again); } };
    }, { urgent: true });
  }

  bossCountdown(fx) {
    this.push(() => {
      const startAt = fx.startAt;
      const fxAt = this.now();
      const min = Math.round((fx.durMs ?? 3600000) / 60000);
      const num = h('div.st-cd.t-spice', '');
      const label = h('div.st-small.blink', 'Warning · the Power Hour');
      const stats = h('div.st-mid.t-display.outline', `${fmt(fx.hp)} HP · ${min} minutes · every pull-up is a hit`);
      const bossBox = h('div.st-boss.st-boss-in');
      const boss = new Boss(bossBox);
      const col = h('div.st-col', label, bossBox, h('h1.st-big.t-spice', 'KRAMPUS'), stats, num);
      const band = (cls) => h(`div.st-band.${cls}`, h('span', '⚠ Krampus is here · Power Hour · '.repeat(8)));
      const el = h('div.ov.st-warn', band('top'), col, band('bottom'));
      sfx.boom();
      this.say(`Warning! Krampus is here. ${fx.hp} hit points. ${min} minutes. Every pull-up is a hit!`, { urgent: true, loud: true });
      for (const n of ['1', '2', '3']) prefetch(n, 'count');
      let last = null;
      const punch = () => { num.classList.remove('punch'); void num.offsetWidth; num.classList.add('punch'); };
      const timer = setInterval(() => {
        const left = Math.ceil((startAt - this.now()) / 1000);
        if (left === last) return;
        last = left;
        if (left > 0) {
          num.textContent = String(left);
          if (left === 30 && startAt - fxAt > 40000) { label.textContent = 'Thirty seconds · warm up those arms'; this.say('Thirty seconds!', { loud: true }); }
          if (left === 10) { label.textContent = 'First fighter: step up to the bar!'; this.say('Ten seconds. First fighter, to the bar!', { urgent: true, loud: true }); }
          if (left % 5 && left > 5) return;
          punch();
          boss.hit(left <= 3 ? 2.5 : 1.2);
          shake(col, left <= 3 ? 16 : 6, 300);
          if (left <= 3) this.say(String(left), { urgent: true, loud: true, voice: 'count' });
        } else {
          num.textContent = 'FIGHT!';
          num.classList.add('go');
          punch();
          label.textContent = 'The Power Hour';
          bossBox.remove();
          stats.remove();
          flash('#ffffff');
          shake(el, 24, 600);
          sfx.fight();
          this.p?.burst(innerWidth / 2, innerHeight / 2, { n: 120, speed: 18 });
          this.say('Fight!', { urgent: true, loud: true });
          clearInterval(timer);
        }
      }, 100);
      const ms = Math.max(1500, startAt - this.now()) + 1800;
      return { el, ms, onClose: () => clearInterval(timer) };
    }, { urgent: true });
  }

  bossMark(fx) {
    const texts = {
      beast: ['666', fx.bonus ? 'The number of the beast!' : 'Krampus feels at home', 'var(--red)'],
      wr_women: ['881', "Women's world record: beaten!", 'var(--gold)'],
      defeated: ['K.O.!', 'Krampus is down!', 'var(--gold)'],
      wr_men: ['1,280', "Men's world record: beaten! Legendary.", 'var(--gold)'],
    };
    const t = texts[fx.kind];
    if (!t) return;
    this.push(() => {
      const p = this.players()[fx.pid];
      const el = h('div.ov', h('div.st-col',
        h('h1.st-count.t-spice.punch', { style: { color: t[2] } }, t[0]),
        h('h2.st-mid.t-display.outline', t[1]),
        p ? h('div.st-who', h('img.head', { src: p.head, alt: '' }), `final blow by ${p.name}`) : null,
        fx.kind === 'defeated' ? h('div.st-loot', 'Bonus stage: keep pulling for 666, then the world records') : null));
      if (fx.kind === 'beast') { sfx.boom(); this.say('Six six six. The number of the beast!', { urgent: true, loud: true }); } else { sfx.victory(); this.p?.fireworks(fx.kind === 'defeated' ? 8 : 5); this.p?.confetti(160); }
      if (fx.kind === 'defeated') this.say(`K O! Krampus is down! ${p ? `Final blow by ${p.name}!` : ''} Bonus stage!`, { urgent: true, loud: true });
      if (fx.kind === 'wr_women') this.say("Eight hundred eighty-one. You just beat the women's world record for one hour!", { urgent: true, loud: true });
      if (fx.kind === 'wr_men') this.say("One thousand two hundred eighty. You beat the men's world record. Legendary!", { urgent: true, loud: true });
      return { el, ms: fx.kind === 'defeated' ? 8000 : 6000 };
    }, { urgent: true });
  }

  bossEnd(fx) {
    this.push(() => {
      const s = this.getState();
      const P = byId(s);
      const won = fx.result === 'won';
      const hbBox = h('div.st-hb');
      const contrib = (s.boss.contrib ?? []).map(([pid, n]) => ({ pid, n })).filter((c) => P[c.pid]);
      const goal = fx.goal;
      const bossBox = h('div.st-boss.small');
      const el = h('div.ov' + (won ? '' : '.st-warn'), h('div.st-col',
        h('div.st-small', 'The Power Hour is over'),
        won ? null : bossBox,
        h('h1.st-big.t-spice.punch', won ? 'Victory!' : 'Krampus escaped!'),
        h('h2.st-mid.t-display.outline', `${fmt(fx.damage)} pull-ups by ${contrib.length} fighters`),
        hbBox,
        h('div.st-grid', { style: { '--sz': 'clamp(50px, 5vw, 90px)' } }, contrib.slice(0, 24).map((c) => h('figure',
          h('img.head', { src: P[c.pid].head, alt: '' }),
          h('figcaption', P[c.pid].name, h('small', `${c.n} hit${c.n === 1 ? '' : 's'}`))))),
        h('div.st-loot', won ? '🍾 Victory toast at the bar for every fighter' : '⚠ He is angry. Everybody Up! is coming…')));
      if (!won) new Boss(bossBox);
      const hb = new HeadBar(hbBox, { height: 56 });
      requestAnimationFrame(() => hb.update({ segments: contrib, max: Math.max(goal, fx.damage), players: P, label: `${fmt(fx.damage)} / ${fmt(goal)}` }));
      if (won) { sfx.victory(); this.p?.fireworks(10); this.p?.confetti(200); } else sfx.gameOver();
      this.say(won ? `Victory! ${fx.damage} pull-ups! Krampus is beaten. Victory toast at the bar!` : `Time is up. Krampus escaped with ${goal - fx.damage} hit points left. And he is angry. Get ready!`, { urgent: true, loud: true });
      return { el, ms: won ? (this.tv ? 24000 : 14000) : 14500 };
    }, { urgent: true });
  }

  // ---------- the party's big numbers ----------

  milestone(fx) {
    this.push(() => {
      const p = this.players()[fx.pid];
      const el = h('div.ov.st-milestone', h('div.st-col',
        h('div.st-small', 'The whole party'),
        h('h1.st-count.t-spice.punch', fmt(fx.n)),
        h('h2.st-mid.t-display.outline', 'pull-ups tonight!'),
        p ? h('div.st-who.rise', h('img.head', { src: p.head, alt: '' }), `number ${fmt(fx.n)} by ${p.name}`) : null));
      sfx.levelUp();
      setTimeout(() => sfx.jingle(), 600);
      this.p?.fireworks(6);
      this.p?.confetti(this.tv ? 180 : 120);
      this.say(`${fmt(fx.n)} pull-ups! Number ${fmt(fx.n)} by ${p?.name ?? 'someone'}!`, { urgent: true, loud: true });
      return { el, ms: this.tv ? 9000 : 6000 };
    }, { urgent: true });
  }

  // The climb: every pull-up lifts the party 55 cm. A small landmark (the fridge, a giraffe) is a
  // toast; a real one gets the climb show: its drawing, the faces of the night's climbers going up
  // its side, the flag on top. (During the Power Hour the arena shows it instead: hall.js.)
  landmark(fx) {
    const s = this.getState();
    const P = byId(s);
    const last = P[fx.pid];
    const next = fx.next ? `next: ${fx.next.name} (${fmtM(fx.next.m)} m)` : 'the top of the climb!';
    const toast = () => {
      this.toast(last, `Climbed: ${fx.name}`, `${fmtM(fx.m)} m together · ${next}`);
      sfx.badge();
      if (!fx.small) this.say(`${fx.name}! The party climbed ${fmt(fx.m)} metres!`);
    };
    if (fx.small || this.pulling()) return toast();
    this.push(() => {
      const art = climbArt(fx.id);
      const team = s.players.filter((p) => p.total > 0 && (!p.sim || s.house?.sim?.running)).sort((a, b) => b.total - a.total);
      const onArt = team.slice(0, 24);
      const spots = ropeTeam(art, onArt.length).map((pt) => lean(art, pt));
      const [fx0, fy0] = lean(art, art.top);
      const rot = art.tilt ? ` transform="rotate(${art.tilt} 50 200)"` : '';
      const svg = '<svg viewBox="0 0 100 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">'
        + `<defs><linearGradient id="cl-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${art.c}" stop-opacity=".45"/><stop offset="1" stop-color="#0b0714" stop-opacity=".95"/></linearGradient></defs>`
        + `<g${rot}><path class="cl-out" pathLength="1" d="${art.d}"/><g class="cl-x">${art.x ?? ''}</g></g>`
        + `<g transform="translate(${fx0.toFixed(1)} ${fy0.toFixed(1)})"><g class="cl-flag"><path d="M0 0 V-16" stroke="#fff" stroke-width="1.2"/><path class="cloth" d="M0.6 -16 L12 -12.5 L0.6 -9 Z" fill="#ffcc33"/></g></g></svg>`;
      const n = onArt.length;
      const big = n > 16 ? 5 : n > 8 ? 6 : 7;
      const faces = onArt.map((p, i) => h(`img.head.cl-face${i === 0 ? '.lead' : ''}`, {
        src: p.head, alt: '',
        style: { left: `${spots[i][0]}%`, top: `${spots[i][1] / 2}%`, '--sz': `${i < 3 ? big + 1.5 : big}vh`, '--d': `${(2.4 + (n - 1 - i) * 0.14).toFixed(2)}s` },
      }));
      const stars = Array.from({ length: 46 }, (_, i) => h('i', { style: {
        left: `${(i * 61.8) % 100}%`, top: `${(i * 37.3) % 72}%`, animationDelay: `${((i * 0.37) % 2.6).toFixed(2)}s`,
      } }));
      const ms = this.tv ? 12000 : 7000;
      const el = h('div.ov.cl-ov', { style: { '--cl': art.c, '--ms': `${ms}ms` } },
        h('div.cl-stars', ...stars),
        h('div.cl-wrap',
          h('div.cl-art', { html: svg }, ...faces),
          h('div.cl-info',
            h('div.st-small', 'The climb · summit reached'),
            h('h1.cl-name.t-spice.punch', fx.name),
            h('div.cl-m.rise', `${fmtM(fx.m)} m · ${fmt(fx.reps)} pull-ups together`),
            last ? h('div.st-who.rise', { style: { animationDelay: '.4s' } }, h('img.head', { src: last.head, alt: '' }), `the last metre by ${last.name}`) : null,
            team.length ? h('div.cl-team', team.slice(0, 30).map((p, i) => h('figure', { style: { animationDelay: `${(0.8 + i * 0.05).toFixed(2)}s` } },
              h('img.head', { src: p.head, alt: '' }), h('figcaption', { style: { color: p.color } }, p.name), h('small', fmt(p.total))))) : null,
            h('div.cl-next.rise', { style: { animationDelay: '1.4s' } }, ...(fx.next ? ['Next: ', h('b', fx.next.name), ` · ${fmtM(fx.next.m)} m · ${fmt(fx.next.reps - fx.reps)} pull-ups to go`] : ['The top of the climb. Legendary.'])))),
        h('div.cl-time'));
      sfx.levelUp();
      setTimeout(() => sfx.quest(), 700);
      this.p?.fireworks?.(this.tv ? 5 : 3);
      this.p?.confetti(this.tv ? 140 : 90);
      this.say(`${fx.name}! The party climbed ${fmt(fx.m)} metres! ${last ? `The last metre by ${last.name}.` : ''} ${fx.next ? `Next up: ${fx.next.name}.` : ''}`, { loud: true });
      return { el, ms };
    }, { fallback: toast });
  }

  // ---------- the dead hang ----------

  // It opens with its step of the run of show, about two hours in: the TV explains it once.
  hangOpen(fx) {
    const P = this.players();
    const top = (fx.top ?? []).filter((x) => P[x.pid]);
    const line = 'New challenge: the dead hang! How long can you hang from the bar? Tap dead hang on the bar tablet. Elves too! The longest hang tonight wins the iron grip.';
    if (this.pulling()) { this.toast(null, '✊ The dead hang is open', 'Tap “Dead hang” on the bar tablet'); sfx.quest(); this.say(line, { loud: true }); return; }
    this.push(() => {
      const art = h('div.st-hangart');
      const el = h('div.ov.st-hangov', h('div.st-col',
        h('div.st-small.blink', 'New challenge'),
        h('h1.st-big.t-spice.punch', 'The dead hang'),
        art,
        h('div.st-mid.t-display.outline', 'How long can you hang from the bar?'),
        h('div.st-text', 'Bar tablet: tap ✊ Dead hang, pick your face, hang on. Elves too!'),
        top.length ? h('div.st-who', h('img.head', { src: P[top[0].pid].head, alt: '' }), `To beat: ${P[top[0].pid].name} · ${fmtHang(top[0].ms)}`) : null,
        h('div.st-loot.rise', { style: { animationDelay: '1s' } }, '🏆 The longest hang wins the Iron grip award')));
      new BigHead(art);
      sfx.quest();
      flash('#8fd8ff');
      this.say(line, { urgent: true, loud: true });
      return { el, ms: this.tv ? 14000 : 8000, yields: true };
    }, { urgent: true });
  }

  // Somebody dropped: the time, and where it puts them tonight.
  hangEnd(fx) {
    const p = this.players()[fx.pid];
    if (!p) return;
    const time = fmtHang(fx.ms);
    const sub = fx.longest ? 'The longest dead hang tonight!'
      : fx.pb ? `New personal best! (was ${fmtHang(fx.prev)})`
        : fx.rank ? `Number ${fx.rank} of ${fx.of} tonight`
          : `Personal best: ${fmtHang(fx.prev ?? 0)}`;
    const line = `${p.name}: ${sayHang(fx.ms)}! ${fx.longest ? 'The longest dead hang tonight!' : fx.pb ? 'A new personal best!' : fx.rank ? `Number ${fx.rank} tonight.` : ''}`;
    const toast = () => { this.toast(p, `${p.name} hung on for ${time}`, sub); sfx.badge(); };
    if (this.pulling()) { toast(); this.say(line); return; }
    this.push(() => {
      const el = h('div.ov.st-hangov', h('div.st-col',
        h('div.st-small', 'The dead hang'),
        h('img.head.st-head.punch', { src: p.head, alt: '' }),
        h('h1.st-time.t-spice.punch', time),
        h('h2.st-mid.t-display.outline', { style: { color: p.color } }, p.name),
        h(`div.${fx.longest ? 'st-loot' : 'st-text'}.rise`, { style: { animationDelay: '.5s' } }, sub)));
      if (fx.longest) { sfx.victory(); this.p?.fireworks(4); this.p?.confetti(this.tv ? 140 : 90); } else { sfx.levelUp(); this.p?.confetti(this.tv ? 70 : 40); }
      this.say(line, { loud: fx.longest });
      return { el, ms: this.tv ? 7000 : 5000 };
    }, { fallback: toast });
  }

  // ---------- photos ----------

  snap(fx) {
    if (fx.cam) return;
    const s = this.getState();
    const P = byId(s);
    const p = P[fx.pid];
    if (!fx.first || this.pulling() || !this.tv) {
      this.toast(p, fx.first ? `Door ${fx.door} is open!` : missionName(s, fx.mission), p ? `by ${p.name}` : '', fx.thumb);
      sfx.shutter();
      return;
    }
    this.push(() => {
      const snap = { ...fx, likes: 0 };
      const el = h('div.ov', h('div.st-col.st-snap',
        h('div.st-small', 'Advent calendar'),
        h('h1.st-mid.t-spice.punch', `Door ${fx.door} is open!`),
        polaroid(snap, s, P, { cls: 'st-pol', likes: false })));
      sfx.shutter();
      flash('#ffffff');
      this.say(`Door ${fx.door} is open! ${missionName(s, fx.mission)}, by ${p?.name ?? 'someone'}.`);
      return { el, ms: 7000 };
    }, { fallback: () => this.toast(p, `Door ${fx.door} is open!`, missionName(s, fx.mission), fx.thumb) });
  }

  // ---------- voting, awards, credits, the end ----------

  votesOpen() {
    const s = this.getState();
    const cats = (s.votes.categories ?? []).map((c) => c.name);
    this.push(() => {
      const el = h('div.ov', h('div.st-col',
        h('div.st-small', 'The Krampus Awards'),
        h('h1.st-big.t-spice.punch', 'Vote now!'),
        h('div.st-cats', (s.votes.categories ?? []).map((c) => h('span', c.name))),
        h('img.st-qr', { src: '/api/qr.svg?path=/join', alt: '' }),
        h('div.st-mid.t-display.outline', 'On your phone: scan, then vote')));
      sfx.highScore();
      this.say(`Voting is open! ${cats.length ? `${names(cats)}. ` : ''}Vote on your phone!`, { urgent: true, loud: true });
      return { el, ms: this.tv ? 14000 : 8000 };
    }, { urgent: true });
  }

  awards(fx) {
    const list = fx.awards ?? [];
    this.push(() => {
      const s = this.getState();
      const P = byId(s);
      const box = h('div.st-col');
      const el = h('div.ov', box);
      let alive = true;
      (async () => {
        box.replaceChildren(h('div.st-small', 'Saturday, 5 December'), h('h1.st-big.t-spice.punch', 'The Krampus Awards'));
        sfx.fight();
        sfx.jingle();
        this.say('The Krampus Awards!', { urgent: true, loud: true });
        await wait(6000);
        for (const a of list) {
          if (!alive) return;
          box.replaceChildren(h('div.st-small', a.voted ? 'Voted by you' : 'Counted by the bar'), h('h1.st-mid.t-spice.punch', a.name), h('div.st-text', a.blurb ?? ''), h('div.st-small.blink', 'and the award goes to…'));
          this.say(`The award for ${a.name} goes to`, { urgent: true, loud: true });
          sfx.whoosh();
          await wait(4000);
          if (!alive) return;
          const winners = a.winners.filter((w) => P[w.pid]);
          const many = winners.length > 3;
          if (a.photos?.length) {
            const snap = s.photos.list.find((x) => x.sid === a.photos[0]);
            box.replaceChildren(h('div.st-small', a.name),
              snap ? polaroid(snap, s, P, { cls: 'st-pol.prize.punch' }) : null,
              h('h1.st-mid.t-display.outline', names(winners.map((w) => P[w.pid].name))),
              h('div.st-small', winners[0]?.text ?? ''));
            sfx.shutter();
            flash('#ffffff');
          } else if (many) {
            box.replaceChildren(h('div.st-small', a.name),
              h('h1.st-mid.t-spice.punch', `${winners.length} guests`),
              h('div.st-grid', { style: { '--sz': winners.length > 14 ? 'clamp(44px, 5vw, 80px)' : 'clamp(60px, 7vw, 120px)' } }, winners.map((w) => h('figure', h('img.head', { src: P[w.pid].head, alt: '' }), h('figcaption', P[w.pid].name)))),
              h('div.st-small', winners[0].text));
          } else {
            box.replaceChildren(h('div.st-small', a.name),
              h('div.st-grid', { style: { '--sz': winners.length > 1 ? 'clamp(120px, 15vw, 240px)' : 'clamp(160px, 22vw, 330px)' } }, winners.map((w) => h('figure.punch', h('img.head', { src: P[w.pid].head, alt: '' })))),
              h('h1.st-big.t-display.outline', { style: { color: winners.length === 1 ? P[winners[0].pid].color : undefined } }, names(winners.map((w) => P[w.pid].name))),
              h('div.st-mid.t-display', winners.map((w) => w.text).filter((t, i, arr) => arr.indexOf(t) === i).join(' · ')));
          }
          setTimeout(() => sfx.victory(), 200);
          this.p?.confetti(150);
          this.say(many ? `${winners.length} of you! ${a.name}!` : `${names(winners.map((w) => P[w.pid].name))}!`, { urgent: true, loud: true });
          await wait(7000);
        }
        this.closeCurrent();
      })();
      return { el, ms: fx.duration ?? 6000 + list.length * 11000, onClose: () => { alive = false; } };
    }, { urgent: true });
  }

  credits(duration = 90000) {
    this.push(() => {
      const s = this.getState();
      const P = byId(s);
      const list = s.players.filter((p) => !p.sim || s.house?.sim?.running).slice().sort((a, b) => b.total - a.total);
      const fight = s.boss.history?.at(-1) ?? (s.boss.startAt ? { damage: s.boss.damage, result: s.boss.ko ? 'won' : 'lost' } : null);
      const photos = rankPhotos(s).slice(0, 12);
      const hangs = new Map((s.hangs?.board ?? []).map((x) => [x.pid, x.ms]));
      const grip = (s.hangs?.board ?? []).find((x) => P[x.pid]);
      const roll = h('div.roll',
        h('h1.st-big.t-spice', 'Thanks for pulling'),
        h('div.st-mid.t-display', s.party?.name ?? 'Revival of the Klimmzug'),
        h('div.st-small', 'Starring'),
        ...list.map((p) => h('div.st-credit',
          h('img.head', { src: p.head, alt: '' }),
          h('div', h('b', { style: { color: p.color } }, p.name),
            h('span', p.role === 'elf' && !p.total ? 'Elf · cheered everyone on'
              : `${p.role === 'elf' ? 'Elf · ' : ''}${fmt(p.total)} pull-ups · best set ${p.best}${p.bossHits ? ` · ${p.bossHits} hits on Krampus` : ''}`),
            h('span', [gearIcons(s, p), hangs.has(p.id) ? `dead hang ${fmtHang(hangs.get(p.id))}` : '', p.role === 'elf' ? '' : p.sackCount ? `${p.sackCount}× in the sack` : 'never in the sack'].filter(Boolean).join(' · '))))),
        photos.length ? h('div.st-small', 'Photos of the night') : null,
        photos.length ? h('div.st-photos', photos.map((x) => polaroid(x, s, P))) : null,
        h('div.st-small', 'The night'),
        h('div.st-mid.t-display', `${fmt(s.totals.reps)} pull-ups · ${fmtM(s.climb?.meters ?? 0)} m climbed`),
        s.climb?.prev ? h('div.st-mid.t-display', `Highest landmark: ${s.climb.prev.name}`) : null,
        grip ? h('div.st-mid.t-display', `Longest dead hang: ${P[grip.pid].name} · ${fmtHang(grip.ms)}`) : null,
        fight ? h('div.st-mid.t-display', fight.result === 'won' ? `Krampus defeated with ${fmt(fight.damage)} hits` : `Krampus took ${fmt(fight.damage)} hits and escaped`) : null,
        s.raid?.count ? h('div.st-mid.t-display', `Everybody Up! ${s.raid.won} of ${s.raid.count} won`) : null,
        h('div.st-mid.t-display', `${s.photos?.opened ?? 0} of 12 doors opened · ${s.photos?.list?.length ?? 0} photos`),
        h('div.st-small', 'Software'),
        h('div.st-mid.t-display', 'Vibecoded with Claude · github.com/JonasDeu/pullup-party'),
        h('h1.st-big.t-spice', 'See you next year'));
      const el = h('div.ov', { style: { background: '#03070b' } }, h('div.st-credits', roll));
      requestAnimationFrame(() => {
        const dist = roll.offsetHeight + innerHeight;
        roll.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${dist}px)` }], { duration, easing: 'linear', fill: 'forwards' });
      });
      sfx.jingle();
      this.say('Thanks for pulling.');
      return { el, ms: duration };
    }, { urgent: true });
  }

  gameOver(fx) {
    if (!fx.on) return;
    this.push(() => {
      const s = this.getState();
      const n = fx.official ?? s.totals.reps;
      const el = h('div.ov', h('div.st-col',
        h('div.st-small', 'Midnight'),
        h('h1.st-big.t-spice.punch', "That's it!"),
        h('h1.st-count.t-spice', fmt(n)),
        h('h2.st-mid.t-display.outline', 'pull-ups tonight'),
        h('div.st-climb', `${fmtM(s.climb?.meters ?? 0)} m climbed together${s.climb?.prev ? `, past ${s.climb.prev.name}` : ''}`),
        h('div.st-small', 'The Naughty List is closed. The bar stays open.')));
      sfx.victory();
      this.p?.fireworks(10);
      this.say(`That's it! ${fmt(n)} pull-ups tonight! ${s.climb?.prev ? `We climbed all the way past ${s.climb.prev.name}! ` : ''}The naughty list is closed. The bar stays open.`, { urgent: true, loud: true });
      return { el, ms: this.tv ? 25000 : 12000 };
    }, { urgent: true });
  }

  announce(text, { ms = 3500, color, loud = false } = {}) {
    this.push(() => {
      const el = h('div.ov', h('h1.st-big.t-spice.punch', { style: { color } }, text));
      if (loud) { sfx.boom(); this.say(text, { loud: true }); }
      return { el, ms };
    }, { urgent: loud });
  }

  // ---------- the intro ----------

  // The scenes and their lengths come from timeline.js, like the lights on the server.
  intro(duration) {
    this.push(() => {
      const s = this.getState();
      const P = s.players ?? [];
      const tl = introTimeline(P.length);
      const box = h('div.st-col');
      const el = h('div.ov.st-intro', box);
      const t0 = performance.now();
      let alive = true;
      const until = (ms) => wait(Math.max(0, ms - (performance.now() - t0)));
      const bossAt = s.plan?.find((x) => x.id === 'boss')?.at;
      const hangAt = s.plan?.find((x) => x.id === 'hang')?.at;
      const cm = Math.round((s.climb?.perRep ?? 0.55) * 100);
      const min = s.settings.niceMin;
      const rules = [
        ['Tap your face', 'On the tablet at the bar, once per pull-up. Can\'t do one? Jump up and lower slowly, or get a boost: it counts.', `Rule one. Tap your face on the tablet. Once per pull-up. Can't do one? Jump and lower slowly. It counts.`],
        [`One every ${min} minutes`, `Or Krampus puts you in his sack. On this screen. One pull-up gets you out. (Elves are safe.)`, `Rule two. One pull-up every ${min} minutes. Or Krampus puts you in his sack.`],
        ['Everybody Up!', 'When the alarm goes off, everybody to the bar. From GO, everyone does one pull-up. Whoever is left goes into the sack.', 'Rule three. When the alarm goes: everybody to the bar! From GO, one pull-up each.'],
        ['Scan the code', 'Your phone: cheer the fighters on (your face flies up here), vote at the end. A few photo missions on the side.', 'Rule four. Scan the code. Cheer from your phone and vote at the end.'],
      ];
      const run = async () => {
        for (const sc of tl) {
          if (!alive) return;
          await until(sc.at);
          if (!alive) return;
          if (sc.id === 'dark') {
            box.replaceChildren(h('div.st-small.blink', `${s.party?.date === '2026-12-05' ? 'Saturday, 5 December' : ''} · Krampus night`));
            sfx.jingle();
          } else if (sc.id === 'title') {
            box.replaceChildren(h('div.st-small', `${s.party?.series ?? 'VDOP'} presents`), h('h1.st-title-k.t-spice.punch', 'Revival', h('span', 'of the Klimmzug')), h('div.st-mid.t-display', { style: { color: 'var(--red)' } }, s.party?.tagline ?? ''));
            sfx.boom();
            this.p?.burst(innerWidth / 2, innerHeight / 2, { n: 120, speed: 16 });
            this.say('Revival of the Klimmzug!', { urgent: true, loud: true });
          } else if (sc.id === 'revival') {
            // The revival of the pull-up: every one lifts the whole party, landmark by landmark.
            const lm = (id) => (s.climb?.landmarks ?? []).find((l) => l.id === id);
            const row = [['xmastree', '13vh'], ['eiffel', '19vh'], ['burj', '25vh']].filter(([id]) => lm(id));
            box.replaceChildren(
              h('div.st-small', 'The pull-up is back'),
              h('h1.st-big.t-spice.punch', 'Every pull-up counts'),
              h('h2.st-mid.t-display.outline', `Each one lifts the whole party ${cm} cm`),
              h('div.st-lms', ...row.map(([id, ht], i) => h('figure.rise', { style: { '--cl': climbArt(id).c, animationDelay: `${(1.4 + i * 0.7).toFixed(1)}s` } },
                landmarkSvg(id, ht), h('figcaption', lm(id).name), h('small', `${fmt(lm(id).m)} m`))),
              h('figure.rise', { style: { animationDelay: `${(1.4 + row.length * 0.7).toFixed(1)}s` } }, h('div.q.t-spice', '?'), h('figcaption', 'How high tonight?'))));
            sfx.levelUp();
            this.say(`The pull-up is back! Every pull-up lifts the whole party ${cm} centimetres. Dortmund's Christmas tree, the Eiffel Tower, the Burj Khalifa. How high do we get tonight?`, { loud: true });
          } else if (sc.id === 'krampus') {
            const bossBox = h('div.st-boss.st-boss-in');
            box.replaceChildren(h('div.st-small', 'But tonight is Krampus night'), bossBox, h('h1.st-big.t-spice', 'KRAMPUS'), h('div.st-mid.t-display.outline', 'He keeps a list. He brought a sack.'));
            const boss = new Boss(bossBox);
            sfx.boom();
            setTimeout(() => { if (alive) { boss.say('Who has been naughty?', { ms: 4000 }); this.say('Who has been naughty?', { voice: 'boss', loud: true }); } }, 2200);
          } else if (sc.id === 'rules') {
            for (let i = 0; i < sc.rules; i++) {
              await until(sc.at + i * RULE_MS);
              if (!alive) return;
              const [t, d, v] = rules[i] ?? rules.at(-1);
              box.replaceChildren(h('div.st-rule.rise', h('span.n.t-spice', String(i + 1)), h('div', h('h2.t-display', t), h('p', d))));
              if (i === 3) box.append(h('img.st-qr.rise', { src: '/api/qr.svg?path=/join', alt: '', style: { width: 'min(24vh, 40vw)', animationDelay: '.4s' } }));
              sfx.tap();
              this.say(v, { loud: true });
            }
          } else if (sc.id === 'fighters') {
            const grid = h('div.st-grid', { style: { '--sz': P.length > 24 ? 'clamp(54px, 5.4vw, 90px)' : 'clamp(70px, 7.5vw, 130px)' } });
            box.replaceChildren(h('h1.st-mid.t-spice', "Tonight's fighters"), grid);
            sfx.whoosh();
            this.say("Tonight's fighters!", { loud: true });
            await wait(800);
            for (const p of P) {
              if (!alive) return;
              grid.append(h(`figure.punch${p.role === 'elf' ? '.elf' : ''}`, h('img.head', { src: p.head, alt: '' }), h('figcaption', { style: { color: p.color } }, p.name, p.role === 'elf' ? h('small', 'elf') : null), h('span.gear', gearIcons(s, p))));
              sfx.tap();
              await wait(sc.step);
            }
          } else if (sc.id === 'powerhour') {
            const bossBox = h('div.st-boss.small');
            box.replaceChildren(h('div.st-small', bossAt ? `${clockTime(bossAt)} · the big one` : 'Later tonight'), h('h1.st-big.t-spice.punch', 'Power Hour'), bossBox, h('div.st-mid.t-display.outline', 'The whole party against Krampus. Every pull-up is a hit.'), h('div.st-small', 'Energy shots at the bar 10 minutes before'),
              h('div.st-later.rise', { style: { animationDelay: '3.5s' } }, `${hangAt ? `${clockTime(hangAt)} · ` : 'After that: '}the dead hang. Who hangs on the longest?`));
            new Boss(bossBox);
            this.say(`${bossAt ? `At ${clockTime(bossAt)}` : 'Later'}: the Power Hour. The whole party against Krampus. Every pull-up is a hit. And after that: the dead hang!`, { loud: true });
          } else if (sc.id === 'finale') {
            box.replaceChildren(h('div.st-small', 'The Naughty List starts'), h('h1.st-count.t-spice.punch', 'NOW!'), h('div.st-mid.t-display.outline', `First pull-up within ${min} minutes`));
            sfx.victory();
            this.p?.confetti(220);
            this.say(`The naughty list starts now! Let the games begin!`, { urgent: true, loud: true });
          }
        }
        await until(duration ?? tl.at(-1).at + tl.at(-1).ms);
        this.closeCurrent();
      };
      run();
      return { el, ms: (duration ?? 80000) + 2000, onClose: () => { alive = false; } };
    }, { urgent: true });
  }
}

export { fmtClock, FORMS };
