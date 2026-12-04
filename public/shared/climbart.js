// Drawings of the climb's landmarks (server/content.js LANDMARKS) for the climb show on the TV:
// simple silhouettes in a 100 x 200 box,
// ground at the bottom. `d` is the outline (drawn in, then filled), `x` is extra detail that
// fades in after it (windows, lattice, snow), `top` is where the summit flag goes (x, y),
// `c` is the glow color, `w` how far the faces may spread around the middle and `tilt` leans the
// whole drawing (Pisa) around the middle of the ground.
const ART = {
  gate: {
    c: '#ffe2a0', top: [50, 92], w: 40,
    d: 'M2 200 L2 194 L6 194 L6 140 L2 140 L2 128 L10 128 L10 118 L40 118 L42 110 L46 106 L48 98 L50 92 L52 98 L54 106 L58 110 L60 118 L90 118 L90 128 L98 128 L98 140 L94 140 L94 194 L98 194 L98 200 Z',
    x: '<g fill="#020507" opacity=".55">' + [[12, 9], [28, 9], [44, 12], [63, 9], [79, 9]].map(([x, w]) => `<rect x="${x}" y="144" width="${w}" height="50"/>`).join('') + '</g>'
      + '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".6"><path d="M2 134 H98 M10 123 H90"/></g>'
      + '<g fill="currentColor" opacity=".85"><path d="M41 117 Q44 108 48 112 Q50 104 52 112 Q56 108 59 117 Z"/></g>',
  },
  xmastree: {
    c: '#7dffa0', top: [50, 44], w: 26,
    d: 'M46 200 L46 186 L14 186 L34 160 L22 160 L40 134 L28 134 L44 108 L34 108 L48 82 L40 82 L50 56 L60 82 L52 82 L66 108 L56 108 L72 134 L60 134 L78 160 L66 160 L86 186 L54 186 L54 200 Z',
    x: '<path d="M50 41 L52.4 47 L58.5 47 L53.6 50.8 L55.5 56.6 L50 53 L44.5 56.6 L46.4 50.8 L41.5 47 L47.6 47 Z" fill="#ffd447"/>'
      + '<g opacity=".9">' + [[44, 90, '#ff2d55'], [56, 100, '#ffd447'], [38, 118, '#ffd447'], [60, 124, '#ff2d55'], [50, 140, '#22d8ff'], [30, 150, '#ff2d55'],
        [68, 152, '#ffd447'], [42, 168, '#ffd447'], [58, 172, '#ff2d55'], [24, 178, '#22d8ff'], [76, 180, '#ff2d55']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/>`).join('') + '</g>'
      + '<path d="M36 112 Q50 120 64 110 M28 140 Q50 150 70 138 M22 166 Q50 178 78 164" stroke="#ffd447" stroke-width=".8" fill="none" opacity=".7"/>',
  },
  pisa: {
    c: '#ffe9b0', top: [51, 24], w: 22,
    d: 'M38 200 L36 52 L40 48 L40 36 L44 32 L44 24 L58 24 L58 32 L62 36 L62 48 L66 52 L64 200 Z',
    x: '<g stroke="currentColor" stroke-width=".8" fill="none" opacity=".7">'
      + [70, 90, 110, 130, 150, 170].map((y) => `<path d="M37 ${y} H65"/>`).join('')
      + [42, 47, 52, 57, 62].map((x) => `<path d="M${x} 56 V196"/>`).join('') + '</g>',
    tilt: 5,
  },
  liberty: {
    c: '#7dffcf', top: [62, 6], w: 18,
    d: 'M28 200 L30 168 L36 164 L36 136 L42 132 L42 112 L45 96 L44 80 L46 66 L45 60 L47 52 L53 52 L55 60 L56 66 L60 56 L60 22 L58 16 L62 6 L66 16 L64 22 L64 60 L58 80 L57 96 L60 112 L58 132 L64 136 L64 164 L70 168 L72 200 Z',
    x: '<g fill="currentColor" opacity=".8"><path d="M44 52 L42 46 L46 49 L47 43 L49 49 L50 42 L51 49 L53 43 L54 49 L58 46 L56 52 Z"/><circle cx="62" cy="9" r="3"/></g>'
      + '<g stroke="currentColor" stroke-width=".8" fill="none" opacity=".6"><path d="M36 150 H64 M30 182 H70"/></g>',
  },
  pyramid: {
    c: '#ffd27a', top: [50, 108], w: 34,
    d: 'M2 200 L50 108 L98 200 Z',
    x: '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".55">'
      + [123, 138, 153, 168, 184].map((y) => { const k = (y - 108) / 92 * 48; return `<path d="M${50 - k} ${y} H${50 + k}"/>`; }).join('') + '</g>',
  },
  dom: {
    c: '#ffcc66', top: [26, 8], w: 30,
    d: 'M14 200 L14 66 L18 60 L20 40 L26 8 L32 40 L34 60 L38 66 L38 110 L62 110 L62 66 L66 60 L68 40 L74 8 L80 40 L82 60 L86 66 L86 200 Z',
    x: '<g stroke="currentColor" stroke-width=".8" fill="none" opacity=".7">'
      + '<path d="M22 120 Q26 104 30 120 V150 H22 Z M70 120 Q74 104 78 120 V150 H70 Z M44 140 Q50 120 56 140 V170 H44 Z"/>'
      + '<path d="M20 80 Q26 70 32 80 M68 80 Q74 70 80 80 M14 100 H38 M62 100 H86"/><circle cx="50" cy="128" r="6"/></g>',
  },
  maintower: {
    c: '#8fd8ff', top: [52, 6], w: 20,
    d: 'M28 200 L28 112 L38 112 L38 50 Q50 40 62 50 L62 200 Z M51 50 L51 6 L53 6 L53 46 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55">'
      + Array.from({ length: 14 }, (_, i) => `<path d="M39 ${58 + i * 10} H61"/>`).join('') + '<path d="M28 130 H38 M28 150 H38 M28 170 H38"/></g>',
  },
  messeturm: {
    c: '#ff9a7a', top: [50, 14], w: 18,
    d: 'M36 200 L36 70 L40 66 L40 52 L50 14 L60 52 L60 66 L64 70 L64 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55">'
      + Array.from({ length: 12 }, (_, i) => `<path d="M37 ${80 + i * 10} H63"/>`).join('') + '<path d="M50 70 V196"/></g>',
  },
  eiffel: {
    c: '#ffd36b', top: [50, 4], w: 26,
    d: 'M8 200 Q30 150 40 110 L44 70 L48 30 L49 10 L50 4 L51 10 L52 30 L56 70 L60 110 Q70 150 92 200 L74 200 Q62 168 50 166 Q38 168 26 200 Z',
    x: '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".7"><path d="M30 140 H70 M38 112 H62 M44 72 H56"/>'
      + '<path d="M24 160 L46 112 M76 160 L54 112 M40 110 L52 72 M60 110 L48 72 M45 70 L51 32 M55 70 L49 32"/></g>',
  },
  tvtower: {
    c: '#ff5a5a', top: [50, 2], w: 16,
    d: 'M42 200 L46 170 L47 84 Q36 80 37 66 Q38 52 48 50 L48.5 24 L49.5 24 L49.5 2 L50.5 2 L50.5 24 L51.5 24 L52 50 Q62 52 63 66 Q64 80 53 84 L54 170 L58 200 Z',
    x: '<g fill="currentColor" opacity=".8">' + [[41, 64], [45, 64], [49, 64], [53, 64], [57, 64], [43, 70], [47, 70], [51, 70], [55, 70]].map(([x, y]) => `<rect x="${x}" y="${y}" width="2" height="2"/>`).join('') + '</g>'
      + '<g stroke="currentColor" stroke-width=".8" opacity=".8"><path d="M49.5 6 H50.5 M49.5 12 H50.5 M49.5 18 H50.5"/></g>',
  },
  empire: {
    c: '#c6b7ff', top: [50, 3], w: 22,
    d: 'M24 200 L24 120 L32 120 L32 80 L38 80 L38 55 L43 55 L43 40 L46 40 L46 25 L49 25 L49.5 3 L50.5 3 L51 25 L54 25 L54 40 L57 40 L57 55 L62 55 L62 80 L68 80 L68 120 L76 120 L76 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".5">'
      + [30, 36, 42, 48, 52, 58, 64, 70].map((x) => `<path d="M${x} 124 V196"/>`).join('') + [40, 46, 54, 60].map((x) => `<path d="M${x} 84 V118"/>`).join('') + '</g>',
  },
  skytree: {
    c: '#9fd7ff', top: [50, 2], w: 18,
    d: 'M30 200 L40 140 L45 92 Q38 90 38 86 Q38 82 46 80 L47 66 Q42 64 42 61 Q42 58 48 57 L49.5 40 L49.5 2 L50.5 2 L50.5 40 L52 57 Q58 58 58 61 Q58 64 53 66 L54 80 Q62 82 62 86 Q62 90 55 92 L60 140 L70 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55">'
      + Array.from({ length: 10 }, (_, i) => { const y = 100 + i * 10; const k = 5 + (y - 92) / 108 * 15; return `<path d="M${50 - k} ${y} L${50 + k} ${y + 10} M${50 + k} ${y} L${50 - k} ${y + 10}"/>`; }).join('') + '</g>',
  },
  burj: {
    c: '#9ff0ff', top: [50, 2], w: 20,
    d: 'M26 200 L28 170 L33 170 L36 130 L40 130 L43 95 L46 95 L48 55 L49 30 L49.6 2 L50.4 2 L51 30 L52 55 L54 95 L57 95 L60 130 L64 130 L67 170 L72 170 L74 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55"><path d="M50 30 V196 M44 120 V196 M56 120 V196 M38 160 V196 M62 160 V196"/></g>',
  },
  elcap: {
    c: '#ffc48a', top: [58, 22], w: 36,
    d: 'M0 200 L6 150 L14 96 L26 56 L42 30 L58 22 L72 26 L80 40 L84 120 L92 160 L100 200 Z',
    x: '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".55"><path d="M58 24 Q60 80 54 120 Q50 160 56 196 M44 34 Q40 80 32 130"/></g>'
      + '<g fill="currentColor" opacity=".6">' + [8, 16, 24, 76, 86, 94].map((x) => `<path d="M${x} 200 L${x + 3} 186 L${x + 6} 200 Z"/>`).join('') + '</g>',
  },
  angel: {
    c: '#7fe9ff', top: [30, 36], w: 38,
    d: 'M0 200 L6 120 L12 46 L20 38 L80 36 L88 44 L94 120 L100 200 Z',
    x: '<path class="cl-water" d="M58 40 Q57 120 60 200" stroke="#ffffff" stroke-width="4" fill="none" stroke-dasharray="6 5"/>'
      + '<g fill="currentColor" opacity=".55">' + [4, 12, 70, 82, 90].map((x) => `<path d="M${x} 200 L${x + 3} 186 L${x + 6} 200 Z"/>`).join('') + '</g>',
  },
  vesuvius: {
    c: '#ff7a2a', top: [52, 66], w: 40,
    d: 'M0 200 L38 74 L45 80 L55 77 L62 70 L100 200 Z',
    x: '<g class="cl-lava" fill="#ff5a1a"><circle cx="48" cy="58" r="3"/><circle cx="55" cy="46" r="2.4"/><circle cx="44" cy="40" r="2"/><circle cx="58" cy="30" r="2.6"/></g>'
      + '<path d="M46 80 Q44 120 36 150 M56 78 Q60 110 70 140" stroke="#ff5a1a" stroke-width="2" fill="none" opacity=".8"/>',
  },
  eiger: {
    c: '#dff2ff', top: [55, 20], w: 38,
    d: 'M0 200 L30 120 L46 50 L55 20 L66 56 L80 86 L100 200 Z',
    x: '<path d="M46 50 L55 20 L66 56 L60 52 L55 60 L50 50 Z" fill="#ffffff" opacity=".85"/>'
      + '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".55"><path d="M40 80 L52 64 M34 110 L48 96 M30 140 L44 130"/></g>',
  },
  zugspitze: {
    c: '#ffe680', top: [50, 18], w: 40,
    d: 'M0 200 L18 136 L32 96 L42 50 L50 30 L56 46 L64 60 L80 108 L100 200 Z',
    x: '<path d="M42 50 L50 30 L56 46 L64 60 L54 56 L48 62 L44 54 Z" fill="#ffffff" opacity=".85"/>'
      + '<path d="M50 30 V14 M46 19 H54" stroke="#ffd447" stroke-width="2.2"/>',
  },
};
const MOUNTAIN = { c: '#ffe0a0', top: [50, 30], w: 36, d: 'M0 200 L30 100 L50 30 L70 100 L100 200 Z', x: '' };

export const climbArt = (id) => ART[id] ?? MOUNTAIN;

// The faces go up the landmark: the biggest climbers near the summit, everyone else on the way up.
// Returns positions in the 100 x 200 box for n faces (index 0 = the top).
export function ropeTeam(art, n) {
  const ty = art.top[1];
  const out = [];
  const span = 196 - (ty + 18);
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0 : i / (n - 1);
    const y = ty + 18 + f * span;
    const side = i % 2 ? 1 : -1;
    const spread = (art.w ?? 20) * (0.35 + 0.65 * f);
    out.push([Math.max(6, Math.min(94, 50 + side * spread * (0.55 + 0.45 * ((i * 37) % 7) / 7))), y]);
  }
  return out;
}

// A point in the box, leaned like its landmark.
export function lean(art, [x, y]) {
  if (!art.tilt) return [x, y];
  const a = (art.tilt * Math.PI) / 180;
  const dx = x - 50;
  const dy = y - 200;
  return [50 + dx * Math.cos(a) - dy * Math.sin(a), 200 + dx * Math.sin(a) + dy * Math.cos(a)];
}

// A landmark as a small glowing silhouette: the inside of an <svg viewBox="0 0 100 200">, colored
// by currentColor (the intro, the TV's header).
export function silhouette(id) {
  const art = climbArt(id);
  const rot = art.tilt ? ` transform="rotate(${art.tilt} 50 200)"` : '';
  return `<g${rot}><path d="${art.d}" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>${art.x ?? ''}</g>`;
}
