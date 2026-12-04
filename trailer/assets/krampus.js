// KRAMPUS for the trailer: a copy of the drawing in public/shared/boss.js (krampusSvg), so a
// rework of the game screens never changes an already cut trailer. If he gets a new look there,
// copy krampusSvg() over again. He grips a pull-up bar under his chin and licks it; his chains
// and bells hang from the bar.
//
// Differences to the game: no CSS transitions and no floating (the trailer moves him itself, frame
// by frame), no speech bubble, and no extra margin around him (the game shrinks him a little so
// the bar fits its box; the trailer has room, and showChains() in trailer.js meets his horn tips
// in the drawing's own coordinates). The CSS animations that stay (tongue, slobber, drool, bells,
// flames, frost, void) are paused and set to the frame time by trailer.js, so every render looks
// the same.

export const KRAMPUS_CSS = `
.boss { overflow: visible; display: block; width: 100%; height: 100%; }
.boss .b-body { transform-box: fill-box; transform-origin: center; }
.boss .b-tongue { transform-box: fill-box; transform-origin: 50% 0; animation: b-tongue 1.6s ease-in-out infinite; }
.boss .b-slobber { animation: b-shine 1.6s ease-in-out infinite; }
.boss .b-drip { transform-box: fill-box; transform-origin: center; animation: b-drool 2.4s ease-in infinite; }
.boss.ko .b-drip, .boss.ko .b-slobber { animation: none; opacity: 0; }
.boss .b-bell { transform-box: fill-box; transform-origin: 50% 0; animation: b-bell 1.1s ease-in-out infinite alternate; }
.boss .b-bell:nth-of-type(2n) { animation-delay: .4s; }
.boss .b-flames { opacity: 0; }
.boss.enraged .b-flames { opacity: 1; }
.boss .b-flame { animation: b-flame .22s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center bottom; }
.boss .b-flame:nth-child(2n) { animation-duration: .3s; }
.boss .b-crack { opacity: 0; }
.boss .b-sweat { opacity: 0; }
.boss.low .b-sweat { opacity: 1; animation: b-drip 1.2s ease-in infinite; }
.boss .b-ko { opacity: 0; }
.boss.form2 .gb0 { stop-color: #b8e8ff; } .boss.form2 .gb1 { stop-color: #3d6a8a; } .boss.form2 .gb2 { stop-color: #0d1b2a; }
.boss.form3 .gb0 { stop-color: #ffb066; } .boss.form3 .gb1 { stop-color: #b8261a; } .boss.form3 .gb2 { stop-color: #2a0408; }
.boss.form4 .gb0 { stop-color: #8a5cff; } .boss.form4 .gb1 { stop-color: #1a0838; } .boss.form4 .gb2 { stop-color: #000000; }
.boss .b-chain-broken, .boss .b-frost, .boss .b-void, .boss .b-horns2 { opacity: 0; }
.boss.form2 .b-chain, .boss.form3 .b-chain, .boss.form4 .b-chain { opacity: 0; }
.boss.form2 .b-chain-broken, .boss.form3 .b-chain-broken, .boss.form4 .b-chain-broken { opacity: 1; }
.boss.form2 .b-frost { opacity: 1; }
.boss .b-puff { animation: b-puff 2.2s ease-out infinite; transform-box: fill-box; transform-origin: center; }
.boss .b-puff:nth-child(2) { animation-delay: .7s; } .boss .b-puff:nth-child(3) { animation-delay: 1.4s; }
.boss.form4 .b-horns2 { opacity: 1; }
.boss.form4 .b-void { opacity: 1; }
.boss.form4 .b-void circle { animation: b-void 1.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.boss.form4 .b-iris { fill: #efe2ff; }
.boss.form4 .b-tongue { animation-duration: .7s; }
.boss.ko .b-ko { opacity: 1; }
.boss.ko .b-eye-live { opacity: 0; }
.boss.ko .b-tongue { animation: none; transform: rotate(18deg) scaleY(1.15); }
@keyframes b-flame { from { transform: scaleY(.8) scaleX(1.05); } to { transform: scaleY(1.18) scaleX(.95); } }
@keyframes b-drip { 0% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(26px); opacity: 0; } }
@keyframes b-void { 0%, 100% { transform: scale(1); opacity: .55; } 50% { transform: scale(1.05); opacity: 1; } }
@keyframes b-tongue { 0%, 100% { transform: rotate(-13deg); } 50% { transform: rotate(13deg) scaleY(1.05); } }
@keyframes b-shine { 0%, 100% { opacity: .25; } 50% { opacity: .9; } }
@keyframes b-drool { 0%, 35% { transform: translateY(0) scale(.4); opacity: 0; } 45% { opacity: 1; transform: translateY(0) scale(1); } 100% { transform: translateY(22px) scale(.8); opacity: 0; } }
@keyframes b-bell { from { transform: rotate(-14deg); } to { transform: rotate(14deg); } }
@keyframes b-puff { 0% { transform: translate(0, 0) scale(.4); opacity: 0; } 20% { opacity: .9; } 100% { transform: translate(var(--dx, 30px), 20px) scale(1.6); opacity: 0; } }
`;

