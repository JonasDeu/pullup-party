// The trailer's music, synthesized from scratch (no samples): writes soundtrack.wav (44.1 kHz,
// stereo, 16 bit), exactly as long as the video.
//
// Part A: the ostinato of "Carol of the Bells" (Mykola Leontovych's Shchedryk, public domain) as
// chiptune over a falling bass, with sleigh bells, thunder, chains and fight sounds.
// Part B: "Jingle Bells" (James Lord Pierpont, public domain), the verse under the dead hang and
// the dress-up, the chorus on the title card. All times come from timeline.js.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { T, a, b, BEAT, DURATION, HITS, FORM_AT, CREW, TICKS, GEAR_AT, LANDMARKS } from './timeline.js';

const SR = 44100;
const N = Math.ceil(DURATION * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);
const VERB = new Float32Array(N); // the reverb send (mono)
const TAU = 2 * Math.PI;

let seed = 20261205;
const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const noise = () => rand() * 2 - 1;

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function hz(name) {
  const m = /^([A-G])([b#]?)(-?\d)$/.exec(name);
  const n = 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((n - 69) / 12);
}

// ---------- building blocks ----------

function render(dur, fn) {
  const n = Math.max(1, Math.round(dur * SR));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fn(i / SR, i);
  return out;
}

// Adds a mono sound at time t0: gain, pan (-1 left .. 1 right), reverb send.
function mix(sig, t0, { gain = 1, pan = 0, verb = 0 } = {}) {
  const s0 = Math.round(t0 * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = 0; i < sig.length; i++) {
    const k = s0 + i;
    if (k < 0 || k >= N) continue;
    const v = sig[i];
    L[k] += v * gl;
    R[k] += v * gr;
    if (verb) VERB[k] += v * gain * verb;
  }
}

function adsr(t, dur, at = 0.004, de = 0.08, su = 0.7, re = 0.05) {
  if (t < at) return t / at;
  if (t < at + de) return 1 - ((1 - su) * (t - at)) / de;
  if (t < dur) return su;
  if (t < dur + re) return su * (1 - (t - dur) / re);
  return 0;
}

class Biquad {
  constructor(type, f, q = 0.707) { this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; this.set(type, f, q); }
  set(type, f, q = 0.707) {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR;
    const c = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    let b0;
    let b1;
    let b2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

// Band-limited steps (polyBLEP), so the square waves don't alias.
function blep(t, dt) {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

// The chiptune voice: a pulse wave with an envelope, vibrato and an optional slide.
function pulse(freq, dur, { duty = 0.5, at = 0.004, de = 0.08, su = 0.6, re = 0.05, vib = 0, vibDelay = 0.12, slide = 0 } = {}) {
  let ph = 0;
  return render(dur + re, (t) => {
    let f = freq;
    if (vib && t > vibDelay) f *= 1 + vib * Math.sin(TAU * 5.6 * (t - vibDelay));
    if (slide) f *= 2 ** ((slide * Math.min(1, t / dur)) / 12);
    const dt = f / SR;
    ph += dt;
    if (ph >= 1) ph -= 1;
    let v = ph < duty ? 1 : -1;
    v += blep(ph, dt);
    v -= blep((ph - duty + 1) % 1, dt);
    return (v - (2 * duty - 1)) * adsr(t, dur, at, de, su, re);
  });
}

function saw(freq, dur, { at = 0.01, de = 0.2, su = 0.7, re = 0.12, vib = 0, cutoff = 3000 } = {}) {
  let ph = 0;
  const lp = new Biquad('lp', cutoff, 0.8);
  return render(dur + re, (t) => {
    const f = freq * (1 + (vib && t > 0.15 ? vib * Math.sin(TAU * 5.2 * (t - 0.15)) : 0));
    const dt = f / SR;
    ph += dt;
    if (ph >= 1) ph -= 1;
    return lp.run(2 * ph - 1 - blep(ph, dt)) * adsr(t, dur, at, de, su, re);
  });
}

function tri(freq, dur, { at = 0.003, de = 0.05, su = 0.9, re = 0.03 } = {}) {
  let ph = 0;
  return render(dur + re, (t) => {
    ph = (ph + freq / SR) % 1;
    return (4 * Math.abs(ph - 0.5) - 1) * adsr(t, dur, at, de, su, re);
  });
}

// FM bells: the music box (harmonic) and church-ish bells (inharmonic).
function bell(freq, dur = 1.2, { ratio = 3.5, index = 3, decay = 0.6 } = {}) {
  return render(dur, (t) => {
    const env = Math.exp(-t / decay) * Math.min(1, t / 0.002);
    const ix = index * Math.exp(-t / (decay * 0.4));
    return Math.sin(TAU * freq * t + ix * Math.sin(TAU * freq * ratio * t)) * env;
  });
}
const musicBox = (f, dur = 0.9) => bell(f, dur, { ratio: 4, index: 1.4, decay: 0.32 });

const sum = (...sigs) => {
  const out = new Float32Array(Math.max(...sigs.map((s) => s.length)));
  for (const s of sigs) for (let i = 0; i < s.length; i++) out[i] += s[i];
  return out;
};
const scale = (sig, g) => sig.map((v) => v * g);

// ---------- drums and noises ----------

function kick() {
  let ph = 0;
  return render(0.42, (t) => {
    ph += (46 + 120 * Math.exp(-t / 0.035)) / SR;
    const body = Math.sin(TAU * ph) * Math.exp(-t / 0.2);
    const click = t < 0.004 ? noise() * (1 - t / 0.004) * 0.5 : 0;
    return Math.tanh((body + click) * 1.6);
  });
}

function snare() {
  const hp = new Biquad('hp', 900, 0.7);
  const bp = new Biquad('bp', 3200, 0.8);
  let ph = 0;
  return render(0.28, (t) => {
    ph += 185 / SR;
    const tone = Math.sin(TAU * ph) * Math.exp(-t / 0.045) * 0.6;
    const n = noise();
    return tone + (hp.run(n) * 0.8 + bp.run(n) * 0.5) * Math.exp(-t / 0.1);
  });
}

function hat(open = false) {
  const hp = new Biquad('hp', 7500, 0.7);
  return render(open ? 0.3 : 0.06, (t) => hp.run(noise()) * Math.exp(-t / (open ? 0.09 : 0.016)));
}

function crash(len = 1.8) {
  const hp = new Biquad('hp', 3800, 0.6);
  const parts = [3240, 4410, 5820, 7350];
  return render(len, (t) => {
    let m = 0;
    for (const p of parts) m += Math.sin(TAU * p * t + 2 * Math.sin(TAU * p * 1.41 * t));
    return (hp.run(noise()) * 0.8 + m * 0.05) * Math.exp(-t / 0.55) * Math.min(1, t / 0.002);
  });
}

// One shake of sleigh bells: a few tiny bells hit within 30 ms.
function jingle() {
  const hits = [];
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) hits.push({ t: rand() * 0.03, f: 2600 + rand() * 3600, f2: 1.47 + rand() * 0.6, d: 0.025 + rand() * 0.05, g: 0.5 + rand() * 0.5 });
  const hp = new Biquad('hp', 5000, 0.7);
  return render(0.22, (t) => {
    let v = 0;
    for (const h of hits) {
      const tt = t - h.t;
      if (tt < 0) continue;
      v += h.g * Math.exp(-tt / h.d) * (Math.sin(TAU * h.f * tt) + 0.6 * Math.sin(TAU * h.f * h.f2 * tt));
    }
    return (v + hp.run(noise()) * 0.35 * Math.exp(-t / 0.04)) * 0.3;
  });
}

// Chains rattling: lots of little metal clinks.
function chains(dur = 1.1) {
  const clinks = [];
  for (let t = 0; t < dur;) {
    t += 0.012 + rand() * 0.05 * (1 + (2 * t) / dur);
    clinks.push({ t, f: 1500 + rand() * 2600, f2: 2.3 + rand() * 0.8, d: 0.02 + rand() * 0.04, g: Math.max(0, 1 - t / dur) * (0.5 + rand() * 0.5) });
  }
  const bp = new Biquad('bp', 2500, 0.6);
  return render(dur + 0.25, (t) => {
    let v = 0;
    for (const c of clinks) {
      const tt = t - c.t;
      if (tt < 0 || tt > 0.25) continue;
      v += c.g * Math.exp(-tt / c.d) * (Math.sin(TAU * c.f * tt) + 0.5 * Math.sin(TAU * c.f * c.f2 * tt));
    }
    return (v + bp.run(noise()) * 0.15 * Math.max(0, 1 - t / dur)) * 0.35;
  });
}

function thunder() {
  const lp = new Biquad('lp', 1400, 0.7);
  const lp2 = new Biquad('lp', 170, 0.7);
  let brown = 0;
  return render(3.4, (t) => {
    const crack = t < 0.3 ? noise() * Math.exp(-t / 0.07) : 0;
    brown = brown * 0.985 + noise() * 0.15;
    const roll = 0.6 + 0.4 * Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1);
    const rumble = lp2.run(brown) * 3.2 * Math.min(1, t / 0.04) * Math.exp(-t / 1.1) * roll;
    return lp.run(crack) * 0.9 + rumble;
  });
}

function boom(f0 = 90, f1 = 30, dur = 1.2) {
  let ph = 0;
  return render(dur, (t) => {
    ph += (f1 + (f0 - f1) * Math.exp(-t / 0.12)) / SR;
    return Math.tanh(1.8 * Math.sin(TAU * ph) * Math.exp(-t / (dur * 0.33)));
  });
}

function riser(dur) {
  const bp = new Biquad('bp', 300, 1.4);
  return render(dur, (t, i) => {
    const p = t / dur;
    if (i % 32 === 0) bp.set('bp', 300 + 7000 * p * p, 1.4);
    return bp.run(noise()) * p * p * 1.6;
  });
}

function whoosh(dur = 0.3, f0 = 500, f1 = 3000) {
  const bp = new Biquad('bp', f0, 1.2);
  return render(dur, (t, i) => {
    const p = t / dur;
    if (i % 32 === 0) bp.set('bp', f0 + (f1 - f0) * p, 1.2);
    return bp.run(noise()) * Math.sin(Math.PI * p) * 1.4;
  });
}

function wind(dur, peak = 1) {
  const bp = new Biquad('bp', 500, 0.8);
  return render(dur, (t, i) => {
    if (i % 64 === 0) bp.set('bp', 380 + 260 * Math.sin(t * 1.7) + 140 * Math.sin(t * 4.3), 0.9);
    return bp.run(noise()) * peak * Math.min(1, t / 0.6) * Math.min(1, (dur - t) / 0.3);
  });
}

// Everybody Up!: the two-tone alarm, switching every beat.
function siren(dur) {
  let ph = 0;
  const lp = new Biquad('lp', 2600, 0.7);
  return render(dur, (t) => {
    const f = (Math.floor(t / BEAT) % 2 === 0 ? 880 : 660) * (1 + 0.012 * Math.sin(t * 38));
    const dt = f / SR;
    ph += dt;
    if (ph >= 1) ph -= 1;
    const v = (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep((ph + 0.5) % 1, dt);
    return lp.run(v) * Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.05);
  });
}

// An 8-bit punch for every hit on Krampus.
function punch() {
  let ph = 0;
  const lp = new Biquad('lp', 2400, 0.7);
  return render(0.18, (t) => {
    ph = (ph + (90 + 520 * Math.exp(-t / 0.02)) / SR) % 1;
    return lp.run((ph < 0.5 ? 0.6 : -0.6) + noise() * 0.8 * Math.exp(-t / 0.015)) * Math.exp(-t / 0.06);
  });
}

function chirp(f0, f1, dur = 0.09) {
  let ph = 0;
  return render(dur, (t) => {
    ph += (f0 + ((f1 - f0) * t) / dur) / SR;
    return Math.sin(TAU * ph) * Math.sin((Math.PI * t) / dur);
  });
}

// The bar landing: an inharmonic metal bar (free-free beam modes).
function clang() {
  const modes = [[420, 1, 0.9], [1157, 0.6, 0.6], [2270, 0.4, 0.4], [3752, 0.25, 0.25]];
  return render(1.6, (t) => {
    let v = 0;
    for (const [f, g, d] of modes) v += g * Math.sin(TAU * f * t) * Math.exp(-t / d);
    return (v * 0.5 + (t < 0.003 ? noise() * 0.5 : 0)) * Math.min(1, t / 0.001);
  });
}

function rustle(dur) {
  const bp = new Biquad('bp', 1300, 0.7);
  return render(dur, (t) => bp.run(noise()) * (0.4 + 0.6 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.1))) * Math.min(1, (dur - t) / 0.1));
}

const blip = (f, dur = 0.05, duty = 0.5) => pulse(f, dur, { duty, at: 0.001, de: 0.03, su: 0.5, re: 0.02 });

// ---------- the score ----------

const A_ROOTS = ['G', 'G', 'G', 'G', 'Eb', 'D', 'G', 'F', 'Eb', 'D', 'G', 'Eb', 'D', 'G', 'F', 'Eb', 'D', 'G'];
const CHORD = { G: ['G3', 'Bb3', 'D4'], F: ['F3', 'A3', 'C4'], Eb: ['Eb3', 'G3', 'Bb3'], D: ['D3', 'F#3', 'A3'], Gmaj: ['G3', 'B3', 'D4'], C: ['C3', 'E3', 'G3'], Dmaj: ['D3', 'F#3', 'A3'] };
const OSTINATO = [['Bb4', 0, 1], ['A4', 1, 0.5], ['Bb4', 1.5, 0.5], ['G4', 2, 1]];
const COUNTER = { G: 'D5', F: 'C5', Eb: 'Bb4', D: 'A4' };
const up = (name, oct = 1) => name.replace(/-?\d$/, (d) => String(Number(d) + oct));

function partA() {
  for (let bar = 0; bar < 17; bar++) {
    const t0 = a(bar);
    const root = A_ROOTS[bar];
    const cut = bar === 5 ? T.gap : Infinity; // the breath before the thunder

    // The ostinato: a music box all along, the chiptune lead from the Krampus scene on.
    for (const [note, beat, len] of OSTINATO) {
      const t = t0 + beat * BEAT;
      if (t >= cut) continue;
      mix(musicBox(hz(up(note)), 0.8), t, { gain: bar < 6 ? 0.34 : 0.2, pan: -0.25, verb: 0.5 });
      if (bar >= 3 && bar < 6) mix(pulse(hz(note), len * BEAT * 0.9, { duty: 0.25, su: 0.5, re: 0.04 }), t, { gain: 0.07 + 0.03 * (bar - 3), pan: 0.15, verb: 0.2 });
      if (bar >= 6) mix(pulse(hz(note), len * BEAT * 0.92, { duty: 0.5, su: 0.65, re: 0.04 }), t, { gain: 0.15, verb: 0.15 });
      if (bar >= 13) mix(pulse(hz(up(note)), len * BEAT * 0.8, { duty: 0.125, su: 0.5, re: 0.03 }), t, { gain: 0.06, pan: 0.3, verb: 0.1 });
    }

    // A soft pad in the intro, the counter melody (long notes, a fifth over the bass) later.
    if (bar < 6) for (const n of CHORD[root]) mix(saw(hz(n), (bar === 5 ? T.gap - t0 : 3 * BEAT) - 0.02, { at: 0.25, de: 0.3, su: 0.8, re: 0.2, cutoff: 1200 }), t0, { gain: 0.035, pan: n === CHORD[root][1] ? -0.4 : 0.3, verb: 0.6 });
    if (bar >= 8) mix(saw(hz(COUNTER[root]), 3 * BEAT - 0.03, { at: 0.02, su: 0.75, re: 0.08, vib: 0.006, cutoff: 2600 }), t0, { gain: 0.07, pan: 0.35, verb: 0.35 });

    // The bass: a triangle on the beats, eighth notes once the drums play.
    if (bar >= 3) {
      const steps = bar >= 6 ? [0, 0.5, 1, 1.5, 2, 2.5] : [0, 1, 2];
      steps.forEach((beat, k) => {
        const t = t0 + beat * BEAT;
        if (t >= cut) return;
        const oct = bar >= 13 && k % 2 === 1 ? '3' : '2';
        const len = (bar >= 6 ? 0.5 : 1) * BEAT * 0.9;
        mix(tri(hz(`${root}${oct}`), len), t, { gain: 0.36 });
        mix(pulse(hz(`${root}3`), len, { duty: 0.125, su: 0.5 }), t, { gain: 0.06 });
      });
    }

    // Drums.
    const k = (beat) => mix(kick(), t0 + beat * BEAT, { gain: 0.72 });
    const s = (beat, g = 0.42) => mix(snare(), t0 + beat * BEAT, { gain: g, verb: 0.15 });
    const h = (beat, g = 0.13) => mix(hat(), t0 + beat * BEAT, { gain: g, pan: 0.35 });
    if (bar < 3) for (let i = 0; i < 3; i++) mix(jingle(), t0 + i * BEAT, { gain: 0.32, pan: i % 2 ? 0.5 : -0.5, verb: 0.4 });
    if (bar === 3 || bar === 4) { k(0); for (let i = 0; i < 6; i++) h(i / 2, 0.09); if (bar === 4) s(2, 0.3); }
    if (bar === 5) {
      k(0);
      for (let i = 0; i < 10; i++) mix(snare(), t0 + i * BEAT / 4, { gain: 0.12 + 0.3 * (i / 10), verb: 0.15 });
    }
    if (bar >= 6 && bar <= 10) { k(0); k(1.5); s(1); s(2); for (let i = 0; i < 6; i++) h(i / 2); }
    if (bar === 11 || bar === 12) { k(0); k(1); k(2); s(0.5, 0.3); s(1.5, 0.3); s(2.5, 0.38); for (let i = 0; i < 6; i++) h(i / 2, 0.1); }
    if (bar >= 13) {
      k(0); k(1); k(2); s(1); s(2);
      if (bar >= 15) s(2.5, 0.2);
      const n = bar >= 15 ? 12 : 6;
      for (let i = 0; i < n; i++) h((i * 3) / n, bar >= 15 ? 0.08 : 0.12);
    }
    if ([6, 8, 10, 11, 13, 14, 15, 16].includes(bar)) mix(crash(), t0, { gain: 0.3, pan: -0.2, verb: 0.2 });
  }
}

function partASfx() {
  // 1: the wind, typing ("EVERY PULL-UP", 13 letters), the meters running up, a chirp for each
  // landmark, the coin at the top.
  mix(wind(3.2, 0.5), 0, { gain: 0.25, verb: 0.3 });
  for (let i = 0; i < 13; i++) mix(blip(1568, 0.025), 0.04 + i * 0.036, { gain: 0.05, pan: 0.2 });
  for (let i = 0; i < 18; i++) {
    const p = i / 17;
    mix(blip(700 + 900 * p, 0.03, 0.25), T.countFrom + (T.countTo - T.countFrom) * (1 - (1 - p) ** 1.6), { gain: 0.07, pan: -0.1 });
  }
  LANDMARKS.forEach((l, i) => {
    const n = hz(['D5', 'G5', 'D6'][i]);
    mix(chirp(n * 0.5, n, 0.12), l.t, { gain: 0.14, pan: -0.5 + i * 0.5, verb: 0.3 });
  });
  mix(blip(hz('B5'), 0.07), T.countTo, { gain: 0.14, verb: 0.3 });
  mix(blip(hz('E6'), 0.3), T.countTo + 0.07, { gain: 0.14, verb: 0.3 });
  mix(boom(130, 55, 0.35), T.countTo, { gain: 0.3 });
  // 2: the bar lands; the build.
  mix(clang(), T.barSlam, { gain: 0.45, verb: 0.5 });
  mix(boom(110, 40, 0.6), T.barSlam, { gain: 0.5 });
  mix(boom(120, 50, 0.4), a(4, 0.5), { gain: 0.35 });
  mix(riser(T.gap - T.build), T.build, { gain: 0.35, verb: 0.3 });
  mix(wind(T.krampus - T.build + 0.3, 1), T.build, { gain: 0.3, verb: 0.2 });
  // 3: thunder and chains; the rule; the sack; the stamp.
  mix(thunder(), T.krampus, { gain: 0.85, verb: 0.4 });
  mix(boom(70, 26, 2), T.krampus, { gain: 0.7 });
  mix(chains(1.1), T.krampus, { gain: 0.7, pan: -0.4, verb: 0.3 });
  mix(chains(0.8), T.krampus + 0.15, { gain: 0.6, pan: 0.45, verb: 0.3 });
  mix(boom(100, 40, 0.7), T.name, { gain: 0.55 });
  for (let i = 0; i < 27; i++) mix(blip(1318, 0.02), T.lazy + i * 0.024, { gain: 0.04, pan: 0.2 });
  mix(boom(110, 45, 0.5), T.rule, { gain: 0.4 });
  for (let i = 0; i < 14; i++) mix(blip(1800 + i * 60, 0.012), T.timerFrom + i * ((T.yank - T.timerFrom) / 14), { gain: 0.06 });
  mix(sum(pulse(110, 0.3, { duty: 0.5, su: 0.9 }), pulse(116.5, 0.3, { duty: 0.5, su: 0.9 })), T.yank, { gain: 0.1 });
  mix(whoosh(0.3, 2400, 400), T.yank + 0.08, { gain: 0.35 });
  mix(boom(90, 40, 0.4), T.sackShut, { gain: 0.5 });
  mix(rustle(0.25), T.sackShut, { gain: 0.25 });
  for (const t of [8.75, 9.25, 9.55]) mix(rustle(0.18), t, { gain: 0.15, pan: -0.2 });
  mix(boom(120, 40, 0.6), T.stamp, { gain: 0.6 });
  mix(whoosh(0.08, 1500, 900), T.stamp - 0.02, { gain: 0.4 });
  // 4: the alarm, the crew grabbing the bar (one note higher each).
  mix(siren(T.power - T.everybody), T.everybody, { gain: 0.09, verb: 0.2 });
  mix(boom(110, 40, 0.6), T.up, { gain: 0.55 });
  const crewNotes = ['G5', 'A5', 'B5', 'C6', 'D6', 'E6', 'F#6', 'G6'];
  CREW.forEach((t, i) => mix(blip(hz(crewNotes[i]), 0.06, 0.25), t + 0.18, { gain: 0.1, pan: -0.6 + i * 0.17, verb: 0.2 }));
  // 5: hits, forms, the K.O.
  HITS.forEach((t, i) => mix(punch(), t, { gain: 0.42, pan: i % 2 ? 0.2 : -0.2 }));
  mix(sum(...[0, 1, 2, 3].map((i) => bell(2400 + i * 610, 0.9, { ratio: 2.76, index: 1.5, decay: 0.3 }))), FORM_AT[2], { gain: 0.07, verb: 0.6 });
  mix(whoosh(0.5, 300, 2500), FORM_AT[2] - 0.1, { gain: 0.25 });
  mix(whoosh(0.6, 200, 1200), FORM_AT[3] - 0.05, { gain: 0.45 });
  mix(boom(60, 30, 0.8), FORM_AT[3], { gain: 0.45 });
  mix(sum(saw(55, 0.6, { at: 0.01, su: 0.9, cutoff: 600 }), saw(55.8, 0.6, { at: 0.01, su: 0.9, cutoff: 600 })), FORM_AT[4], { gain: 0.16, verb: 0.4 });
  mix(boom(80, 28, 1), FORM_AT[4], { gain: 0.45 });
  mix(boom(100, 26, 2.2), T.ko, { gain: 0.9 });
  mix(thunder(), T.ko, { gain: 0.45, verb: 0.3 });
  mix(crash(2.2), T.ko, { gain: 0.45, verb: 0.3 });
  // The fanfare after the K.O., into G major.
  [['G4', 0.5], ['B4', 1], ['D5', 1.5], ['G5', 2]].forEach(([n, beat]) => {
    const len = beat === 2 ? BEAT * 0.95 : BEAT * 0.45;
    mix(pulse(hz(n), len, { duty: 0.5, su: 0.8, vib: beat === 2 ? 0.008 : 0 }), a(17, beat), { gain: 0.16, verb: 0.3 });
    mix(pulse(hz(up(n, -1)), len, { duty: 0.25, su: 0.7 }), a(17, beat), { gain: 0.07, verb: 0.2 });
  });
  for (const n of CHORD.Gmaj) mix(saw(hz(n), BEAT * 0.9, { at: 0.01, su: 0.8, cutoff: 2500 }), a(17, 2), { gain: 0.05, verb: 0.4 });
  mix(snare(), a(17, 2.5), { gain: 0.3 });
  mix(snare(), a(17, 2.75), { gain: 0.36 });
}

// Jingle Bells in G: the verse ("Dashing through the snow...") then the chorus.
const VERSE = [
  [0, 0, 'D5', 1], [0, 1, 'B5', 1], [0, 2, 'A5', 1], [0, 3, 'G5', 1],
  [1, 0, 'D5', 3], [1, 3, 'D5', 0.5], [1, 3.5, 'D5', 0.5],
  [2, 0, 'D5', 1], [2, 1, 'B5', 1], [2, 2, 'A5', 1], [2, 3, 'G5', 1],
  [3, 0, 'E5', 4],
];
const CHORUS = [
  [4, 0, 'B5', 1, 'G5'], [4, 1, 'B5', 1, 'G5'], [4, 2, 'B5', 2, 'G5'],
  [5, 0, 'B5', 1, 'G5'], [5, 1, 'B5', 1, 'G5'], [5, 2, 'B5', 2, 'G5'],
  [6, 0, 'B5', 1, 'G5'], [6, 1, 'D6', 1, 'B5'], [6, 2, 'G5', 1.5, 'D5'], [6, 3.5, 'A5', 0.5, 'F#5'],
  [7, 0, 'B5', 4, 'G5'],
];
// Chords by bar (and half bar): [root of the bass, chord].
const B_HARM = [[['G', 'Gmaj']], [['G', 'Gmaj']], [['G', 'Gmaj']], [['C', 'C']], [['G', 'Gmaj']], [['G', 'Gmaj']], [['G', 'Gmaj'], ['D', 'Dmaj']], [['G', 'Gmaj']]];

function partB() {
  for (const [bar, beat, note, len] of VERSE) {
    mix(pulse(hz(note), len * BEAT * 0.9, { duty: 0.25, su: 0.65, vib: len >= 2 ? 0.007 : 0 }), b(bar, beat), { gain: 0.15, verb: 0.25 });
    mix(musicBox(hz(note), 0.7), b(bar, beat), { gain: 0.12, pan: -0.3, verb: 0.4 });
  }
  for (const [bar, beat, note, len, low] of CHORUS) {
    const ring = bar === 7 ? 1.5 : len * BEAT * 0.92;
    mix(pulse(hz(note), ring, { duty: 0.5, su: 0.7, vib: len >= 2 ? 0.008 : 0, re: bar === 7 ? 0.4 : 0.05 }), b(bar, beat), { gain: 0.17, verb: 0.3 });
    mix(pulse(hz(low), ring, { duty: 0.25, su: 0.6, re: bar === 7 ? 0.4 : 0.05 }), b(bar, beat), { gain: 0.08, pan: 0.3, verb: 0.3 });
    mix(bell(hz(note), 1, { ratio: 3.5, index: 2, decay: 0.45 }), b(bar, beat), { gain: 0.1, pan: -0.3, verb: 0.5 });
  }

  for (let bar = 0; bar < 8; bar++) {
    const t0 = b(bar);
    const halves = B_HARM[bar];
    // Oom-pah: the bass on 1 and 3, short chords on 2 and 4.
    halves.forEach(([root, chord], hIdx) => {
      const beats = halves.length === 2 ? [hIdx * 2] : [0, 2];
      for (const beat of beats) {
        const fifth = { G: 'D', C: 'G', D: 'A' }[root];
        const last = bar === 7;
        mix(tri(hz(`${root}2`), last ? 1.6 : BEAT * 0.9), t0 + beat * BEAT, { gain: 0.36 });
        mix(pulse(hz(`${root}3`), last ? 1.2 : BEAT * 0.8, { duty: 0.125, su: 0.5 }), t0 + beat * BEAT, { gain: 0.05 });
        if (!last) mix(tri(hz(`${fifth}2`), BEAT * 0.4), t0 + (beat + 1.5) * BEAT, { gain: 0.25 });
        if (!last) for (const n of CHORD[chord]) mix(pulse(hz(up(n)), BEAT * 0.3, { duty: 0.25, su: 0.4, re: 0.03 }), t0 + (beat + 1) * BEAT, { gain: 0.035, pan: 0.25, verb: 0.2 });
      }
    });
    // Drums and sleigh bells, the signature of the song.
    if (bar < 7) {
      for (const beat of [0, 2]) mix(kick(), t0 + beat * BEAT, { gain: bar >= 4 ? 0.74 : 0.62 });
      for (const beat of [1, 3]) mix(snare(), t0 + beat * BEAT, { gain: bar >= 4 ? 0.4 : 0.3, verb: 0.15 });
    }
    const bells = bar < 7 ? 8 : 0;
    for (let i = 0; i < bells; i++) mix(jingle(), t0 + (i * BEAT) / 2, { gain: i % 2 ? 0.28 : 0.42, pan: i % 2 ? 0.45 : -0.45, verb: 0.25 });
  }
  mix(crash(), b(0), { gain: 0.28 });
  mix(crash(), b(4), { gain: 0.4, verb: 0.3 });
  // The fill into the chorus.
  for (let i = 0; i < 4; i++) mix(snare(), b(3, 3) + (i * BEAT) / 4, { gain: 0.2 + i * 0.07, verb: 0.1 });
  mix(riser(BEAT * 2), b(3, 2), { gain: 0.2 });

  // The last note: a big G major, bells, and the sleigh bells shaking out.
  const end = T.final;
  mix(kick(), end, { gain: 0.9 });
  mix(crash(2.4), end, { gain: 0.45, verb: 0.4 });
  mix(boom(90, 35, 1.4), end, { gain: 0.5 });
  for (const n of ['G3', 'B3', 'D4', 'G4']) mix(saw(hz(n), 1.3, { at: 0.01, de: 0.4, su: 0.6, re: 0.3, cutoff: 2400 }), end, { gain: 0.05, verb: 0.5 });
  mix(bell(hz('G6'), 1.6, { ratio: 3.5, index: 2.5, decay: 0.7 }), end, { gain: 0.12, verb: 0.6 });
  for (let i = 0; i < 12; i++) mix(jingle(), end + i * 0.1, { gain: 0.4 * (1 - i / 12), pan: i % 2 ? 0.5 : -0.5, verb: 0.4 });
}

function partBSfx() {
  // The dead hang: the grab, the clock ticking (tick, tock) faster than time, the ding at 1:30.
  mix(whoosh(0.25, 600, 3000), T.hang - 0.1, { gain: 0.2 });
  mix(clang(), T.hang + 0.22, { gain: 0.16, verb: 0.3 });
  TICKS.forEach((t, i) => mix(blip(i % 2 ? 1900 : 2500, 0.014), t, { gain: 0.1, pan: i % 2 ? 0.3 : -0.3 }));
  mix(bell(hz('G6'), 1.2, { ratio: 3.5, index: 2.5, decay: 0.5 }), T.clockTo, { gain: 0.13, verb: 0.5 });
  mix(boom(110, 45, 0.5), T.clockTo, { gain: 0.35 });
  // Dress up: a pop for every outfit.
  const pops = ['G5', 'A5', 'B5', 'D6', 'E6', 'G6', 'A6', 'B6'];
  GEAR_AT.forEach((t, i) => mix(chirp(hz(pops[i]) * 0.5, hz(pops[i]), 0.08), t, { gain: 0.12, pan: -0.5 + i * 0.14, verb: 0.2 }));
  mix(whoosh(0.25, 600, 3000), T.outfit - 0.1, { gain: 0.2 });
  // Title slams on "jin-gle bells".
  mix(boom(100, 40, 0.7), T.title, { gain: 0.5 });
  mix(boom(110, 45, 0.5), T.ofThe, { gain: 0.3 });
  mix(boom(95, 35, 0.9), T.klimmzug, { gain: 0.6 });
  mix(boom(120, 50, 0.4), T.date, { gain: 0.3 });
  mix(boom(120, 50, 0.4), T.back, { gain: 0.3 });
  for (let i = 0; i < 13; i++) mix(blip(1568, 0.02), T.title + i * 0.03, { gain: 0.035 });
}

// ---------- mixing it down ----------

// A small Freeverb: eight combs and four allpasses per side.
function reverb(input) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const passes = [556, 441, 341, 225];
  const out = [];
  for (const spread of [0, 23]) {
    const res = new Float32Array(N);
    const cs = combs.map((d) => ({ buf: new Float32Array(d + spread), i: 0, f: 0 }));
    const ps = passes.map((d) => ({ buf: new Float32Array(d + spread), i: 0 }));
    for (let n = 0; n < N; n++) {
      const x = input[n] * 0.015;
      let y = 0;
      for (const c of cs) {
        const o = c.buf[c.i];
        c.f = o * 0.75 + c.f * 0.25;
        c.buf[c.i] = x + c.f * 0.84;
        c.i = (c.i + 1) % c.buf.length;
        y += o;
      }
      for (const p of ps) {
        const o = p.buf[p.i];
        p.buf[p.i] = y + o * 0.5;
        p.i = (p.i + 1) % p.buf.length;
        y = o - y;
      }
      res[n] = y;
    }
    out.push(res);
  }
  return out;
}

