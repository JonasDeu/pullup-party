// KRAMPUS, the Christmas devil: the Power Hour boss. He grips a pull-up bar under his chin and
// licks it; his chains and bells hang from the bar. Flinches on every hit and changes form every
// quarter of his HP: unchained at 75 % (the chains snap, frost breath), enraged at 50 % (on fire),
// Ur-Krampus at 25 % (a dark aura, a second pair of horns). K.O. at 0. Talks trash in a speech
// bubble. The same drawing is used by the trailer.

const CSS = `
.boss { overflow: visible; display: block; }
.boss .b-float { animation: boss-float 3.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.boss .b-body { transform-box: fill-box; transform-origin: center; }
.boss .b-tongue { transform-box: fill-box; transform-origin: 50% 0; animation: b-tongue 1.6s ease-in-out infinite; }
.boss .b-slobber { animation: b-shine 1.6s ease-in-out infinite; }
.boss .b-drip { transform-box: fill-box; transform-origin: center; animation: b-drool 2.4s ease-in infinite; }
.boss.ko .b-drip, .boss.ko .b-slobber { animation: none; opacity: 0; }
.boss .b-bell { transform-box: fill-box; transform-origin: 50% 0; animation: b-bell 1.1s ease-in-out infinite alternate; }
.boss .b-bell:nth-of-type(2n) { animation-delay: .4s; }
.boss .b-flames { opacity: 0; transition: opacity .4s; }
.boss.enraged .b-flames { opacity: 1; }
.boss .b-flame { animation: b-flame .22s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center bottom; }
.boss .b-flame:nth-child(2n) { animation-duration: .3s; }
.boss .b-crack { opacity: 0; transition: opacity .3s; }
.boss .b-sweat { opacity: 0; transition: opacity .3s; }
.boss.low .b-sweat { opacity: 1; animation: b-drip 1.2s ease-in infinite; }
.boss .b-ko { opacity: 0; }
.boss .gb0, .boss .gb1, .boss .gb2 { transition: stop-color .6s; }
.boss.form2 .gb0 { stop-color: #b8e8ff; } .boss.form2 .gb1 { stop-color: #3d6a8a; } .boss.form2 .gb2 { stop-color: #0d1b2a; }
.boss.form3 .gb0 { stop-color: #ffb066; } .boss.form3 .gb1 { stop-color: #b8261a; } .boss.form3 .gb2 { stop-color: #2a0408; }
.boss.form4 .gb0 { stop-color: #8a5cff; } .boss.form4 .gb1 { stop-color: #1a0838; } .boss.form4 .gb2 { stop-color: #000000; }
.boss .b-chain-broken, .boss .b-frost, .boss .b-void, .boss .b-horns2 { opacity: 0; transition: opacity .5s; }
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
.boss-wrap { position: relative; }
.boss.mutating { animation: b-mutate 1.3s cubic-bezier(.3, 1.6, .5, 1); }
.b-say { position: absolute; left: 50%; bottom: 96%; transform: translateX(-50%); z-index: 3; width: max-content; max-width: 150%;
  padding: .45em .8em .4em; border-radius: .7em; background: #fff8ec; color: #05030a; border: .14em solid #05030a; box-shadow: 0 .2em 0 #05030a;
  font-family: var(--f-display, Impact, sans-serif); line-height: 1.05; text-align: center; animation: b-say-in .35s cubic-bezier(.2, 1.6, .4, 1) both; }
.b-say::after { content: ''; position: absolute; left: 50%; top: 100%; transform: translateX(-50%); border: .55em solid transparent; border-top: .7em solid #05030a; }
.b-say.out { animation: b-say-out .3s ease-in both; }
.b-say.hurt { background: #ffd0da; }
.boss.ko .b-ko { opacity: 1; }
.boss.ko .b-eye-live { opacity: 0; }
.boss.ko .b-tongue { animation: none; transform: rotate(18deg) scaleY(1.15); }
@keyframes boss-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-9px); } }
@keyframes b-flame { from { transform: scaleY(.8) scaleX(1.05); } to { transform: scaleY(1.18) scaleX(.95); } }
@keyframes b-drip { 0% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(26px); opacity: 0; } }
@keyframes b-mutate { 0% { transform: scale(1); } 20% { transform: scale(1.22, .82); } 40% { transform: scale(.86, 1.18) rotate(-5deg); } 60% { transform: scale(1.12) rotate(4deg); } 100% { transform: scale(1); } }
@keyframes b-void { 0%, 100% { transform: scale(1); opacity: .55; } 50% { transform: scale(1.05); opacity: 1; } }
@keyframes b-tongue { 0%, 100% { transform: rotate(-13deg); } 50% { transform: rotate(13deg) scaleY(1.05); } }
@keyframes b-shine { 0%, 100% { opacity: .25; } 50% { opacity: .9; } }
@keyframes b-drool { 0%, 35% { transform: translateY(0) scale(.4); opacity: 0; } 45% { opacity: 1; transform: translateY(0) scale(1); } 100% { transform: translateY(22px) scale(.8); opacity: 0; } }
@keyframes b-bell { from { transform: rotate(-14deg); } to { transform: rotate(14deg); } }
@keyframes b-puff { 0% { transform: translate(0, 0) scale(.4); opacity: 0; } 20% { opacity: .9; } 100% { transform: translate(var(--dx, 30px), 20px) scale(1.6); opacity: 0; } }
@keyframes b-say-in { from { transform: translateX(-50%) scale(.3); opacity: 0; } to { transform: translateX(-50%) scale(1); opacity: 1; } }
@keyframes b-say-out { to { transform: translateX(-50%) scale(.6); opacity: 0; } }
`;

