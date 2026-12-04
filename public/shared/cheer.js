// Cheers from the guests' phones (from the sofa, say): their heads float up next to whoever is
// on the bar, each with a flame. The kitchen screen and the TV both show them.
import { h } from '/shared/util.js';
import { sfx } from '/shared/sfx.js';

const CSS = `
.cheer-fly { position: fixed; z-index: 450; pointer-events: none; display: grid; justify-items: center; gap: .2em;
  animation: cheer-up var(--dur, 2.4s) cubic-bezier(.2, .7, .3, 1) forwards; will-change: transform, opacity; }
.cheer-fly img { width: var(--size, 64px); height: var(--size, 64px); border-radius: 50%; border: 3px solid var(--c, #ffe14d); background: #05030a; box-shadow: 0 0 18px var(--c, #ffe14d); }
.cheer-fly span { font-size: calc(var(--size, 64px) * .55); line-height: 1; filter: drop-shadow(0 0 6px #ff8a1f); }
@keyframes cheer-up {
  0% { transform: translate(-50%, 0) scale(.4); opacity: 0; }
  12% { transform: translate(-50%, -8%) scale(1.1); opacity: 1; }
  70% { opacity: 1; }
  100% { transform: translate(calc(-50% + var(--dx, 0px)), calc(-1 * var(--rise, 260px))) scale(.85); opacity: 0; }
}
.cheer-count { font-family: var(--f-display); color: var(--fire1, #ff8a1f); white-space: nowrap; }
`;

let cssDone = false;
let live = 0;
let lastSound = 0;

// box: the element the heads rise over (its lower part). size in px. They stay under the
// full-screen takeovers (z-index 500), so a raid or a big moment is never covered.
export function cheerFly(box, p, { size = 64, rise = 260, sound = true } = {}) {
  if (!box || !p) return;
  if (!cssDone) {
    document.head.append(h('style', CSS));
    cssDone = true;
  }
  const r = box.getBoundingClientRect();
  if (!r.width || live > 24) return;
  live += 1;
  const el = h('div.cheer-fly', h('img', { src: p.head, alt: '' }), h('span', '🔥'));
  el.style.left = `${r.left + r.width * (0.15 + Math.random() * 0.7)}px`;
  el.style.top = `${r.top + r.height * (0.55 + Math.random() * 0.3) - size / 2}px`;
  el.style.setProperty('--c', p.color);
  el.style.setProperty('--size', `${size}px`);
  el.style.setProperty('--rise', `${rise}px`);
  el.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * size * 1.5)}px`);
  el.style.setProperty('--dur', `${(2.1 + Math.random() * 0.7).toFixed(2)}s`);
  document.body.append(el);
  setTimeout(() => { el.remove(); live -= 1; }, 3000);
  const now = Date.now();
  if (sound && now - lastSound > 220) { lastSound = now; sfx.cheer(); }
}

// How many cheers the athlete on screen has had in this set (the screens count along).
export class CheerCount {
  constructor() { this.key = null; this.n = 0; }
  add(toPid, startKey) {
    const key = `${toPid}@${startKey}`;
    if (key !== this.key) { this.key = key; this.n = 0; }
    this.n += 1;
    return this.n;
  }
  for(toPid, startKey) { return this.key === `${toPid}@${startKey}` ? this.n : 0; }
}