function master() {
  const [wl, wr] = reverb(VERB);
  const WET = 2.2;
  // Part B is sparser than the fight, so it is pushed up: the verse a bit, the chorus on the
  // title card the most.
  const ramp = (t, t0) => Math.min(1, Math.max(0, (t - t0) / 0.1));
  for (let n = 0; n < N; n++) {
    const t = n / SR;
    const g = 1 + 0.15 * ramp(t, b(0) - 0.05) + 0.25 * ramp(t, b(4) - 0.05);
    L[n] = (L[n] + wl[n] * WET) * g;
    R[n] = (R[n] + wr[n] * WET) * g;
  }
  // DC and rumble out, then loudness, a soft limiter, the fades.
  for (const ch of [L, R]) {
    const hp = new Biquad('hp', 28, 0.7);
    for (let n = 0; n < N; n++) ch[n] = hp.run(ch[n]);
  }
  let rms = 0;
  for (let n = 0; n < N; n++) rms += L[n] * L[n] + R[n] * R[n];
  rms = Math.sqrt(rms / (2 * N));
  const gain = 0.155 / rms;
  // A peak limiter (instant attack, 80 ms release) into a soft clipper that peaks at -1.3 dBFS.
  const LIMIT = 0.92;
  const soft = (x) => (0.86 * Math.tanh(1.1 * x)) / Math.tanh(1.1 * LIMIT);
  let env = 0;
  let limited = 0;
  let deepest = 1;
  const rel = Math.exp(-1 / (0.08 * SR));
  for (let n = 0; n < N; n++) {
    const l = L[n] * gain;
    const r = R[n] * gain;
    env = Math.max(Math.abs(l), Math.abs(r), env * rel);
    const g = env > LIMIT ? LIMIT / env : 1;
    if (g < 1) { limited++; deepest = Math.min(deepest, g); }
    const fade = Math.min(1, n / (0.005 * SR), (N - n) / (0.35 * SR));
    L[n] = soft(l * g) * fade;
    R[n] = soft(r * g) * fade;
  }
  return { rms, gain, limited: limited / N, deepest };
}

function wav() {
  const buf = Buffer.alloc(44 + N * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + N * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(N * 4, 40);
  for (let n = 0; n < N; n++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[n])) * 32767), 44 + n * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[n])) * 32767), 46 + n * 4);
  }
  return buf;
}

partA();
partASfx();
partB();
partBSfx();
const { rms, gain, limited, deepest } = master();
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'soundtrack.wav');
await writeFile(file, wav());
console.log(`soundtrack.wav: ${DURATION.toFixed(2)} s, mix RMS ${rms.toFixed(3)} (x${gain.toFixed(2)}), limiter on ${(limited * 100).toFixed(1)} % of the time, at most ${(20 * Math.log10(deepest)).toFixed(1)} dB`);