let cssDone = false;
let instances = 0;

// Krampus' form: 1 above 75 % HP, 2 above 50 %, 3 above 25 %, 4 below, 5 = K.O. (bonus stage).
export function bossPhase(b) {
  if (b.ko) return 5;
  const frac = b.hpLeft / Math.max(1, b.goal);
  return frac > 0.75 ? 1 : frac > 0.5 ? 2 : frac > 0.25 ? 3 : 4;
}

// Each form: its name, what the screens call it, its color (the lights use the same), what the
// announcer says and what Krampus shouts.
export const FORMS = {
  1: { name: 'KRAMPUS', title: 'The Christmas Devil', tag: 'Full power', color: '#e8263f' },
  2: { name: 'KRAMPUS UNCHAINED', title: 'Form 2', tag: 'Form 2 · unchained', color: '#8fd8ff', say: 'Krampus broke his chains! Krampus Unchained!', taunt: 'NO CHAIN CAN HOLD ME!' },
  3: { name: 'ENRAGED KRAMPUS', title: 'Form 3', tag: 'Form 3 · enraged', color: '#ff7a1a', say: 'Krampus is on fire! Enraged Krampus!', taunt: 'NOW I AM ANGRY!' },
  4: { name: 'UR-KRAMPUS', title: 'Final form', tag: 'Final form', color: '#9b5cff', say: 'Final form! Ur-Krampus! Finish him!', taunt: 'Not before Christmas!' },
  5: { name: 'KRAMPUS', title: 'K.O.', tag: 'K.O. · bonus stage', color: '#ffcc33' },
};

// What Krampus says. Picked at random from the list for the moment.
export const TAUNTS = {
  start: ['Who has been naughty?', 'Into the sack with all of you!', 'I smell lazy lats.'],
  idle: { 1: ['My sack has room for everyone.', 'I never get tired.', 'Is that all you have?', 'Naughty, naughty…'],
    2: ['Lucky hits.', 'You call that a pull-up?', 'You will pay for that!', 'I felt nothing.'],
    3: ['NOW I AM ANGRY!', 'Enough!', 'I will drag you down!', 'Stop pulling!'],
    4: ['Not before Christmas!', 'Wait, let us talk!', 'I have a family!', 'Mercy!'] },
  empty: ['Tired already?', 'Nobody? Into the sack!', 'Tick, tock…', 'The bar is mine.', 'Go on, sit down.'],
  laugh: ['Ha! Ha! Ha!', 'Nobody? Pathetic!', 'Too slow!', 'Mua-ha-ha!'],
  combo: ['Who IS that?!', 'Stop it!', 'That actually hurts!', 'Ow ow ow!', 'My horns!'],
  phase: { 2: 'NO CHAIN CAN HOLD ME!', 3: 'NOW I AM ANGRY!', 4: 'Not before Christmas!' },
  final5: ['Five minutes. Tick, tock.', 'Hold on, hold on…'],
  ko: ['NOOOOO!', 'Impossible!', 'This is not over!'],
  down: ['Ugh… my horns…', 'I will be back… next December.', 'Stop hitting me, I am down!', 'Fine. Go for the records.'],
};
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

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

// The SVG markup of Krampus. Exported so the trailer and other pages can draw him without the
// game logic. ids get a suffix so several copies can live on one page.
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
  <g transform="translate(7.5 4) scale(.95)">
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
  </g>
