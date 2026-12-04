// The one clock of the trailer. The picture (trailer.js) and the music (soundtrack.mjs) both take
// their times from here, so every cut, slam and hit lands on the beat.
//
// Part A: the "Carol of the Bells" ostinato (Leontovych's Shchedryk), 3/4 in G minor.
// Part B: "Jingle Bells", 4/4 in G major. Both at 200 BPM.

export const FPS = 30;
export const BEAT = 0.3;
export const BAR_A = 3 * BEAT;
export const BAR_B = 4 * BEAT;
export const PART_B = 18 * BAR_A; // 16.2 s

// The time of a bar and beat (beats may be fractions) in part A or part B.
export const a = (bar, beat = 0) => +(bar * BAR_A + beat * BEAT).toFixed(4);
export const b = (bar, beat = 0) => +(PART_B + bar * BAR_B + beat * BEAT).toFixed(4);

export const T = {
  climb: a(0),        // EVERY PULL-UP LIFTS US ALL: the climb
  lifts: a(0, 2),
  countFrom: a(1),    // the meters run up, past three landmarks, to 828 m
  countTo: a(2),
  howHigh: a(2, 0.4), // HOW HIGH WILL WE CLIMB?
  returns: a(3),      // This December... the bar returns
  barSlam: a(4),
  build: a(5),
  gap: a(5, 2.5),     // a breath of silence before the thunder
  krampus: a(6),      // thunder, Krampus on his chains
  name: a(6, 1),
  lazy: a(6, 2),
  rule: a(8),         // 1 pull-up every 30 minutes...
  every: a(8, 1),
  timerFrom: a(8, 1.5),
  yank: a(9),         // ...or into the sack
  sackShut: a(9, 1),
  stamp: a(10),       // NAUGHTY LIST
  everybody: a(11),   // EVERYBODY UP!
  up: a(11, 1),
  crewFrom: a(11, 1.5),
  power: a(13),       // Power Hour
  ko: a(17),
  hang: b(0),         // the dead hang
  hangWord: b(0, 0.5),
  clockFrom: b(0, 1), // the clock runs from 0:00...
  hangCap: b(1),
  clockTo: b(1, 2),   // ...to 1:30
  outfit: b(2),       // dress up your fighter: nothing to bring
  fighter: b(2, 0.5),
  gearFrom: b(2, 1),
  elf: b(3, 1),       // not pulling tonight? come as an elf
  title: b(4),        // the title card, "Jingle bells, jingle bells..."
  ofThe: b(4, 1),
  klimmzug: b(4, 2),
  date: b(5),
  back: b(5, 2),      // THE PULL-UP IS BACK.
  shine: b(6),
  final: b(7),        // "...all the way!"
};

// The climb: each landmark grows in on a beat, the moment the counter passes its height.
export const LANDMARKS = [
  { id: 'xmastree', m: 45, t: a(1, 1) },
  { id: 'eiffel', m: 330, t: a(1, 2) },
  { id: 'burj', m: 828, t: a(2) },
];
const METER_KEYS = [[T.countFrom, 0], ...LANDMARKS.map((l) => [l.t, l.m])];

// The meters climbed at time t: faster and faster, one landmark per beat.
export function metersAt(t) {
  if (t <= METER_KEYS[0][0]) return 0;
  for (let i = 1; i < METER_KEYS.length; i++) {
    const [t1, m1] = METER_KEYS[i];
    const [t0, m0] = METER_KEYS[i - 1];
    if (t <= t1) {
      const p = (t - t0) / (t1 - t0);
      return m0 + (m1 - m0) * (i === METER_KEYS.length - 1 ? 1 - (1 - p) ** 2 : p);
    }
  }
  return METER_KEYS.at(-1)[1];
}

// Everybody Up!: the crew grabs the bar one after the other, an eighth note apart.
export const CREW = Array.from({ length: 8 }, (_, i) => +(T.crewFrom + i * BEAT / 2).toFixed(4));

// Power Hour: every hit takes 1/12 of Krampus' HP, the final form goes twice as fast, so the
// forms change on the downbeats and the K.O. lands on bar 17.
export const HITS = [
  [13, 1], [13, 2], [14, 0], [14, 1], [14, 2], [15, 0], [15, 1], [15, 2],
  [16, 0], [16, 0.5], [16, 1], [16, 1.5], [16, 2], [16, 2.5], [17, 0],
].map(([bar, beat]) => a(bar, beat));
export const FORM_AT = { 2: a(14), 3: a(15), 4: a(16) };

// Krampus' HP (1 = full) right after time t.
export function hpAt(t) {
  let hp = 1;
  for (const h of HITS) if (t >= h) hp -= h >= FORM_AT[4] ? 1 / 24 : 1 / 12;
  return Math.max(0, hp);
}

// The dead hang: the clock races from 0:00 to 1:30 (HANG_S seconds), one tick per eighth note.
export const HANG_S = 90;
export const TICKS = Array.from({ length: Math.round((T.clockTo - T.clockFrom) / (BEAT / 2)) }, (_, i) => +(T.clockFrom + i * BEAT / 2).toFixed(4));
export const hangSecAt = (t) => HANG_S * (1 - (1 - Math.min(1, Math.max(0, (t - T.clockFrom) / (T.clockTo - T.clockFrom)))) ** 1.6);

// The outfits pop in one per eighth note.
export const GEAR_AT = Array.from({ length: 8 }, (_, i) => +(T.gearFrom + i * BEAT / 2).toFixed(4));

export const DURATION = b(8) + 0.4;  // 26.2 s
export const FRAMES = Math.round(DURATION * FPS);
export const POSTER_T = DURATION - 0.5; // the finished title card: the poster and the first two frames
