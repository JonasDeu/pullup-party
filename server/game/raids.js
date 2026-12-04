// Everybody Up!: everyone who is present has `raidMin` minutes to do one pull-up. Everyone done
// is a big win; anyone left goes straight into Krampus' sack (if the Naughty List clock runs).
// First `raidReadySec` to get to the bar: the clock (and the count) starts after it. Elves don't
// have to pull: they cheer.
//
// Events: raid_start {rid, durMs, readyMs, need, why}, raid_end {rid, result, missed}. Who has to
// pull is decided when the raid starts and written into the event.

export class Raids {
  constructor(game) {
    this.game = game;
    this.handles = ['raid_start', 'raid_end'];
    this.reset();
  }

  reset() {
    this.current = null;
    this.history = [];
  }

  // Who has to pull: everyone present (not marked away) who is not an elf.
  present() {
    return [...this.game.players.values()].filter((p) => !p.away && p.role !== 'elf').map((p) => p.id);
  }

  onRep(p, t, live) {
    const r = this.current;
    if (!r || t < r.startAt || t >= r.endAt || !r.need.has(p.id) || r.done.has(p.id)) return;
    r.done.add(p.id);
    r.doneAt.set(p.id, t);
    if (live) this.game.fx({ fx: 'raid_hit', pid: p.id, done: r.done.size, need: r.need.size });
  }

  apply(e, live) {
    const g = this.game;
    switch (e.e) {
      case 'raid_start': {
        if (this.current) break;
        const startAt = e.t + (e.readyMs ?? 0);
        this.current = {
          id: e.rid, readyAt: e.t, startAt, endAt: startAt + e.durMs, why: e.why ?? 'host',
          need: new Set((e.need ?? []).filter((pid) => g.players.has(pid))), done: new Set(), doneAt: new Map(),
        };
        if (live) g.fx({ fx: 'raid_start', rid: e.rid, startAt, endAt: this.current.endAt, readyMs: e.readyMs ?? 0, need: [...this.current.need], why: this.current.why });
        break;
      }
      case 'raid_end': {
        const r = this.current;
        if (!r || r.id !== e.rid) break;
        this.current = null;
        const done = [...r.done].sort((a, b) => r.doneAt.get(a) - r.doneAt.get(b));
        const missed = e.missed ?? [...r.need].filter((pid) => !r.done.has(pid));
        const result = e.result ?? (missed.length ? 'lost' : 'won');
        const tookMs = result === 'won' && done.length ? r.doneAt.get(done.at(-1)) - r.startAt : null;
        this.history.push({ id: r.id, startAt: r.startAt, endedAt: e.t, why: r.why, result, done, missed, tookMs });
        // Whoever missed it goes in the sack right away (same event, so a replay agrees).
        if (result === 'lost' && missed.length && g.naughty.on) g.naughty.apply({ e: 'naughty', t: e.t, pids: missed, why: 'raid' }, false);
        if (live) g.fx({ fx: 'raid_end', rid: r.id, result, done, missed, tookMs, need: r.need.size });
        break;
      }
      default:
    }
  }

  // Called by the director (run of show, a host, or Krampus escaping the Power Hour). After an
  // escape everybody is at the bar already: a short get-ready.
  start(why = 'host', now = Date.now()) {
    const g = this.game;
    if (this.current) return 'Everybody Up! is already on.';
    if (g.boss.isOn(now)) return 'Not during the Power Hour.';
    const need = this.present();
    if (!need.length) return 'Nobody is here yet.';
    if (g.hangs.live) g.hangs.cancel('raid');
    const ready = g.settings.raidReadySec * 1000;
    const readyMs = why === 'escape' ? Math.min(ready, 15000) : ready;
    g.commit({ e: 'raid_start', rid: `r${this.history.length + 1}-${now.toString(36)}`, durMs: g.settings.raidMin * 60000, readyMs, need, why });
    return null;
  }

  stop(now = Date.now()) {
    const r = this.current;
    if (!r) return;
    this.game.commit({ e: 'raid_end', rid: r.id, result: 'stopped', missed: [], t: now });
  }

  tick(now) {
    const r = this.current;
    if (!r) return;
    const allDone = r.done.size >= r.need.size;
    if (allDone || now >= r.endAt) {
      const missed = [...r.need].filter((pid) => !r.done.has(pid) && this.game.players.has(pid) && !this.game.players.get(pid).away);
      this.game.commit({ e: 'raid_end', rid: r.id, result: missed.length ? 'lost' : 'won', missed, t: Math.min(now, r.endAt) });
    }
  }

  snapshot() {
    const r = this.current;
    const last = this.history.at(-1) ?? null;
    return {
      current: r ? { id: r.id, readyAt: r.readyAt, startAt: r.startAt, endAt: r.endAt, why: r.why, need: [...r.need], done: [...r.done] } : null,
      last,
      count: this.history.filter((h) => h.result !== 'stopped').length,
      won: this.history.filter((h) => h.result === 'won').length,
    };
  }
}
