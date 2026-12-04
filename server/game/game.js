// The game: an append-only log of events (data/events.ndjson) and the state they add up to.
//
// Every change is an event: commit() writes it to the log and applies it. On start (and after an
// undo) rebuild() replays the whole log, so the server can crash or restart mid-party and come
// back exactly where it was. apply(e, live) must therefore be deterministic: it may only use the
// event's own time (e.t), never the clock. `live` is false during a replay: no sounds, no
// announcements (fx), no new events.
//
// The features live in their own files and get their events routed to them:
//   naughty.js  the Naughty List      raids.js   Everybody Up!
//   boss.js     the Power Hour        photos.js  photo missions (the advent calendar)
//   votes.js    voting                hangs.js   the dead hang challenge
//   awards.js   the Krampus Awards (computed, no events)
// The climb (every pull-up lifts the party 0.55 m past the landmarks) is counted right here.

import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import { DEFAULT_SETTINGS, clockAt } from '../settings.js';
import { PARTY, PALETTE, GEAR, ROLES, MISSIONS, PLAN, MILESTONE_EVERY, LANDMARKS, METERS_PER_REP, missionById } from '../content.js';
import { NaughtyList } from './naughty.js';
import { Raids } from './raids.js';
import { PowerHour } from './boss.js';
import { Photos } from './photos.js';
import { Votes } from './votes.js';
import { Hangs } from './hangs.js';

export const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);

const COMBO_MARKS = new Set([5, 10, 15, 20, 25, 30, 40, 50]);
const PLAN_GRACE = 20 * 60000;   // a due step still runs if the server notices within 20 minutes
const RAID_GRACE = 50 * 60000;   // a raid waits up to 50 minutes for a late Power Hour to end
const PLAN_NEAR = 3 * 3600000;   // a host doing a step by hand this close to its time replaces it
const ENERGY_BEFORE = 10 * 60000; // the energy-shots call before the Power Hour

export class Game extends EventEmitter {
  constructor(store) {
    super();
    this.store = store;
    this.simMode = false;
    this.naughty = new NaughtyList(this);
    this.raids = new Raids(this);
    this.boss = new PowerHour(this);
    this.photos = new Photos(this);
    this.votes = new Votes(this);
    this.hangs = new Hangs(this);
    this.route = new Map();
    for (const f of [this.naughty, this.raids, this.boss, this.photos, this.votes, this.hangs]) for (const ev of f.handles) this.route.set(ev, f);
    this.feed = [];               // live only: the ticker on the TV
    this.flags = {};              // live only: what the run of show already announced
    this.celebrated = new Set();  // live only: milestones and landmarks already celebrated (an undo can't repeat them)
    this.init();
  }

  init() {
    this.players = new Map();
    this.order = [];
    this.reps = [];
    this.partyReps = 0;
    this.sets = 0;
    this.firstRepAt = null;
    this.run = null;
    this.lastRun = null;
    this.settings = { ...DEFAULT_SETTINGS };
    this.planDone = new Map();
    this.gameOver = false;
    this.gameOverAt = null;
    this.officialReps = null;
    for (const f of new Set(this.route.values())) f.reset();
  }

  // ---------- event plumbing ----------

  commit(evt) {
    const e = { ...evt, id: evt.id ?? newId(), t: evt.t ?? Date.now() };
    if (this.simMode) e.sim = true;
    this.store.append(e);
    if (e.e === 'unrep' || e.e === 'player_del') {
      this.rebuild();
      if (e.e === 'unrep') this.fx({ fx: 'undo', pid: e.pid });
    } else {
      this.apply(e, true);
    }
    this.changed();
    return e;
  }

  rebuild() {
    const events = this.store.events;
    const removed = new Set(events.filter((e) => e.e === 'unrep').map((e) => e.rid));
    const deleted = new Set(events.filter((e) => e.e === 'player_del').map((e) => e.pid));
    this.init();
    for (const e of events) {
      if (e.e === 'rep' && removed.has(e.id)) continue;
      if (e.pid && deleted.has(e.pid)) continue;
      this.apply(e, false);
    }
    const now = Date.now();
    if (this.run && now - this.run.lastT > this.settings.setGapSec * 1000) this.closeRun(false, now);
    this.boss.resync(now);
    for (let m = MILESTONE_EVERY; m <= this.partyReps; m += MILESTONE_EVERY) this.celebrated.add(m);
    for (const l of LANDMARKS) if (l.reps <= this.partyReps) this.celebrated.add(`lm:${l.id}`);
    this.feed = this.feed.filter((f) => !f.pid || this.players.has(f.pid));
    this.changed();
  }