const INK = '#05030a';

// The shaggy outline of the head: an ellipse with tufts.
function fur(cx, cy, rx, ry, n = 26, tuft = 14) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? 1 : 1 + tuft / Math.max(rx, ry);
    pts.push(`${(cx + Math.cos(a) * rx * k).toFixed(1)},${(cy + Math.sin(a) * ry * k).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}

// A drooping chain of links between two points.
function chain(x1, y1, x2, y2, sag, links = 16) {
  let out = '';
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t + Math.sin(Math.PI * t) * sag;
    const ang = Math.atan2((y2 - y1) + Math.cos(Math.PI * t) * Math.PI * sag, x2 - x1) * 180 / Math.PI;
    const flat = i % 2 === 1;
    out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="${flat ? 3.2 : 5.5}" transform="rotate(${ang.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="none" stroke="#c9ccd6" stroke-width="3.2"/>`;
  }
  return `<g stroke="${INK}" stroke-width="7" opacity="1">${out.replace(/stroke="#c9ccd6"/g, `stroke="${INK}"`).replace(/stroke-width="3.2"/g, 'stroke-width="7"')}</g><g>${out}</g>`;
}

const mirror = (d) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${(300 - Number(x)).toFixed(1)},${y}`);

// The SVG markup of Krampus (viewBox 300 x 300). ids get a suffix so several copies can live on one page.
export function krampusSvg(uid = 'k') {
  const hornL = 'M114,98 C84,96 54,80 42,56 C30,32 36,12 54,4 C48,26 54,44 70,56 C86,68 106,72 126,74 Z';
  const ridgesL = [[64, 60, 76, 50], [52, 44, 66, 38], [46, 28, 60, 26], [86, 74, 94, 62]]
    .map(([a, b, c, d]) => `M${a},${b} L${c},${d}`).join(' ');
  const horn2L = 'M124,124 C114,114 106,100 104,84 C116,94 126,104 136,116 Z';
  const earL = 'M80,146 C54,140 34,126 24,108 C48,110 72,116 94,128 Z';
  const browL = 'M98,146 L144,166 L140,176 L96,158 Z';
  const eyeL = 'M106,166 L142,178 L136,194 L110,186 Z';
  const fangL = 'M118,222 L124,246 L132,226 Z';
  const puff = (x, y, dx) => `<circle class="b-puff" cx="${x}" cy="${y}" r="10" fill="#e8f6ff" opacity=".0" style="--dx:${dx}px"/>`;
  const bell = (x, y) => `<g class="b-bell"><path d="M${x - 9},${y + 16} C${x - 9},${y + 2} ${x - 5},${y - 4} ${x},${y - 4} C${x + 5},${y - 4} ${x + 9},${y + 2} ${x + 9},${y + 16} Z" fill="#ffcc4d" stroke="${INK}" stroke-width="3.5"/><circle cx="${x}" cy="${y + 17}" r="3.5" fill="${INK}"/></g>`;
  // The pull-up bar under his chin and the clawed fists that grip it: the back of each fist
  // behind the bar, the fingers and claws over it.
  const fistBack = 'M46,266 C44,248 54,236 68,236 C82,236 92,248 90,266 Z';
  const fingers = 'M46,256 C46,249 90,249 90,256 L90,266 Q85,273 79,266 Q74,273 68,266 Q63,273 57,266 Q52,273 46,266 Z';
  const knuckles = 'M57,253 L57,264 M68,252 L68,264 M79,253 L79,264';
  const claws = [51.5, 62.5, 73.5, 84.5].map((x) => `M${x - 3},268 Q${x - 1},276 ${x + 2},281 Q${x + 2},274 ${x + 3},268 Z`).join(' ');
  return `
