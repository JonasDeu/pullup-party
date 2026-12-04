// The arcade announcer. By default every screen plays the lines the party PC says into sound
// files (/api/tts): that works on the Fire TV, whose browser can't speak, and the TV and the
// kitchen sound the same. ?voice=browser on a screen uses the browser's own speech instead.
// Announcements (loud) play louder than the small talk, and the sound effects step back for them.
import { audioCtx, duck } from './sfx.js';

// pitch / rate: the browser's speech. play: playback rate of the PC's file (slower = deeper).
const PRESETS = {
  announcer: { pitch: 0.55, rate: 0.95, play: 0.86 },
  boss: { pitch: 0.1, rate: 0.85, play: 0.66 },
  count: { pitch: 0.55, rate: 1.1, play: 0.9 },
};
const GAIN = { loud: 1.8, normal: 0.6 };
const VOLUME = { loud: 1, normal: 0.55 }; // browser speech

let enabled = false;
let mode = 'pc';
let voice = null;
let pcFails = 0;
let out = null;        // the PC voice's output: a limiter, so loud lines don't clip
let current = null;    // the line playing now
let loading = null;    // the line whose file is on its way
const queue = [];
let gen = 0;           // bumps on an urgent line: anything older is dropped
const clips = new Map();

function pickVoice() {
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  const prefs = [/Google UK English Male/i, /Daniel/i, /Microsoft (Guy|Ryan|Christopher|Eric|David)/i, /Google US English/i, /en-GB/i, /en-US/i, /^en/i];
  for (const re of prefs) {
    const v = voices.find((x) => re.test(x.name) || re.test(x.lang));
    if (v) return v;
  }
  return voices[0] ?? null;
}

const canBrowser = () => 'speechSynthesis' in window;

// prefer: 'pc' (the party PC's voice) or 'browser'.
export function enableVoice(on = true, { prefer = 'pc' } = {}) {
  enabled = on;
  mode = prefer === 'browser' && canBrowser() ? 'browser' : 'pc';
  if (canBrowser()) {
    voice = pickVoice();
    window.speechSynthesis.onvoiceschanged = () => { voice = pickVoice(); };
  }
}

// say(text, { voice: 'announcer' | 'boss' | 'count', loud, urgent })
export function say(text, { voice: preset = 'announcer', loud = false, urgent = false } = {}) {
  if (!enabled || !text) return;
  if (mode === 'browser' || !audioCtx()) { sayBrowser(text, preset, loud, urgent); return; }
  if (urgent) {
    gen += 1;
    queue.length = 0;
    stopCurrent();
  } else if (!loud && (current || loading || queue.length)) {
    if (queue.length) return; // never build a backlog of small talk
  } else if (loud) {
    // An announcement never waits behind small talk, and never gets dropped.
    for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].loud) queue.splice(i, 1);
    if (queue.length >= 3) queue.shift();
  }
  queue.push({ text, preset, loud, at: Date.now(), gen, clip: load(text, preset) });
  pump();
}

// Fetch a line ahead of time (the countdown numbers), so it plays without a delay.
export function prefetch(text, preset = 'announcer') {
  if (enabled && mode === 'pc' && audioCtx()) load(text, preset).catch(() => {});
}

function load(text, preset) {
  const key = `${preset}|${text}`;
  if (clips.has(key)) return clips.get(key);
  const ctx = audioCtx();
  const p = fetch(`/api/tts?v=${encodeURIComponent(preset)}&t=${encodeURIComponent(text)}`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`voice ${r.status}`))))
    .then((buf) => new Promise((resolve, reject) => ctx.decodeAudioData(buf, resolve, reject)));
  p.catch(() => clips.delete(key));
  clips.set(key, p);
  if (clips.size > 80) clips.delete(clips.keys().next().value);
  return p;
}

async function pump() {
  if (current || loading) return;
  const item = queue.shift();
  if (!item) return;
  loading = item;
  let buf = null;
  try { buf = await item.clip; pcFails = 0; } catch { buf = null; }
  loading = null;
  if (item.gen !== gen) { pump(); return; }
  if (!buf) {
    // The PC can't speak right now: this screen's own voice, if it has one.
    pcFails += 1;
    if (pcFails >= 3 && canBrowser()) mode = 'browser';
    if (canBrowser()) sayBrowser(item.text, item.preset, item.loud, false);
    pump();
    return;
  }
  if (!item.loud && Date.now() - item.at > 8000) { pump(); return; } // old small talk
  play(buf, item);
}

function output(ctx) {
  if (out?.ctx === ctx) return out.node;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -4;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.002;
  lim.release.value = 0.15;
  lim.connect(ctx.destination);
  out = { ctx, node: lim };
  return lim;
}

function play(buf, item) {
  const ctx = audioCtx();
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = (PRESETS[item.preset] ?? PRESETS.announcer).play;
  const g = ctx.createGain();
  g.gain.value = item.loud ? GAIN.loud : GAIN.normal;
  src.connect(g).connect(output(ctx));
  const ms = (buf.duration / src.playbackRate.value) * 1000;
  if (item.loud) duck(ms + 200);
  current = { src };
  src.onended = () => {
    if (current?.src === src) current = null;
    pump();
  };
  src.start();
}

function stopCurrent() {
  const c = current;
  current = null;
  try { c?.src.stop(); } catch { /* already over */ }
}

function sayBrowser(text, preset, loud, urgent) {
  if (!canBrowser()) return;
  const synth = window.speechSynthesis;
  if (urgent) synth.cancel();
  else if (synth.speaking && synth.pending && !loud) return; // never build a backlog
  const p = PRESETS[preset] ?? PRESETS.announcer;
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? 'en-US';
  u.rate = p.rate;
  u.pitch = p.pitch;
  u.volume = loud ? VOLUME.loud : VOLUME.normal;
  synth.speak(u);
}