  apply(e, live) {
    switch (e.e) {
      case 'player': {
        if (this.players.has(e.pid)) break;
        const p = {
          id: e.pid, name: e.name, color: e.color, head: e.head ?? null, photo: e.photo ?? null,
          gear: e.gear ?? [], role: ROLES.includes(e.role) ? e.role : 'puller', createdAt: e.t, sim: Boolean(e.sim),
          total: 0, sets: 0, best: 0, lastRepAt: null, bossHits: 0,
        };
        this.players.set(p.id, p);
        this.order.push(p.id);
        this.naughty.onJoin(p, e.t);
        if (live) {
          this.fx({ fx: 'player_new', pid: p.id });
          this.pushFeed({ k: 'join', pid: p.id, text: `${p.name} checked in${p.role === 'elf' ? ' as an elf' : ''}` });
        }
        break;
      }
      case 'player_upd': {
        const p = this.players.get(e.pid);
        if (!p) break;
        for (const k of ['name', 'color', 'photo', 'head', 'gear']) if (e[k] !== undefined) p[k] = e[k];
        if (ROLES.includes(e.role) && e.role !== p.role) {
          this.naughty.setRole(p, e.role, e.t);
          if (live) this.fx({ fx: 'role', pid: p.id, role: p.role });
        }
        break;
      }
      case 'rep':
        this.onRep(e, live);
        break;
      case 'run_end':
        if (this.run && this.run.pid === e.pid) this.closeRun(live, e.t);
        break;
      case 'setting':
        if (e.key in DEFAULT_SETTINGS) this.settings[e.key] = e.value;
        break;
      case 'plan_done':
        this.planDone.set(e.step, { at: e.at, how: e.how, t: e.t });
        // The Naughty List starts with the intro, even when the intro is skipped.
        if (e.step === 'intro') this.naughty.start(e.t, live);
        break;
      case 'plan_undo':
        this.planDone.delete(e.step);
        break;
      case 'game_over':
        // The official result is frozen and the Naughty List stops; pull-ups still count after it.
        // Undoing the end picks the Naughty List up again if it was running when the night ended.
        if (e.on && !this.gameOver) { this.gameOverAt = e.t; this.officialReps = this.partyReps; this.clockAtEnd = this.naughty.on; }
        if (!e.on) { this.gameOverAt = null; this.officialReps = null; }
        if (e.on) this.naughty.pause(e.t, live);
        else if (this.gameOver && this.clockAtEnd) this.naughty.start(e.t, live);
        this.gameOver = Boolean(e.on);
        if (live) this.fx({ fx: 'game_over', on: this.gameOver, official: this.officialReps });
        break;
      default:
        this.route.get(e.e)?.apply(e, live);
    }
  }

  fx(payload) {
    this.emit('fx', payload);
  }

  changed() {
    this.emit('changed');
  }

  pushFeed(item) {
    this.feed.push({ ...item, t: Date.now() });
    if (this.feed.length > 40) this.feed.shift();
  }

  name(pid) {
    return this.players.get(pid)?.name ?? '?';
  }

  // ---------- pull-ups and sets ----------

