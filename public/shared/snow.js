// Gentle snowfall behind a screen: one canvas, a few dozen flakes, cheap enough for the kitchen PC.
// letItSnow(document.body) once; setSnow(n) changes how many flakes fall (0 stops it).

let canvas = null;
let flakes = [];
let want = 0;
let raf = 0;
let last = 0;

function flake(w, h, top = false) {
  const r = 0.6 + Math.random() ** 2 * 2.6;
  return { x: Math.random() * w, y: top ? -10 : Math.random() * h, r, vy: 18 + r * 16, sway: Math.random() * Math.PI * 2, a: 0.35 + Math.random() * 0.5 };
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  while (flakes.length < want) flakes.push(flake(w, h, flakes.length > want / 2));
  if (flakes.length > want) flakes.length = want;
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#eef7ff';
  for (const f of flakes) {
    f.y += f.vy * dt;
    f.sway += dt * 0.9;
    const x = f.x + Math.sin(f.sway) * (6 + f.r * 4);
    if (f.y > h + 8) Object.assign(f, flake(w, h, true));
    g.globalAlpha = f.a;
    g.beginPath();
    g.arc(x, f.y, f.r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  if (!want && !flakes.length) { cancelAnimationFrame(raf); raf = 0; }
}

export function letItSnow(parent = document.body, n = 70) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) n = Math.min(n, 15);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'snow';
    canvas.setAttribute('aria-hidden', 'true');
    parent.prepend(canvas);
  }
  setSnow(n);
}

export function setSnow(n) {
  want = Math.max(0, Math.round(n));
  if (want && !raf && canvas) { last = performance.now(); raf = requestAnimationFrame(frame); }
}
