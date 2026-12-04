// The drawings of the trailer besides Krampus: the pixel guests (the same identicons the game
// draws for guests without a photo), the landmarks of the climb, the outfits, the sack, the bar,
// chains, lightning, lights. All plain SVG strings with black outlines, like the game.

const INK = '#05030a';
const svg = (box, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${extra}>${body}</svg>`;
const mirror100 = (d) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${(100 - Number(x)).toFixed(1)},${y}`);

// A guest's pixel face (copy of identiconSvg in server/content.js).
export function identicon(seed, color) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const cells = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    if (rnd() > 0.52 || (y > 1 && y < 6 && x === 3)) { cells.push([x, y], [7 - x, y]); }
  }
  const px = cells.map(([x, y]) => `<rect x="${x + 2}" y="${y + 2}" width="1" height="1"/>`).join('');
  const eyeY = 4 + Math.floor(rnd() * 2);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" shape-rendering="crispEdges">'
    + '<circle cx="6" cy="6" r="5.6" fill="#fff"/><circle cx="6" cy="6" r="5.1" fill="#0c1a16"/>'
    + `<g fill="${color}">${px}</g>`
    + `<rect x="4" y="${eyeY}" width="1" height="1" fill="#fff"/><rect x="7" y="${eyeY}" width="1" height="1" fill="#fff"/>`
    + '</svg>';
}

// The guest colors of the game (PALETTE in server/content.js).
export const PALETTE = [
  '#ff2d55', '#ff7a1a', '#ffd23a', '#a6ff3d', '#22e57f', '#22d8ff',
  '#3f7bff', '#8f5bff', '#ff4fd8', '#ff99c2', '#00ffd5', '#f2f2f2',
];

// A little guest for Everybody Up!: arms down, or (class "up") hanging on the bar.
export function person(seed, color) {
  const face = identicon(seed, color).replace('<svg ', '<svg x="14" y="10" width="72" height="72" ');
  return svg('0 0 100 170', `
    <g class="arms-down" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"><path d="M33,96 L20,134 M67,96 L80,134"/></g>
    <g class="arms-up" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"><path d="M35,92 L27,6 M65,92 L73,6"/></g>
    <path d="M42,136 L38,165 M58,136 L62,165" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
    <rect x="29" y="82" width="42" height="58" rx="15" fill="${color}" stroke="${INK}" stroke-width="5"/>
    ${face}`, 'overflow="visible"');
}

// A guest in a dead hang: arms straight up, the hands high above the head (on the bar at y -44).
export function hanger(seed, color) {
  const face = identicon(seed, color).replace('<svg ', '<svg x="14" y="10" width="72" height="72" ');
  return svg('0 0 100 170', `
    <g fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"><path d="M36,92 L33,-44 M64,92 L67,-44"/></g>
    <g fill="${color}" stroke="${INK}" stroke-width="4"><circle cx="33" cy="-44" r="7.5"/><circle cx="67" cy="-44" r="7.5"/></g>
    <path d="M42,136 L39,165 M58,136 L61,165" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
    <rect x="29" y="82" width="42" height="58" rx="15" fill="${color}" stroke="${INK}" stroke-width="5"/>
    ${face}`, 'overflow="visible"');
}