  onRep(e, live) {
    const p = this.players.get(e.pid);
    if (!p) return;
    const t = e.t;
    const r = { id: e.id, pid: p.id, t, src: e.src || 'tap' };
    this.reps.push(r);
    this.partyReps += 1;
    this.firstRepAt ??= t;
    p.total += 1;
    p.lastRepAt = t;

    // Taps less than setGapSec apart by the same player are one set.
    let run = null;
    let pbNow = false;
    if (r.src !== 'adjust') {
      const gap = this.settings.setGapSec * 1000;
      if (this.run && (this.run.pid !== p.id || t - this.run.lastT > gap)) this.closeRun(live, t);
      if (!this.run) this.run = { pid: p.id, count: 0, startT: t, lastT: t, prevBest: p.best, hadSets: p.sets > 0, pb: false };
      run = this.run;
      run.count += 1;
      run.lastT = t;
      if (run.hadSets && !run.pb && run.count > run.prevBest) { run.pb = true; pbNow = true; }
    }

    const hit = this.boss.onRep(p, t);
    const n = this.partyReps;
    if (live) this.fx({ fx: 'rep', pid: p.id, combo: run?.count ?? 0, total: p.total, party: n, src: r.src, damage: hit?.damage ?? null });
    this.naughty.onRep(p, t, live);
    this.raids.onRep(p, t, live);
    if (!live) return;

    for (const m of hit?.marks ?? []) this.fx({ fx: 'boss_mark', ...m, damage: hit.damage, goal: hit.goal, pid: p.id });
    if (run && COMBO_MARKS.has(run.count)) this.fx({ fx: 'combo', pid: p.id, combo: run.count });
    if (pbNow) {
      this.fx({ fx: 'pb', pid: p.id, combo: run.count, prev: run.prevBest });
      this.pushFeed({ k: 'pb', pid: p.id, text: `${p.name} beat their best set of ${run.prevBest}` });
    }
    if (n % MILESTONE_EVERY === 0 && !this.celebrated.has(n)) {
      this.celebrated.add(n);
      this.fx({ fx: 'milestone', n, pid: p.id });
      this.pushFeed({ k: 'milestone', pid: p.id, text: `${n.toLocaleString('en')} pull-ups! ${p.name} did the ${n.toLocaleString('en')}th.` });
      this.emit('notify', { title: `${n.toLocaleString('en')} pull-ups`, message: `${p.name} did the ${n.toLocaleString('en')}th` });
    }
    // The climb: passing a landmark (once a night, an undo and a redo don't repeat it).
    const l = LANDMARKS.find((x) => x.reps === n);
    if (l && !this.celebrated.has(`lm:${l.id}`)) {
      this.celebrated.add(`lm:${l.id}`);
      const next = LANDMARKS.find((x) => x.reps > n) ?? null;
      this.fx({ fx: 'landmark', id: l.id, name: l.name, m: l.m, reps: l.reps, small: Boolean(l.small), pid: p.id, next: next && { id: next.id, name: next.name, m: next.m, reps: next.reps } });
      this.pushFeed({ k: 'landmark', pid: p.id, text: `⛰ ${l.name}: ${l.m} m climbed together! The last metre by ${p.name}.` });
      if (!l.small) this.emit('notify', { title: `${l.name} climbed!`, message: `${l.m} m: ${n.toLocaleString('en')} pull-ups. ${next ? `Next: ${next.name}` : 'The summit!'}` });
    }
  }

  closeRun(live, t = Date.now()) {
    const run = this.run;
    if (!run) return;
    this.run = null;
    const p = this.players.get(run.pid);
    if (p) { p.best = Math.max(p.best, run.count); p.sets += 1; }
    this.sets += 1;
    this.lastRun = { ...run, endT: t };
    if (!live) return;
    this.fx({ fx: 'set_end', pid: run.pid, count: run.count, pb: run.pb, best: p?.best ?? run.count });
    if (run.count >= 10 && !run.pb) this.pushFeed({ k: 'set', pid: run.pid, text: `${this.name(run.pid)} pulled a set of ${run.count}` });
  }

  undoLast(pid) {
    for (let i = this.reps.length - 1; i >= 0; i--) {
      if (this.reps[i].pid === pid) return this.commit({ e: 'unrep', rid: this.reps[i].id, pid });
    }
    return null;
  }

  // A host corrects someone's count: +n adds pull-ups (not part of a set), -n removes the last n.
  adjust(pid, delta) {
    if (!this.players.has(pid) || !delta) return;
    if (delta > 0) for (let i = 0; i < Math.min(delta, 100); i++) this.commit({ e: 'rep', pid, src: 'adjust' });
    else for (let i = 0; i < Math.min(-delta, 100); i++) if (!this.undoLast(pid)) break;
  }

  // A cheer from a guest's phone: their head floats up next to whoever is on the bar.
  cheer(pid) {
    if (!this.players.has(pid)) return;
    this.fx({ fx: 'cheer', pid, on: this.run?.pid ?? null });
  }

  // ---------- run of show ----------

  planAt(step) {
    return clockAt(this.settings, this.settings[step.key]);
  }

  planDoneFor(step, at) {
    const d = this.planDone.get(step.id);
    return Boolean(d && d.at === at);
  }

  // A host doing a step by hand (e.g. starting the Power Hour early) replaces the timed one.
  markPlan(id, how = 'manual', now = Date.now()) {
    const step = PLAN.find((s) => s.id === id);
    const at = step && this.planAt(step);
    if (!at || this.planDoneFor(step, at)) return;
    if (how === 'manual' && Math.abs(now - at) > PLAN_NEAR) return;
    this.commit({ e: 'plan_done', step: id, at, how });
  }

