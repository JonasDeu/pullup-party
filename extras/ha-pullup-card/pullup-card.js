/*
 * Pull-up Club – Klimmzüge zählen und jeden Monat zusammen einen Gipfel erklimmen.
 * Die Monatsversion des Party-Spiels „Vulgar Display of (Pullup) Power“ (Desktop\Pullup).
 *
 * Daten: todo.pull_ups (Lokale To-do-Liste) ist die einzige Quelle, alle Einträge sind abgehakt.
 *   Spieler:  Titel "Spieler · Alex"
 *             Beschreibung  PULLUP {"k":"p","id":"…","n":"Alex","c":"#22d8ff","f":"data:image/jpeg…","at":…}
 *   Monat:    Titel "Alex · Oktober 2026 · 124 Klimmzüge"
 *             Beschreibung  PULLUP {"k":"m","p":"<Spieler-id>","n":"Alex","m":"2026-10","s":[[Tag,Wdh,Minute],…]}
 * Pro Spieler und Monat ein Eintrag, jeder Satz hängt dort an. Minute = Uhrzeit in Minuten
 * seit Mitternacht (null bei Sätzen, die für gestern nachgetragen wurden).
 * Einen Spieler im To-do-Panel zu löschen nimmt ihn aus dem Spiel, seine Klimmzüge bleiben in der Statistik.
 *
 * Bedienung: Gesicht antippen = 1 Klimmzug, nach 6 s Pause ist der Satz gespeichert.
 * „+ Satz“ trägt einen Satz von woanders nach. Neue Spieler: Name, Farbe, Foto.
 * Die Live-Kamera gibt es nur über https (oder localhost). Über http öffnet „Foto machen“
 * die Kamera-App des Geräts.
 */
const PU_VERSION = "1.0.0";

const PREFIX = "PULLUP ";
const SET_GAP_MS = 6000;
const UNDO_MS = 8000;
const PENDING_MS = 15000;
const M_PER_REP = 0.55;
const FACE_PX = 200;
// Level L braucht LEVEL_STEP·(L−1)·L/2 Klimmzüge insgesamt: die ersten Level kommen schnell.
const LEVEL_STEP = 5;

const PALETTE = ["#ff2d55", "#ff7a1a", "#ffd23a", "#a6ff3d", "#22e57f", "#22d8ff", "#3f7bff", "#8f5bff", "#ff4fd8", "#ff99c2", "#00ffd5", "#f2f2f2"];
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const QUICK = [1, 2, 3, 5, 8, 10, 12, 15, 20];

// Die Klettertour wie auf der Party: jeder Klimmzug hebt das Team 0,55 m.
// Jeden Monat geht es wieder unten los.
const LANDMARKS = [
    ["fridge", "Der Kühlschrank", 1.8],
    ["giraffe", "Eine Giraffe", 5.5],
    ["gym", "Die Kletterhallen-Wand", 15],
    ["gate", "Brandenburger Tor", 26],
    ["pisa", "Schiefer Turm von Pisa", 56],
    ["liberty", "Freiheitsstatue", 93],
    ["pyramid", "Cheops-Pyramide", 139],
    ["dom", "Kölner Dom", 157],
    ["maintower", "Main Tower Frankfurt", 200],
    ["bungee", "Macau Tower (Bungee)", 233],
    ["messeturm", "Messeturm Frankfurt", 257],
    ["olympia", "Olympiaturm München", 291],
    ["eiffel", "Eiffelturm", 330],
    ["tvtower", "Berliner Fernsehturm", 368],
    ["sugarloaf", "Zuckerhut, Rio", 396],
    ["empire", "Empire State Building", 443],
    ["taipei", "Taipei 101", 508],
    ["cntower", "CN Tower", 553],
    ["preikestolen", "Preikestolen", 604],
    ["skytree", "Tokyo Skytree", 634],
    ["merdeka", "Merdeka 118", 679],
    ["clouds", "Die Wolken", 750],
    ["burj", "Burj Khalifa", 828],
    ["elcap", "El Capitan", 914],
    ["angel", "Salto Ángel", 979],
    ["table", "Tafelberg", 1085],
    ["vesuvius", "Vesuv", 1281],
    ["eiger", "Eiger-Nordwand", 1800],
    ["zugspitze", "Zugspitze", 2962],
].map(([id, name, m]) => ({id, name, m, reps: Math.ceil(m / M_PER_REP - 1e-9)}));

const LEVEL_TITLES = [
    [1, "Couch-Kartoffel"], [2, "Türrahmen-Baumler"], [3, "Stangen-Fliege"], [4, "Griff-Grünschnabel"],
    [5, "Lat-Lehrling"], [6, "Kreide-Schnüffler"], [7, "Kinn-Kontrolleur"], [8, "Wiederholungs-Räuber"],
    [9, "Bizeps-Bandit"], [10, "Schwerkraft-Zweifler"], [12, "Lat-Lord"], [14, "Klimmzug-Paladin"],
    [16, "Türrahmen-Dämon"], [18, "Crimp-Overlord"], [20, "Albtraum der Schwerkraft"],
    [23, "Vulgärer Kraftprotz"], [26, "Stangen-Legende"], [30, "Pure Power"],
];
const levelFor = total => Math.floor((1 + Math.sqrt(1 + (8 * total) / LEVEL_STEP)) / 2);
const repsForLevel = L => (LEVEL_STEP * (L - 1) * L) / 2;
function levelTitle(L) {
    let t = LEVEL_TITLES[0][1];
    for (const [l, name] of LEVEL_TITLES) if (L >= l) t = name;
    return t;
}

// Abzeichen gelten pro Monat. Die meisten schafft jeder, der dranbleibt, egal wie stark.
const BADGES = [
    {id: "hello", icon: "👋", name: "Hallo Schwerkraft", desc: "Erster Klimmzug im Monat", ok: s => s.total >= 1},
    {id: "ten", icon: "🔟", name: "Zehner", desc: "10 Klimmzüge im Monat", ok: s => s.total >= 10},
    {id: "pb", icon: "🏆", name: "Highscore", desc: "Eigenen Bestwert geknackt", ok: s => s.pbs >= 1},
    {id: "regular", icon: "📅", name: "Stammgast", desc: "An 5 Tagen dabei", ok: s => s.days >= 5},
    {id: "early", icon: "🌅", name: "Frühaufsteher", desc: "Ein Satz vor 8 Uhr", ok: s => s.early},
    {id: "night", icon: "🦉", name: "Nachteule", desc: "Ein Satz nach 22 Uhr", ok: s => s.night},
    {id: "fifty", icon: "⭐", name: "Fünfziger", desc: "50 Klimmzüge im Monat", ok: s => s.total >= 50},
    {id: "streak", icon: "🔥", name: "Dauerbrenner", desc: "An 12 Tagen dabei", ok: s => s.days >= 12},
    {id: "double", icon: "💪", name: "Zweistellig", desc: "Ein Satz mit 10 oder mehr", ok: s => s.best >= 10},
    {id: "hundred", icon: "💯", name: "Hunderter", desc: "100 Klimmzüge im Monat", ok: s => s.total >= 100},
];

