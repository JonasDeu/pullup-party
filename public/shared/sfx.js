// Chiptune sound effects, synthesized live with Web Audio (no audio files needed).

let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;
let baseVol = 0.55;

export function unlockAudio(volume = 0.55) {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    baseVol = volume;
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export const audioReady = () => Boolean(ctx && ctx.state === 'running');
export const setMuted = (m) => { muted = m; };
export const audioCtx = () => ctx;

// The effects step back while an announcement plays, so the voice stands out.
export function duck(ms, level = 0.3) {
  if (!ctx || !master) return;
  const g = master.gain;
  const t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(baseVol * level, t + 0.08);
  g.setValueAtTime(baseVol * level, t + ms / 1000);
  g.linearRampToValueAtTime(baseVol, t + ms / 1000 + 0.5);
}

function tone({ f = 440, f2 = null, type = 'square', dur = 0.12, vol = 0.25, at = 0, attack = 0.004, release = 0.06 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t0);
  if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.setValueAtTime(vol, t0 + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.2, vol = 0.3, at = 0, freq = 1200, q = 0.8, type = 'lowpass', sweep = null }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.setValueAtTime(freq, t0);
  if (sweep) filt.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
  filt.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filt).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const note = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note -> Hz

function seq(notes, { step = 0.09, type = 'square', vol = 0.18, len = 0.85 } = {}) {
  notes.forEach((n, i) => {
    if (n == null) return;
    const [m, steps = 1] = Array.isArray(n) ? n : [n];
    tone({ f: note(m), type, dur: step * steps * len, vol, at: i * step });
  });
}

export const sfx = {
  // Each rep climbs a semitone, like collecting coins.
  rep(combo = 1) {
    const n = 60 + Math.min(combo - 1, 26);
    tone({ f: note(n), f2: note(n + 7), dur: 0.08, vol: 0.2 });
    tone({ f: note(n + 12), type: 'triangle', dur: 0.07, vol: 0.12, at: 0.035 });
  },
  hit() {
    noise({ dur: 0.16, vol: 0.4, freq: 2400, sweep: 300 });
    tone({ f: 140, f2: 45, type: 'sawtooth', dur: 0.18, vol: 0.22 });
  },
  tap() { tone({ f: 880, f2: 1320, dur: 0.05, vol: 0.12, type: 'triangle' }); },
  // A cheer from someone's phone: a quick rising whoosh with a spark on top.
  cheer() {
    noise({ dur: 0.22, vol: 0.09, freq: 700, sweep: 2600, type: 'bandpass', q: 1.8 });
    tone({ f: 1200, f2: 1900, dur: 0.08, vol: 0.05, type: 'triangle', at: 0.06 });
  },
  undo() { tone({ f: 520, f2: 200, dur: 0.16, vol: 0.15 }); },
  combo(c) { seq([72, 76, 79, 84].slice(0, c >= 20 ? 4 : 3), { step: 0.06, vol: 0.14 }); },
  setEnd(big) { big ? seq([79, 76, 72, [84, 3]], { step: 0.08, vol: 0.14 }) : seq([72, 67], { step: 0.07, vol: 0.1 }); },
  levelUp() { seq([60, 64, 67, 72, 76, [79, 3]], { step: 0.065, vol: 0.17 }); seq([48, null, 55, null, [60, 3]], { step: 0.065, vol: 0.12, type: 'triangle' }); },
  highScore() {
    seq([67, 67, 67, [72, 2], null, 71, 72, [76, 4]], { step: 0.1, vol: 0.18 });
    seq([55, null, 55, [60, 2], null, 59, 60, [64, 4]], { step: 0.1, vol: 0.12, type: 'triangle' });
  },
  quest() {
    seq([72, 76, 79, 84, 79, 84, [88, 4]], { step: 0.09, vol: 0.17 });
    seq([48, 52, 55, 60, 55, 60, [64, 4]], { step: 0.09, vol: 0.12, type: 'triangle' });
    noise({ dur: 0.5, vol: 0.12, at: 0.55, freq: 6000, type: 'highpass' });
  },
  challenger() {
    tone({ f: 110, f2: 55, type: 'sawtooth', dur: 0.5, vol: 0.25 });
    noise({ dur: 0.6, vol: 0.25, freq: 400, sweep: 4000, type: 'bandpass', q: 2 });
    seq([null, null, null, null, null, 64, 67, [76, 4]], { step: 0.08, vol: 0.16 });
  },
  countdown(final = false) { tone({ f: final ? 1320 : 660, dur: final ? 0.5 : 0.14, vol: 0.22 }); },
  fight() {
    noise({ dur: 0.7, vol: 0.4, freq: 300, sweep: 60 });
    tone({ f: 98, f2: 49, type: 'sawtooth', dur: 0.7, vol: 0.3 });
    seq([60, 63, 67, [72, 3]], { step: 0.07, vol: 0.18, type: 'sawtooth' });
  },
  boom() {
    noise({ dur: 1.2, vol: 0.55, freq: 1800, sweep: 40 });
    tone({ f: 80, f2: 30, type: 'sine', dur: 1, vol: 0.5 });
  },
  victory() {
    seq([67, 72, 76, [79, 2], 76, [79, 6]], { step: 0.12, vol: 0.18 });
    seq([55, 60, 64, [67, 2], 64, [67, 6]], { step: 0.12, vol: 0.12, type: 'triangle' });
    seq([43, null, 48, null, 52, null, [55, 6]], { step: 0.12, vol: 0.12, type: 'sawtooth' });
  },
  gameOver() { seq([67, 66, 65, [64, 6]], { step: 0.22, vol: 0.16, type: 'triangle' }); },
  warn() { tone({ f: 990, dur: 0.09, vol: 0.14 }); tone({ f: 990, dur: 0.09, vol: 0.14, at: 0.14 }); },
  // Red alert before an announcement: a two-tone klaxon.
  alarm() {
    for (let i = 0; i < 6; i++) tone({ f: i % 2 ? 392 : 523, type: 'sawtooth', dur: 0.4, vol: 0.2, at: i * 0.44, attack: 0.03, release: 0.12 });
    noise({ dur: 2.6, vol: 0.06, freq: 900, type: 'bandpass', q: 3 });
  },
  // Krampus transforms: a rising rumble, then the boom.
  mutate() {
    noise({ dur: 1.2, vol: 0.35, freq: 120, sweep: 2400, type: 'bandpass', q: 1.2 });
    tone({ f: 55, f2: 220, type: 'sawtooth', dur: 1.1, vol: 0.22 });
    noise({ dur: 1, vol: 0.5, at: 1.15, freq: 1600, sweep: 40 });
    tone({ f: 90, f2: 30, type: 'sine', dur: 0.9, vol: 0.45, at: 1.15 });
  },
  penalty() { seq([84, 80, 76, 72, 68, [64, 3]], { step: 0.06, vol: 0.16, type: 'sawtooth' }); },
  tick() { tone({ f: 1800, dur: 0.02, vol: 0.08, type: 'square' }); },
  badge() { seq([84, 88, [91, 2]], { step: 0.06, vol: 0.12, type: 'triangle' }); },
  whoosh() { noise({ dur: 0.4, vol: 0.2, freq: 300, sweep: 3000, type: 'bandpass', q: 1.5 }); },
  // Sleigh bells: a shimmer of little bell strikes.
  jingle() {
    for (let i = 0; i < 10; i++) {
      const at = i * 0.07 + Math.random() * 0.03;
      tone({ f: 2093 + Math.random() * 600, f2: 2093, type: 'triangle', dur: 0.12, vol: 0.06, at });
      tone({ f: 3136 + Math.random() * 400, type: 'sine', dur: 0.08, vol: 0.04, at: at + 0.01 });
    }
    noise({ dur: 0.8, vol: 0.05, freq: 7000, type: 'highpass' });
  },
  // Into Krampus' sack: a falling whoosh, a thud and the chain.
  sack() {
    noise({ dur: 0.5, vol: 0.25, freq: 3000, sweep: 200, type: 'bandpass', q: 1.4 });
    tone({ f: 330, f2: 70, type: 'sawtooth', dur: 0.5, vol: 0.18 });
    noise({ dur: 0.35, vol: 0.5, at: 0.5, freq: 500, sweep: 60 });
    tone({ f: 70, f2: 35, type: 'sine', dur: 0.4, vol: 0.45, at: 0.5 });
    for (let i = 0; i < 5; i++) noise({ dur: 0.05, vol: 0.12, at: 0.75 + i * 0.07, freq: 5000, type: 'bandpass', q: 6 });
  },
  // Out of the sack: free again.
  freed() {
    seq([67, 71, 74, [79, 3]], { step: 0.07, vol: 0.15, type: 'triangle' });
    tone({ f: 1568, f2: 2093, type: 'sine', dur: 0.3, vol: 0.06, at: 0.25 });
  },
  // Camera shutter: click, clack, a little flash whine.
  shutter() {
    noise({ dur: 0.04, vol: 0.45, freq: 3500, type: 'highpass' });
    noise({ dur: 0.07, vol: 0.35, at: 0.09, freq: 1800, type: 'bandpass', q: 1.2 });
    tone({ f: 2400, f2: 5200, type: 'sine', dur: 0.35, vol: 0.05, at: 0.12 });
  },
};
