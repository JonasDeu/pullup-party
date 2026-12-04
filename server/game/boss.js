// The Power Hour: the whole party against Krampus. Every pull-up is a hit. He changes form at
// every quarter of his HP and is K.O. at 0; after that the bonus stage chases the one-hour world
// records. If the hour runs out first, Krampus escapes (and the director starts Everybody Up!).
//
// Events: boss_countdown {hp, durMs, cdMs}, boss_pause, boss_resume, boss_stop, boss_reset.

import { WORLD_RECORDS } from '../content.js';

const ON = ['countdown', 'running', 'paused'];

export function freshBoss(hp = 500, durMs = 3600000) {
  return {
    hp, durMs, startAt: null, pausedTotal: 0, pausedAt: null, resumeAt: null, endedAt: null,
    damage: 0, contrib: new Map(), lastHitAt: null, koAt: null, marks: new Set(),
  };
}

export class PowerHour {
  constructor(game) {
    this.game = game;
    this.handles = ['boss_countdown', 'boss_pause', 'boss_resume', 'boss_stop', 'boss_reset'];
    this.flags = { final5: false, warnFor: null, penaltyFor: null, lastStatus: 'idle' };
    this.reset();
  }

  reset() {
    this.b = freshBoss();
    this.history = [];
  }

  // ---------- time ----------

  statusAt(t) {
    const b = this.b;
    if (!b.startAt) return 'idle';
    if (b.endedAt != null && t >= b.endedAt) return 'ended';
    if (t < b.startAt) return 'countdown';
    if (b.pausedAt != null && t >= b.pausedAt) return 'paused';
    if (t >= b.startAt + b.durMs + b.pausedTotal) return 'ended';
    return 'running';
  }

  isOn(t = Date.now()) { return ON.includes(this.statusAt(t)); }

  elapsed(now) {
    const b = this.b;
    if (!b.startAt || now < b.startAt) return 0;
    const end = b.endedAt != null ? Math.min(now, b.endedAt) : now;
    const paused = b.pausedTotal + (b.pausedAt != null ? end - b.pausedAt : 0);
    return Math.max(0, Math.min(b.durMs, end - b.startAt - paused));
  }

  remaining(now) { return this.b.startAt ? this.b.durMs - this.elapsed(now) : 0; }

  endedAt() {
    const b = this.b;
    return b.endedAt ?? (b.startAt ? b.startAt + b.durMs + b.pausedTotal : null);
  }

  // The bar empty in the fight: after idleWarnSec the screens count CONTINUE? down from
  // continueSec, once; at 0 Krampus laughs and the screens call for the next fighter. Only until the K.O.
  idleInfo(now) {
    const b = this.b;
    if (this.statusAt(now) !== 'running' || b.koAt != null) return null;
    const s = this.game.settings;
    const since = Math.max(b.lastHitAt ?? 0, b.startAt, b.resumeAt ?? 0);
    const warnAt = since + s.idleWarnSec * 1000;
    return { since, warnAt, endsAt: warnAt + s.continueSec * 1000, idleMs: now - since };
  }

  // HP for tonight: per guest who is present (elves don't count), at least 300, rounded to 50.
  // A host can fix it.
  hpFor() {
    const s = this.game.settings;
    if (s.bossHp > 0) return Math.round(s.bossHp);
    const present = [...this.game.players.values()].filter((p) => !p.away && p.role !== 'elf').length;
    return Math.max(300, Math.round((present * s.bossHpPerGuest) / 50) * 50);
  }

  // ---------- hits ----------

  // A pull-up while the fight runs. Returns the damage and the marks it passed (the game
  // announces them right after the pull-up itself), or null outside the fight.
  onRep(p, t) {
    if (this.statusAt(t) !== 'running') return null;
    const b = this.b;
    b.damage += 1;
    b.contrib.set(p.id, (b.contrib.get(p.id) ?? 0) + 1);
    b.lastHitAt = t;
    p.bossHits = (p.bossHits ?? 0) + 1;
    const marks = [];
    if (b.koAt == null) {
      // Every quarter of his HP Krampus changes form: 2 at 75 % HP left, 3 at 50 %, 4 at 25 %.
      for (const q of [0.25, 0.5, 0.75]) {
        const key = `q${q}`;
        if (!b.marks.has(key) && b.damage >= b.hp * q && b.damage < b.hp) { b.marks.add(key); marks.push({ kind: 'quarter', q, form: 1 + Math.round(q * 4) }); }
      }
      if (b.damage >= b.hp) { b.koAt = t; marks.push({ kind: 'defeated' }); }
    }
    if (b.damage % 100 === 0) marks.push({ kind: 'hundred' });
    if (b.damage === 666) marks.push({ kind: 'beast', bonus: b.koAt != null });
    if (b.damage === WORLD_RECORDS.women.reps) marks.push({ kind: 'wr_women' });
    if (b.damage === WORLD_RECORDS.men.reps) marks.push({ kind: 'wr_men' });
    return { damage: b.damage, goal: b.hp, marks };
  }

