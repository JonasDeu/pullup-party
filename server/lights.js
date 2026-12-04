// Light-show engine. A "base" layer follows the game state (Christmas lights and the way to the
// next 1,000 in the hallway, Krampus' HP in the Power Hour, the athlete's color on the bar lamp),
// short "shows" are layered on top for events. Output is rate-limited per device and always
// mirrored to the host preview, so everything can be tested without Home Assistant.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { MILESTONE_EVERY } from './content.js';
import { climbArt } from '../public/shared/climbart.js';
import { introTimeline, RULE_MS } from '../public/shared/timeline.js';

const RED = [255, 16, 0];
const DEEP = [255, 40, 0];
const AMBER = [255, 125, 10];
const GOLD = [255, 185, 25];
const WHITE = [255, 255, 255];
const CYAN = [0, 190, 255];
const BLUE = [25, 55, 255];
const PURPLE = [150, 20, 255];
const GREEN = [40, 255, 70];
const PINK = [255, 40, 150];
const YELLOW = [255, 220, 40];
// GRAVITY's forms: it mutates every quarter of its HP, and the hallway HP bar takes its color.
const FORM_RGB = { 1: RED, 2: CYAN, 3: [255, 80, 0], 4: [130, 0, 255] }; // Krampus' forms, as on the screens
const formOf = (left) => (left > 0.75 ? 1 : left > 0.5 ? 2 : left > 0.25 ? 3 : 4);