<svg class="boss" viewBox="0 0 300 300" aria-label="KRAMPUS">
  <defs>
    <radialGradient id="g-body-${uid}" cx=".42" cy=".32" r=".8">
      <stop class="gb0" offset="0" stop-color="#b8453a"/><stop class="gb1" offset=".5" stop-color="#5a1712"/><stop class="gb2" offset="1" stop-color="#1c0605"/>
    </radialGradient>
    <radialGradient id="g-fur-${uid}" cx=".5" cy=".35" r=".75">
      <stop offset="0" stop-color="#4a3226"/><stop offset=".6" stop-color="#22140e"/><stop offset="1" stop-color="#0c0705"/>
    </radialGradient>
    <radialGradient id="g-rage-${uid}" cx=".4" cy=".3" r=".8">
      <stop offset="0" stop-color="#ff7a3c"/><stop offset=".45" stop-color="#9d1030"/><stop offset="1" stop-color="#2a0410"/>
    </radialGradient>
    <linearGradient id="g-horn-${uid}" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#e9dcc0"/><stop offset=".6" stop-color="#9c8668"/><stop offset="1" stop-color="#3a2c1e"/>
    </linearGradient>
    <radialGradient id="g-eye-${uid}" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#fff59a"/><stop offset=".55" stop-color="#ffb020"/><stop offset="1" stop-color="#c81e1e"/></radialGradient>
    <linearGradient id="g-bar-${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#b9c1cf"/><stop offset=".75" stop-color="#5d6476"/><stop offset="1" stop-color="#c9d0dc"/>
    </linearGradient>
  </defs>
  <g class="b-float">
    <g class="b-void" fill="none">
      <circle cx="150" cy="168" r="124" stroke="#b88cff" stroke-width="6" stroke-dasharray="18 12" opacity=".8"/>
      <circle cx="150" cy="168" r="138" stroke="#5a1fd6" stroke-width="3" opacity=".6"/>
    </g>
    <g class="b-flames">
      ${[56, 92, 128, 172, 208, 244].map((x, i) => `<path class="b-flame" d="M${x},126 C${x - 22},${86 - (i % 2) * 18} ${x - 4},${66 - (i % 3) * 14} ${x + 4},${40 + (i % 2) * 10} C${x + 10},${68 - (i % 3) * 10} ${x + 26},${90 - (i % 2) * 12} ${x},126 Z" fill="${i % 2 ? '#ffb02e' : '#ff2d55'}" stroke="${INK}" stroke-width="3"/>`).join('')}
    </g>
    <g fill="url(#g-horn-${uid})" stroke="${INK}" stroke-width="5" stroke-linejoin="round">
      <path d="${hornL}"/><path d="${mirror(hornL)}"/>
    </g>
    <path d="${ridgesL} ${mirror(ridgesL)}" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".7"/>

    <g class="b-body">
      <path d="${fur(150, 172, 96, 98)}" fill="url(#g-fur-${uid})" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
      <g fill="url(#g-fur-${uid})" stroke="${INK}" stroke-width="5" stroke-linejoin="round">
        <path d="${earL}"/><path d="${mirror(earL)}"/>
      </g>
      <path d="M150,112 C198,112 216,150 212,190 C208,232 184,262 150,268 C116,262 92,232 88,190 C84,150 102,112 150,112 Z" fill="url(#g-body-${uid})" stroke="${INK}" stroke-width="5"/>
      <path class="b-rage" d="M150,112 C198,112 216,150 212,190 C208,232 184,262 150,268 C116,262 92,232 88,190 C84,150 102,112 150,112 Z" fill="url(#g-rage-${uid})" opacity="0"/>
      <g class="b-horns2" fill="url(#g-horn-${uid})" stroke="${INK}" stroke-width="4" stroke-linejoin="round">
        <path d="${horn2L}"/><path d="${mirror(horn2L)}"/>
      </g>
      <path class="b-crack" d="M198,132 L184,152 L196,160 L182,178" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
      <path class="b-crack" d="M96,196 L118,202 L112,218" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
      <path class="b-crack" d="M160,124 L152,140 L164,148" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
      <g class="b-eye-live">
        <path d="${eyeL}" fill="url(#g-eye-${uid})" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="${mirror(eyeL)}" fill="url(#g-eye-${uid})" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
        <ellipse class="b-iris" cx="126" cy="182" rx="3.5" ry="8" fill="${INK}"/>
        <ellipse class="b-iris" cx="174" cy="182" rx="3.5" ry="8" fill="${INK}"/>
        <path d="${browL}" fill="${INK}"/><path d="${mirror(browL)}" fill="${INK}"/>
      </g>
      <g class="b-ko">
        <path d="M108,170 L138,194 M138,170 L108,194 M162,170 L192,194 M192,170 L162,194" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
      </g>
      <path d="M140,200 Q150,192 160,200 Q157,212 150,212 Q143,212 140,200 Z" fill="#2a0a08" stroke="${INK}" stroke-width="4"/>
      <circle cx="145" cy="205" r="2.4" fill="#000"/><circle cx="155" cy="205" r="2.4" fill="#000"/>
      <path d="M102,218 Q150,256 198,218 Q192,244 150,254 Q108,244 102,218 Z" fill="#2a0006" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
      <g fill="#fff8ec" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
        <path d="${fangL}"/><path d="${mirror(fangL)}"/>
        <path d="M140,236 L144,246 L148,238 Z"/><path d="M152,238 L156,246 L160,236 Z"/>
      </g>
      <g class="b-chain">${chain(104, 268, 104, 276, 0, 1)}${chain(196, 268, 196, 276, 0, 1)}${bell(104, 283)}${bell(196, 283)}</g>
      <g class="b-chain-broken">${chain(104, 268, 99, 275, 0, 1)}${chain(196, 268, 201, 275, 0, 1)}</g>
      <g fill="url(#g-fur-${uid})" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"><path d="${fistBack}"/><path d="${mirror(fistBack)}"/></g>
      <g class="b-bar">
        <rect x="14" y="256" width="272" height="14" rx="7" fill="url(#g-bar-${uid})" stroke="${INK}" stroke-width="4"/>
        <path d="M24,260 L276,260" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".85"/>
        <path class="b-slobber" d="M108,261 Q150,268 192,261" fill="none" stroke="#dff4ff" stroke-width="3.5" stroke-linecap="round"/>
      </g>
      <g fill="url(#g-fur-${uid})" stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="${fingers}"/><path d="${mirror(fingers)}"/></g>
      <path d="${knuckles} ${mirror(knuckles)}" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
      <path d="${claws} ${mirror(claws)}" fill="#efe3c8" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path class="b-drip" d="M122,271 C118,279 118,284 122,286 C126,284 126,279 122,271 Z" fill="#bfefff" stroke="${INK}" stroke-width="2.5"/>
      <g class="b-tongue">
        <path d="M138,238 C132,264 128,286 144,298 C152,303 162,296 160,282 C158,264 168,252 162,238 Z" fill="#e8263f" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M150,246 C148,262 146,276 150,288" fill="none" stroke="#8a0f22" stroke-width="3" stroke-linecap="round"/>
      </g>
      <path class="b-sweat" d="M214,140 C208,152 208,160 214,164 C220,160 220,152 214,140 Z" fill="#7fe7ff" stroke="${INK}" stroke-width="3"/>
      <path class="b-flash" d="M150,112 C198,112 216,150 212,190 C208,232 184,262 150,268 C116,262 92,232 88,190 C84,150 102,112 150,112 Z" fill="#fff" opacity="0"/>
    </g>
    <g class="b-frost">${puff(118, 244, -40)}${puff(182, 244, 40)}${puff(150, 252, 0)}</g>
  </g>
</svg>`;
}