  apply(e, live) {
    const g = this.game;
    const b = this.b;
    switch (e.e) {
      case 'boss_countdown': {
        this.archive();
        this.b = { ...freshBoss(e.hp, e.durMs), startAt: e.t + e.cdMs };
        Object.assign(this.flags, { final5: false, warnFor: null, penaltyFor: null });
        if (live) {
          this.flags.lastStatus = 'countdown';
          g.fx({ fx: 'boss_countdown', startAt: this.b.startAt, hp: e.hp, durMs: e.durMs });
        }
        break;
      }
      case 'boss_pause':
        if (b.startAt && b.pausedAt == null && this.statusAt(e.t) === 'running') {
          b.pausedAt = e.t;
          if (live) { this.flags.lastStatus = 'paused'; g.fx({ fx: 'boss_pause' }); }
        }
        break;
      case 'boss_resume':
        if (b.pausedAt != null) {
          b.pausedTotal += e.t - b.pausedAt;
          b.pausedAt = null;
          b.resumeAt = e.t;
          if (live) { this.flags.lastStatus = 'running'; g.fx({ fx: 'boss_resume' }); }
        }
        break;
      case 'boss_stop': {
        if (!b.startAt || b.endedAt != null) break;
        const before = this.statusAt(e.t);
        if (b.pausedAt != null) { b.pausedTotal += e.t - b.pausedAt; b.pausedAt = null; }
        b.endedAt = e.t;
        if (live && (before === 'running' || before === 'paused')) { this.flags.lastStatus = 'ended'; this.end(); }
        if (live && before === 'countdown') { this.flags.lastStatus = 'ended'; g.fx({ fx: 'boss_reset' }); }
        break;
      }
      case 'boss_reset':
        this.archive();
        this.b = freshBoss();
        if (live) { this.flags.lastStatus = 'idle'; g.fx({ fx: 'boss_reset' }); }
        break;
      default:
    }
  }

  archive() {
    const b = this.b;
    if (!b.startAt || b.damage === 0) return;
    this.history.push({ startAt: b.startAt, damage: b.damage, hp: b.hp, result: b.koAt != null ? 'won' : 'lost', contrib: [...b.contrib] });
  }

  end() {
    const b = this.b;
    const won = b.koAt != null;
    this.game.fx({ fx: 'boss_end', result: won ? 'won' : 'lost', damage: b.damage, goal: b.hp });
    this.game.emit('boss_end', { won, damage: b.damage, hp: b.hp });
  }

  // Live-only: the status changes, the final five minutes, CONTINUE? and the laugh.
  tick(now) {
    const g = this.game;
    const st = this.statusAt(now);
    const prev = this.flags.lastStatus;
    let dirty = false;
    if (st !== prev) {
      this.flags.lastStatus = st;
      if (st === 'running' && prev === 'countdown') g.fx({ fx: 'boss_start', hp: this.b.hp });
      if (st === 'ended' && (prev === 'running' || prev === 'paused')) this.end();
      dirty = true;
    }
    if (st === 'running') {
      if (!this.flags.final5 && this.b.durMs > 6 * 60000 && this.remaining(now) <= 5 * 60000) {
        this.flags.final5 = true;
        g.fx({ fx: 'boss_final5' });
      }
      const idle = this.idleInfo(now);
      if (idle) {
        if (now >= idle.warnAt && now < idle.endsAt && this.flags.warnFor !== idle.since) {
          this.flags.warnFor = idle.since;
          g.fx({ fx: 'continue', endsAt: idle.endsAt });
          dirty = true;
        }
        if (now >= idle.endsAt && this.flags.penaltyFor !== idle.since) {
          this.flags.penaltyFor = idle.since;
          g.fx({ fx: 'laugh' });
          dirty = true;
        }
      }
    }
    return dirty;
  }

  // After a rebuild: the live flags follow the log without firing anything again.
  resync(now) {
    this.flags.lastStatus = this.statusAt(now);
    if (this.flags.lastStatus === 'running' && this.remaining(now) <= 5 * 60000) this.flags.final5 = true;
  }

  snapshot(now) {
    const b = this.b;
    const st = this.statusAt(now);
    return {
      status: st,
      hp: b.hp,
      goal: b.hp,
      damage: b.damage,
      hpLeft: Math.max(0, b.hp - b.damage),
      ko: b.koAt != null,
      koAt: b.koAt,
      startAt: b.startAt,
      durMs: b.durMs,
      remainingMs: this.remaining(now),
      endedAt: st === 'ended' ? this.endedAt() : null,
      contrib: [...b.contrib].sort((x, y) => y[1] - x[1]),
      idle: this.idleInfo(now),
      nextHp: this.hpFor(),
      records: WORLD_RECORDS,
      history: this.history.map((h) => ({ startAt: h.startAt, damage: h.damage, hp: h.hp, result: h.result })),
    };
  }
}