  // A manual raid replaces the next timed one that is less than 20 minutes away.
  markNextRaid(now = Date.now()) {
    for (const s of PLAN) {
      const at = this.planAt(s);
      if (s.raid && at && !this.planDoneFor(s, at) && at > now - PLAN_GRACE && at - now < PLAN_GRACE) {
        this.commit({ e: 'plan_done', step: s.id, at, how: 'manual' });
        return;
      }
    }
  }

  planTick(now) {
    const bossOn = this.boss.isOn(now);
    for (const step of PLAN) {
      const at = this.planAt(step);
      if (!at || this.planDoneFor(step, at)) continue;
      if (step.id === 'boss' && now >= at - ENERGY_BEFORE && now < at && this.flags.energyFor !== at && !bossOn) {
        this.flags.energyFor = at;
        this.emit('energy', at);
      }
      if (step.raid || step.id === 'hang') {
        if (now >= at && now - at < RAID_GRACE && !bossOn && !this.raids.current && !this.gameOver) this.emit('plan_due', step.id);
        continue;
      }
      if (now >= at && now - at < PLAN_GRACE) this.emit('plan_due', step.id);
    }
  }

  // ---------- the clock ----------

  tick(now = Date.now()) {
    let dirty = false;
    if (this.run && now - this.run.lastT > this.settings.setGapSec * 1000) {
      this.closeRun(true, now);
      dirty = true;
    }
    if (this.boss.tick(now)) dirty = true;
    this.naughty.tick(now);
    this.raids.tick(now);
    this.hangs.tick(now);
    this.planTick(now);
    if (dirty) this.changed();
  }

  // ---------- what the screens get ----------

  // The climb: how high the party is, the landmark it passed last and the next one.
  climb() {
    const n = this.partyReps;
    const i = LANDMARKS.findIndex((l) => l.reps > n);
    const next = i === -1 ? null : LANDMARKS[i];
    const prev = i === -1 ? LANDMARKS.at(-1) : i > 0 ? LANDMARKS[i - 1] : null;
    return {
      reps: n, meters: Math.floor(n * METERS_PER_REP * 10) / 10, perRep: METERS_PER_REP,
      reached: i === -1 ? LANDMARKS.length : i, prev, next, toGo: next ? next.reps - n : 0, landmarks: LANDMARKS,
    };
  }

  snapshot(now = Date.now()) {
    const gap = this.settings.setGapSec * 1000;
    const players = this.order.map((id) => this.players.get(id)).filter(Boolean).map((p) => ({
      id: p.id, name: p.name, color: p.color, head: p.head, photo: p.photo, gear: p.gear, role: p.role, sim: p.sim,
      total: p.total, sets: p.sets, best: p.best, lastRepAt: p.lastRepAt, bossHits: p.bossHits,
      status: this.naughty.status(p, now), dueAt: p.dueAt, inSack: p.inSack,
      sackMs: p.sackMs + (p.inSack != null ? now - p.inSack : 0), sackCount: p.sackCount, away: p.away,
      missions: this.photos.missionsOf(p.id),
    }));
    const run = this.run && now - this.run.lastT <= gap
      ? { pid: this.run.pid, count: this.run.count, startT: this.run.startT, lastT: this.run.lastT, prevBest: this.run.prevBest, pb: this.run.pb }
      : null;
    return {
      now,
      party: PARTY,
      settings: this.settings,
      palette: PALETTE,
      gear: GEAR,
      missions: [...MISSIONS, missionById.free],
      phase: this.gameOver ? 'over' : this.naughty.startedAt != null ? 'on' : 'pre',
      players,
      totals: {
        reps: this.partyReps, sets: this.sets, players: players.length,
        present: players.filter((p) => !p.away).length, pullers: players.filter((p) => !p.away && p.role !== 'elf').length, official: this.officialReps,
      },
      live: { run, lastRun: this.lastRun },
      climb: this.climb(),
      milestone: { every: MILESTONE_EVERY, next: (Math.floor(this.partyReps / MILESTONE_EVERY) + 1) * MILESTONE_EVERY },
      naughty: this.naughty.snapshot(now),
      raid: this.raids.snapshot(now),
      boss: this.boss.snapshot(now),
      photos: this.photos.snapshot(),
      votes: this.votes.snapshot(),
      hangs: this.hangs.snapshot(),
      plan: PLAN.map((s) => {
        const at = this.planAt(s);
        const d = this.planDone.get(s.id);
        return { id: s.id, name: s.name, key: s.key, raid: Boolean(s.raid), at, done: Boolean(at && d && d.at === at), how: d?.how ?? null };
      }),
      gameOver: this.gameOver,
      feed: this.feed.slice(-12),
    };
  }
}
