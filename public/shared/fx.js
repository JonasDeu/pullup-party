// Visual juice: pixel particles, screen shake, floating numbers, flashes.

export const FIRE = ['#ffd86b', '#ffcc4d', '#ff7a3d', '#e8263f', '#ffffff'];
// Christmas confetti: Krampus red, pine green, gold, snow white, ice blue.
export const RAINBOW = ['#e8263f', '#2f9e5a', '#4be38a', '#ffcc4d', '#fff8ec', '#8fd8ff', '#ff7a3d'];

export class Particles {
  constructor({ scale = 1, max = 500, z = 650 } = {}) {
    this.c = document.createElement('canvas');
    Object.assign(this.c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: String(z) });
    document.body.append(this.c);
    this.g = this.c.getContext('2d');
    this.scale = scale;
    this.max = max;
    this.ps = [];
    this.running = false;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.c.width = Math.round(this.w * this.scale);
    this.c.height = Math.round(this.h * this.scale);
  }

  burst(x, y, o = {}) {
    const {
      n = 30, colors = FIRE, speed = 9, size = 7, gravity = 0.3, life = 55, spread = Math.PI * 2,
      angle = -Math.PI / 2, drag = 0.975,
    } = o;
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.35 + Math.random() * 0.9);
      this.ps.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), max: life,
        size: size * (0.5 + Math.random() * 0.9), color: colors[(Math.random() * colors.length) | 0], gravity, drag,
      });
    }
    if (this.ps.length > this.max) this.ps.splice(0, this.ps.length - this.max);
    this.start();
  }

  confetti(n = 160) {
    for (let i = 0; i < n; i++) {
      this.ps.push({
        x: Math.random() * this.w, y: -20 - Math.random() * this.h * 0.4, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4,
        life: 220, max: 220, size: 7 + Math.random() * 8, color: RAINBOW[(Math.random() * RAINBOW.length) | 0], gravity: 0.05, drag: 0.995, wob: Math.random() * 6,
      });
    }
    if (this.ps.length > this.max) this.ps.splice(0, this.ps.length - this.max);
    this.start();
  }

  fireworks(count = 5) {
    for (let k = 0; k < count; k++) {
      setTimeout(() => this.burst(this.w * (0.15 + Math.random() * 0.7), this.h * (0.15 + Math.random() * 0.4), {
        n: 46, colors: [RAINBOW[(Math.random() * RAINBOW.length) | 0], '#ffffff'], speed: 11, gravity: 0.12, life: 70,
      }), k * 260);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    const step = () => {
      const g = this.g;
      const s = this.scale;
      g.clearRect(0, 0, this.c.width, this.c.height);
      this.ps = this.ps.filter((p) => p.life > 0 && p.y < this.h + 40);
      for (const p of this.ps) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx + (p.wob ? Math.sin((p.life + p.wob) / 9) * 1.2 : 0);
        p.y += p.vy;
        p.life -= 1;
        g.globalAlpha = Math.min(1, (p.life / p.max) * 2);
        g.fillStyle = p.color;
        const sz = p.size * s;
        g.fillRect(Math.round(p.x * s - sz / 2), Math.round(p.y * s - sz / 2), Math.ceil(sz), Math.ceil(sz));
      }
      g.globalAlpha = 1;
      if (this.ps.length) requestAnimationFrame(step);
      else { this.running = false; g.clearRect(0, 0, this.c.width, this.c.height); }
    };
    requestAnimationFrame(step);
  }
}

export function shake(el, px = 10, ms = 360) {
  if (!el?.animate) return;
  const frames = [];
  for (let i = 0; i < 7; i++) {
    const k = 1 - i / 7;
    frames.push({ transform: `translate(${(Math.random() - 0.5) * 2 * px * k}px, ${(Math.random() - 0.5) * 2 * px * k}px)` });
  }
  frames.push({ transform: 'translate(0, 0)' });
  el.animate(frames, { duration: ms, easing: 'linear' });
}

export function floatText(x, y, text, { color = '#ffe14d', size = 46 } = {}) {
  const el = document.createElement('div');
  el.className = 'float-txt';
  el.textContent = text;
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, color, fontSize: `${size}px` });
  document.body.append(el);
  setTimeout(() => el.remove(), 1050);
}

export function flash(color = '#ffffff') {
  const el = document.createElement('div');
  el.className = 'flashbang';
  el.style.background = color;
  document.body.append(el);
  setTimeout(() => el.remove(), 520);
}

export function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