const S = (rgb, bri = 100, tr = 0) => ({ on: true, rgb, bri: Math.max(1, Math.round(bri / 5) * 5), tr });
const OFF = (tr = 0) => ({ on: false, tr });
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex2rgb = (hex) => {
  const n = parseInt(String(hex || '#ffffff').slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hue = (h) => {
  const f = (k) => { const x = (k + h / 60) % 6; return Math.round(255 * (1 - Math.max(0, Math.min(x, 4 - x, 1)))); };
  return [f(5), f(3), f(1)];
};
const slotRand = (slot, i) => {
  let x = (slot * 374761393 + i * 668265263) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0;
  return (x ^ (x >>> 16)) / 4294967296;
};
const keyOf = (st) => (st.on ? `${st.rgb.join(',')}|${st.bri}` : 'off');
const byDomain = (ents) => {
  const m = new Map();
  for (const e of ents) { const dom = e.split('.')[0]; if (!m.has(dom)) m.set(dom, []); m.get(dom).push(e); }
  return m;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Each show: (t ms since start, n hallway bulbs, params) -> { hall: [state|null], bar: state|null }
// Shows are built to read from across the room: full brightness against fully OFF, saturated
// colors, and no step shorter than BEAT, the fastest the Govee bulbs follow in sync (faster
// patterns arrive out of step and look like a soft flicker).
const BEAT = 450;
const PARTY_COLS = [RED, GREEN, BLUE, PINK, YELLOW, CYAN, PURPLE, AMBER];
const all = (n, st) => ({ hall: Array(n).fill(st), bar: st });
const SHOWS = {
  flash: (t, n, p) => {
    const on = Math.floor(t / Math.max(BEAT, p.period ?? BEAT)) % 2 === 0;
    const st = on ? S(p.color, 100) : OFF();
    return { hall: p.hall === false ? [] : Array(n).fill(st), bar: p.bar === false ? null : st };
  },
  // One bright bulb runs down a dark hallway.
  sweep: (t, n, p) => {
    const step = Math.max(300, p.step ?? 320);
    const i = Math.floor(t / step) % (n + 1);
    return { hall: Array.from({ length: n }, (_, k) => (k === i ? S(p.color, 100) : OFF())), bar: p.bar ? S(p.color, 100) : null };
  },
  fill: (t, n, p) => {
    const lit = Math.floor(t / Math.max(250, p.step ?? 300));
    return { hall: Array.from({ length: n }, (_, k) => (k < lit ? S(p.color, 100) : OFF())), bar: null };
  },
  // A pull-up: the bar lamp punches white.
  pulse: () => ({ hall: [], bar: S(WHITE, 100) }),
  hit: (t, n, p) => ({ hall: Array.from({ length: n }, (_, k) => (k === p.bulb ? S(WHITE, 100) : null)), bar: null }),
  blood: (t, n) => all(n, t < 2700 ? (Math.floor(t / BEAT) % 2 === 0 ? S(RED, 100) : OFF()) : S(RED, 100)),
  levelup: (t, n) => SHOWS.fill(t % 1600, n, { color: GREEN, step: 300 }),
  // Hard color steps, one hue apart from bulb to bulb.
  rainbow: (t, n) => {
    const slot = Math.floor(t / 600);
    return { hall: Array.from({ length: n }, (_, k) => S(hue(((slot + k) * 60) % 360), 100)), bar: S(hue((slot * 60 + 180) % 360), 100) };
  },
  // Disco: a new color on every beat, a white hit and a blackout drop every eight beats.
  party: (t, n) => {
    const slot = Math.floor(t / BEAT);
    if (slot % 8 === 3) return all(n, S(WHITE, 100));
    if (slot % 8 === 7) return all(n, OFF());
    const L = PARTY_COLS.length;
    return { hall: Array.from({ length: n }, (_, k) => S(PARTY_COLS[(slot * 3 + k * 2) % L], 100)), bar: S(PARTY_COLS[(slot * 3 + 5) % L], 100) };
  },
  chaseColors: (t, n, p) => {
    const cols = p.colors?.length ? p.colors : [RED, AMBER, YELLOW, GREEN, CYAN];
    const shift = Math.floor(t / BEAT);
    return { hall: Array.from({ length: n }, (_, k) => S(cols[(k + shift) % cols.length], 100)), bar: S(cols[shift % cols.length], 100) };
  },
  // Kölner Dom: the hallway lights up white bulb by bulb, then glows gold and the bells ring white.
  cathedral: (t, n) => {
    const up = Math.max(1, n) * 450;
    if (t < up) return { ...SHOWS.fill(t, n, { color: WHITE, step: 450 }), bar: OFF() };
    return all(n, (t - up) % 1800 < BEAT ? S(WHITE, 100) : S(GOLD, 100));
  },
  gold: (t, n) => {
    const slot = Math.floor(t / BEAT);
    return { hall: Array.from({ length: n }, (_, k) => ((k + slot) % 2 ? S(GOLD, 100) : OFF())), bar: slot % 2 ? S(GOLD, 100) : S(WHITE, 100) };
  },
  lightning: (t, n) => {
    const slot = Math.floor(t / 300);
    const strike = slotRand(slot, 99) > 0.8; // now and then the whole flat at once
    return {
      hall: Array.from({ length: n }, (_, k) => (strike || slotRand(slot, k) > 0.75 ? S(WHITE, 100) : OFF())),
      bar: strike || slotRand(slot, 9) > 0.75 ? S(WHITE, 100) : OFF(),
    };
  },
  aviation: (t, n) => {
    const on = Math.floor(t / 600) % 2;
    return { hall: Array.from({ length: n }, (_, k) => (k % 2 === on ? S(RED, 100) : OFF())), bar: on ? S(RED, 100) : OFF() };
  },
  confetti: (t, n) => {
    const slot = Math.floor(t / BEAT);
    return { hall: Array.from({ length: n }, (_, k) => S(PARTY_COLS[Math.floor(slotRand(slot, k) * PARTY_COLS.length)], 100)), bar: S(PARTY_COLS[Math.floor(slotRand(slot, 7) * PARTY_COLS.length)], 100) };
  },
  fountain: (t, n) => {
    const period = (n - 1) * 2 || 1;
    const pos = Math.floor(t / 350) % period;
    const i = pos < n ? pos : period - pos;
    return { hall: Array.from({ length: n }, (_, k) => (k === i ? S(WHITE, 100) : OFF())), bar: S(CYAN, 100) };
  },
  // Photo Hunt complete: camera flashes popping all over the dark hallway.
  paparazzi: (t, n) => {
    const slot = Math.floor(t / 350);
    return {
      hall: Array.from({ length: n }, (_, k) => (slotRand(slot, k) > 0.6 ? S(WHITE, 100) : OFF())),
      bar: slotRand(slot, 9) > 0.65 ? S(WHITE, 100) : S(PINK, 100),
    };
  },
  witch: (t, n) => {
    const slot = Math.floor(t / BEAT);
    return {
      hall: Array.from({ length: n }, (_, k) => (slotRand(slot, k) > 0.5 ? S(PURPLE, 100) : S(GREEN, 100))),
      bar: S(slotRand(slot, 5) > 0.5 ? GREEN : PURPLE, 100),
    };
  },
  // A loss: slow, heavy blue blinks.
  deep: (t, n) => all(n, Math.floor(t / 900) % 2 === 0 ? S(BLUE, 100) : OFF()),
  battle: (t, n, p) => {
    const a = p.a ?? RED;
    const b = p.b ?? BLUE;
    const flip = Math.floor(t / 500) % 2;
    return { hall: Array.from({ length: n }, (_, k) => S((k < n / 2) !== Boolean(flip) ? a : b, 100)), bar: S(flip ? a : b, 100) };
  },
  // A heartbeat: two pink thumps, then dark.
  love: (t, n) => {
    const ph = t % 1600;
    return all(n, ph < 400 || (ph >= 650 && ph < 1050) ? S(PINK, 100) : OFF());
  },
  beer: (t, n) => {
    const slot = Math.floor(t / BEAT);
    return { hall: Array.from({ length: n }, (_, k) => (slotRand(slot, k) > 0.45 ? S(AMBER, 100) : OFF())), bar: S(YELLOW, 100) };
  },
  victory: (t, n) => (Math.floor(t / BEAT) % 3 === 0 ? all(n, S(WHITE, 100)) : SHOWS.party(t, n)),
  // Vesuvius erupts: red, orange and dark jumping around the hallway.
  lava: (t, n) => {
    const slot = Math.floor(t / 400);
    const pick = (r) => (r < 0.4 ? S(RED, 100) : r < 0.8 ? S(AMBER, 100) : OFF());
    return { hall: Array.from({ length: n }, (_, k) => pick(slotRand(slot, k))), bar: pick(slotRand(slot, 9)) };
  },
  // Eiffel Tower at night: white twinkles and gold over a dark hallway.
  sparkle: (t, n) => {
    const slot = Math.floor(t / 400);
    const pick = (r) => (r > 0.6 ? S(WHITE, 100) : r > 0.3 ? S(GOLD, 100) : OFF());
    return { hall: Array.from({ length: n }, (_, k) => pick(slotRand(slot, k))), bar: pick(slotRand(slot, 11)) };
  },
  // A challenge starts: cyan and gold chasing down the hallway, a white hit every fourth beat.
  challenge: (t, n) => {
    const slot = Math.floor(t / BEAT);
    if (slot % 4 === 3) return all(n, S(WHITE, 100));
    return { hall: Array.from({ length: n }, (_, k) => S((k + slot) % 2 ? CYAN : GOLD, 100)), bar: S(slot % 2 ? GOLD : CYAN, 100) };
  },
  strobe: (t, n, p) => all(n, Math.floor(t / BEAT) % 2 === 0 ? S(p.color ?? RED, 100) : OFF()),
  // Krampus got someone: the flat flashes red, then throbs slowly.
  sack: (t, n) => {
    if (t < 2700) return all(n, Math.floor(t / BEAT) % 2 === 0 ? S(RED, 100) : OFF());
    return all(n, t % 1800 < 900 ? S(RED, 100) : S(RED, 20));
  },
  // Everybody Up!: a siren, red and white swapping halves of the hallway.
  siren: (t, n) => {
    const flip = Math.floor(t / BEAT) % 2;
    return { hall: Array.from({ length: n }, (_, k) => S((k < n / 2) !== Boolean(flip) ? RED : WHITE, 100)), bar: S(flip ? RED : WHITE, 100) };
  },
  // Christmas lights: red, green and gold twinkling.
  xmas: (t, n) => {
    const slot = Math.floor(t / BEAT);
    const cols = [RED, GREEN, GOLD];
    return { hall: Array.from({ length: n }, (_, k) => (slotRand(slot, k) > 0.25 ? S(cols[(k + slot) % 3], 100) : OFF())), bar: S(cols[slot % 3], 100) };
  },
  // Out of the sack: one green sweep, the bar lamp green.
  redeem: (t, n) => ({ ...SHOWS.sweep(t, n, { color: GREEN, step: 300 }), bar: S(GREEN, 100) }),
  blackout: (t, n) => all(n, OFF(0.5)),
  // Before a big announcement: every light blinks full red like an alarm, so the room looks up.
  alert: (t, n) => all(n, t % 1200 < 700 ? S(RED, 100) : OFF()),
  // GRAVITY mutates: white and its new color strobe, then the new color fills the hallway.
  mutate: (t, n, p) => {
    if (t < 2000) return all(n, Math.floor(t / 400) % 2 === 0 ? S(WHITE, 100) : S(p.color, 100));
    return { ...SHOWS.fill(t - 2000, n, { color: p.color, step: 300 }), bar: S(p.color, 100) };
  },
  // The intro cutscene (PullUp Start), scene by scene in step with the screens (see introTimeline).
  intro: (t, n, p) => {
    const seg = p.tl?.find((x) => t >= x.at && t < x.at + x.ms);
    if (!seg) return all(n, OFF());
    const lt = t - seg.at;
    switch (seg.id) {
      case 'dark': // a dark flat, the bar lamp breathing red
        return { hall: Array(n).fill(OFF()), bar: S(RED, lt % 3000 < 1500 ? 35 : 8, 1.5) };
      case 'title': // the boom: everything white, then Christmas colors chasing
        return lt < 900 ? all(n, S(WHITE, 100)) : SHOWS.chaseColors(lt, n, { colors: [RED, GREEN, GOLD] });
      case 'revival': // the bar comes back to life: the hallway lights up bulb by bulb in gold
        return { ...SHOWS.fill(lt, n, { color: GOLD, step: seg.ms / Math.max(1, n + 1) }), bar: S(GOLD, Math.min(100, 20 + lt / 60), 1) };
      case 'krampus': // lightning, his red heartbeat, a white hit
        if (lt < 1500) return SHOWS.lightning(lt, n);
        if (lt >= 3000 && lt < 3450) return all(n, S(WHITE, 100));
        { const ph = lt % 2000; return all(n, ph < 350 || (ph >= 550 && ph < 900) ? S(RED, 100) : OFF()); }
      case 'rules': { // one more gold bulb per rule, the newest one flashes white
        const i = Math.floor(lt / RULE_MS);
        const lit = Math.ceil(((i + 1) / seg.rules) * n);
        const fresh = lt % RULE_MS < BEAT * 2;
        return { hall: Array.from({ length: n }, (_, j) => (j < lit ? S(fresh && j === lit - 1 ? WHITE : GOLD, 100) : OFF())), bar: S(GOLD, 30, 1) };
      }
      case 'fighters': { // each fighter lands in the hallway in their color, the newest on the bar lamp
        const cols = p.fighters ?? [];
        const k = Math.min(cols.length, Math.floor((lt - 800) / seg.step) + 1);
        if (lt < 800 || !cols.length) return all(n, OFF());
        if (k >= cols.length && lt >= 800 + cols.length * seg.step) return SHOWS.chaseColors(lt, n, { colors: cols.slice(-Math.max(2, n)) });
        return { hall: Array.from({ length: n }, (_, j) => (cols[k - 1 - j] ? S(cols[k - 1 - j], 100) : OFF())), bar: S(cols[k - 1], 100) };
      }
      case 'powerhour': return SHOWS.battle(lt, n, { a: RED, b: WHITE });
      case 'finale': return lt < 900 ? all(n, S(WHITE, 100)) : SHOWS.xmas(lt, n);
      default: return all(n, OFF());
    }
  },
  // A get-ready countdown (before the intro): the hallway fills up gold over the countdown, the
  // last five seconds blink white. Calm: a minute of red strobe would be too much.
  ready: (t, n, p) => {
    const left = (p.duration ?? 60000) - t;
    if (left <= 5000) return all(n, Math.floor(left / 500) % 2 ? S(WHITE, 100) : S(p.color ?? GOLD, 25));
    const f = clamp(t / Math.max(1, (p.duration ?? 60000) - 5000));
    return { hall: Array.from({ length: n }, (_, k) => { const seg = clamp(f * n - k); return seg > 0 ? S(p.color ?? GOLD, 15 + 85 * seg) : S(p.color ?? GOLD, 5); }), bar: S(p.color ?? GOLD, t % 2000 < 1000 ? 60 : 20, 1) };
  },
  // A landmark climbed: the hallway climbs up in its color, then twinkles with white.
  summit: (t, n, p) => {
    const up = Math.max(1, n) * 280;
    if (t < up) return { ...SHOWS.fill(t, n, { color: p.color ?? GOLD, step: 280 }), bar: S(p.color ?? GOLD, 100) };
    const slot = Math.floor(t / 380);
    return { hall: Array.from({ length: n }, (_, k) => (slotRand(slot, k) > 0.65 ? S(WHITE, 100) : S(p.color ?? GOLD, 100))), bar: slot % 2 ? S(WHITE, 100) : S(p.color ?? GOLD, 100) };
  },
  // Energy shots before the boss fight: the hallway charges up yellow, then a white jolt.
  energy: (t, n) => {
    const ct = t % 3000;
    if (ct >= 2400) return all(n, Math.floor(ct / 300) % 2 === 0 ? S(WHITE, 100) : S(YELLOW, 100));
    return { ...SHOWS.fill(ct, n, { color: YELLOW, step: Math.max(250, 2200 / Math.max(1, n)) }), bar: S(YELLOW, 100) };
  },
  credits: (t, n, p) => {
    const cols = p.colors?.length ? p.colors : [GOLD, AMBER, RED];
    const shift = Math.floor(t / 2500);
    return { hall: Array.from({ length: n }, (_, k) => S(cols[(k + shift) % cols.length], 60, 2)), bar: S(GOLD, 40, 2) };
  },
};

// Shows a host can try out in the host panel (Lights & house).
const TEST_SHOWS = {
  sack: ['sack', {}], siren: ['siren', {}], xmas: ['xmas', {}], redeem: ['redeem', {}], gold: ['gold', {}],
  victory: ['victory', {}], lightning: ['lightning', {}], alert: ['alert', {}], party: ['party', {}],
  sparkle: ['sparkle', {}], energy: ['energy', {}], credits: ['credits', {}], ready: ['ready', {}], summit: ['summit', { color: GOLD }],
};
export const SHOW_NAMES = Object.keys(TEST_SHOWS);

export class Lights extends EventEmitter {
  constructor(ha, game, house, { darkFile = null } = {}) {
    super();
    // Room lights the game switched off for a show, saved so a restart still brings them back.
    this.darkFile = darkFile;
    this.darkened = null;
    this.darkBusy = false;
    this.darkLast = 0;
    try { if (darkFile) this.darkened = JSON.parse(fs.readFileSync(darkFile, 'utf8')); } catch { /* none */ }
    this.ha = ha;
    this.game = game;
    this.enabled = false;
    this.overlays = [];
    this.sent = new Map();
    this.cutscene = null;
    this.lastPreviewKey = '';
    this.lastPreviewAt = 0;
    this.hold = new Map(); // devices a host is identifying: the game leaves them alone for a moment
    this.setHouse(house);
    this.timer = setInterval(() => this.loop(), 100);
  }

  setHouse(house) {
    this.house = house;
    this.hall = (house.hallBulbs ?? []).filter(Boolean);
    this.sent.clear();
  }

  async setEnabled(on) {
    on = Boolean(on);
    if (on === this.enabled) return;
    if (on && this.ha.enabled) {
      // Remember how the flat looked, so the party can give it back afterwards.
      const ents = this.entities();
      try { await this.ha.call('scene', 'create', { scene_id: 'vdop_before', snapshot_entities: ents }); } catch { /* still go */ }
    }
    this.enabled = on;
    this.sent.clear();
    if (!on && this.ha.enabled) {
      if (this.darkened) await this.lightsBack().catch(() => {});
      try { await this.ha.call('scene', 'turn_on', { entity_id: 'scene.vdop_before' }); } catch { /* nothing to restore */ }
    }
    this.emit('preview', this.preview(this.compute(Date.now())));
  }

  // After a server restart mid-party: back in the game without a new "before" snapshot.
  resume() {
    this.enabled = true;
    this.sent.clear();
  }

  entities() {
    const h = this.house;
    return [h.barLight, ...this.hall, h.fan].filter(Boolean);
  }

  play(name, params = {}, duration = 6000) {
    const show = SHOWS[name];
    if (!show) return;
    const now = Date.now();
    // A show of 4 s or more is "big": the room lights go dark while it plays.
    this.overlays.push({ name, start: now, end: now + duration, params: { ...params, duration }, show, big: duration >= 4000 });
    if (this.overlays.length > 12) this.overlays.shift();
  }

  colorOf(pid) {
    return hex2rgb(this.game.players.get(pid)?.color);
  }

  // Which hallway bulb is "bleeding" right now during the boss fight.
  activeBossBulb() {
    const b = this.game.boss.b;
    const n = this.hall.length;
    const goal = b.hp;
    if (!n || !goal) return -1;
    const left = clamp((goal - b.damage) / goal);
    return Math.min(n - 1, Math.max(0, Math.ceil(left * n) - 1));
  }

  handleFx(fx) {
    const g = this.game;
    switch (fx.fx) {
      case 'rep':
        this.play('pulse', {}, 450);
        if (fx.damage != null && g.boss.b.koAt == null) this.play('hit', { bulb: this.activeBossBulb() }, 450);
        break;
      case 'combo':
        if (fx.combo >= 10) this.play('sweep', { color: this.colorOf(fx.pid) }, 1500);
        break;
      case 'pb':
        this.play('flash', { color: GOLD }, 2700);
        break;
      case 'player_new':
        this.play('sweep', { color: this.colorOf(fx.pid), bar: true, step: 220 }, 2400);
        break;
      case 'naughty':
        // Raid losers get the raid's own show (raid_end).
        if (fx.why !== 'raid') { this.play('sack', {}, 5400); this.cutsceneDark(7000); }
        break;
      case 'redeemed':
        this.play('redeem', {}, 1800);
        break;
      case 'raid_start':
        this.play('siren', {}, 6000);
        break;
      case 'raid_hit':
        this.play('flash', { color: GREEN, hall: false }, 900);
        break;
      case 'raid_end':
        if (fx.result === 'won') this.play('victory', {}, 10000);
        else if (fx.result === 'lost') this.play('sack', {}, 6300);
        break;
      case 'milestone':
        this.play('gold', {}, 9000);
        break;
      case 'landmark':
        if (fx.small) this.play('flash', { color: GREEN, hall: false }, 1800);
        else this.play('summit', { color: hex2rgb(climbArt(fx.id).c) ?? GOLD }, 7500);
        break;
      case 'ready':
        this.play('ready', { color: fx.kind === 'intro' ? GOLD : RED }, fx.ms);
        if (fx.kind === 'intro') this.cutsceneDark(fx.ms + 2000);
        break;
      case 'hang_open':
        this.play('challenge', {}, 6000);
        break;
      case 'hang_end':
        this.play('flash', { color: fx.longest ? GOLD : this.colorOf(fx.pid) }, fx.longest ? 4500 : 1800);
        break;
      case 'boss_start':
        this.play('lightning', {}, 4500);
        break;
      case 'boss_mark':
        if (fx.kind === 'hundred') this.play('sweep', { color: WHITE, step: 180 }, 900);
        if (fx.kind === 'quarter') this.play('mutate', { color: FORM_RGB[fx.form] ?? WHITE }, 4000);
        if (fx.kind === 'beast') this.play('strobe', { color: RED }, fx.bonus ? 3000 : 6000);
        if (fx.kind === 'wr_women') this.play('fountain', {}, 6000);
        if (fx.kind === 'defeated') this.play('victory', {}, 15000);
        if (fx.kind === 'wr_men') this.play('victory', {}, 20000);
        break;
      case 'boss_final5':
        this.play('flash', { color: RED }, 2700);
        break;
      case 'boss_end':
        if (fx.result === 'won') this.play('victory', {}, 12000); else this.play('sack', {}, 5000);
        break;
      case 'laugh': {
        // CONTINUE? ran out: Krampus laughs at the empty bar.
        const b = g.boss.b;
        this.play('flash', { color: FORM_RGB[formOf((b.hp - b.damage) / Math.max(1, b.hp))], hall: false }, 1800);
        break;
      }
      case 'alert':
        this.play('alert', {}, fx.ms + 500);
        this.cutsceneDark(fx.ms + 8000);
        break;
      case 'snap':
        // A new photo: one camera flash down the hallway.
        if (!fx.replay) this.play('flash', { color: WHITE, bar: false }, 700);
        break;
      case 'votes_open':
        if (fx.open) this.play('chaseColors', { colors: [GOLD, RED, GREEN] }, 5000);
        break;
      case 'game_over':
        if (fx.on) this.play('credits', { colors: this.recentColors(6) }, 30000);
        break;
      case 'intro': {
        const tl = introTimeline(g.order.length);
        const ms = Math.min(fx.duration ?? 120000, tl.at(-1).at + tl.at(-1).ms + 500);
        this.play('intro', { tl, fighters: g.order.map((pid) => this.colorOf(pid)) }, ms);
        this.cutsceneDark(ms);
        break;
      }
      case 'energy':
        this.play('energy', {}, fx.ms ?? 30000);
        break;
      case 'awards':
        this.play('credits', { colors: [GOLD, RED, GREEN] }, fx.duration ?? 60000);
        this.cutsceneDark(fx.duration ?? 60000);
        break;
      case 'credits':
        this.play('credits', { colors: this.recentColors(6) }, fx.duration ?? 90000);
        this.cutsceneDark(fx.duration ?? 90000);
        break;
      default:
        break;
    }
  }

  recentColors(n) {
    const g = this.game;
    const seen = [];
    for (let i = g.reps.length - 1; i >= 0 && seen.length < n; i--) {
      if (!seen.includes(g.reps[i].pid)) seen.push(g.reps[i].pid);
    }
    return seen.map((pid) => this.colorOf(pid));
  }

  // The intro, the credits, red alerts: the room stays dark for the whole cutscene.
  cutsceneDark(ms) {
    this.cutscene = { until: Date.now() + ms };
  }

  // Room lights that go dark during shows: the ceiling plus any extra ones set up (never a game device).
  darkEntities() {
    const h = this.house;
    const game = new Set([h.barLight, ...this.hall, h.fan].filter(Boolean));
    return [...new Set([h.ceiling, ...(h.darkLights ?? [])])].filter((e) => e && !game.has(e) && /^(switch|light)\.[\w]+$/.test(e));
  }

  isDark(now) {
    if ((this.cutscene?.until ?? 0) > now) return true;
    return this.overlays.some((o) => o.big && o.end > now);
  }

  // Room lights go out when a big show starts and come back 5 s after the last one, so
  // back-to-back shows don't click the relays on and off in between.
  darkLoop(now) {
    if (this.darkBusy || !this.ha.enabled) return;
    const want = this.enabled && this.isDark(now);
    if (want) this.darkLast = now;
    if (want && !this.darkened) {
      this.darkBusy = true;
      this.lightsOut().catch((e) => console.error('[lights] room lights off:', e.message)).finally(() => { this.darkBusy = false; });
    } else if (!want && this.darkened && (!this.enabled || now - this.darkLast > 5000)) {
      this.darkBusy = true;
      this.lightsBack().catch((e) => console.error('[lights] room lights back:', e.message)).finally(() => { this.darkBusy = false; });
    }
  }

  saveDark() {
    if (!this.darkFile) return;
    try {
      if (this.darkened) fs.writeFileSync(this.darkFile, JSON.stringify(this.darkened));
      else fs.rmSync(this.darkFile, { force: true });
    } catch { /* not worth stopping the show */ }
  }

  async lightsOut() {
    const ents = this.darkEntities();
    let states = [];
    if (ents.length) { try { states = await this.ha.states(); } catch { /* switch off what we know */ } }
    const on = ents.filter((e) => (states.find((x) => x.entity_id === e)?.state ?? 'on') === 'on');
    this.darkened = on; // only what was on comes back on
    this.saveDark();
    for (const [domain, list] of byDomain(on)) await this.ha.call(domain, 'turn_off', { entity_id: list }).catch(() => {});
  }

  async lightsBack() {
    for (const [domain, list] of byDomain(this.darkened ?? [])) await this.ha.call(domain, 'turn_on', { entity_id: list }).catch(() => {});
    this.darkened = null;
    this.saveDark();
  }

  // ---------- base layer ----------

  base(now) {
    const g = this.game;
    const n = this.hall.length;
    const hall = Array(n).fill(null);
    const boss = g.boss;
    const b = boss.b;
    const st = boss.statusAt(now);
    const sec = Math.floor(now / 1000);
    const goal = b.hp;
    const form = formOf(clamp((goal - b.damage) / Math.max(1, goal)));
    const run = g.run && now - g.run.lastT <= g.settings.setGapSec * 1000 ? g.run : null;
    const raid = g.raids.current;

    if (st === 'countdown') {
      // Krampus approaches: the hallway fills up red bulb by bulb, the last 5 seconds blink.
      const left = b.startAt - now;
      const cd = Math.max(1000, g.settings.bossCountdownSec * 1000);
      const f = clamp(1 - left / cd);
      if (left <= 5000) hall.fill(S(RED, sec % 2 ? 100 : 30));
      else for (let k = 0; k < n; k++) { const seg = clamp(f * n - k); hall[k] = seg > 0 ? S(RED, 20 + 80 * seg) : S(DEEP, 6); }
    } else if (st === 'running' || st === 'paused') {
      // The hallway is Krampus' health bar, in the color of his form.
      if (st === 'paused') hall.fill(S(YELLOW, 30));
      else if (b.koAt != null) {
        const f = clamp((b.damage - goal) / Math.max(1, 1280 - goal));
        for (let k = 0; k < n; k++) { const seg = clamp(f * n - k); hall[k] = seg > 0 ? S(GOLD, 20 + 80 * seg) : S(PURPLE, 15); }
      } else {
        const left = clamp((goal - b.damage) / goal);
        const final5 = boss.remaining(now) <= 5 * 60000 && b.durMs > 6 * 60000;
        for (let k = 0; k < n; k++) {
          const seg = clamp(left * n - k);
          if (seg <= 0) hall[k] = S(GOLD, 30);
          else hall[k] = S(FORM_RGB[form], (15 + 85 * seg) * (final5 && sec % 2 ? 0.45 : 1));
        }
      }
    } else if (raid && now < raid.startAt) {
      // Everybody Up!, get ready: the hallway fills up red to the start, the last 5 seconds blink.
      const left = raid.startAt - now;
      const f = clamp(1 - left / Math.max(1000, raid.startAt - raid.readyAt));
      if (left <= 5000) hall.fill(S(sec % 2 ? WHITE : RED, 100));
      else for (let k = 0; k < n; k++) { const seg = clamp(f * n - k); hall[k] = seg > 0 ? S(RED, 20 + 80 * seg) : S(DEEP, 6); }
    } else if (raid) {
      // Everybody Up!: the hallway fills green with everyone who did theirs, the rest blinks red.
      const f = clamp(raid.done.size / Math.max(1, raid.need.size));
      for (let k = 0; k < n; k++) {
        const seg = clamp(f * n - k);
        hall[k] = seg >= 1 ? S(GREEN, 100) : seg > 0 ? S(GREEN, 20 + 70 * seg) : S(RED, sec % 2 ? 100 : 20);
      }
    } else if (g.hangs.live) {
      // A dead hang: one more cyan bulb every 10 seconds the hanger holds on.
      const lit = Math.floor((now - g.hangs.live.startAt) / 10000) + 1;
      for (let k = 0; k < n; k++) hall[k] = k < lit ? S(CYAN, 100) : S(BLUE, 8);
    } else if (st === 'ended' && now - (boss.endedAt() ?? now) < 10 * 60000) {
      hall.fill(b.koAt != null ? S(GOLD, 80) : S(RED, 25));
    } else {
      // Christmas lights: the way to the next 1,000 fills up in gold, the rest glows red and green.
      const f = clamp((g.partyReps % MILESTONE_EVERY) / MILESTONE_EVERY);
      for (let k = 0; k < n; k++) {
        const seg = clamp(f * n - k);
        hall[k] = seg >= 1 ? S(GOLD, 85) : seg > 0 ? S(GOLD, 15 + 70 * seg) : S(k % 2 ? GREEN : RED, 12);
      }
    }

    const idle = boss.idleInfo(now);
    const sack = g.naughty.on && [...g.players.values()].some((p) => p.inSack != null);
    let bar;
    if (run) bar = S(this.colorOf(run.pid), 70, 0.4);
    else if (idle && now >= idle.warnAt && now < idle.endsAt) bar = S(CYAN, sec % 2 ? 100 : 25);
    else if (raid) bar = S(sec % 2 ? RED : WHITE, 100);
    else if (st === 'running' && b.koAt == null) bar = S(FORM_RGB[form], 18, 1);
    else if (sack) bar = S(RED, sec % 4 < 2 ? 45 : 10, 1.5); // someone is in the sack: the bar lamp breathes red
    else bar = S(AMBER, 22, 1); // a candle

    return { hall, bar, fan: st === 'running' };
  }

  compute(now) {
    const n = this.hall.length;
    const { hall, bar: baseBar, fan } = this.base(now);
    let bar = baseBar;
    this.overlays = this.overlays.filter((o) => o.end > now);
    for (const o of this.overlays) {
      const out = o.show(now - o.start, n, o.params);
      out.hall?.forEach((st, k) => { if (st && k < n) hall[k] = st; });
      if (out.bar) bar = out.bar;
    }
    const d = new Map();
    const h = this.house;
    if (h.barLight) d.set(h.barLight, bar);
    this.hall.forEach((ent, k) => d.set(ent, hall[k] ?? OFF()));
    if (h.fan) d.set(h.fan, { on: fan });
    return d;
  }

  preview(d) {
    const h = this.house;
    const view = (ent) => {
      const st = ent ? d.get(ent) : null;
      return st ? { entity: ent, on: st.on, rgb: st.rgb ?? null, bri: st.bri ?? null } : null;
    };
    return {
      enabled: this.enabled,
      ha: this.ha.info(),
      bar: view(h.barLight),
      hall: this.hall.map(view),
      fan: view(h.fan),
      ceiling: this.darkEntities().length ? { entity: this.darkEntities()[0], count: this.darkEntities().length, on: !this.isDark(Date.now()) } : null,
    };
  }

  loop() {
    const now = Date.now();
    let d;
    try { d = this.compute(now); } catch (err) { console.error('[lights]', err); return; }
    const pk = JSON.stringify([...d]);
    if (pk !== this.lastPreviewKey && now - this.lastPreviewAt > 120) {
      this.lastPreviewKey = pk;
      this.lastPreviewAt = now;
      this.emit('preview', this.preview(d));
    }
    this.darkLoop(now);
    if (!this.enabled || !this.ha.enabled) return;
    // Bulbs that should show the same thing get one call together, so the hallway changes in step.
    const groups = new Map();
    for (const [ent, st] of d) {
      if ((this.hold.get(ent) ?? 0) > now) continue;
      const k = ent.startsWith('light.') ? keyOf(st) : (st.on ? 'on' : 'off');
      const s = this.sent.get(ent) ?? { key: null, at: 0, busy: false };
      this.sent.set(ent, s);
      if (s.key === k || s.busy || now - s.at < (ent.startsWith('light.') ? 250 : 800)) continue;
      const gk = ent.startsWith('light.') ? `${k}|${st.tr ?? 0}` : ent;
      if (!groups.has(gk)) groups.set(gk, { st, k, ents: [], ss: [] });
      groups.get(gk).ents.push(ent);
      groups.get(gk).ss.push(s);
    }
    for (const { st, k, ents, ss } of groups.values()) {
      for (const s of ss) { s.busy = true; s.at = now; }
      this.send(ents.length === 1 ? ents[0] : ents, st)
        .then(() => { for (const s of ss) s.key = k; })
        .catch(() => { for (const s of ss) s.at = now + 2000; })
        .finally(() => { for (const s of ss) s.busy = false; });
    }
  }

  send(ent, st) {
    const domain = [ent].flat()[0].split('.')[0];
    if (domain === 'light') {
      if (!st.on) return this.ha.call('light', 'turn_off', { entity_id: ent, transition: st.tr ?? 0 });
      return this.ha.call('light', 'turn_on', { entity_id: ent, rgb_color: st.rgb, brightness_pct: st.bri, transition: st.tr ?? 0 });
    }
    return this.ha.call(domain, st.on ? 'turn_on' : 'turn_off', { entity_id: ent });
  }

  // Setup: blink one device three times so a host can see which one it is, then give it back.
  async identify(ent) {
    if (!/^(light|switch|fan)\.[\w]+$/.test(ent) || !this.ha.enabled) return false;
    const domain = ent.split('.')[0];
    this.hold.set(ent, Date.now() + 8000);
    let before = null;
    try { before = (await this.ha.states()).find((x) => x.entity_id === ent) ?? null; } catch { /* below */ }
    if (!before || before.state === 'unavailable') { this.hold.delete(ent); return false; }
    try {
      const blinks = domain === 'light' ? 3 : 1; // plugs only once: a fan doesn't like flicker
      for (let i = 0; i < blinks; i++) {
        if (domain === 'light') await this.ha.call('light', 'turn_on', { entity_id: ent, rgb_color: WHITE, brightness_pct: 100, transition: 0 });
        else await this.ha.call(domain, 'turn_on', { entity_id: ent });
        await sleep(domain === 'light' ? 500 : 1500);
        await this.ha.call(domain, 'turn_off', { entity_id: ent, ...(domain === 'light' ? { transition: 0 } : {}) });
        await sleep(400);
      }
      if (!this.enabled && before.state === 'on') {
        const a = before.attributes ?? {};
        const look = domain !== 'light' ? {} : a.rgb_color && a.color_mode !== 'color_temp' ? { rgb_color: a.rgb_color } : a.color_temp_kelvin ? { color_temp_kelvin: a.color_temp_kelvin } : {};
        await this.ha.call(domain, 'turn_on', { entity_id: ent, ...look, ...(a.brightness ? { brightness: a.brightness } : {}) });
      }
    } catch {
      this.hold.delete(ent);
      return false;
    }
    this.hold.delete(ent);
    this.sent.delete(ent); // with real lights on, the game paints it again right away
    return true;
  }

  test(name) {
    if (TEST_SHOWS[name]) {
      const [show, params] = TEST_SHOWS[name];
      this.play(show, { ...params, colors: this.recentColors(5) }, 8000);
    }
  }
}
