// Progress bars made of heads. Every contributor gets a segment tiled with their own
// sticker head, sized by how much they put in, but never smaller than one head: someone
// with two reps shows up as clearly as the climber with forty. The newest contributor
// bobs at the front.
import { h, clamp } from './util.js';

// Split `total` (a fraction of the bar) by `values`, giving each at least `min`; the big
// contributors give up the room. Returns one width per value, summing to `total`.
export function shareOut(values, total, min) {
  const n = values.length;
  if (!n || total <= 0) return values.map(() => 0);
  const m = Math.min(min, total / n);
  let small = values.map(() => false);
  let w = values.map(() => total / n);
  for (let round = 0; round < n; round++) {
    const fixed = small.filter(Boolean).length * m;
    const rest = values.reduce((a, v, i) => a + (small[i] ? 0 : v), 0);
    w = values.map((v, i) => (small[i] ? m : rest > 0 ? (v / rest) * (total - fixed) : (total - fixed) / (n - small.filter(Boolean).length)));
    const next = w.map((x, i) => small[i] || x < m - 1e-9);
    if (next.every((x, i) => x === small[i])) break;
    small = next;
  }
  return w;
}

// Pixel ghost for pace markers (world-record ghosts racing the party).
export const GHOST_IMG = 'data:image/svg+xml,' + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 14' shape-rendering='crispEdges'>"
  + "<path fill='#05030a' d='M3 0h8v1h2v2h1v11h-3v-1h-1v1h-3v-1h-1v1h-3v-1h-1v1h-2v-11h1v-2h2z'/>"
  + "<path fill='#ffffff' d='M4 1h6v1h2v2h1v9h-2v-1h-1v1h-2v-1h-2v1h-2v-1h-1v1h-1v-9h1v-2h2z'/>"
  + "<rect x='4' y='5' width='2' height='3' fill='#3f7bff'/><rect x='8' y='5' width='2' height='3' fill='#3f7bff'/></svg>",
);

export class HeadBar {
  constructor(el, { height = 46, hp = false, showLabel = true } = {}) {
    this.el = el;
    el.classList.add('hb');
    if (hp) el.classList.add('hp');
    el.style.setProperty('--h', `${height}px`);
    this.track = h('div.hb-track');
    this.fill = h('div.hb-fill', { style: { right: '0' } });
    this.track.append(this.fill);
    this.markLayer = h('div', { style: { position: 'absolute', inset: '0', pointerEvents: 'none' } });
    this.leadImg = h('img.head', { alt: '' });
    this.lead = h('div.hb-lead', this.leadImg);
    this.label = h('div.hb-label');
    if (!showLabel) this.label.hidden = true;
    el.append(this.track, this.markLayer, this.lead, this.label);
    this.segs = new Map();
    this.lastLead = null;
  }

  update({ segments = [], max = 1, players = {}, leadPid = null, markers = [], label = '' }) {
    max = Math.max(1, max);
    const list = segments.filter((x) => players[x.pid] && x.n > 0);
    const filled = clamp(list.reduce((a, x) => a + x.n, 0) / max);
    const trackW = this.track.clientWidth || 600;
    const headPx = Math.max(12, (this.track.clientHeight || 40) - 6);
    const widths = shareOut(list.map((x) => x.n), filled, headPx / trackW);
    let acc = 0;
    const seen = new Set();
    list.forEach(({ pid }, i) => {
      const p = players[pid];
      seen.add(pid);
      let seg = this.segs.get(pid);
      if (!seg) {
        seg = h('div.hb-seg', { style: { width: '0%' } });
        this.segs.set(pid, seg);
      }
      const url = `url("${p.head}")`;
      if (seg.dataset.url !== url) { seg.style.backgroundImage = url; seg.dataset.url = url; }
      seg.style.setProperty('--tint', p.color);
      const w = widths[i];
      seg.style.width = `${w * 100}%`;
      // Narrower than a head: shrink the head to fit instead of cutting it off.
      seg.classList.toggle('slim', w * trackW < headPx - 1);
      acc += w;
      this.fill.append(seg); // keeps DOM order equal to segment order
    });
    for (const [pid, seg] of this.segs) if (!seen.has(pid)) { seg.remove(); this.segs.delete(pid); }
    const frac = clamp(acc);
    const leader = players[leadPid] ?? players[segments[segments.length - 1]?.pid];
    if (leader && frac > 0) {
      this.lead.hidden = false;
      if (this.leadImg.src !== new URL(leader.head, location.href).href) this.leadImg.src = leader.head;
      this.lead.style.left = `${frac * 100}%`;
    } else {
      this.lead.hidden = true;
    }
    this.markLayer.replaceChildren(...markers.filter((m) => m.at > 0 && m.at <= max * 1.001).map((m) => {
      const mk = h(`div.hb-mark${m.cls ? '.' + m.cls : ''}`, { style: { left: `${clamp(m.at / max) * 100}%` } });
      const img = m.img ?? (m.cls === 'ghost' ? GHOST_IMG : null);
      if (img) mk.style.setProperty('--ghost-img', `url("${img}")`);
      if (m.label) mk.append(h('span', m.label));
      return mk;
    }));
    this.label.textContent = label;
  }

  bump() {
    this.lead.animate?.([{ transform: 'translate(-50%, -50%) scale(1.35) rotate(-8deg)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: 260, easing: 'ease-out' });
  }
}

// Everyone's head in a row: done ones in color, missing ones grey and wobbling.
export function headQueue(players, isDone, size = 34) {
  const row = h('div.hq', { style: { '--s': `${size}px` } });
  for (const p of players) row.append(h(`img.head.${isDone(p) ? 'done' : 'todo'}`, { src: p.head, alt: '', title: p.name }));
  return row;
}