function star(cx, cy, r1, r2, n = 5) {
  const pts = [];
  for (let k = 0; k < n * 2; k++) {
    const r = k % 2 ? r2 : r1;
    const ang = (-90 + k * (180 / n)) * Math.PI / 180;
    pts.push(`${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}

function goldChain() {
  const P = [[14, 10], [50, 100], [86, 10]];
  const at = (s) => [0, 1].map((k) => (1 - s) ** 2 * P[0][k] + 2 * (1 - s) * s * P[1][k] + s * s * P[2][k]);
  const tan = (s) => [0, 1].map((k) => 2 * (1 - s) * (P[1][k] - P[0][k]) + 2 * s * (P[2][k] - P[1][k]));
  let links = '';
  const n = 17;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const [x, y] = at(s);
    const [dx, dy] = tan(s);
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    links += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="5.8" ry="${i % 2 ? 2 : 4.2}" transform="rotate(${ang.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  return `<g fill="none" stroke="${INK}" stroke-width="7.5">${links}</g><g fill="none" stroke="#ffcc4d" stroke-width="3.4">${links}</g>
    <path d="M50,56 L50,62" stroke="${INK}" stroke-width="4"/>
    <circle cx="50" cy="75" r="14" fill="#ffcc4d" stroke="${INK}" stroke-width="5"/>
    <path d="${star(50, 75.5, 8, 3.4)}" fill="#fff3b0" stroke="#b8860b" stroke-width="1.5"/>
    <circle cx="44" cy="69" r="2.2" fill="#fff"/>`;
}

const antlerL = 'M36,74 C32,58 24,42 22,14 M27,50 C21,45 13,43 6,43 M23,32 C28,26 33,22 38,13';
const hornL = 'M27,79 C15,62 13,40 22,16 C28,36 38,54 46,72 Z';
const elfBrim = 'M10,62 L90,62 L90,80 L82,72 L74,82 L66,72 L58,82 L50,72 L42,82 L34,72 L26,82 L18,72 L10,80 Z';

// The outfits a guest can dress their fighter in at check-in (GEAR in server/content.js), drawn
// for the trailer: eight of the ten, one card each.
export const GEAR = [
  { id: 'santa', name: 'Santa hat', svg: svg('0 0 100 100', `
    <path d="M16,70 C20,40 40,18 68,14 C80,12 88,22 88,32 L80,35 C78,27 72,25 68,29 C62,37 74,56 84,70 Z" fill="#e8263f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M30,60 C34,42 46,28 62,22" fill="none" stroke="#ff6b7d" stroke-width="4" stroke-linecap="round"/>
    <rect x="10" y="64" width="80" height="20" rx="10" fill="#fff" stroke="${INK}" stroke-width="5"/>
    <circle cx="86" cy="36" r="10" fill="#fff" stroke="${INK}" stroke-width="5"/>`) },
  { id: 'elfhat', name: 'Elf hat', svg: svg('0 0 100 100', `
    <path d="M18,66 C30,46 50,22 80,8 C72,30 74,48 84,66 Z" fill="#1fa35a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M32,58 C42,42 56,28 72,18" fill="none" stroke="#7dffa0" stroke-width="4" stroke-linecap="round"/>
    <path d="${elfBrim}" fill="#e8263f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M14,66 L86,66" stroke="#ff8a9a" stroke-width="3" stroke-linecap="round"/>
    <circle cx="81" cy="10" r="9" fill="#ffcc4d" stroke="${INK}" stroke-width="4.5"/>
    <path d="M77,12 L85,12" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`) },
  { id: 'antlers', name: 'Antlers', svg: svg('0 0 100 100', `
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${antlerL} ${mirror100(antlerL)}" stroke="${INK}" stroke-width="13"/>
      <path d="${antlerL} ${mirror100(antlerL)}" stroke="#b07a44" stroke-width="6.5"/>
      <path d="M12,88 Q50,60 88,88" stroke="${INK}" stroke-width="13"/>
      <path d="M12,88 Q50,60 88,88" stroke="#e8263f" stroke-width="6.5"/>
    </g>
    <circle cx="50" cy="74" r="6" fill="#ffcc4d" stroke="${INK}" stroke-width="3.5"/>`) },
  { id: 'horns', name: 'Devil horns', svg: svg('0 0 100 100', `
    <g fill="#e8263f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"><path d="${hornL}"/><path d="${mirror100(hornL)}"/></g>
    <path d="M24,62 C20,48 20,34 23,24 M76,62 C80,48 80,34 77,24" fill="none" stroke="#ff8a9a" stroke-width="3.5" stroke-linecap="round"/>
    <g fill="none" stroke-linecap="round">
      <path d="M10,90 Q50,62 90,90" stroke="${INK}" stroke-width="13"/>
      <path d="M10,90 Q50,62 90,90" stroke="#2a2f3a" stroke-width="6.5"/>
    </g>`) },
  { id: 'shades', name: 'Shades', svg: svg('0 0 100 100', `
    <g fill="${INK}" shape-rendering="crispEdges">
      <rect x="4" y="36" width="92" height="9"/>
      <rect x="10" y="45" width="36" height="12"/><rect x="16" y="57" width="24" height="7"/>
      <rect x="54" y="45" width="36" height="12"/><rect x="60" y="57" width="24" height="7"/>
    </g>
    <g fill="#fff" shape-rendering="crispEdges">
      <rect x="16" y="47" width="6" height="5"/><rect x="22" y="52" width="6" height="5"/>
      <rect x="60" y="47" width="6" height="5"/><rect x="66" y="52" width="6" height="5"/>
    </g>`) },
  { id: 'sweater', name: 'Ugly sweater', svg: svg('0 0 100 100', `
    <path d="M32,12 L68,12 L94,30 L86,50 L74,44 L74,92 L26,92 L26,44 L14,50 L6,30 Z" fill="#1d7a46"/>
    <rect x="26" y="54" width="48" height="12" fill="#c41d39"/>
    <path d="M26,60 L30,56 L34,60 L38,56 L42,60 L46,56 L50,60 L54,56 L58,60 L62,56 L66,60 L70,56 L74,60" fill="none" stroke="#fff" stroke-width="2.5"/>
    <path d="M50,22 L57,35 L53.5,35 L59,46 L41,46 L46.5,35 L43,35 Z" fill="#4be38a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${star(50, 21, 4.5, 2)}" fill="#ffcc4d"/>
    <g fill="#fff"><circle cx="34" cy="74" r="2.6"/><circle cx="47" cy="80" r="2.6"/><circle cx="60" cy="74" r="2.6"/><circle cx="66" cy="84" r="2.6"/><circle cx="36" cy="85" r="2.6"/><circle cx="20" cy="38" r="2.4"/><circle cx="80" cy="38" r="2.4"/></g>
    <rect x="26" y="86" width="48" height="6" fill="#c41d39"/>
    <path d="M39,12 Q50,25 61,12" fill="#c41d39" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M32,12 L68,12 L94,30 L86,50 L74,44 L74,92 L26,92 L26,44 L14,50 L6,30 Z" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`) },
  { id: 'chain', name: 'Gold chain', svg: svg('0 0 100 100', goldChain()) },
  { id: 'cape', name: 'Cape', svg: svg('0 0 100 100', `
    <path d="M34,14 L66,14 C70,42 80,66 92,90 Q78,82 66,90 Q50,82 34,90 Q22,82 8,90 C20,66 30,42 34,14 Z" fill="#e8263f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M50,26 L50,84 M41,28 L31,84 M59,28 L69,84" stroke="#9d1030" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M53,36 L44,53 L51,53 L46,68 L59,48 L52,48 L57,36 Z" fill="#ffcc4d" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M26,18 Q50,4 74,18 L66,23 Q50,13 34,23 Z" fill="#ffcc4d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="50" cy="17" r="7" fill="#ffcc4d" stroke="${INK}" stroke-width="4"/>`) },
];

// Three landmarks of the climb (copies of the drawings in public/shared/climbart.js): 100 x 200,
// ground at the bottom. `d` is the outline, `x` the details in the landmark's color `c`.
const LANDMARK_ART = {
  xmastree: {
    c: '#7dffa0',
    d: 'M46 200 L46 186 L14 186 L34 160 L22 160 L40 134 L28 134 L44 108 L34 108 L48 82 L40 82 L50 56 L60 82 L52 82 L66 108 L56 108 L72 134 L60 134 L78 160 L66 160 L86 186 L54 186 L54 200 Z',
    x: '<path d="M36 112 Q50 120 64 110 M28 140 Q50 150 70 138 M22 166 Q50 178 78 164" stroke="#ffd447" stroke-width="1.2" fill="none" opacity=".85"/>'
      + [[44, 90, '#ff2d55'], [56, 100, '#ffd447'], [38, 118, '#ffd447'], [60, 124, '#ff2d55'], [50, 140, '#22d8ff'], [30, 150, '#ff2d55'],
        [68, 152, '#ffd447'], [42, 168, '#ffd447'], [58, 172, '#ff2d55'], [24, 178, '#22d8ff'], [76, 180, '#ff2d55']]
        .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${c}" stroke="#05030a" stroke-width="1.2"/>`).join('')
      + '<path d="M50 39 L52.6 46 L59.5 46 L54 50.4 L56 57.2 L50 53.2 L44 57.2 L46 50.4 L40.5 46 L47.4 46 Z" fill="#ffd447" stroke="#05030a" stroke-width="1.4" stroke-linejoin="round"/>',
  },
  eiffel: {
    c: '#ffd36b',
    d: 'M8 200 Q30 150 40 110 L44 70 L48 30 L49 10 L50 4 L51 10 L52 30 L56 70 L60 110 Q70 150 92 200 L74 200 Q62 168 50 166 Q38 168 26 200 Z',
    x: '<g stroke="currentColor" stroke-width=".9" fill="none" opacity=".8"><path d="M30 140 H70 M38 112 H62 M44 72 H56"/>'
      + '<path d="M24 160 L46 112 M76 160 L54 112 M40 110 L52 72 M60 110 L48 72 M45 70 L51 32 M55 70 L49 32"/></g>',
  },
  burj: {
    c: '#9ff0ff',
    d: 'M26 200 L28 170 L33 170 L36 130 L40 130 L43 95 L46 95 L48 55 L49 30 L49.6 2 L50.4 2 L51 30 L52 55 L54 95 L57 95 L60 130 L64 130 L67 170 L72 170 L74 200 Z',
    x: '<g stroke="currentColor" stroke-width=".8" fill="none" opacity=".7"><path d="M50 30 V196 M44 120 V196 M56 120 V196 M38 160 V196 M62 160 V196"/></g>',
  },
};

// A landmark as an SVG: an ink outline under the colored one (the same thickness at any size), a
// glassy fill in its color, the details.
export function landmarkSvg(id) {
  const L = LANDMARK_ART[id];
  return svg('0 0 100 200', `
    <path d="${L.d}" fill="none" stroke="${INK}" stroke-width="13" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path d="${L.d}" fill="${L.c}" fill-opacity=".3" stroke="${L.c}" stroke-width="5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${L.x}`, `overflow="visible" style="color:${L.c}"`);
}
export const landmarkColor = (id) => LANDMARK_ART[id].c;


// Krampus' sack in two layers, so a guest can fall in between: the open mouth behind, the sack
// in front (open, or tied shut).
// The bulging lower body, shared by the open and the tied sack (right shoulder round to the left one).
const SACK_BODY = 'C520,346 534,420 528,470 C522,590 430,632 280,632 C130,632 38,590 32,470 C26,420 40,346';
export const sackBack = svg('0 0 560 640', `
  <ellipse cx="280" cy="166" rx="152" ry="46" fill="#2a160a" stroke="${INK}" stroke-width="10"/>
  <ellipse cx="280" cy="176" rx="118" ry="28" fill="#100702"/>`);
export const sackFront = svg('0 0 560 640', `
  <defs><radialGradient id="sack-g" cx=".38" cy=".42" r=".8"><stop offset="0" stop-color="#bf8a54"/><stop offset=".6" stop-color="#7a4e28"/><stop offset="1" stop-color="#3a220e"/></radialGradient></defs>
  <g class="sack-open">
    <path d="M128,166 Q280,226 432,166 C426,214 412,246 470,300 ${SACK_BODY} 90,300 C148,246 134,214 128,166 Z" fill="url(#sack-g)" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <path d="M128,166 Q280,226 432,166 L428,198 Q280,262 132,198 Z" fill="#9a6a3a" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
    <path d="M140,172 Q280,226 420,172" fill="none" stroke="#e0b47a" stroke-width="6" stroke-linecap="round"/>
    <path d="M178,236 Q196,280 182,322 M252,252 Q262,298 250,340 M326,250 Q320,296 336,334 M396,232 Q380,276 394,314" fill="none" stroke="#4e3118" stroke-width="6" stroke-linecap="round" opacity=".7"/>
  </g>
  <g class="sack-shut" style="display:none">
    <path d="M226,204 Q280,220 334,204 C380,236 440,262 476,300 ${SACK_BODY} 84,300 C120,262 180,236 226,204 Z" fill="url(#sack-g)" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <path d="M228,206 C190,156 210,94 250,114 C256,70 304,70 310,114 C350,94 370,156 332,206 Z" fill="url(#sack-g)" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <path d="M256,118 L262,190 M300,118 L294,190" fill="none" stroke="#4e3118" stroke-width="5" stroke-linecap="round" opacity=".7"/>
    <path d="M232,232 Q206,280 196,330 M262,238 Q256,290 254,340 M300,238 Q308,290 312,336 M330,230 Q360,276 372,324" fill="none" stroke="#4e3118" stroke-width="6" stroke-linecap="round" opacity=".7"/>
    <g fill="none" stroke-linecap="round">
      <path d="M216,198 Q280,226 344,198" stroke="${INK}" stroke-width="24"/>
      <path d="M216,198 Q280,226 344,198" stroke="#d9b36a" stroke-width="12"/>
      <path d="M302,214 C324,248 334,268 320,292 M300,216 C296,252 286,272 268,284" stroke="${INK}" stroke-width="15"/>
      <path d="M302,214 C324,248 334,268 320,292 M300,216 C296,252 286,272 268,284" stroke="#d9b36a" stroke-width="7"/>
    </g>
  </g>
  <g transform="rotate(-8 170 470)">
    <rect x="120" y="428" width="100" height="86" rx="8" fill="#8f5d30" stroke="${INK}" stroke-width="6"/>
    <rect x="132" y="440" width="76" height="62" rx="4" fill="none" stroke="#ead3a6" stroke-width="4" stroke-dasharray="9 8"/>
  </g>`);

// The pull-up bar, with snow on it (1000 x 220).
function snowCap() {
  let d = 'M56,98';
  let x = 56;
  let i = 0;
  while (x < 944) {
    const w = Math.min(944 - x, 44 + ((i * 37) % 34));
    const h = 14 + ((i * 53) % 18);
    d += ` Q${(x + w / 2).toFixed(0)},${98 - h * 2} ${(x + w).toFixed(0)},98`;
    x += w;
    i += 1;
  }
  return `${d} L944,104 L56,104 Z`;
}
export const barSvg = svg('0 0 1000 220', `
  <defs><linearGradient id="bar-steel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#d4dce6"/><stop offset=".62" stop-color="#7b8796"/><stop offset="1" stop-color="#363e4a"/>
  </linearGradient></defs>
  <rect x="20" y="86" width="960" height="56" rx="28" fill="url(#bar-steel)" stroke="${INK}" stroke-width="9"/>
  <g fill="#20252e" stroke="${INK}" stroke-width="8"><rect x="230" y="82" width="170" height="64" rx="16"/><rect x="600" y="82" width="170" height="64" rx="16"/></g>
  <g stroke="#3a414d" stroke-width="4">${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d="M${252 + k * 21},90 L${252 + k * 21},138 M${622 + k * 21},90 L${622 + k * 21},138"/>`).join('')}</g>
  <g fill="#e8263f" stroke="${INK}" stroke-width="8"><rect x="6" y="72" width="42" height="84" rx="12"/><rect x="952" y="72" width="42" height="84" rx="12"/></g>
  <path d="${snowCap()}" fill="#eef7ff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <g fill="#dff3ff" stroke="${INK}" stroke-width="4" stroke-linejoin="round">${[[120, 30], [168, 18], [470, 36], [512, 22], [820, 32], [868, 20]].map(([x, l]) => `<path d="M${x - 9},140 L${x + 9},140 L${x},${140 + l} Z"/>`).join('')}</g>`);

// A hanging chain (60 wide, 34 px per link).
export function chainSvg(n = 40) {
  let links = '';
  for (let i = 0; i < n; i++) {
    const y = 20 + i * 34;
    links += i % 2 === 0
      ? `<ellipse cx="30" cy="${y}" rx="14" ry="21"/>`
      : `<rect x="26" y="${y - 21}" width="8" height="42" rx="4"/>`;
  }
  return svg(`0 0 60 ${20 + n * 34}`, `<g fill="none" stroke="${INK}" stroke-width="13">${links}</g><g fill="none" stroke="#c9ccd6" stroke-width="5.5">${links}</g>`);
}

export const boltSvg = svg('0 0 400 1000', `
  <path d="M236,0 L150,330 L252,318 L118,690 L224,676 L54,1000 L338,548 L226,562 L344,226 L246,240 L304,0 Z" fill="#fffbe6" stroke="#bfe3ff" stroke-width="8" stroke-linejoin="round"/>`);

// Christmas lights across the top of the title card: 13 bulbs on a sagging wire.
export const BULB_COLORS = ['#ff2d55', '#4be38a', '#ffcc4d', '#22d8ff', '#ff7a1a'];
export function garlandSvg() {
  const segs = [[[-20, 46], [270, 196], [540, 96]], [[540, 96], [810, 196], [1100, 46]]];
  const at = (seg, s) => [0, 1].map((k) => (1 - s) ** 2 * seg[0][k] + 2 * (1 - s) * s * seg[1][k] + s * s * seg[2][k]);
  const tan = (seg, s) => [0, 1].map((k) => 2 * (1 - s) * (seg[1][k] - seg[0][k]) + 2 * s * (seg[2][k] - seg[1][k]));
  let bulbs = '';
  let glows = '';
  let n = 0;
  for (const seg of segs) {
    for (const s of [0.12, 0.27, 0.42, 0.57, 0.72, 0.87, 1]) {
      if (seg === segs[1] && s === 1) continue;
      const [x, y] = at(seg, s);
      const [dx, dy] = tan(seg, s);
      const ang = Math.atan2(dy, dx) * 180 / Math.PI;
      const c = BULB_COLORS[n % BULB_COLORS.length];
      glows += `<circle class="bulb-glow" cx="${x.toFixed(0)}" cy="${(y + 30).toFixed(0)}" r="58" fill="url(#glow-${n % BULB_COLORS.length})"/>`;
      bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(0)})">
        <rect x="-9" y="2" width="18" height="16" rx="3" fill="#2a3b2a" stroke="${INK}" stroke-width="4"/>
        <path d="M0,16 C-17,22 -19,52 0,62 C19,52 17,22 0,16 Z" fill="${c}" stroke="${INK}" stroke-width="5"/>
        <path d="M-6,26 C-10,34 -10,42 -7,48" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
      </g>`;
      n += 1;
    }
  }
  const defs = BULB_COLORS.map((c, i) => `<radialGradient id="glow-${i}"><stop offset="0" stop-color="${c}" stop-opacity=".85"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  return svg('0 0 1080 300', `<defs>${defs}</defs>${glows}
    <path d="M-20,46 Q270,196 540,96 Q810,196 1100,46" fill="none" stroke="${INK}" stroke-width="10"/>
    <path d="M-20,46 Q270,196 540,96 Q810,196 1100,46" fill="none" stroke="#2f5a34" stroke-width="4"/>${bulbs}`, 'overflow="visible"');
}