// Zeichnungen der Gipfel aus der Party (public/shared/climbart.js): Umriss in einer 100 × 200-Box,
// Boden unten. d = Umriss, x = Details, top = Gipfelfahne, c = Leuchtfarbe, w = Breite für die Köpfe.
const ART = {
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
  taipei: {
    c: '#7dffb0', top: [50, 3], w: 20,
    d: 'M36 200 L38 172 L36 172 ' + Array.from({ length: 8 }, (_, i) => { const y = 172 - i * 15; return `L39 ${y - 15} L35 ${y - 15}`; }).join(' ')
      + ' L41 52 L44 46 L47 46 L49.5 3 L50.5 3 L53 46 L56 46 L59 52 '
      + Array.from({ length: 8 }, (_, i) => { const y = 52 + i * 15; return `L65 ${y + 15} L61 ${y + 15}`; }).join(' ') + ' L62 172 L64 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55">' + Array.from({ length: 8 }, (_, i) => `<path d="M38 ${67 + i * 15} H62"/>`).join('') + '<path d="M50 52 V196"/></g>',
  },
  cntower: {
    c: '#ff6b8a', top: [50, 2], w: 16,
    d: 'M40 200 L46 120 L47 80 Q37 78 37 72 Q37 66 47 64 L48 46 L49.5 44 L49.5 2 L50.5 2 L50.5 44 L52 46 L53 64 Q63 66 63 72 Q63 78 53 80 L54 120 L60 200 Z',
    x: '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".7"><path d="M38 72 H62 M47 52 H53 M44 160 L50 120 L56 160"/></g>',
  },
  skytree: {
    c: '#9fd7ff', top: [50, 2], w: 18,
    d: 'M30 200 L40 140 L45 92 Q38 90 38 86 Q38 82 46 80 L47 66 Q42 64 42 61 Q42 58 48 57 L49.5 40 L49.5 2 L50.5 2 L50.5 40 L52 57 Q58 58 58 61 Q58 64 53 66 L54 80 Q62 82 62 86 Q62 90 55 92 L60 140 L70 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55">'
      + Array.from({ length: 10 }, (_, i) => { const y = 100 + i * 10; const k = 5 + (y - 92) / 108 * 15; return `<path d="M${50 - k} ${y} L${50 + k} ${y + 10} M${50 + k} ${y} L${50 - k} ${y + 10}"/>`; }).join('') + '</g>',
  },
  merdeka: {
    c: '#ffe07a', top: [50, 2], w: 20,
    d: 'M32 200 L36 90 L42 66 L48 48 L49.5 2 L50.5 2 L52 48 L58 66 L64 90 L68 200 Z',
    x: '<g stroke="currentColor" stroke-width=".6" fill="none" opacity=".55">'
      + Array.from({ length: 8 }, (_, i) => { const y = 80 + i * 15; return `<path d="M${34 + i * .3} ${y} L50 ${y + 8} L${66 - i * .3} ${y}"/>`; }).join('') + '</g>',
  },
  clouds: {
    c: '#e6f3ff', top: [56, 30], w: 40,
    d: 'M10 82 Q8 66 24 64 Q28 44 48 48 Q58 30 74 42 Q92 42 90 60 Q100 70 88 82 Z M18 150 Q14 136 30 134 Q38 118 54 126 Q66 116 76 128 Q92 130 86 150 Z',
    x: '<g stroke="currentColor" stroke-width=".8" fill="none" opacity=".5"><path d="M4 190 Q30 182 50 190 T96 190 M20 110 Q34 104 46 110"/></g>',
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
  table: {
    c: '#ffd08a', top: [48, 78], w: 40,
    d: 'M0 200 L8 160 L16 104 L26 82 L74 78 L84 96 L92 150 L100 200 Z',
    x: '<g stroke="currentColor" stroke-width=".7" fill="none" opacity=".5"><path d="M26 84 Q50 92 74 82 M30 120 L34 196 M60 110 L64 196"/></g>'
      + '<path d="M22 80 Q50 66 80 78" stroke="#ffffff" stroke-width="3" fill="none" opacity=".6"/>',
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
// Zusätzlich zur Party: die kleinen Gipfel am Monatsanfang und ein paar Berge.
Object.assign(ART, {
  fridge: {
    c: '#cfe8ff', top: [50, 40], w: 16,
    d: 'M30 200 L30 44 Q30 40 34 40 L66 40 Q70 40 70 44 L70 200 Z',
    x: '<g stroke="currentColor" stroke-width="1.4" fill="none" opacity=".75"><path d="M30 96 H70"/><path d="M63 54 V80 M63 108 V146"/></g>',
  },
  giraffe: {
    c: '#ffd27a', top: [74, 22], w: 18,
    d: 'M24 200 L26 152 Q20 140 24 126 Q30 114 44 116 L62 114 L64 70 L66 40 L68 30 Q70 22 78 24 L86 28 Q88 32 84 34 L76 36 L74 70 L74 116 Q82 122 80 140 L78 152 L80 200 L74 200 L72 158 L64 156 L62 200 L56 200 L56 156 L36 156 L34 200 L30 200 Z',
    x: '<g fill="currentColor" opacity=".55"><circle cx="34" cy="132" r="4"/><circle cx="48" cy="126" r="3.5"/><circle cx="60" cy="136" r="4"/><circle cx="69" cy="90" r="3"/><circle cx="70" cy="60" r="2.6"/><circle cx="44" cy="144" r="3"/></g>'
      + '<path d="M72 24 L71 16 M77 23 L78 15" stroke="currentColor" stroke-width="1.6"/>',
  },
  gym: {
    c: '#9df3ff', top: [74, 18], w: 22,
    d: 'M22 200 L22 70 L44 40 L72 18 L80 18 L80 200 Z',
    x: '<g fill="currentColor" opacity=".85">'
      + [[34, 180, 2.6], [52, 164, 3], [38, 140, 2.4], [60, 122, 3.2], [44, 100, 2.6], [64, 84, 2.4], [54, 62, 3], [70, 44, 2.6], [74, 28, 2.2]]
        .map(([x, y, r]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>').join('') + '</g>',
  },
  gate: {
    c: '#ffe9b0', top: [50, 62], w: 40,
    d: 'M4 200 L4 100 L2 100 L2 88 L36 88 L40 76 L60 76 L64 88 L98 88 L98 100 L96 100 L96 200 Z M44 76 L46 66 L50 62 L54 66 L56 76 Z',
    x: '<g fill="#0b0714" opacity=".9">' + [10, 27.2, 44.4, 61.6, 78.8].map((x) => '<rect x="' + x + '" y="104" width="11.2" height="96"/>').join('') + '</g>'
      + '<path d="M2 94 H98" stroke="currentColor" stroke-width=".8" opacity=".6"/>',
  },
  sugarloaf: {
    c: '#a6ffcf', top: [58, 40], w: 34,
    d: 'M0 200 L10 170 Q24 150 30 120 Q36 60 58 40 Q78 34 84 80 Q88 130 100 200 Z',
    x: '<path d="M14 168 L58 40" stroke="currentColor" stroke-width=".7" stroke-dasharray="2 2" opacity=".7"/>',
  },
  preikestolen: {
    c: '#bfe8c8', top: [30, 66], w: 30,
    d: 'M0 200 L0 70 L22 66 L74 64 L78 70 L66 84 L60 112 L64 200 Z',
    x: '<g stroke="currentColor" fill="none" opacity=".5"><path d="M66 84 L60 112 L64 200" stroke-width=".8"/><path d="M0 120 L40 116 M0 160 L50 150" stroke-width=".6"/></g>',
  },
});

// Fehlende Zeichnungen: ähnliche Türme leihen sich eine, der Rest wird ein Berg.
const artFor = id => ART[id] || ({bungee: ART.cntower, olympia: ART.tvtower})[id] || MOUNTAIN;

// ---------------------------------------------------------------- Helfer

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[c]);
const pad = n => String(n).padStart(2, "0");
const fmt = n => Math.round(n).toLocaleString("de-DE");
const meters = reps => (reps * M_PER_REP).toLocaleString("de-DE", {maximumFractionDigits: reps * M_PER_REP < 100 ? 1 : 0});
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const monthIdx = m => +m.slice(5, 7) - 1;
const monthName = m => MONTHS[monthIdx(m)];
const monthLabel = m => `${monthName(m)} ${m.slice(0, 4)}`;
const shiftMonth = (m, k) => {
    const d = new Date(+m.slice(0, 4), monthIdx(m) + k, 1);
    return monthKey(d);
};
const daysIn = m => new Date(+m.slice(0, 4), monthIdx(m) + 1, 0).getDate();
const reps = n => `${fmt(n)} ${n === 1 ? "Klimmzug" : "Klimmzüge"}`;
const isColor = c => /^#[0-9a-f]{6}$/i.test(c || "");

function monthSummary(name, m, total) {
    return `${name} · ${monthLabel(m)} · ${reps(total)}`;
}

function newId() {
    return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Pixelmonster für Spieler ohne Foto (wie auf der Party)
function monster(seed, color) {
    let h = 2166136261;
    for (const ch of String(seed)) {
        h ^= ch.charCodeAt(0);
        h = Math.imul(h, 16777619) >>> 0;
    }
    const rnd = () => {
        h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
        return h / 4294967296;
    };
    const cells = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
        if (rnd() > 0.52 || (y > 1 && y < 6 && x === 3)) cells.push([x, y], [7 - x, y]);
    }
    const px = cells.map(([x, y]) => `<rect x="${x + 2}" y="${y + 2}" width="1" height="1"/>`).join("");
    const eyeY = 4 + Math.floor(rnd() * 2);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" shape-rendering="crispEdges">`
        + `<rect width="12" height="12" fill="#141020"/><g fill="${color}">${px}</g>`
        + `<rect x="4" y="${eyeY}" width="1" height="1" fill="#fff"/><rect x="7" y="${eyeY}" width="1" height="1" fill="#fff"/></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const faceOf = p => (p && p.f) || monster(p ? p.id : "?", p && isColor(p.c) ? p.c : "#b3a5d3");

function loadFonts() {
    if (document.getElementById("pullup-fonts")) return;
    const l = document.createElement("link");
    l.id = "pullup-fonts";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Bungee&display=swap";
    document.head.appendChild(l);
}

// ---------------------------------------------------------------- Ton

const Sound = {
    ctx: null,
    on: (() => {
        try { return localStorage.getItem("pullup-sound") !== "0"; } catch (e) { return true; }
    })(),
    set(on) {
        this.on = on;
        try { localStorage.setItem("pullup-sound", on ? "1" : "0"); } catch (e) { /* egal */ }
    },
    _ctx() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            this.ctx = new AC();
        }
        if (this.ctx.state === "suspended") this.ctx.resume();
        return this.ctx;
    },
    tone(freq, at, dur, type = "square", vol = 0.05) {
        const ctx = this._ctx();
        if (!ctx) return;
        const t = ctx.currentTime + at;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + dur + 0.02);
    },
    play(kind, n = 1) {
        if (!this.on) return;
        try {
            if (kind === "tap") this.tone(300 + Math.min(n, 30) * 24, 0, 0.09, "square", 0.04);
            else if (kind === "minus") this.tone(220, 0, 0.12, "triangle", 0.05);
            else if (kind === "done") [523, 659, 784].forEach((f, i) => this.tone(f, i * 0.07, 0.22, "triangle", 0.06));
            else if (kind === "pb") [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, i * 0.09, 0.25, "square", 0.045));
            else if (kind === "peak") [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, i * 0.11, 0.4, "sawtooth", 0.035));
            else if (kind === "badge") [880, 1175].forEach((f, i) => this.tone(f, i * 0.08, 0.18, "triangle", 0.05));
        } catch (e) { /* kein Ton, kein Problem */ }
    },
};

// ---------------------------------------------------------------- Daten

// Aus den To-do-Einträgen: Spieler, Monate und alles, was daraus folgt.
function buildModel(items, now) {
    const players = [];
    const months = new Map(); // "2026-10" → Map(pid → {uids, sets, name})
    for (const it of items) {
        const d = it.description || "";
        if (!d.startsWith(PREFIX)) continue;
        let j;
        try { j = JSON.parse(d.slice(PREFIX.length)); } catch (e) { continue; }
        if (!j || typeof j !== "object") continue;
        if (j.k === "p" && j.id && j.n) {
            if (players.some(p => p.id === j.id)) continue;
            players.push({id: String(j.id), n: String(j.n), c: isColor(j.c) ? j.c : PALETTE[0], f: typeof j.f === "string" && j.f.startsWith("data:image/") ? j.f : "", at: +j.at || 0, uid: it.uid});
        } else if (j.k === "m" && j.p && /^\d{4}-\d{2}$/.test(j.m)) {
            let mm = months.get(j.m);
            if (!mm) months.set(j.m, mm = new Map());
            let pe = mm.get(j.p);
            if (!pe) mm.set(j.p, pe = {uids: [], sets: [], name: String(j.n || "?")});
            pe.uids.push(it.uid);
            for (const s of Array.isArray(j.s) ? j.s : []) {
                if (!Array.isArray(s)) continue;
                const day = Math.round(+s[0]), n = Math.round(+s[1]);
                if (!(day >= 1 && day <= 31 && n >= 1 && n <= 999)) continue;
                pe.sets.push([day, n, s[2] == null || s[2] === "" ? null : Math.round(+s[2])]);
            }
        }
    }
    players.sort((a, b) => a.at - b.at || a.n.localeCompare(b.n));
    const byId = new Map(players.map(p => [p.id, p]));

    // Alle Sätze eines Spielers der Reihe nach: Bestwerte, Highscores, Summen
    const all = new Map(); // pid → {total, best, bestAt}
    const keys = [...months.keys()].sort();
    for (const m of keys) {
        for (const [pid, pe] of months.get(m)) {
            let st = all.get(pid);
            if (!st) all.set(pid, st = {total: 0, best: 0, bestAt: null, months: 0});
            st.months += 1;
            pe.chron = pe.sets.map((s, i) => ({day: s[0], n: s[1], min: s[2], i}))
                .sort((a, b) => a.day - b.day || (a.min ?? 720) - (b.min ?? 720) || a.i - b.i);
            for (const s of pe.chron) {
                s.pb = st.best >= 1 && s.n > st.best;
                s.before = st.best;
                if (s.n > st.best) {
                    st.best = s.n;
                    st.bestAt = {m, day: s.day};
                }
                st.total += s.n;
            }
        }
    }

    const cur = monthKey(now);
    const today = now.getDate();
    const M = {
        players, byId, months, keys, all, cur, today, now,
        name: pid => (byId.get(pid) || {}).n || nameIn(pid),
        entry: (m, pid) => (months.get(m) || new Map()).get(pid) || null,
        team(m, upToDay = 99) {
            let t = 0;
            for (const pe of (months.get(m) || new Map()).values()) for (const s of pe.sets) if (s[0] <= upToDay) t += s[1];
            return t;
        },
        stats(m, pid) {
            const pe = M.entry(m, pid);
            const s = {total: 0, sets: 0, days: 0, best: 0, today: 0, pbs: 0, early: false, night: false};
            if (!pe) return s;
            const days = new Set();
            for (const x of pe.chron) {
                s.total += x.n;
                s.sets += 1;
                days.add(x.day);
                if (x.n > s.best) s.best = x.n;
                if (x.pb) s.pbs += 1;
                if (x.min != null && x.min < 8 * 60) s.early = true;
                if (x.min != null && x.min >= 22 * 60) s.night = true;
                if (m === cur && x.day === today) s.today += x.n;
            }
            s.days = days.size;
            return s;
        },
        badges(m, pid) {
            const s = M.stats(m, pid);
            return BADGES.filter(b => b.ok(s)).map(b => b.id);
        },
        // Wer im Monat dabei war (auch entfernte Spieler), nach Klimmzügen
        crew(m) {
            const out = [];
            for (const [pid, pe] of months.get(m) || new Map()) {
                const n = pe.sets.reduce((a, s) => a + s[1], 0);
                if (n > 0) out.push({pid, n, p: byId.get(pid) || {id: pid, n: pe.name, c: "#74679a", f: ""}});
            }
            return out.sort((a, b) => b.n - a.n);
        },
    };
    function nameIn(pid) {
        for (const mm of months.values()) if (mm.has(pid)) return mm.get(pid).name;
        return "?";
    }
    return M;
}

function climbState(total) {
    const reached = LANDMARKS.filter(l => l.reps <= total);
    const next = LANDMARKS.find(l => l.reps > total) || null;
    return {reached, last: reached[reached.length - 1] || null, next};
}

// Zeichnung eines Gipfels, bis zur Höhe des Teams gefüllt
function artSvg(lm, frac, uid) {
    const art = artFor(lm.id);
    const top = art.top[1];
    const f = Math.max(0, Math.min(1, frac));
    const y = 200 - f * (200 - top);
    const tilt = art.tilt ? ` transform="rotate(${art.tilt} 50 200)"` : "";
    const [fx, fy] = art.top;
    const flag = f >= 1
        ? `<path d="M${fx} ${fy} v-16" stroke="#fff4e6" stroke-width="1.6"/><path d="M${fx} ${fy - 16} l12 4 -12 4 Z" fill="#ffcc33"/>`
        : `<path d="M${fx} ${fy} v-12" stroke="#fff4e6" stroke-width="1.2" opacity=".5"/><path d="M${fx} ${fy - 12} l9 3 -9 3 Z" fill="#fff4e6" opacity=".35"/>`;
    return `<svg class="art" viewBox="-10 -24 120 228" role="img" aria-label="${esc(lm.name)}">
        <defs>
            <clipPath id="fill-${uid}"><rect x="-30" y="${y.toFixed(1)}" width="160" height="${(240 - y).toFixed(1)}"/></clipPath>
            <linearGradient id="grad-${uid}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#ffe14d"/><stop offset=".55" stop-color="#ff8a1f"/><stop offset="1" stop-color="#ff2d55"/>
            </linearGradient>
        </defs>
        <g${tilt}>
            <path d="${art.d}" fill="rgba(255,255,255,.06)" stroke="${art.c}" stroke-width="1.1" stroke-linejoin="round"/>
            <g style="color:${art.c}" opacity=".45">${art.x}</g>
            <g clip-path="url(#fill-${uid})"><path d="${art.d}" fill="url(#grad-${uid})"/><g style="color:#fff4e6" opacity=".35">${art.x}</g></g>
            ${flag}
        </g>
        <path d="M-10 200 H110" stroke="#3d2b63" stroke-width="2"/>
        ${f > 0 && f < 1 ? `<path d="M-10 ${y.toFixed(1)} H110" stroke="#fff4e6" stroke-width=".7" stroke-dasharray="2 3" opacity=".7"/>` : ""}
    </svg>`;
}

// Position der Köpfe auf der Füllhöhe, in Prozent der Zeichnung
function ropeSpots(lm, frac, n) {
    const art = artFor(lm.id);
    const f = Math.max(0, Math.min(1, frac));
    const top = art.top[1];
    const y = 200 - f * (200 - top);
    const spread = Math.max(14, (art.w || 20) * (0.5 + 0.5 * (1 - f)));
    const out = [];
    for (let i = 0; i < n; i++) {
        const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
        const x = 50 + k * spread;
        const yy = y - (i % 2 ? 7 : 0);
        out.push([((x + 10) / 120) * 100, ((yy + 24) / 228) * 100]);
    }
    return out;
}

// ---------------------------------------------------------------- Bilder

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const max = 1600;
            const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement("canvas");
            c.width = Math.round(img.naturalWidth * k);
            c.height = Math.round(img.naturalHeight * k);
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            resolve(c);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Das Foto ließ sich nicht öffnen."));
        };
        img.src = url;
    });
}

function cropFace(src, f, size = FACE_PX) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.fillStyle = "#1c1231";
    g.fillRect(0, 0, size, size);
    g.drawImage(src, f.cx - f.r, f.cy - f.r, f.r * 2, f.r * 2, 0, 0, size, size);
    return c.toDataURL("image/jpeg", 0.82);
}

async function autoFrame(src) {
    let frame = {cx: src.width / 2, cy: src.height * 0.45, r: Math.min(src.width, src.height) * 0.3};
    if ("FaceDetector" in window) {
        try {
            const faces = await new window.FaceDetector({fastMode: true, maxDetectedFaces: 1}).detect(src);
            const b = faces[0] && faces[0].boundingBox;
            if (b) frame = {cx: b.x + b.width / 2, cy: b.y + b.height * 0.45, r: Math.max(b.width, b.height) * 0.8};
        } catch (e) { /* dann von Hand */ }
    }
    return frame;
}

// ---------------------------------------------------------------- Aussehen

const STYLE = `
:host { display: block; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
[hidden] { display: none !important; }
ha-card, .layer {
    --ink: #fff4e6; --dim: #b3a5d3; --mute: #74679a; --line: #3d2b63;
    --panel: #1c1231; --panel2: #261843; --bg: #0b0714;
    --gold: #ffcc33; --cyan: #39e6ff; --lime: #8dff4a; --hot: #ff2d55;
    --fire: linear-gradient(180deg, #ffe14d, #ff8a1f 55%, #ff2d55);
    --f-display: "Bungee", Impact, "Arial Black", sans-serif;
    --f-body: "Barlow Condensed", "Arial Narrow", system-ui, sans-serif;
    font-family: var(--f-body); font-weight: 600; color: var(--ink);
    -webkit-font-smoothing: antialiased;
}
ha-card {
    display: block;
    background:
        radial-gradient(900px 420px at 50% -12%, #32164f 0%, transparent 62%),
        radial-gradient(800px 420px at 50% 116%, #47102a 0%, transparent 60%),
        var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--ha-card-border-radius, 16px);
    overflow: hidden;
}
.pu { container-type: inline-size; padding: 16px; user-select: none; -webkit-user-select: none; }
.disp { font-family: var(--f-display); font-weight: 400; letter-spacing: .01em; line-height: .95; }
.fire { background: var(--fire); -webkit-background-clip: text; background-clip: text; color: transparent; }
.num { font-variant-numeric: tabular-nums; }

/* Kopf */
.top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.brand { flex: 1; min-width: 180px; }
.logo { font-family: var(--f-display); font-size: 30px; line-height: 1; letter-spacing: .02em; }
.logo span { background: var(--fire); -webkit-background-clip: text; background-clip: text; color: transparent; }
.sub { color: var(--dim); font-size: 17px; margin-top: 4px; letter-spacing: .02em; }
.tools { display: flex; gap: 8px; align-items: center; }
.btn {
    border: 2px solid var(--line); background: linear-gradient(180deg, var(--panel2), var(--panel));
    border-radius: 12px; padding: 9px 14px; font-size: 18px; font-weight: 700; letter-spacing: .02em;
    box-shadow: 0 3px 0 #05030a; transition: transform .08s;
}
.btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #05030a; }
.btn.go { border-color: #ff8a1f; background: linear-gradient(180deg, #ff8a1f, #ff2d55); color: #fff; text-shadow: 0 1px 0 #000; }
.btn.gold { border-color: #ffcc33; background: linear-gradient(180deg, #ffe14d, #ff9f1a); color: #2a1300; }
.btn.ghost { background: transparent; box-shadow: none; }
.btn.small { font-size: 15px; padding: 5px 10px; border-radius: 10px; }
.btn:disabled { opacity: .5; cursor: default; }
.icon-btn { width: 42px; height: 42px; padding: 0; display: grid; place-items: center; font-size: 20px; }

/* Rückblick */
.recap {
    display: flex; gap: 14px; align-items: center; padding: 12px 14px; margin-bottom: 14px;
    border: 2px solid var(--gold); border-radius: 14px;
    background: linear-gradient(90deg, rgba(255,204,51,.16), rgba(255,45,85,.10));
}
.recap .r-icon { font-size: 34px; }
.recap .r-txt { flex: 1; font-size: 18px; line-height: 1.25; }
.recap .r-txt b { color: var(--gold); }
.recap .r-x { background: none; border: 0; color: var(--dim); font-size: 22px; padding: 4px 8px; }

/* Aufbau */
.main { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
@container (min-width: 820px) {
    .main { grid-template-columns: minmax(0, 1fr) minmax(300px, 360px); align-items: start; }
    .main.solo { grid-template-columns: minmax(0, 1fr); }
}
.panel {
    border: 2px solid var(--line); border-radius: 16px; padding: 14px;
    background: linear-gradient(180deg, rgba(38,24,67,.92), rgba(28,18,49,.92));
}
.eyebrow { font-family: var(--f-display); font-size: 13px; color: var(--cyan); letter-spacing: .08em; text-transform: uppercase; }
.hint { color: var(--dim); font-size: 16px; margin: 8px 2px 0; }

/* Spieler */
.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
@container (min-width: 520px) { .grid { grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); } }
.tile {
    container-type: inline-size;
    position: relative; border-radius: 16px; padding: 12px 10px 10px; text-align: center;
    border: 2px solid color-mix(in srgb, var(--c) 45%, #3d2b63);
    background: linear-gradient(180deg, color-mix(in srgb, var(--c) 14%, #261843), #1c1231 70%);
    display: flex; flex-direction: column; align-items: center; gap: 4px;
}
.tile.live { border-color: var(--c); box-shadow: 0 0 0 2px var(--c), 0 0 26px color-mix(in srgb, var(--c) 55%, transparent); }
.more { position: absolute; top: 6px; right: 6px; width: 34px; height: 34px; border-radius: 10px; border: 0; background: rgba(255,255,255,.06); color: var(--dim); font-size: 20px; line-height: 1; }
.face {
    position: relative; width: min(132px, 74%); aspect-ratio: 1; border-radius: 50%; padding: 0; margin: 4px 0 2px;
    border: 4px solid #fff; background: #141020; box-shadow: 0 0 0 4px #05030a, 0 0 0 7px var(--c), 0 8px 18px rgba(0,0,0,.5);
    transition: transform .07s;
}
.face img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; pointer-events: none; }
.face:active { transform: scale(.94); }
.face.bump { animation: bump .18s ease-out; }
@keyframes bump { 0% { transform: scale(.9); } 60% { transform: scale(1.06); } 100% { transform: scale(1); } }
.livebadge {
    position: absolute; inset: -4px; border-radius: 50%; display: grid; place-items: center;
    background: radial-gradient(circle, rgba(11,7,20,.55) 0%, rgba(11,7,20,.72) 70%); pointer-events: none;
}
.livebadge b { font-family: var(--f-display); font-weight: 400; font-size: 54px; line-height: 1; background: var(--fire); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 2px 0 #000); }
.ring { position: absolute; inset: -12px; width: calc(100% + 24px); height: calc(100% + 24px); pointer-events: none; transform: rotate(-90deg); }
.ring circle { fill: none; stroke: var(--c); stroke-width: 5; stroke-linecap: round; stroke-dasharray: 100 100; }
.ring.run circle { animation: ring var(--gap) linear forwards; }
@keyframes ring { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
.plus1 { position: absolute; left: 50%; top: 10%; font-family: var(--f-display); font-size: 26px; color: var(--c); text-shadow: 0 2px 0 #000; pointer-events: none; animation: float .7s ease-out forwards; }
@keyframes float { from { opacity: 1; transform: translate(-50%, 0) scale(1); } to { opacity: 0; transform: translate(-50%, -46px) scale(1.4); } }
.pname { font-family: var(--f-display); font-size: 19px; line-height: 1.05; margin-top: 6px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plvl { color: var(--dim); font-size: 14px; line-height: 1.1; }
.pstats { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; margin-top: 6px; gap: 2px; }
.pstats div { display: flex; flex-direction: column; align-items: center; }
.pstats b { font-family: var(--f-display); font-weight: 400; font-size: 22px; line-height: 1.05; }
.pstats div:first-child b { background: var(--fire); -webkit-background-clip: text; background-clip: text; color: transparent; font-size: 26px; }
.pstats small { color: var(--mute); font-size: 13px; text-transform: uppercase; letter-spacing: .04em; }
@container (max-width: 180px) {
    .pstats b { font-size: 18px; }
    .pstats div:first-child b { font-size: 21px; }
    .pstats small { font-size: 11px; letter-spacing: 0; }
    .pname { font-size: 17px; }
    .plvl { font-size: 13px; }
}
.pbadges { min-height: 22px; font-size: 16px; letter-spacing: 1px; line-height: 1.3; }
.livectl { display: flex; gap: 6px; width: 100%; }
.livectl .btn { flex: 1; font-size: 16px; padding: 7px 6px; }
.livectl .minus { flex: 0 0 56px; }
.addset { font-size: 15px; color: var(--dim); border: 1px dashed var(--line); background: transparent; border-radius: 10px; padding: 6px 10px; width: 100%; }
.newtile { justify-content: center; border-style: dashed; border-color: var(--line); background: rgba(255,255,255,.02); min-height: 250px; color: var(--dim); }
.newtile .plus { width: 92px; height: 92px; border-radius: 50%; border: 3px dashed var(--mute); display: grid; place-items: center; font-size: 48px; line-height: 1; color: var(--dim); }
.newtile b { font-family: var(--f-display); font-weight: 400; font-size: 17px; color: var(--ink); margin-top: 8px; }
.empty { text-align: center; padding: 26px 12px; }
.empty .disp { font-size: 26px; margin-bottom: 8px; }
.empty p { color: var(--dim); font-size: 18px; margin: 0 0 14px; }

/* Klettertour */
.climb { display: flex; flex-direction: column; gap: 10px; }
.c-total { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.c-total .big { font-family: var(--f-display); font-size: 52px; line-height: .9; }
.c-total .unit { color: var(--dim); font-size: 18px; }
.c-stage { position: relative; width: min(240px, 100%); margin: 0 auto; aspect-ratio: 120 / 228; }
@container (max-width: 560px) { .c-stage { width: 170px; } }
.art { width: 100%; height: 100%; display: block; overflow: visible; }
.rope { position: absolute; width: 17%; aspect-ratio: 1; transform: translate(-50%, -78%); border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 2px #05030a, 0 0 0 4px var(--c); background: #141020; }
.rope img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
.c-next { text-align: center; font-size: 18px; line-height: 1.25; }
.c-next b { color: var(--gold); }
.c-next .lm { font-family: var(--f-display); font-weight: 400; font-size: 21px; color: var(--ink); display: block; margin-top: 2px; }
.ladder { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
.ladder li { display: grid; grid-template-columns: 22px 1fr auto; gap: 8px; align-items: center; padding: 5px 8px; border-radius: 9px; font-size: 16px; }
.ladder li .dot { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--mute); justify-self: center; }
.ladder li.done { color: var(--dim); }
.ladder li.done .dot { background: var(--gold); border-color: var(--gold); }
.ladder li.target { background: rgba(255,204,51,.12); border: 1px solid rgba(255,204,51,.5); }
.ladder li.target .dot { border-color: var(--gold); background: conic-gradient(var(--gold) var(--p), transparent 0); }
.ladder li.up { color: var(--mute); }
.ladder li .r { font-variant-numeric: tabular-nums; color: var(--mute); }
.ladder li.more-done { color: var(--mute); font-size: 14px; padding-top: 0; }
.pace { font-size: 16px; line-height: 1.3; color: var(--dim); border-top: 1px solid var(--line); padding-top: 9px; }
.pace b { color: var(--ink); }
.pace .good { color: var(--lime); }
.share { display: flex; height: 14px; border-radius: 7px; overflow: hidden; background: rgba(255,255,255,.06); }
.share i { display: block; height: 100%; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 10px; font-size: 15px; color: var(--dim); }
.legend span { display: inline-flex; align-items: center; gap: 5px; }
.legend img { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--c); object-fit: cover; }
.legend b { color: var(--ink); }

/* Verlauf */
.history { margin-top: 16px; }
.h-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.h-head .alltime { color: var(--dim); font-size: 16px; }
.h-head .alltime b { color: var(--ink); }
.bars { display: flex; align-items: flex-end; gap: 8px; height: 156px; overflow-x: auto; padding: 0 2px; }
.bar { flex: 1 0 44px; max-width: 72px; height: 100%; display: flex; flex-direction: column; align-items: stretch; justify-content: flex-end; border: 0; background: none; padding: 0; position: relative; }
.bar .stack { display: flex; flex-direction: column-reverse; border-radius: 6px 6px 2px 2px; overflow: hidden; min-height: 3px; background: rgba(255,255,255,.06); }
.bar .stack i { display: block; }
.bar .tot { text-align: center; font-size: 14px; line-height: 18px; min-height: 18px; color: var(--ink); font-variant-numeric: tabular-nums; }
.bar .lbl { font-size: 13px; color: var(--mute); text-align: center; margin-top: 4px; }
.bar.sel .lbl { color: var(--gold); }
.bar.sel .stack { box-shadow: 0 0 0 2px var(--gold); }
.bar.cur .lbl::after { content: " •"; color: var(--cyan); }
.m-detail { margin-top: 10px; font-size: 17px; line-height: 1.35; }
.m-detail .t { font-family: var(--f-display); font-size: 18px; }
.m-detail .who { display: flex; flex-wrap: wrap; gap: 8px 14px; margin-top: 6px; color: var(--dim); }
.m-detail .who span { display: inline-flex; align-items: center; gap: 6px; }
.m-detail .who img { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--c); object-fit: cover; }
.m-detail .who b { color: var(--ink); }
.foot { color: var(--mute); font-size: 13px; text-align: right; margin-top: 10px; }

/* Ebene über allem: Fenster, Feiern, Meldungen */
.layer { position: fixed; inset: 0; z-index: 1000; pointer-events: none; }
.scrim { position: absolute; inset: 0; background: rgba(5,3,10,.72); pointer-events: auto; display: flex; align-items: center; justify-content: center; padding: 16px; animation: fade .15s; }
@keyframes fade { from { opacity: 0; } }
.sheet {
    width: min(560px, 100%); max-height: calc(100% - 8px); overflow-y: auto; border-radius: 18px; padding: 16px;
    border: 2px solid var(--line); background: linear-gradient(180deg, #261843, #150d26); color: var(--ink);
    box-shadow: 0 20px 60px rgba(0,0,0,.6); user-select: none; -webkit-user-select: none;
}
.sh-top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.steps { display: flex; gap: 6px; flex: 1; }
.steps span { font-size: 13px; color: var(--mute); border: 1px solid var(--line); border-radius: 99px; padding: 2px 10px; }
.steps span.on { color: #2a1300; background: var(--gold); border-color: var(--gold); }
.steps span.done { color: var(--dim); }
.x { margin-left: auto; width: 38px; height: 38px; border-radius: 10px; border: 0; background: rgba(255,255,255,.08); font-size: 18px; }
.sheet h2 { font-family: var(--f-display); font-weight: 400; font-size: 26px; margin: 4px 0 10px; line-height: 1.05; }
.sheet h3 { font-family: var(--f-display); font-weight: 400; font-size: 16px; color: var(--cyan); margin: 16px 0 8px; letter-spacing: .04em; display: flex; align-items: center; gap: 8px; }
.sheet p { color: var(--dim); font-size: 17px; margin: 6px 0; line-height: 1.3; }
.field { width: 100%; font: inherit; font-size: 24px; font-weight: 700; color: var(--ink); background: #0b0714; border: 2px solid var(--line); border-radius: 12px; padding: 10px 14px; outline: none; user-select: text; -webkit-user-select: text; }
.field:focus { border-color: var(--cyan); }
.swatches { display: flex; flex-wrap: wrap; gap: 8px; }
.sw { width: 40px; height: 40px; border-radius: 50%; border: 3px solid #05030a; background: var(--c); box-shadow: 0 0 0 2px var(--line); padding: 0; }
.sw.sel { box-shadow: 0 0 0 3px #fff; transform: scale(1.08); }
.sw.used { opacity: .45; }
.actions { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; justify-content: flex-end; }
.actions .grow { flex: 1; }
.err { color: #ff6b81; font-size: 16px; min-height: 0; margin-top: 8px; }
.err:empty { display: none; }
.cam { position: relative; width: min(340px, 100%); aspect-ratio: 1; margin: 6px auto; border-radius: 16px; overflow: hidden; background: #05030a; }
.cam video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); display: block; }
.cam .mask { position: absolute; inset: 0; pointer-events: none; }
.cam .mask::after { content: ""; position: absolute; left: 50%; top: 46%; width: 62%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; border: 3px dashed var(--cyan); box-shadow: 0 0 0 999px rgba(5,3,10,.55); }
.cam .count { position: absolute; inset: 0; display: grid; place-items: center; font-family: var(--f-display); font-size: 96px; color: #fff; text-shadow: 0 4px 0 #000; pointer-events: none; }
.cam .flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
.cam .flash.go { animation: flash .35s ease-out; }
@keyframes flash { from { opacity: .9; } to { opacity: 0; } }
.bigbtn { display: block; width: 100%; font-size: 22px; padding: 14px; margin-top: 8px; }
.frame-wrap { display: flex; gap: 14px; align-items: center; justify-content: center; flex-wrap: wrap; }
.frame { width: min(300px, 100%); aspect-ratio: 1; border-radius: 12px; touch-action: none; cursor: grab; display: block; }
.prev { display: flex; flex-direction: column; align-items: center; gap: 6px; color: var(--dim); font-size: 14px; }
.prev img { width: 110px; height: 110px; border-radius: 50%; border: 4px solid #fff; box-shadow: 0 0 0 4px #05030a, 0 0 0 7px var(--c); object-fit: cover; background: #141020; }
.zoom { width: 100%; margin-top: 10px; accent-color: #ff8a1f; }
.who-row { display: flex; align-items: center; gap: 12px; }
.who-row img { width: 64px; height: 64px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 3px #05030a, 0 0 0 5px var(--c); object-fit: cover; flex: none; }
.who-row .nm { font-family: var(--f-display); font-size: 22px; line-height: 1.05; }
.who-row small { color: var(--dim); font-size: 15px; }
.counter { display: flex; align-items: center; justify-content: center; gap: 16px; margin: 14px 0 6px; }
.counter output { font-family: var(--f-display); font-size: 72px; line-height: 1; min-width: 120px; text-align: center; background: var(--fire); -webkit-background-clip: text; background-clip: text; color: transparent; }
.counter .btn { width: 64px; height: 64px; font-size: 32px; padding: 0; border-radius: 50%; }
.quick { display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: 6px; }
.quick .btn { padding: 8px 0; font-size: 18px; }
.quick .btn.sel { border-color: var(--gold); color: var(--gold); }
.seg { display: inline-flex; border: 2px solid var(--line); border-radius: 12px; overflow: hidden; margin-top: 12px; }
.seg button { border: 0; background: transparent; padding: 8px 16px; font-size: 17px; color: var(--dim); }
.seg button.on { background: var(--panel2); color: var(--ink); box-shadow: inset 0 -3px 0 var(--gold); }

/* Spieler-Details */
.d-head { display: flex; gap: 14px; align-items: center; }
.d-head img { width: 92px; height: 92px; border-radius: 50%; border: 4px solid #fff; box-shadow: 0 0 0 4px #05030a, 0 0 0 7px var(--c); object-fit: cover; flex: none; background: #141020; }
.d-head .nm { font-family: var(--f-display); font-size: 28px; line-height: 1; }
.d-head .lv { color: var(--dim); font-size: 17px; margin: 4px 0; }
.lvbar { height: 10px; border-radius: 5px; background: rgba(255,255,255,.08); overflow: hidden; width: 100%; max-width: 260px; }
.lvbar i { display: block; height: 100%; background: var(--fire); }
.d-head small { color: var(--mute); font-size: 14px; }
.d-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px; }
.d-stats div { background: rgba(255,255,255,.04); border: 1px solid var(--line); border-radius: 12px; padding: 8px 4px; text-align: center; }
.d-stats b { display: block; font-family: var(--f-display); font-weight: 400; font-size: 22px; }
.d-stats small { color: var(--mute); font-size: 13px; text-transform: uppercase; }
.bgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
.bdg { display: flex; gap: 8px; align-items: center; padding: 6px 8px; border-radius: 10px; border: 1px solid var(--line); font-size: 15px; line-height: 1.1; }
.bdg .i { font-size: 22px; }
.bdg small { display: block; color: var(--mute); font-size: 13px; }
.bdg.off { opacity: .38; filter: grayscale(1); }
.bdg.on { border-color: rgba(255,204,51,.6); background: rgba(255,204,51,.08); }
.mnav { border: 0; background: rgba(255,255,255,.08); border-radius: 8px; width: 32px; height: 28px; font-size: 18px; line-height: 1; padding: 0; color: var(--ink); }
.mnav:disabled { opacity: .3; }
.days { display: flex; flex-direction: column; gap: 6px; }
.day { display: grid; grid-template-columns: 76px 1fr auto; gap: 8px; align-items: center; font-size: 16px; }
.day .dl { color: var(--dim); }
.day .sum { font-family: var(--f-display); font-weight: 400; color: var(--ink); }
.chips { display: flex; flex-wrap: wrap; gap: 5px; }
.chip { border: 1px solid var(--line); background: rgba(255,255,255,.05); border-radius: 8px; padding: 3px 9px; font-size: 16px; font-variant-numeric: tabular-nums; }
.chip.pb { border-color: var(--gold); color: var(--gold); }
.chip.del { border-color: var(--hot); background: rgba(255,45,85,.2); color: #fff; }
.none { color: var(--mute); font-size: 16px; }
.danger { margin-top: 18px; border-top: 1px solid var(--line); padding-top: 12px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.danger p { flex: 1 1 100%; margin: 0; }
.btn.red { border-color: var(--hot); color: #ffb3c0; }

/* Feiern */
.cele { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(5,3,10,.62); pointer-events: auto; animation: fade .2s; padding: 16px; }
.cele-card { text-align: center; padding: 22px 26px; border-radius: 22px; border: 3px solid var(--gold); background: linear-gradient(180deg, #32164f, #150d26); box-shadow: 0 0 60px rgba(255,204,51,.35); animation: pop .45s cubic-bezier(.2, 1.6, .4, 1); max-width: min(440px, 100%); }
@keyframes pop { from { transform: scale(.4); opacity: 0; } }
.cele-card .art-box { width: 150px; margin: 0 auto 6px; aspect-ratio: 120 / 228; }
.cele-card .face-big { width: 150px; height: 150px; border-radius: 50%; border: 5px solid #fff; box-shadow: 0 0 0 5px #05030a, 0 0 0 9px var(--c); object-fit: cover; margin: 6px auto 14px; display: block; }
.cele-card .k { font-family: var(--f-display); font-size: 16px; color: var(--cyan); letter-spacing: .1em; }
.cele-card .t { font-family: var(--f-display); font-size: 40px; line-height: 1; margin: 6px 0; background: var(--fire); -webkit-background-clip: text; background-clip: text; color: transparent; }
.cele-card .s { color: var(--dim); font-size: 19px; line-height: 1.3; }
.confetti { position: absolute; top: -20px; width: 10px; height: 16px; border-radius: 2px; pointer-events: none; }

/* Meldungen */
.toasts { position: absolute; left: 0; right: 0; bottom: 16px; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 0 12px; }
.toast {
    position: relative; overflow: hidden; pointer-events: auto; display: flex; align-items: center; gap: 10px;
    max-width: min(520px, 100%); padding: 10px 12px 12px 14px; border-radius: 14px; font-size: 18px;
    border: 2px solid var(--line); background: #1c1231; box-shadow: 0 10px 30px rgba(0,0,0,.5); animation: up .2s ease-out;
}
@keyframes up { from { transform: translateY(20px); opacity: 0; } }
.toast .ti { font-size: 22px; }
.toast .tt { flex: 1; line-height: 1.2; }
.toast.bad { border-color: var(--hot); }
.toast.gold { border-color: var(--gold); }
.toast .undo { border: 0; background: rgba(255,255,255,.1); border-radius: 9px; padding: 6px 10px; font-size: 16px; font-weight: 700; color: var(--gold); }
.toast .tbar { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--gold); animation: shrink linear forwards; }
@keyframes shrink { from { width: 100%; } to { width: 0; } }
@media (prefers-reduced-motion: reduce) {
    .face.bump, .plus1, .cele-card, .toast { animation: none; }
}
`;

// ---------------------------------------------------------------- Karte

class PullupCard extends HTMLElement {
    constructor() {
        super();
        this._items = null;          // null = noch nicht geladen
        this._pend = new Map();      // uid → eigene Änderung, bis das Abo sie bestätigt
        this._ver = 0;
        this._live = new Map();      // pid → {n, timer}
        this._q = Promise.resolve(); // Schreibschlange: immer nur eine Änderung gleichzeitig
        this._waiters = [];
        this._sel = null;            // gewählter Monat im Verlauf
        this._sheet = null;          // offenes Fenster
        this._toasts = [];
        this._recapOff = (() => {
            try { return localStorage.getItem("pullup-recap-off") || ""; } catch (e) { return ""; }
        })();
    }

    setConfig(config) {
        const entity = (config && config.entity) || "todo.pull_ups";
        if (this._config && this._config.entity !== entity) this._unsubscribe();
        this._config = Object.assign({}, config || {}, {entity});
        if (!this.shadowRoot) {
            loadFonts();
            const root = this.attachShadow({mode: "open"});
            root.innerHTML = `<style>${STYLE}</style><ha-card><div class="pu">
                <div class="top">
                    <div class="brand"><div class="logo">PULL-UP <span>CLUB</span></div><div class="sub"></div></div>
                    <div class="tools">
                        <button class="btn icon-btn" data-act="sound"></button>
                        <button class="btn go" data-act="new">+ Spieler</button>
                    </div>
                </div>
                <div class="recapbox"></div>
                <div class="main">
                    <section class="players"><div class="empty"><div class="disp">Lädt …</div></div></section>
                    <section class="climb panel" hidden></section>
                </div>
                <section class="history panel" hidden></section>
                <div class="foot"></div>
            </div></ha-card>`;
            this._el = {
                sub: root.querySelector(".sub"),
                sound: root.querySelector("[data-act=sound]"),
                recap: root.querySelector(".recapbox"),
                players: root.querySelector(".players"),
                climb: root.querySelector(".climb"),
                history: root.querySelector(".history"),
                foot: root.querySelector(".foot"),
            };
            root.addEventListener("click", e => this._onClick(e));
            this._paintSound();
        }
        if (this._hass) this._subscribe();
    }

    set hass(hass) {
        this._hass = hass;
        this._subscribe();
    }

    connectedCallback() {
        this._connected = true;
        this._subscribe();
        // Mitternacht oder Monatswechsel, während das Tablet an ist
        clearInterval(this._tick);
        this._tick = setInterval(() => {
            const k = new Date().toDateString();
            if (k !== this._dayKey) this._render();
        }, 60000);
    }

    disconnectedCallback() {
        this._connected = false;
        clearInterval(this._tick);
        this._unsubscribe();
        // Laufende Sätze nicht verlieren, wenn jemand den Tab wechselt
        for (const pid of [...this._live.keys()]) this._finish(pid);
        this._closeSheet();
        if (this._layerEl) {
            this._layerEl.remove();
            this._layerEl = null;
        }
    }

    getCardSize() { return 12; }
    getGridOptions() { return {columns: "full", rows: "auto", min_columns: 6}; }
    static getStubConfig() { return {entity: "todo.pull_ups"}; }

    // ------------------------------------------------------------ Abo

    _subscribe() {
        if (this._sub || !this._hass || !this._connected || !this._config) return;
        this._sub = this._hass.connection.subscribeMessage(msg => this._onItems(msg.items || []), {
            type: "todo/item/subscribe", entity_id: this._config.entity,
        });
        this._sub.catch(err => {
            this._sub = null;
            this._el.players.innerHTML = `<div class="empty"><div class="disp">Liste fehlt</div>
                <p>${esc(this._config.entity)} ist nicht erreichbar: ${esc(err && err.message || err)}</p>
                <p>Einstellungen → Geräte &amp; Dienste → Integration hinzufügen → „Lokale To-do-Liste“ → Name <b>Pull-ups</b>.</p></div>`;
        });
    }

    _unsubscribe() {
        if (!this._sub) return;
        this._sub.then(unsub => unsub && unsub()).catch(() => {});
        this._sub = null;
    }

    _onItems(items) {
        this._items = items;
        const now = Date.now();
        for (const [uid, p] of this._pend) {
            const it = items.find(i => i.uid === uid);
            const old = now - p.t > PENDING_MS;
            if (p.add ? old || items.some(i => i.description === p.description)
                : p.del ? old || !it
                    : old || !it || it.description === p.description) this._pend.delete(uid);
        }
        this._ver += 1;
        this._waiters = this._waiters.filter(w => {
            const hit = w.pred(items);
            if (hit) w.resolve(hit);
            return !hit;
        });
        this._render();
    }

    _waitFor(pred, ms = 8000) {
        const hit = this._items && pred(this._items);
        if (hit) return Promise.resolve(hit);
        return new Promise(resolve => {
            const w = {pred, resolve};
            this._waiters.push(w);
            setTimeout(() => {
                this._waiters = this._waiters.filter(x => x !== w);
                resolve(null);
            }, ms);
        });
    }

    // Abo-Stand plus eigene, noch unbestätigte Änderungen
    _effective() {
        const base = this._items || [];
        if (!this._pend.size) return base;
        const out = [];
        for (const it of base) {
            const p = this._pend.get(it.uid);
            if (!p) out.push(it);
            else if (!p.del) out.push(Object.assign({}, it, {summary: p.summary, description: p.description}));
        }
        for (const [uid, p] of this._pend) if (p.add) out.push({uid, summary: p.summary, description: p.description, status: "completed"});
        return out;
    }

    _model() {
        const now = new Date();
        const day = now.toDateString();
        if (!this._M || this._Mver !== this._ver || this._Mday !== day) {
            this._M = buildModel(this._effective(), now);
            this._Mver = this._ver;
            this._Mday = day;
        }
        return this._M;
    }

    _patch(uid, p) {
        this._pend.set(uid, Object.assign({t: Date.now()}, p));
        this._ver += 1;
    }

    _unpatch(uid) {
        if (this._pend.delete(uid)) this._ver += 1;
    }

    // ------------------------------------------------------------ Schreiben

    _svc(service, data) {
        // Fehler meldet die Karte selbst (mit "Nochmal"), nicht zusätzlich Home Assistant
        return this._hass.callService("todo", service, data, {entity_id: this._config.entity}, false);
    }

    _enqueue(fn) {
        const p = this._q.then(fn);
        this._q = p.catch(() => {});
        return p;
    }

    // Neuer Eintrag: hinzufügen, auf die uid warten, abhaken
    async _addItem(summary, description) {
        const tmp = "tmp-" + Math.random().toString(36).slice(2);
        this._patch(tmp, {add: true, summary, description});
        this._render();
        try {
            await this._svc("add_item", {item: summary, description});
        } catch (err) {
            this._unpatch(tmp);
            throw err;
        }
        const it = await this._waitFor(items => items.find(i => i.description === description));
        if (it && it.status !== "completed") await this._svc("update_item", {item: it.uid, status: "completed"});
        return it;
    }

    // Sätze eines Spielers in einem Monat ändern. mutate(sets) arbeitet auf einer Kopie.
    _writeMonth(pid, m, mutate, after) {
        return this._enqueue(async () => {
            const M0 = this._model();
            const pe = M0.entry(m, pid);
            const name = M0.name(pid);
            const sets = pe ? pe.sets.map(s => s.slice()) : [];
            if (mutate(sets) === false) return;
            const total = sets.reduce((a, s) => a + s[1], 0);
            const summary = monthSummary(name, m, total);
            const description = PREFIX + JSON.stringify({k: "m", p: pid, n: name, m, s: sets});
            const uids = pe ? pe.uids.filter(u => !u.startsWith("tmp-")) : [];
            const patched = [];
            let M1 = null;
            try {
                if (uids.length) {
                    if (sets.length) {
                        this._patch(uids[0], {summary, description});
                        patched.push(uids[0]);
                    } else {
                        this._patch(uids[0], {del: true});
                        patched.push(uids[0]);
                    }
                    for (const u of uids.slice(1)) {
                        this._patch(u, {del: true});
                        patched.push(u);
                    }
                    M1 = this._model();
                    this._render();
                    if (sets.length) {
                        await this._svc("update_item", {item: uids[0], rename: summary, description});
                        if (uids.length > 1) await this._svc("remove_item", {item: uids.slice(1)});
                    } else {
                        await this._svc("remove_item", {item: uids});
                    }
                } else if (sets.length) {
                    const tmp = "tmp-" + Math.random().toString(36).slice(2);
                    this._patch(tmp, {add: true, summary, description});
                    M1 = this._model();
                    this._render();
                    try {
                        await this._svc("add_item", {item: summary, description});
                    } catch (err) {
                        this._unpatch(tmp);
                        throw err;
                    }
                    const it = await this._waitFor(items => items.find(i => i.description === description));
                    if (it && it.status !== "completed") await this._svc("update_item", {item: it.uid, status: "completed"});
                }
            } catch (err) {
                for (const u of patched) this._unpatch(u);
                this._render();
                throw err;
            }
            // Gefeiert wird erst, wenn Home Assistant den Satz hat
            if (after && M1) after(M0, M1);
        });
    }

    _commitSet(pid, n, when = new Date(), minute) {
        const m = monthKey(when);
        const day = when.getDate();
        const min = minute === undefined ? when.getHours() * 60 + when.getMinutes() : minute;
        const set = [day, n, min];
        return this._writeMonth(pid, m, sets => { sets.push(set); }, (M0, M1) => this._celebrate(pid, m, set, M0, M1))
            .catch(err => this._toast({
                icon: "⚠️", kind: "bad", ms: 15000,
                text: `${this._model().name(pid)}: ${reps(n)} nicht gespeichert (${err && err.message || err})`,
                btn: {label: "Nochmal", fn: () => this._commitSet(pid, n, when, min)},
            }));
    }

    _removeSet(pid, m, match) {
        return this._writeMonth(pid, m, sets => {
            let i = -1;
            for (let k = sets.length - 1; k >= 0; k--) {
                if (sets[k][0] === match[0] && sets[k][1] === match[1] && (sets[k][2] ?? null) === (match[2] ?? null)) {
                    i = k;
                    break;
                }
            }
            if (i < 0) return false;
            sets.splice(i, 1);
        }).catch(err => this._toast({icon: "⚠️", kind: "bad", text: "Löschen hat nicht geklappt: " + (err && err.message || err)}));
    }

    _savePlayer(data) {
        return this._enqueue(async () => {
            const M = this._model();
            const old = data.id ? M.byId.get(data.id) : null;
            const p = {k: "p", id: data.id || newId(), n: data.n, c: data.c, f: data.f || "", at: old ? old.at : Date.now()};
            const summary = `Spieler · ${p.n}`;
            const description = PREFIX + JSON.stringify(p);
            if (old) {
                this._patch(old.uid, {summary, description});
                this._render();
                try {
                    await this._svc("update_item", {item: old.uid, rename: summary, description});
                } catch (err) {
                    this._unpatch(old.uid);
                    this._render();
                    throw err;
                }
            } else {
                await this._addItem(summary, description);
            }
            return p;
        });
    }

    _removePlayer(pid) {
        return this._enqueue(async () => {
            const p = this._model().byId.get(pid);
            if (!p) return;
            this._patch(p.uid, {del: true});
            this._render();
            try {
                await this._svc("remove_item", {item: [p.uid]});
            } catch (err) {
                this._unpatch(p.uid);
                this._render();
                throw err;
            }
        });
    }

    // ------------------------------------------------------------ Antippen = 1 Klimmzug

    _tap(pid, faceEl) {
        let L = this._live.get(pid);
        if (!L) this._live.set(pid, L = {n: 0, timer: null});
        L.n += 1;
        Sound.play("tap", L.n);
        this._arm(pid);
        this._paintLive(pid, true);
        if (faceEl) {
            faceEl.classList.remove("bump");
            void faceEl.offsetWidth;
            faceEl.classList.add("bump");
            const plus = document.createElement("span");
            plus.className = "plus1";
            plus.textContent = "+1";
            faceEl.appendChild(plus);
            setTimeout(() => plus.remove(), 700);
        }
    }

    _minus(pid) {
        const L = this._live.get(pid);
        if (!L) return;
        L.n -= 1;
        Sound.play("minus");
        if (L.n <= 0) {
            clearTimeout(L.timer);
            this._live.delete(pid);
        } else {
            this._arm(pid);
        }
        this._paintLive(pid, true);
    }

    _arm(pid) {
        const L = this._live.get(pid);
        clearTimeout(L.timer);
        L.timer = setTimeout(() => this._finish(pid), SET_GAP_MS);
    }

    _finish(pid) {
        const L = this._live.get(pid);
        if (!L) return;
        clearTimeout(L.timer);
        this._live.delete(pid);
        this._paintLive(pid, false);
        if (L.n > 0) this._commitSet(pid, L.n);
    }

    // Nur die Kachel des Spielers anfassen, damit Antippen flüssig bleibt
    _paintLive(pid, restartRing) {
        const tile = this.shadowRoot.querySelector(`.tile[data-pid="${CSS.escape(pid)}"]`);
        if (!tile) return;
        const L = this._live.get(pid);
        tile.classList.toggle("live", !!L);
        const badge = tile.querySelector(".livebadge");
        badge.hidden = !L;
        if (L) badge.querySelector("b").textContent = L.n;
        tile.querySelector(".livectl").hidden = !L;
        tile.querySelector(".addset").hidden = !!L;
        const ring = tile.querySelector(".ring");
        ring.toggleAttribute("hidden", !L); // SVG kennt .hidden nicht
        if (L && restartRing) {
            ring.classList.remove("run");
            void ring.getBoundingClientRect();
            ring.classList.add("run");
        }
    }

    // ------------------------------------------------------------ Feiern

    _celebrate(pid, m, set, M0, M1) {
        const p = M1.byId.get(pid) || {id: pid, n: M1.name(pid), c: "#b3a5d3"};
        const n = set[1];
        let big = null;
        // Team erreicht einen Gipfel
        if (m === M1.cur) {
            const t0 = M0.team(m), t1 = M1.team(m);
            const crossed = LANDMARKS.filter(l => l.reps > t0 && l.reps <= t1);
            if (crossed.length) big = {kind: "peak", lm: crossed[crossed.length - 1], total: t1, m};
        }
        // Eigener Bestwert
        const before = (M0.all.get(pid) || {best: 0}).best;
        if (!big && before >= 1 && n > before) big = {kind: "pb", p, n, before};
        // Abzeichen und Level
        const b0 = new Set(M0.badges(m, pid));
        const fresh = M1.badges(m, pid).filter(id => !b0.has(id)).map(id => BADGES.find(b => b.id === id));
        const L0 = levelFor((M0.all.get(pid) || {total: 0}).total);
        const L1 = levelFor((M1.all.get(pid) || {total: 0}).total);

        const when = m === M1.cur && set[0] === M1.today ? "" : ` (${set[0]}. ${MON[monthIdx(m)]})`;
        this._toast({
            icon: "✅", text: `${p.n}: ${reps(n)} gespeichert${when}`,
            btn: {label: "Rückgängig", fn: () => this._removeSet(pid, m, set)},
        });
        for (const b of fresh) this._toast({icon: b.icon, text: `${p.n}: Abzeichen „${b.name}“`, kind: "gold", ms: 5000});
        if (L1 > L0) this._toast({icon: "⬆️", text: `${p.n}: Level ${L1} – ${levelTitle(L1)}`, kind: "gold", ms: 5000});

        if (big) {
            this._showCele(big);
            Sound.play(big.kind === "peak" ? "peak" : "pb");
        } else {
            Sound.play(fresh.length || L1 > L0 ? "badge" : "done");
        }
    }

    _showCele(c) {
        const layer = this._layer();
        const box = layer.querySelector(".celebox");
        clearTimeout(this._celeTimer);
        let html;
        if (c.kind === "peak") {
            html = `<div class="cele-card"><div class="art-box">${artSvg(c.lm, 1, "cele")}</div>
                <div class="k">GIPFEL ERREICHT</div><div class="t">${esc(c.lm.name)}</div>
                <div class="s">${meters(c.lm.reps)} m · ${reps(c.total)} im ${esc(monthName(c.m))}<br>Starke Teamleistung!</div></div>`;
        } else {
            html = `<div class="cele-card" style="--c:${c.p.c}"><img class="face-big" src="${esc(faceOf(c.p))}" alt="">
                <div class="k">NEUER HIGHSCORE</div><div class="t">${c.n} am Stück</div>
                <div class="s">${esc(c.p.n)}, dein Bestwert war ${c.before}.</div></div>`;
        }
        box.innerHTML = `<div class="cele" data-act="cele-close">${html}</div>`;
        const cele = box.firstElementChild;
        const colors = ["#ffe14d", "#ff8a1f", "#ff2d55", "#39e6ff", "#8dff4a", "#a066ff", "#fff4e6"];
        if (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            for (let i = 0; i < 46; i++) {
                const s = document.createElement("i");
                s.className = "confetti";
                s.style.left = Math.random() * 100 + "%";
                s.style.background = colors[i % colors.length];
                cele.appendChild(s);
                const dx = (Math.random() - 0.5) * 160;
                s.animate([
                    {transform: `translate(0, 0) rotate(0deg)`, opacity: 1},
                    {transform: `translate(${dx}px, ${innerHeight + 40}px) rotate(${Math.random() * 720}deg)`, opacity: 0.9},
                ], {duration: 1800 + Math.random() * 1400, delay: Math.random() * 400, easing: "cubic-bezier(.2,.6,.4,1)", fill: "forwards"});
            }
        }
        this._celeTimer = setTimeout(() => { box.innerHTML = ""; }, c.kind === "peak" ? 6500 : 4500);
    }

    // ------------------------------------------------------------ Meldungen

    _toast({icon, text, kind = "", btn = null, ms}) {
        const layer = this._layer();
        const host = layer.querySelector(".toasts");
        const dur = ms || (btn ? UNDO_MS : 4000);
        const el = document.createElement("div");
        el.className = "toast " + kind;
        el.setAttribute("role", "status");
        el.innerHTML = `<span class="ti">${esc(icon)}</span><span class="tt">${esc(text)}</span>`
            + (btn ? `<button class="undo">${esc(btn.label)}</button>` : "")
            + `<div class="tbar" style="animation-duration:${dur}ms"></div>`;
        if (btn) {
            el.querySelector(".undo").addEventListener("click", () => {
                el.remove();
                btn.fn();
            });
        }
        host.appendChild(el);
        while (host.children.length > 4) host.firstElementChild.remove();
        setTimeout(() => el.remove(), dur);
    }

    // Ebene direkt im <body>, damit Fenster nicht vom Dashboard abgeschnitten werden
    _layer() {
        if (this._layerEl && this._layerEl.isConnected) return this._layerEl.shadowRoot;
        const host = document.createElement("div");
        host.className = "pullup-layer";
        const root = host.attachShadow({mode: "open"});
        root.innerHTML = `<style>${STYLE}</style><div class="layer"><div class="sheetbox"></div><div class="celebox"></div><div class="toasts"></div></div>`;
        root.addEventListener("click", e => this._onLayerClick(e));
        root.addEventListener("input", e => this._onLayerInput(e));
        root.addEventListener("change", e => this._onLayerChange(e));
        // Tippen im Namensfeld nicht an die Dashboard-Tastenkürzel weitergeben
        root.addEventListener("keydown", e => {
            e.stopPropagation();
            if (e.key === "Escape") this._closeSheet();
            if (e.key === "Enter" && e.target.id === "pe-name") this._layerAct("pe-next");
        });
        document.body.appendChild(host);
        this._layerEl = host;
        return root;
    }

    // ------------------------------------------------------------ Darstellung

    _paintSound() {
        this._el.sound.textContent = Sound.on ? "🔊" : "🔇";
        this._el.sound.setAttribute("aria-label", Sound.on ? "Ton aus" : "Ton an");
    }

    _render() {
        if (!this._el || this._items === null) return;
        const M = this._model();
        this._dayKey = M.now.toDateString();
        const dim = daysIn(M.cur);
        this._el.sub.textContent = `${monthLabel(M.cur)} · Tag ${M.today} von ${dim}`;
        this._el.recap.innerHTML = this._recapHtml(M);
        this._el.players.innerHTML = this._playersHtml(M);
        for (const pid of this._live.keys()) this._paintLive(pid, false);
        const show = M.players.length > 0 || M.keys.length > 0;
        this._el.climb.hidden = !show;
        this._el.climb.parentElement.classList.toggle("solo", !show);
        this._el.history.hidden = !show;
        if (show) {
            this._el.climb.innerHTML = this._climbHtml(M);
            this._el.history.innerHTML = this._historyHtml(M);
        }
        this._el.foot.textContent = `Pull-up Club ${PU_VERSION} · ${this._config.entity}`;
        if (this._sheet) this._renderSheet();
    }

    _recapHtml(M) {
        const prev = shiftMonth(M.cur, -1);
        if (M.today > 7 || this._recapOff === prev) return "";
        const total = M.team(prev);
        if (!total) return "";
        const {last} = climbState(total);
        const crew = M.crew(prev);
        const pbs = [];
        for (const c of crew) {
            const pe = M.entry(prev, c.pid);
            const top = pe ? Math.max(0, ...pe.chron.filter(s => s.pb).map(s => s.n)) : 0;
            if (top) pbs.push(`${esc(c.p.n)} (${top})`);
        }
        return `<div class="recap"><div class="r-icon">🏁</div><div class="r-txt">
            <b>${esc(monthName(prev))} geschafft:</b> ${reps(total)} von ${crew.length} ${crew.length === 1 ? "Person" : "Leuten"}${last ? `, bis zum <b>${esc(last.name)}</b> (${fmt(last.m)} m)` : ""}.
            ${pbs.length ? `Neue Highscores: ${pbs.join(", ")}.` : ""} Im ${esc(monthName(M.cur))} geht es wieder unten los.
            </div><button class="r-x" data-act="recap-off" data-m="${prev}" aria-label="Ausblenden">✕</button></div>`;
    }

    _playersHtml(M) {
        if (!M.players.length) {
            return `<div class="panel empty"><div class="disp">Wer macht mit?</div>
                <p>Leg die Spieler mit Foto an. Danach zählt jedes Antippen eines Gesichts einen Klimmzug.</p>
                <button class="btn go bigbtn" data-act="new">+ Ersten Spieler anlegen</button></div>`;
        }
        const tiles = M.players.map(p => {
            const s = M.stats(M.cur, p.id);
            const all = M.all.get(p.id) || {total: 0, best: 0};
            const L = levelFor(all.total);
            const badges = M.badges(M.cur, p.id).map(id => BADGES.find(b => b.id === id));
            return `<div class="tile" data-pid="${esc(p.id)}" style="--c:${p.c};--gap:${SET_GAP_MS}ms">
                <button class="more" data-act="detail" data-pid="${esc(p.id)}" aria-label="${esc(p.n)}: Details">⋯</button>
                <button class="face" data-act="tap" data-pid="${esc(p.id)}" aria-label="${esc(p.n)}: ein Klimmzug">
                    <img src="${esc(faceOf(p))}" alt="" draggable="false">
                    <span class="livebadge" hidden><b>0</b></span>
                    <svg class="ring" viewBox="0 0 100 100" hidden><circle cx="50" cy="50" r="47" pathLength="100"/></svg>
                </button>
                <div class="pname">${esc(p.n)}</div>
                <div class="plvl">Level ${L} · ${esc(levelTitle(L))}</div>
                <div class="pstats">
                    <div><b class="num">${fmt(s.total)}</b><small>${esc(MON[monthIdx(M.cur)])}</small></div>
                    <div><b class="num">${fmt(s.today)}</b><small>Heute</small></div>
                    <div><b class="num">${all.best || "–"}</b><small>Bestwert</small></div>
                </div>
                <div class="pbadges" title="${esc(badges.map(b => b.name).join(", "))}">${badges.map(b => b.icon).join("")}</div>
                <div class="livectl" hidden>
                    <button class="btn minus" data-act="minus" data-pid="${esc(p.id)}" aria-label="Einen weniger">−1</button>
                    <button class="btn gold" data-act="done" data-pid="${esc(p.id)}">✓ Satz fertig</button>
                </div>
                <button class="addset" data-act="number" data-pid="${esc(p.id)}">+ Satz eintragen</button>
            </div>`;
        }).join("");
        return `<div class="grid">${tiles}
            <button class="tile newtile" data-act="new"><span class="plus">+</span><b>Neuer Spieler</b><span>mit Foto</span></button>
            </div><p class="hint">Gesicht antippen = 1 Klimmzug. Nach ${SET_GAP_MS / 1000} Sekunden Pause wird der Satz gespeichert.</p>`;
    }

    _climbHtml(M) {
        const total = M.team(M.cur);
        const {reached, last, next} = climbState(total);
        const target = next || last;
        const frac = next ? total / next.reps : 1;
        const crew = M.crew(M.cur);
        const spots = ropeSpots(target, frac, Math.min(crew.length, 6));
        const ropes = crew.slice(0, 6).map((c, i) => `<span class="rope" style="--c:${c.p.c};left:${spots[i][0].toFixed(1)}%;top:${spots[i][1].toFixed(1)}%">
            <img src="${esc(faceOf(c.p))}" alt="${esc(c.p.n)}"></span>`).join("");

        const nextLine = next
            ? `Noch <b>${fmt(next.reps - total)}</b> bis zum Gipfel<span class="lm">${esc(next.name)}</span>`
            : `<b>Alle Gipfel erklommen!</b><span class="lm">Höher geht’s nicht.</span>`;

        // Leiter: zwei kommende, das Ziel, zwei erreichte
        const idx = next ? LANDMARKS.indexOf(next) : LANDMARKS.length;
        const rows = [];
        for (let i = Math.min(LANDMARKS.length - 1, idx + 2); i > idx; i--) {
            const l = LANDMARKS[i];
            rows.push(`<li class="up"><span class="dot"></span><span>${esc(l.name)}</span><span class="r">${fmt(l.reps)}</span></li>`);
        }
        if (next) rows.push(`<li class="target" style="--p:${Math.round(frac * 100)}%"><span class="dot"></span><span>${esc(next.name)}</span><span class="r">${fmt(next.reps)}</span></li>`);
        const done = reached.slice(-2).reverse();
        for (const l of done) rows.push(`<li class="done"><span class="dot"></span><span>${esc(l.name)} ✓</span><span class="r">${fmt(l.reps)}</span></li>`);
        if (reached.length > 2) rows.push(`<li class="more-done"><span></span><span>… und ${reached.length - 2} weitere geschafft</span><span></span></li>`);

        // Tempo im Vergleich zum Vormonat und Hochrechnung
        const prev = shiftMonth(M.cur, -1);
        const prevAll = M.team(prev);
        const lines = [];
        if (prevAll > 0) {
            const prevNow = M.team(prev, M.today);
            const d = total - prevNow;
            const pm = esc(monthName(prev));
            lines.push(d > 0 ? `<span class="good">${fmt(d)} vor dem ${pm}-Tempo</span> (${fmt(prevNow)} am ${M.today}.)`
                : d < 0 ? `Noch <b>${fmt(-d)}</b> bis zum ${pm}-Tempo (${fmt(prevNow)} am ${M.today}.)`
                    : `Genau im ${pm}-Tempo (${fmt(prevNow)} am ${M.today}.)`);
            lines.push(`${pm} gesamt: <b>${fmt(prevAll)}</b>`);
        }
        const dim = daysIn(M.cur);
        if (M.today >= 3 && total > 0 && M.today < dim) {
            const proj = Math.round((total / M.today) * dim);
            const pl = climbState(proj).last;
            lines.push(`Hochrechnung: <b>~${fmt(proj)}</b>${pl ? ` → ${esc(pl.name)}` : ""}`);
        }

        const share = total ? `<div class="share">${crew.map(c => `<i style="width:${(c.n / total) * 100}%;background:${c.p.c}" title="${esc(c.p.n)}: ${c.n}"></i>`).join("")}</div>
            <div class="legend">${crew.map(c => `<span style="--c:${c.p.c}"><img src="${esc(faceOf(c.p))}" alt="">${esc(c.p.n)} <b>${fmt(c.n)}</b></span>`).join("")}</div>`
            : `<p class="hint">Der erste Klimmzug im ${esc(monthName(M.cur))} bringt euch auf den Kühlschrank.</p>`;

        return `<div class="eyebrow">Team-Klettertour · ${esc(monthName(M.cur))}</div>
            <div class="c-total"><span class="big fire num">${fmt(total)}</span><span class="unit">${total === 1 ? "Klimmzug" : "Klimmzüge"} · ${meters(total)} m</span></div>
            <div class="c-stage">${artSvg(target, frac, "main")}${ropes}</div>
            <div class="c-next">${nextLine}</div>
            <ul class="ladder">${rows.join("")}</ul>
            ${lines.length ? `<div class="pace">${lines.join("<br>")}</div>` : ""}
            ${share}`;
    }

    _historyHtml(M) {
        const keys = new Set(M.keys);
        keys.add(M.cur);
        const list = [...keys].sort().slice(-12);
        const sel = this._sel && keys.has(this._sel) ? this._sel : (list.length > 1 ? list[list.length - 2] : M.cur);
        const totals = list.map(m => M.team(m));
        const max = Math.max(1, ...totals);
        const bars = list.map((m, i) => {
            const crew = M.crew(m);
            const segs = crew.map(c => `<i style="height:${((c.n / max) * 112).toFixed(1)}px;background:${c.p.c}"></i>`).join("");
            return `<button class="bar${m === sel ? " sel" : ""}${m === M.cur ? " cur" : ""}" data-act="month" data-m="${m}" aria-label="${esc(monthLabel(m))}: ${totals[i]}">
                <span class="tot">${totals[i] ? fmt(totals[i]) : ""}</span>
                <span class="stack">${segs}</span>
                <span class="lbl">${MON[monthIdx(m)]}${m.slice(0, 4) !== M.cur.slice(0, 4) ? " " + m.slice(2, 4) : ""}</span>
            </button>`;
        }).join("");

        const t = M.team(sel);
        const {last} = climbState(t);
        const crew = M.crew(sel);
        const detail = t
            ? `<div class="t">${esc(monthLabel(sel))}: ${reps(t)}</div>
               <div>${last ? `Gipfel: <b>${esc(last.name)}</b> (${fmt(last.m)} m)` : "Noch kein Gipfel"} · ${crew.length} ${crew.length === 1 ? "Person" : "Leute"} dabei</div>
               <div class="who">${crew.map(c => {
                   const pe = M.entry(sel, c.pid);
                   const best = pe ? Math.max(...pe.sets.map(s => s[1])) : 0;
                   return `<span style="--c:${c.p.c}"><img src="${esc(faceOf(c.p))}" alt=""><span>${esc(c.p.n)} <b>${fmt(c.n)}</b> · bester Satz ${best}</span></span>`;
               }).join("")}</div>`
            : `<div class="t">${esc(monthLabel(sel))}</div><div class="none">Noch keine Klimmzüge.</div>`;

        let allTotal = 0;
        for (const st of M.all.values()) allTotal += st.total;
        return `<div class="h-head"><div class="eyebrow">Monate</div>
            <div class="alltime">Zusammen seit Beginn: <b>${fmt(allTotal)}</b> · ${meters(allTotal)} m</div></div>
            <div class="bars">${bars}</div>
            <div class="m-detail">${detail}</div>`;
    }

    // ------------------------------------------------------------ Klicks

    _onClick(e) {
        const el = e.target.closest("[data-act]");
        if (!el) return;
        const pid = el.dataset.pid;
        switch (el.dataset.act) {
            case "tap": this._tap(pid, el); break;
            case "minus": this._minus(pid); break;
            case "done": this._finish(pid); break;
            case "number": this._openSheet({kind: "number", pid, n: 5, ago: 0}); break;
            case "detail": this._openSheet({kind: "detail", pid, m: this._model().cur, del: null, confirm: false}); break;
            case "new": this._openSheet({kind: "player", step: "name", id: null, n: "", c: null, f: "", keep: false}); break;
            case "sound":
                Sound.set(!Sound.on);
                this._paintSound();
                if (Sound.on) Sound.play("done");
                break;
            case "month":
                this._sel = el.dataset.m;
                this._el.history.innerHTML = this._historyHtml(this._model());
                break;
            case "recap-off":
                this._recapOff = el.dataset.m;
                try { localStorage.setItem("pullup-recap-off", el.dataset.m); } catch (err) { /* egal */ }
                this._el.recap.innerHTML = "";
                break;
        }
    }

    // ------------------------------------------------------------ Fenster

    _openSheet(state) {
        this._stopCam();
        this._sheet = state;
        this._renderSheet();
    }

    _closeSheet() {
        this._stopCam();
        this._sheet = null;
        if (this._layerEl) this._layerEl.shadowRoot.querySelector(".sheetbox").innerHTML = "";
    }

    _renderSheet() {
        const S = this._sheet;
        if (!S) return;
        const box = this._layer().querySelector(".sheetbox");
        const M = this._model();
        let html = "";
        if (S.kind === "number") html = this._numberHtml(S, M);
        else if (S.kind === "detail") html = this._detailHtml(S, M);
        else if (S.kind === "player") html = this._playerHtml(S, M);
        if (!html) {
            this._closeSheet();
            return;
        }
        // Kamera und Zuschnitt nicht bei jedem Abo-Update neu aufbauen
        if (S.kind === "player" && (S.step === "photo" || S.step === "frame") && box.dataset.step === S.step && box.dataset.kind === "player") return;
        box.dataset.kind = S.kind;
        box.dataset.step = S.step || "";
        box.innerHTML = `<div class="scrim" data-act="scrim">${html}</div>`;
        if (S.kind === "player" && S.step === "photo") this._startCam();
        if (S.kind === "player" && S.step === "frame") this._setupFrame();
        if (S.kind === "player" && S.step === "name") {
            const inp = box.querySelector("#pe-name");
            if (inp && !S.focused) {
                S.focused = true;
                setTimeout(() => inp.focus(), 60);
            }
        }
    }

    _numberHtml(S, M) {
        const p = M.byId.get(S.pid);
        if (!p) return "";
        const d = new Date();
        d.setDate(d.getDate() - S.ago);
        const label = S.ago === 0 ? "heute" : `gestern, ${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
        return `<div class="sheet" style="--c:${p.c}" role="dialog" aria-label="Satz eintragen">
            <div class="sh-top"><div class="who-row"><img src="${esc(faceOf(p))}" alt=""><div><div class="nm">${esc(p.n)}</div><small>Satz von woanders nachtragen</small></div></div>
                <button class="x" data-act="close" aria-label="Schließen">✕</button></div>
            <div class="counter">
                <button class="btn" data-act="nm-" aria-label="Weniger">−</button>
                <output class="num">${S.n}</output>
                <button class="btn" data-act="nm+" aria-label="Mehr">+</button>
            </div>
            <div class="quick">${QUICK.map(q => `<button class="btn${q === S.n ? " sel" : ""}" data-act="nm-set" data-n="${q}">${q}</button>`).join("")}</div>
            <div class="seg"><button class="${S.ago === 0 ? "on" : ""}" data-act="nm-day" data-ago="0">Heute</button><button class="${S.ago === 1 ? "on" : ""}" data-act="nm-day" data-ago="1">Gestern</button></div>
            <div class="actions"><button class="btn ghost" data-act="close">Abbrechen</button>
                <button class="btn go" data-act="nm-save">${reps(S.n)} eintragen (${esc(label)})</button></div>
        </div>`;
    }

    _detailHtml(S, M) {
        const p = M.byId.get(S.pid);
        if (!p) return "";
        const all = M.all.get(p.id) || {total: 0, best: 0, bestAt: null};
        const L = levelFor(all.total);
        const lo = repsForLevel(L), hi = repsForLevel(L + 1);
        const pct = ((all.total - lo) / (hi - lo)) * 100;
        const s = M.stats(S.m, p.id);
        const sNow = M.stats(M.cur, p.id);
        const got = new Set(M.badges(S.m, p.id));
        const pe = M.entry(S.m, p.id);
        const first = M.keys[0] && M.keys[0] < M.cur ? M.keys[0] : M.cur;
        let days = `<div class="none">Keine Klimmzüge im ${esc(monthName(S.m))}.</div>`;
        if (pe && pe.chron.length) {
            const byDay = new Map();
            for (const x of pe.chron) {
                if (!byDay.has(x.day)) byDay.set(x.day, []);
                byDay.get(x.day).push(x);
            }
            const y = +S.m.slice(0, 4), mo = monthIdx(S.m);
            days = [...byDay.keys()].sort((a, b) => b - a).map(day => {
                const list = byDay.get(day);
                const wd = WD[new Date(y, mo, day).getDay()];
                const chips = list.map(x => {
                    const key = `${day}|${x.n}|${x.min ?? ""}|${x.i}`;
                    const t = x.min != null ? `${pad(Math.floor(x.min / 60))}:${pad(x.min % 60)}` : "nachgetragen";
                    return S.del === key
                        ? `<button class="chip del" data-act="d-del" data-key="${key}">✕ ${x.n} löschen?</button>`
                        : `<button class="chip${x.pb ? " pb" : ""}" data-act="d-del" data-key="${key}" title="${t}${x.pb ? " · Highscore" : ""}">${x.n}${x.pb ? " ★" : ""}</button>`;
                }).join("");
                return `<div class="day"><span class="dl">${wd} ${day}.${mo + 1}.</span><span class="chips">${chips}</span><span class="sum">${list.reduce((a, x) => a + x.n, 0)}</span></div>`;
            }).join("");
        }
        const bestAt = all.bestAt ? ` am ${all.bestAt.day}.${monthIdx(all.bestAt.m) + 1}.` : "";
        return `<div class="sheet" style="--c:${p.c}" role="dialog" aria-label="${esc(p.n)}">
            <div class="sh-top"><span class="eyebrow">Spieler</span><button class="x" data-act="close" aria-label="Schließen">✕</button></div>
            <div class="d-head"><img src="${esc(faceOf(p))}" alt="">
                <div style="flex:1;min-width:0"><div class="nm">${esc(p.n)}</div>
                <div class="lv">Level ${L} · ${esc(levelTitle(L))}</div>
                <div class="lvbar"><i style="width:${pct.toFixed(1)}%"></i></div>
                <small>Noch ${fmt(hi - all.total)} bis Level ${L + 1} (${esc(levelTitle(L + 1))})</small></div></div>
            <div class="d-stats">
                <div><b class="num">${fmt(sNow.total)}</b><small>${esc(MON[monthIdx(M.cur)])}</small></div>
                <div><b class="num">${fmt(sNow.today)}</b><small>Heute</small></div>
                <div><b class="num">${all.best || "–"}</b><small title="${esc(bestAt)}">Bestwert</small></div>
                <div><b class="num">${fmt(all.total)}</b><small>Insgesamt</small></div>
            </div>
            <h3><button class="mnav" data-act="d-month" data-k="-1" ${S.m <= first ? "disabled" : ""} aria-label="Monat davor">‹</button>
                ${esc(monthLabel(S.m))}: ${fmt(s.total)}
                <button class="mnav" data-act="d-month" data-k="1" ${S.m >= M.cur ? "disabled" : ""} aria-label="Monat danach">›</button></h3>
            <div class="days">${days}</div>
            <p style="font-size:14px">Einen Satz antippen, dann nochmal zum Löschen. ★ = neuer Bestwert.</p>
            <h3>Abzeichen im ${esc(monthName(S.m))}</h3>
            <div class="bgrid">${BADGES.map(b => `<div class="bdg ${got.has(b.id) ? "on" : "off"}"><span class="i">${b.icon}</span><span>${esc(b.name)}<small>${esc(b.desc)}</small></span></div>`).join("")}</div>
            <div class="actions">
                <button class="btn" data-act="d-edit">Name &amp; Foto ändern</button>
                <button class="btn go" data-act="d-number">+ Satz eintragen</button>
            </div>
            <div class="danger">${S.confirm
                ? `<p>${esc(p.n)} wirklich entfernen? Die Klimmzüge bleiben in der Monatsstatistik.</p>
                   <button class="btn ghost" data-act="d-keep">Doch nicht</button><button class="btn red" data-act="d-remove-yes">Ja, entfernen</button>`
                : `<button class="btn ghost small red" data-act="d-remove">Spieler entfernen</button>`}</div>
        </div>`;
    }

    _playerHtml(S, M) {
        const others = M.players.filter(p => p.id !== S.id);
        const used = new Set(others.map(p => p.c));
        if (!S.c) S.c = PALETTE.find(c => !used.has(c)) || PALETTE[0];
        const steps = ["Name", "Foto", "Fertig"];
        const at = S.step === "name" ? 0 : S.step === "photo" ? 1 : 2;
        const top = `<div class="sh-top"><div class="steps">${steps.map((s, i) => `<span class="${i === at ? "on" : i < at ? "done" : ""}">${s}</span>`).join("")}</div>
            <button class="x" data-act="close" aria-label="Schließen">✕</button></div>`;
        const title = S.id ? "Spieler bearbeiten" : "Neuer Spieler";

        if (S.step === "name") {
            return `<div class="sheet" style="--c:${S.c}" role="dialog" aria-label="${title}">${top}
                <h2>${title}</h2>
                <input id="pe-name" class="field" maxlength="20" placeholder="Name" value="${esc(S.n)}" autocomplete="off" enterkeyhint="next" aria-label="Name">
                <h3>Farbe</h3>
                <div class="swatches">${PALETTE.map(c => `<button class="sw${c === S.c ? " sel" : ""}${used.has(c) ? " used" : ""}" style="--c:${c}" data-act="pe-color" data-c="${c}" aria-label="Farbe ${c}"></button>`).join("")}</div>
                <div class="err">${esc(S.err || "")}</div>
                <div class="actions"><button class="btn ghost" data-act="close">Abbrechen</button><button class="btn go" data-act="pe-next">Weiter ▶</button></div>
            </div>`;
        }
        if (S.step === "photo") {
            const live = this._canLive();
            const keep = S.id && S.f;
            return `<div class="sheet" style="--c:${S.c}" role="dialog" aria-label="Foto">${top}
                <h2>Foto für ${esc(S.n)}</h2>
                ${live ? `<div class="cam"><video playsinline muted autoplay></video><div class="mask"></div><div class="count"></div><div class="flash"></div></div>
                    <p class="cam-msg">Gesicht in den Kreis, dann auslösen.</p>
                    <button class="btn go bigbtn" data-act="pe-snap">📸 Foto machen</button>`
                    : `<p>Dein Gesicht wird zum Spielerkopf: in der Kachel, auf der Klettertour und im Verlauf.</p>
                    <button class="btn go bigbtn" data-act="pe-capture">📸 Foto machen</button>`}
                <div class="err">${esc(S.err || "")}</div>
                <div class="actions">
                    <button class="btn ghost" data-act="pe-back">◀ Zurück</button>
                    <span class="grow"></span>
                    <button class="btn" data-act="pe-file">Aus Galerie</button>
                    ${keep ? `<button class="btn gold" data-act="pe-keep">Foto behalten</button>` : `<button class="btn" data-act="pe-skip">Ohne Foto</button>`}
                </div>
                <input type="file" accept="image/*" capture="user" id="pe-cap" hidden>
                <input type="file" accept="image/*" id="pe-lib" hidden>
            </div>`;
        }
        if (S.step === "frame") {
            return `<div class="sheet" style="--c:${S.c}" role="dialog" aria-label="Zuschneiden">${top}
                <h2>Kopf zurechtrücken</h2>
                <div class="frame-wrap"><canvas class="frame"></canvas>
                    <div class="prev"><img class="pv" alt="Vorschau">So sieht’s aus</div></div>
                <input class="zoom" type="range" min="8" max="70" step="1" aria-label="Kopfgröße">
                <p>Kreis aufs Gesicht ziehen, mit dem Regler die Größe einstellen.</p>
                <div class="err">${esc(S.err || "")}</div>
                <div class="actions"><button class="btn ghost" data-act="pe-retake">Neues Foto</button><span class="grow"></span>
                    <button class="btn go" data-act="pe-save">✓ Speichern</button></div>
            </div>`;
        }
        return "";
    }

    _onLayerInput(e) {
        const S = this._sheet;
        if (!S) return;
        if (e.target.id === "pe-name") S.n = e.target.value;
    }

    _onLayerChange(e) {
        const S = this._sheet;
        if (!S) return;
        if (e.target.id === "pe-cap" || e.target.id === "pe-lib") this._usePhoto(e.target);
    }

    _onLayerClick(e) {
        const el = e.target.closest("[data-act]");
        if (!el) return;
        // Klick auf den dunklen Rand schließt, Klick ins Fenster nicht
        if (el.dataset.act === "scrim" && e.target !== el) return;
        this._layerAct(el.dataset.act, el);
    }

    async _layerAct(act, el) {
        const S = this._sheet;
        const M = this._model();
        switch (act) {
            case "scrim":
            case "close":
                this._closeSheet();
                return;
            case "cele-close":
                clearTimeout(this._celeTimer);
                this._layer().querySelector(".celebox").innerHTML = "";
                return;
        }
        if (!S) return;
        switch (act) {
            // Satz nachtragen
            case "nm-":
                S.n = Math.max(1, S.n - 1);
                break;
            case "nm+":
                S.n = Math.min(200, S.n + 1);
                break;
            case "nm-set":
                S.n = +el.dataset.n;
                break;
            case "nm-day":
                S.ago = +el.dataset.ago;
                break;
            case "nm-save": {
                const when = new Date();
                let minute;
                if (S.ago) {
                    when.setDate(when.getDate() - S.ago);
                    minute = null;
                }
                const pid = S.pid, n = S.n;
                this._closeSheet();
                this._commitSet(pid, n, when, minute);
                return;
            }

            // Details
            case "d-month": {
                S.m = shiftMonth(S.m, +el.dataset.k);
                S.del = null;
                break;
            }
            case "d-del": {
                const key = el.dataset.key;
                if (S.del !== key) {
                    S.del = key;
                    break;
                }
                S.del = null;
                const [day, n, min] = key.split("|");
                this._removeSet(S.pid, S.m, [+day, +n, min === "" ? null : +min]);
                break;
            }
            case "d-number":
                this._openSheet({kind: "number", pid: S.pid, n: 5, ago: 0});
                return;
            case "d-edit": {
                const p = M.byId.get(S.pid);
                if (!p) return;
                this._openSheet({kind: "player", step: "name", id: p.id, n: p.n, c: p.c, f: p.f, keep: true});
                return;
            }
            case "d-remove":
                S.confirm = true;
                break;
            case "d-keep":
                S.confirm = false;
                break;
            case "d-remove-yes": {
                const p = M.byId.get(S.pid);
                this._closeSheet();
                if (p) {
                    this._removePlayer(p.id)
                        .then(() => this._toast({icon: "👋", text: `${p.n} ist raus. Die Klimmzüge bleiben in der Statistik.`}))
                        .catch(err => this._toast({icon: "⚠️", text: "Entfernen hat nicht geklappt: " + (err && err.message || err), kind: "bad"}));
                }
                return;
            }

            // Spieler anlegen / bearbeiten
            case "pe-color":
                S.c = el.dataset.c;
                break;
            case "pe-next": {
                const n = (S.n || "").trim().replace(/\s+/g, " ");
                if (!n) {
                    S.err = "Wie heißt du?";
                    break;
                }
                if (M.players.some(p => p.id !== S.id && p.n.toLowerCase() === n.toLowerCase())) {
                    S.err = `${n} gibt es schon.`;
                    break;
                }
                S.n = n;
                S.err = "";
                S.step = "photo";
                break;
            }
            case "pe-back":
                this._stopCam();
                S.step = "name";
                S.err = "";
                break;
            case "pe-snap":
                this._snap();
                return;
            case "pe-capture":
                this._layer().getElementById("pe-cap").click();
                return;
            case "pe-file":
                this._layer().getElementById("pe-lib").click();
                return;
            case "pe-skip":
                S.f = "";
                this._finishPlayer();
                return;
            case "pe-keep":
                this._finishPlayer();
                return;
            case "pe-retake":
                S.src = null;
                S.step = "photo";
                S.err = "";
                break;
            case "pe-save":
                if (S.src && S.frame) S.f = cropFace(S.src, S.frame);
                this._finishPlayer();
                return;
            default:
                return;
        }
        this._renderSheet();
    }

    async _finishPlayer() {
        const S = this._sheet;
        if (!S || S.saving) return;
        S.saving = true;
        this._stopCam();
        const isNew = !S.id;
        try {
            const p = await this._savePlayer({id: S.id, n: S.n, c: S.c, f: S.f});
            this._closeSheet();
            Sound.play("badge");
            this._toast({icon: isNew ? "🎮" : "✅", text: isNew ? `Willkommen, ${p.n}! Tipp dein Gesicht für jeden Klimmzug.` : `${p.n} gespeichert`, kind: isNew ? "gold" : "", ms: 5000});
        } catch (err) {
            S.saving = false;
            S.err = "Speichern hat nicht geklappt: " + (err && err.message || err);
            const box = this._layer().querySelector(".sheetbox");
            box.dataset.step = "";
            this._renderSheet();
        }
    }

    // ------------------------------------------------------------ Kamera

    _canLive() {
        return !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && !this._noLive;
    }

    async _startCam() {
        if (!this._canLive()) return;
        const root = this._layer();
        const video = root.querySelector(".cam video");
        if (!video) return;
        try {
            this._stopCam();
            const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: "user", width: {ideal: 1280}, height: {ideal: 960}}, audio: false});
            // Fenster inzwischen zu?
            if (!this._sheet || this._sheet.step !== "photo" || !video.isConnected) {
                stream.getTracks().forEach(t => t.stop());
                return;
            }
            this._stream = stream;
            video.srcObject = stream;
            await video.play().catch(() => {});
        } catch (err) {
            // Keine Kamera oder nicht erlaubt: auf die Kamera-App umschalten
            this._noLive = true;
            if (this._sheet) {
                this._sheet.err = err && err.name === "NotAllowedError" ? "Kamera nicht erlaubt. Dann eben mit der Kamera-App:" : "Keine Live-Kamera gefunden. Dann eben mit der Kamera-App:";
                const box = root.querySelector(".sheetbox");
                box.dataset.step = "";
                this._renderSheet();
            }
        }
    }

    _stopCam() {
        clearInterval(this._countTimer);
        if (this._stream) {
            this._stream.getTracks().forEach(t => t.stop());
            this._stream = null;
        }
    }

    // 3 – 2 – 1 – Klick
    _snap() {
        const root = this._layer();
        const video = root.querySelector(".cam video");
        const count = root.querySelector(".cam .count");
        if (!video || !this._stream || this._counting) return;
        this._counting = true;
        let k = 3;
        count.textContent = k;
        Sound.play("tap", 5);
        this._countTimer = setInterval(async () => {
            k -= 1;
            if (k > 0) {
                count.textContent = k;
                Sound.play("tap", 5 + (3 - k) * 4);
                return;
            }
            clearInterval(this._countTimer);
            this._counting = false;
            count.textContent = "";
            if (!video.videoWidth) return;
            root.querySelector(".cam .flash").classList.add("go");
            Sound.play("done");
            // So speichern, wie man sich im Vorschaubild sieht (gespiegelt)
            const c = document.createElement("canvas");
            c.width = video.videoWidth;
            c.height = video.videoHeight;
            const g = c.getContext("2d");
            g.translate(c.width, 0);
            g.scale(-1, 1);
            g.drawImage(video, 0, 0);
            this._stopCam();
            const S = this._sheet;
            if (!S) return;
            S.src = c;
            // Der Kreis im Vorschaubild sitzt bei 50 % / 46 % und ist 62 % der kürzeren Seite groß
            const side = Math.min(c.width, c.height);
            S.frame = {cx: c.width / 2, cy: (c.height - side) / 2 + side * 0.46, r: side * 0.31};
            S.step = "frame";
            S.err = "";
            this._renderSheet();
        }, 700);
    }

    async _usePhoto(input) {
        const S = this._sheet;
        const f = input.files && input.files[0];
        input.value = "";
        if (!S || !f) return;
        try {
            this._stopCam();
            S.src = await loadImage(f);
            S.frame = await autoFrame(S.src);
            S.step = "frame";
            S.err = "";
        } catch (err) {
            S.err = err.message;
            this._layer().querySelector(".sheetbox").dataset.step = "";
        }
        this._renderSheet();
    }

    // Zuschneiden: Kreis verschieben, Größe per Regler
    _setupFrame() {
        const S = this._sheet;
        const root = this._layer();
        const view = root.querySelector("canvas.frame");
        const pv = root.querySelector(".pv");
        const zoom = root.querySelector(".zoom");
        if (!S || !S.src || !view) return;
        const src = S.src;
        const V = 300;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        view.width = view.height = V * dpr;
        const k = Math.min(V / src.width, V / src.height);
        const ox = (V - src.width * k) / 2, oy = (V - src.height * k) / 2;
        const g = view.getContext("2d");
        const short = Math.min(src.width, src.height);
        zoom.value = Math.round((S.frame.r / short) * 100);
        const draw = () => {
            const f = S.frame;
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.fillStyle = "#05030a";
            g.fillRect(0, 0, V, V);
            g.drawImage(src, ox, oy, src.width * k, src.height * k);
            g.fillStyle = "rgba(5,3,10,.62)";
            g.beginPath();
            g.rect(0, 0, V, V);
            g.arc(ox + f.cx * k, oy + f.cy * k, f.r * k, 0, Math.PI * 2, true);
            g.fill("evenodd");
            g.setLineDash([8, 6]);
            g.lineWidth = 3;
            g.strokeStyle = "#39e6ff";
            g.beginPath();
            g.arc(ox + f.cx * k, oy + f.cy * k, f.r * k, 0, Math.PI * 2);
            g.stroke();
            g.setLineDash([]);
        };
        let queued = false;
        const refresh = () => {
            draw();
            if (queued) return;
            queued = true;
            requestAnimationFrame(() => {
                queued = false;
                pv.src = cropFace(src, S.frame, 120);
            });
        };
        let drag = null;
        view.addEventListener("pointerdown", e => {
            view.setPointerCapture(e.pointerId);
            drag = {x: e.clientX, y: e.clientY, cx: S.frame.cx, cy: S.frame.cy};
        });
        view.addEventListener("pointermove", e => {
            if (!drag) return;
            const scale = V / view.getBoundingClientRect().width;
            S.frame.cx = Math.max(0, Math.min(src.width, drag.cx + ((e.clientX - drag.x) * scale) / k));
            S.frame.cy = Math.max(0, Math.min(src.height, drag.cy + ((e.clientY - drag.y) * scale) / k));
            refresh();
        });
        const end = () => { drag = null; };
        view.addEventListener("pointerup", end);
        view.addEventListener("pointercancel", end);
        zoom.addEventListener("input", () => {
            S.frame.r = (Number(zoom.value) / 100) * short;
            refresh();
        });
        refresh();
    }
}

if (!customElements.get("pullup-card")) {
    customElements.define("pullup-card", PullupCard);
    window.customCards = window.customCards || [];
    window.customCards.push({type: "pullup-card", name: "Pull-up Club", description: "Klimmzüge zählen, Monats-Klettertour, Spieler mit Foto", preview: false});
    console.info(`%c PULL-UP CLUB %c ${PU_VERSION} `, "background:#ff2d55;color:#fff;font-weight:700", "background:#1c1231;color:#ffcc33");
}
