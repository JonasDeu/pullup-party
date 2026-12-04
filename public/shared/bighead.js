// "Big head mode": a little athlete in a wooden door frame with the player's real sticker head,
// doing one pull-up per tap on the tablet. It wears the outfit the guest picked at check-in
// (see GEAR in server/content.js): Santa hat, elf hat, antlers, devil horns, headband, shades,
// ugly sweater, gold chain, cape, sweatbands. Nobody has to bring any of it.

const NS = 'http://www.w3.org/2000/svg';
const BAR_Y = 118;
const HANDS = [76, 164];
const SHOULDERS = [99, 141];
const L1 = 54;
const L2 = 52;
const HEAD_R = 64;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function shade(hex, amt) {
  const n = parseInt((hex || '#888888').slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

// Elbow where upper arm and forearm meet, bent away from the body.
function elbow(sx, sy, hx, hy, outward) {
  const dx = hx - sx;
  const dy = hy - sy;
  const d = Math.min(Math.hypot(dx, dy), L1 + L2 - 0.01);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const hgt = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const ux = dx / (Math.hypot(dx, dy) || 1);
  const uy = dy / (Math.hypot(dx, dy) || 1);
  const mx = sx + ux * a;
  const my = sy + uy * a;
  return [mx - uy * hgt * outward, my + ux * hgt * outward];
}

export class BigHead {
  static count = 0;

  constructor(container, { onPeak } = {}) {
    this.onPeak = onPeak;
    this.lift = 0;
    this.anim = null;
    this.mode = 'empty';
    this.t0 = performance.now();
    this.legKick = 0;
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('viewBox', '0 0 240 430');
    this.svg.setAttribute('class', 'bighead');
    const gid = `bh-chrome-${++BigHead.count}`;
    this.svg.innerHTML = `
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#9aa3b5"/><stop offset=".55" stop-color="#5d6476"/><stop offset="1" stop-color="#c9d0dc"/>
        </linearGradient>
      </defs>
      <g class="frame">
        <rect x="6" y="0" width="16" height="430" fill="#5a3b22"/><rect x="218" y="0" width="16" height="430" fill="#5a3b22"/>
        <rect x="6" y="0" width="228" height="14" fill="#6b4728"/>
        <path d="M6,14 Q60,40 120,18 T234,14" fill="none" stroke="#2f7a4a" stroke-width="7"/>
        <circle cx="40" cy="24" r="4" fill="#e8263f"/><circle cx="92" cy="30" r="4" fill="#ffcc4d"/><circle cx="150" cy="26" r="4" fill="#8fd8ff"/><circle cx="204" cy="22" r="4" fill="#e8263f"/>
      </g>
      <rect x="16" y="${BAR_Y - 6}" width="208" height="12" rx="6" fill="url(#${gid})" stroke="#05030a" stroke-width="3"/>
      <g class="person">
        <path class="cape" stroke="#05030a" stroke-width="4" stroke-linejoin="round"/>
        <g class="legs" stroke-linecap="round"></g>
        <path class="torso" stroke="#05030a" stroke-width="4" stroke-linejoin="round"/>
        <rect class="shorts" rx="5" fill="#13241f" stroke="#05030a" stroke-width="4"/>
        <g class="sweater"></g>
        <path class="chain" fill="none" stroke-linecap="round"/>
        <circle class="medal" r="7" fill="#ffd23a" stroke="#05030a" stroke-width="3"/>
        <g class="arms" stroke-linecap="round" stroke-linejoin="round"></g>
        <circle class="hand h0" r="9" fill="#fff" stroke="#05030a" stroke-width="3"/>
        <circle class="hand h1" r="9" fill="#fff" stroke="#05030a" stroke-width="3"/>
        <rect class="neck" width="20" height="16" rx="4" fill="#f1d3b8" stroke="#05030a" stroke-width="3"/>
        <circle class="head-bg" r="${HEAD_R}" fill="#fff"/>
        <image class="head-img" width="${HEAD_R * 2.08}" height="${HEAD_R * 2.08}" preserveAspectRatio="xMidYMid meet"/>
        <g class="antlers"></g>
        <g class="horns"></g>
        <g class="headband"></g>
        <g class="shades"></g>
        <g class="santa"></g>
        <g class="elfhat"></g>
      </g>
      <g class="ghost" opacity=".35">
        <circle cx="120" cy="${BAR_Y + 30}" r="40" fill="none" stroke="#a9c6b9" stroke-width="4" stroke-dasharray="8 8"/>
        <text x="120" y="${BAR_Y + 38}" text-anchor="middle" font-family="'Press Start 2P', monospace" font-size="22" fill="#a9c6b9">?</text>
      </g>`;
    container.append(this.svg);
    const q = (s) => this.svg.querySelector(s);
    this.el = {
      person: q('.person'), legs: q('.legs'), torso: q('.torso'), shorts: q('.shorts'), sweater: q('.sweater'),
      arms: q('.arms'), h0: q('.h0'), h1: q('.h1'), neck: q('.neck'), headBg: q('.head-bg'), head: q('.head-img'), ghost: q('.ghost'),
      cape: q('.cape'), chain: q('.chain'), medal: q('.medal'), headband: q('.headband'), shades: q('.shades'), santa: q('.santa'), antlers: q('.antlers'),
      horns: q('.horns'), elfhat: q('.elfhat'),
    };
    this.gear = new Set();
    this.detached = 0;
    this.sleeping = false;
    this.setPlayer(null);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setPlayer(p) {
    this.player = p;
    const color = p?.color ?? '#5f8a7a';
    this.el.torso.setAttribute('fill', color);
    this.armColor = shade(color, -0.12);
    this.color = color;
    this.gear = new Set(p?.gear ?? []);
    this.el.cape.setAttribute('fill', shade(color, -0.32));
    if (p?.head && this.el.head.getAttribute('href') !== p.head) this.el.head.setAttribute('href', p.head);
    this.el.person.style.display = p ? '' : 'none';
    this.el.ghost.style.display = p ? 'none' : '';
    this.mode = p ? (this.mode === 'empty' ? 'idle' : this.mode) : 'empty';
    this.wake();
  }

  // The animation stops by itself a few seconds after the drawing left the page (a closed
  // check-in preview) and starts again when it is used.
  wake() {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.detached = 0;
    requestAnimationFrame(this.loop);
  }

  setMode(mode) {
    this.mode = mode;
  }

  rep() {
    this.wake();
    const from = this.lift;
    this.anim = { start: performance.now(), from, peaked: false };
    this.legKick = 1;
  }

  // Screen position of the head, for particles and floating "+1".
  headPoint() {
    const r = this.svg.getBoundingClientRect();
    const k = r.height / 430;
    const sy = this.shoulderY();
    return { x: r.left + 120 * k + (r.width - 240 * k) / 2, y: r.top + (sy - 62) * k, scale: k };
  }

  shoulderY() {
    return BAR_Y + 100 - 84 * this.lift;
  }

  loop(now) {
    if (!this.svg.isConnected && ++this.detached > 180) { this.sleeping = true; return; }
    if (this.svg.isConnected) this.detached = 0;
    requestAnimationFrame(this.loop);
    if (this.mode === 'empty') return;
    if (this.anim) {
      const t = now - this.anim.start;
      const up = 230;
      const hold = 70;
      const down = 380;
      if (t < up) this.lift = this.anim.from + (1 - this.anim.from) * easeOut(t / up);
      else if (t < up + hold) {
        this.lift = 1;
        if (!this.anim.peaked) { this.anim.peaked = true; this.onPeak?.(this); }
      } else if (t < up + hold + down) this.lift = 1 - easeInOut((t - up - hold) / down);
      else { this.lift = 0; this.anim = null; }
    }
    this.legKick = Math.max(0, this.legKick - 0.035);
    this.draw(now);
  }

  draw(now) {
    const e = this.el;
    const time = (now - this.t0) / 1000;
    const sway = Math.sin(time * 1.1) * 1.5;
    e.person.setAttribute('transform', `rotate(${sway.toFixed(2)} 120 ${BAR_Y})`);
    const sy = this.shoulderY();
    const [s0, s1] = SHOULDERS;
    // torso
    e.torso.setAttribute('d', `M${s0 - 8},${sy - 4} L${s1 + 8},${sy - 4} L${s1 - 4},${sy + 76} L${s0 + 4},${sy + 76} Z`);
    e.shorts.setAttribute('x', 100); e.shorts.setAttribute('y', sy + 70);
    e.shorts.setAttribute('width', 40); e.shorts.setAttribute('height', 26);
    const gear = this.gear;
    // ugly Christmas sweater: a zigzag band and snow dots across the chest
    if (gear.has('sweater')) {
      const y = sy + 30;
      let zig = `M${s0 - 2},${y}`;
      for (let x = s0 + 6, k = 0; x <= s1 + 2; x += 8, k++) zig += ` L${x},${y + (k % 2 ? 0 : 9)}`;
      const dots = [[108, sy + 14], [132, sy + 14], [120, sy + 56], [106, sy + 62], [134, sy + 62]]
        .map(([x, y2]) => `<circle cx="${x}" cy="${y2}" r="3.2" fill="#fff"/>`).join('');
      e.sweater.innerHTML = `<path d="${zig}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`
        + `<path d="${zig}" transform="translate(0 12)" fill="none" stroke="#2f7a4a" stroke-width="4" stroke-linejoin="round"/>${dots}`;
    } else if (e.sweater.innerHTML) e.sweater.innerHTML = '';
    // cape: behind the body, flaring out and fluttering a little
    e.cape.style.display = gear.has('cape') ? '' : 'none';
    if (gear.has('cape')) {
      const flap = Math.sin(time * 3.1) * 6 + this.legKick * 14;
      e.cape.setAttribute('d', `M${s0 - 6},${sy} L${s1 + 6},${sy} L${s1 + 26 + flap},${sy + 150} Q120,${sy + 166 + flap} ${s0 - 26 - flap},${sy + 150} Z`);
    }
    // gold chain and medal on the chest
    const chain = gear.has('chain');
    e.chain.style.display = chain ? '' : 'none';
    e.medal.style.display = chain ? '' : 'none';
    if (chain) {
      e.chain.setAttribute('d', `M${s0 + 4},${sy - 2} Q120,${sy + 40} ${s1 - 4},${sy - 2}`);
      e.chain.setAttribute('stroke', '#ffd23a');
      e.chain.setAttribute('stroke-width', '5');
      e.chain.setAttribute('stroke-dasharray', '5 3');
      e.medal.setAttribute('cx', 120); e.medal.setAttribute('cy', sy + 22);
    }
    // arms, with sweatbands on the forearms near the hands
    const arms = [[s0, HANDS[0], -1], [s1, HANDS[1], 1]].map(([sx, hx, out]) => {
      const [ex, ey] = elbow(sx, sy, hx, BAR_Y, out);
      let band = '';
      if (gear.has('sweatband')) {
        const at = (k) => [ex + (hx - ex) * k, ey + (BAR_Y - ey) * k].map((v) => v.toFixed(1)).join(',');
        band = `<polyline points="${at(0.62)} ${at(0.86)}" fill="none" stroke="#05030a" stroke-width="19"/>`
          + `<polyline points="${at(0.65)} ${at(0.83)}" fill="none" stroke="#ffffff" stroke-width="13"/>`
          + `<polyline points="${at(0.71)} ${at(0.77)}" fill="none" stroke="${this.color}" stroke-width="13"/>`;
      }
      return `<polyline points="${sx},${sy} ${ex.toFixed(1)},${ey.toFixed(1)} ${hx},${BAR_Y}" fill="none" stroke="#05030a" stroke-width="17"/>`
        + `<polyline points="${sx},${sy} ${ex.toFixed(1)},${ey.toFixed(1)} ${hx},${BAR_Y}" fill="none" stroke="${this.armColor}" stroke-width="11"/>` + band;
    }).join('');
    e.arms.innerHTML = arms;
    e.h0.setAttribute('cx', HANDS[0]); e.h0.setAttribute('cy', BAR_Y);
    e.h1.setAttribute('cx', HANDS[1]); e.h1.setAttribute('cy', BAR_Y);
    // legs: dangle, kick on the way up
    const kick = this.legKick * 26;
    const swing = Math.sin(time * 2.2) * 5;
    const hipY = sy + 94;
    const legs = [[110, -1], [130, 1]].map(([x, side]) => {
      const kx = x + side * 4 + swing * 0.3;
      const ky = hipY + 46 - kick * 0.4;
      const fx = x + side * 2 + swing + kick * 0.9;
      const fy = hipY + 92 - kick;
      return `<polyline points="${x},${hipY} ${kx.toFixed(1)},${ky.toFixed(1)} ${fx.toFixed(1)},${fy.toFixed(1)}" fill="none" stroke="#05030a" stroke-width="17"/>`
        + `<polyline points="${x},${hipY} ${kx.toFixed(1)},${ky.toFixed(1)} ${fx.toFixed(1)},${fy.toFixed(1)}" fill="none" stroke="#1f3a31" stroke-width="11"/>`
        + `<rect x="${(fx - 11).toFixed(1)}" y="${(fy - 4).toFixed(1)}" width="24" height="11" rx="4" fill="#fff" stroke="#05030a" stroke-width="3"/>`;
    }).join('');
    e.legs.innerHTML = legs;
    // neck and big head
    e.neck.setAttribute('x', 110); e.neck.setAttribute('y', sy - 14);
    const hy = sy - HEAD_R + 2;
    const squash = this.anim && this.lift > 0.95 ? 1.06 : 1;
    e.headBg.setAttribute('cx', 120); e.headBg.setAttribute('cy', hy);
    const s = HEAD_R * 2.08 * squash;
    e.head.setAttribute('x', 120 - s / 2); e.head.setAttribute('y', hy - s / 2);
    e.head.setAttribute('width', s); e.head.setAttribute('height', s);
    e.headBg.setAttribute('r', HEAD_R * 0.93);
    // headband across the forehead, tails flying on the right
    if (gear.has('headband')) {
      const r = HEAD_R * 0.93 * squash;
      const y = hy - r * 0.5;
      const half = Math.sqrt(r * r - (r * 0.5) ** 2);
      const tail = Math.sin(time * 6) * 5;
      const d = `M${(120 - half).toFixed(1)},${y.toFixed(1)} Q120,${(y - 12).toFixed(1)} ${(120 + half).toFixed(1)},${y.toFixed(1)}`;
      const knot = `M${(120 + half - 2).toFixed(1)},${y.toFixed(1)} l18,${(10 + tail).toFixed(1)} M${(120 + half - 2).toFixed(1)},${y.toFixed(1)} l22,${(-2 + tail).toFixed(1)}`;
      e.headband.innerHTML = `<path d="${d}" fill="none" stroke="#05030a" stroke-width="20" stroke-linecap="round"/>`
        + `<path d="${d}" fill="none" stroke="${this.color}" stroke-width="13" stroke-linecap="round"/>`
        + `<path d="${knot}" stroke="#05030a" stroke-width="10" stroke-linecap="round"/>`
        + `<path d="${knot}" stroke="${this.color}" stroke-width="5" stroke-linecap="round"/>`;
    } else if (e.headband.innerHTML) e.headband.innerHTML = '';
    // pixel sunglasses across the eyes
    if (gear.has('shades')) {
      const y = (hy - HEAD_R * 0.16 * squash).toFixed(1);
      const lens = (x) => `<rect x="${x}" y="${y}" width="40" height="20" rx="3" fill="#05030a"/>`
        + `<rect x="${x + 6}" y="${(Number(y) + 4).toFixed(1)}" width="9" height="5" fill="#fff" opacity=".85"/>`;
      e.shades.innerHTML = `<rect x="76" y="${(Number(y) + 3).toFixed(1)}" width="88" height="6" fill="#05030a"/>${lens(78)}${lens(122)}`;
    } else if (e.shades.innerHTML) e.shades.innerHTML = '';
    // reindeer antlers, behind the head on both sides
    if (gear.has('antlers')) {
      const top = hy - HEAD_R * 0.7;
      const side = (k) => {
        const x = 120 + k * 34;
        const d = `M${x},${top + 18} L${x + k * 14},${top - 26} L${x + k * 34},${top - 54} M${x + k * 12},${top - 22} L${x + k * 34},${top - 26} M${x + k * 22},${top - 38} L${x + k * 14},${top - 64}`;
        return `<path d="${d}" fill="none" stroke="#05030a" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`
          + `<path d="${d}" fill="none" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
      };
      e.antlers.innerHTML = side(-1) + side(1);
    } else if (e.antlers.innerHTML) e.antlers.innerHTML = '';
    // devil horns, Krampus style, curling up out of the head
    if (gear.has('horns')) {
      const top = hy - HEAD_R * 0.72 * squash;
      const horn = (k) => {
        const x = 120 + k * 30;
        return `M${x - k * 12},${top + 10} Q${x + k * 4},${top - 8} ${x + k * 16},${top - 42} Q${x + k * 2},${top - 20} ${x - k * 16},${top} Z`;
      };
      e.horns.innerHTML = `<path d="${horn(-1)} ${horn(1)}" fill="#e8263f" stroke="#05030a" stroke-width="4" stroke-linejoin="round"/>`
        + `<path d="M${120 - 34},${top - 14} q-3,-8 -2,-16 M${120 + 34},${top - 14} q3,-8 2,-16" fill="none" stroke="#ff8a9b" stroke-width="3" stroke-linecap="round"/>`;
    } else if (e.horns.innerHTML) e.horns.innerHTML = '';
    // Santa hat, flopping to the side with a white pompom
    if (gear.has('santa')) {
      const r = HEAD_R * 0.93 * squash;
      const base = hy - r * 0.62;
      const flop = Math.sin(time * 2.4) * 4;
      const tipX = 176 + flop;
      const tipY = base - 46;
      e.santa.innerHTML = `<path d="M${120 - r * 0.86},${base} Q120,${base - 92} ${tipX},${tipY} Q${150},${base - 34} ${120 + r * 0.86},${base} Z" fill="#e8263f" stroke="#05030a" stroke-width="4" stroke-linejoin="round"/>`
        + `<rect x="${120 - r * 0.95}" y="${base - 9}" width="${r * 1.9}" height="20" rx="10" fill="#fff8ec" stroke="#05030a" stroke-width="4"/>`
        + `<circle cx="${tipX}" cy="${tipY}" r="11" fill="#fff8ec" stroke="#05030a" stroke-width="4"/>`;
    } else if (e.santa.innerHTML) e.santa.innerHTML = '';
    // elf hat: green and pointy, a zigzag brim, a bell on the tip flopping the other way
    if (gear.has('elfhat')) {
      const r = HEAD_R * 0.93 * squash;
      const base = hy - r * 0.6;
      const flop = Math.sin(time * 2.6 + 1) * 5;
      const tipX = 62 + flop;
      const tipY = base - 62;
      const x0 = 120 - r * 0.96;
      const x1 = 120 + r * 0.96;
      let brim = `M${x0.toFixed(1)},${base - 10} L${x1.toFixed(1)},${base - 10}`;
      const teeth = 8;
      for (let k = teeth; k >= 0; k--) brim += ` L${(x0 + ((x1 - x0) * k) / teeth).toFixed(1)},${k % 2 ? base + 2 : base + 12}`;
      e.elfhat.innerHTML = `<path d="M${120 - r * 0.84},${base} Q${104},${base - 70} ${tipX},${tipY} Q${128},${base - 48} ${120 + r * 0.84},${base} Z" fill="#22a04b" stroke="#05030a" stroke-width="4" stroke-linejoin="round"/>`
        + `<path d="${brim} Z" fill="#e8263f" stroke="#05030a" stroke-width="4" stroke-linejoin="round"/>`
        + `<circle cx="${tipX}" cy="${tipY}" r="9" fill="#ffd23a" stroke="#05030a" stroke-width="3.5"/><path d="M${tipX - 4},${tipY + 2} h8" stroke="#05030a" stroke-width="2.5"/>`;
    } else if (e.elfhat.innerHTML) e.elfhat.innerHTML = '';
  }
}