</svg>`;
}

export class Boss {
  constructor(container) {
    if (!cssDone) {
      const st = document.createElement('style');
      st.textContent = CSS;
      document.head.append(st);
      cssDone = true;
    }
    const wrap = document.createElement('div');
    wrap.className = 'boss-wrap';
    // Gradient ids must be unique per copy: Chrome cannot paint a gradient that lives in a hidden copy.
    wrap.innerHTML = krampusSvg(`b${++instances}`);
    this.finish(container, wrap);
  }

  finish(container, wrap) {
    container.append(wrap);
    this.wrap = wrap;
    this.svg = wrap.querySelector('svg');
    this.body = wrap.querySelector('.b-body');
    this.flashEl = wrap.querySelector('.b-flash');
    this.rageEl = wrap.querySelector('.b-rage');
    this.cracks = [...wrap.querySelectorAll('.b-crack')];
    this.frac = 1;
    this.bubble = null;
    this.form = null;
    this.setForm(1);
  }

  // Follows the fight state from the server.
  sync(b) {
    const bonus = b.ko;
    const frac = b.hpLeft / Math.max(1, b.goal);
    this.setHp(bonus ? 0 : frac);
    if (!this.mutatingTo) this.setForm(bossPhase(b));
    this.ko(bonus);
  }

  // The look of a form (1 to 4; 5 = K.O. keeps the last one). Enraged Krampus is on fire.
  setForm(n) {
    const form = Math.min(4, Math.max(1, n));
    if (this.form === form) return;
    this.form = form;
    for (let i = 1; i <= 4; i++) this.svg.classList.toggle(`form${i}`, i === form);
    this.enrage(form === 3);
  }

  // The change itself: Krampus bulges and wobbles, and halfway through it is the new form.
  mutate(n) {
    this.mutatingTo = n;
    this.svg.classList.remove('mutating');
    void this.svg.getBoundingClientRect();
    this.svg.classList.add('mutating');
    this.flashEl.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration: 1300, easing: 'ease-out' });
    setTimeout(() => { this.mutatingTo = null; this.setForm(n); }, 450);
  }

  // A speech bubble above the boss. cls: hurt tints it.
  say(text, { ms = 3600, cls = '' } = {}) {
    this.bubble?.remove();
    const el = document.createElement('div');
    el.className = `b-say${cls ? ` ${cls}` : ''}`;
    el.textContent = text;
    el.style.fontSize = `${Math.max(14, this.wrap.clientWidth * 0.085)}px`;
    this.wrap.append(el);
    this.bubble = el;
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { el.remove(); if (this.bubble === el) this.bubble = null; }, 300);
    }, ms);
  }

  setHp(frac) {
    this.frac = frac;
    this.cracks.forEach((c, i) => { c.style.opacity = frac < 0.75 - i * 0.25 ? 1 : 0; });
    this.svg.classList.toggle('low', frac < 0.25 && frac > 0);
  }

  // Flames (Enraged Krampus).
  enrage(on) {
    if (this.isEnraged === on) return;
    this.isEnraged = on;
    this.svg.classList.toggle('enraged', on);
    this.rageEl.style.transition = 'opacity .5s';
    this.rageEl.style.opacity = on ? 0.5 : 0;
  }

  hit(power = 1) {
    this.flashEl.animate?.([{ opacity: 0.85 }, { opacity: 0 }], { duration: 160, easing: 'ease-out' });
    const k = 1 + 0.05 * power;
    this.body.animate?.([
      { transform: `translate(${-6 * power}px, 2px) scale(${k}, ${2 - k})` },
      { transform: `translate(${5 * power}px, -2px) scale(${2 - k}, ${k})` },
      { transform: 'none' },
    ], { duration: 220, easing: 'ease-out' });
  }

  ko(on = true) {
    if (this.isKo === on) return;
    this.isKo = on;
    this.svg.classList.toggle('ko', on);
    if (on) {
      this.svg.animate?.([
        { transform: 'rotate(0) scale(1)' }, { transform: 'rotate(-14deg) scale(1.1)' }, { transform: 'rotate(10deg) scale(.95)' }, { transform: 'rotate(-4deg) scale(1)' },
      ], { duration: 900, easing: 'ease-out' });
    }
  }

  reset() {
    this.ko(false);
    this.mutatingTo = null;
    this.setForm(1);
    this.enrage(false);
    this.setHp(1);
  }
}

// Krampus as a still picture (no game logic): a data URL for <img>, for the takeovers and pages.
export function krampusImage(form = 1, { ko = false } = {}) {
  const cls = `boss form${form}${form === 3 ? ' enraged' : ''}${ko ? ' ko' : ''}`;
  const svg = krampusSvg(`img${form}`)
    .replace('<svg class="boss"', `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg"`)
    .replace('<defs>', `<style>${CSS.replace(/\.b-say[\s\S]*?\n(?=\.boss\.ko \.b-ko)/, '')}</style><defs>`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
