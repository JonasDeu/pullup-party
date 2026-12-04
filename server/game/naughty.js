// The Naughty List: one pull-up every `niceMin` minutes, or Krampus puts you in his sack.
//
// Every player has a deadline (dueAt). A pull-up moves it to now + niceMin and gets a player out
// of the sack. The clock starts with the intro (or by hand in the host panel) and can be paused;
// a pause moves every deadline back by its length. Guests who left are marked away (by a host,
// or by themselves after `goneMin` minutes without a pull-up) and are left alone. Elves are not
// on the list at all: they cheer, they don't have to pull.
//
// Events: clock {on}, naughty {pids, why}, away {pid, on, auto}. The 'naughty' event is written
// by tick() when deadlines pass, so a replay of the log gives the same sack every time.

const MIN = 60000;

export class NaughtyList {
  constructor(game) {
    this.game = game;
    this.handles = ['clock', 'naughty', 'away'];
    this.reset();
  }

  reset() {
    this.on = false;          // the clock is running
    this.startedAt = null;    // first start
    this.pausedAt = null;     // paused since (null while running or before the first start)
  }

  get niceMs() { return this.game.settings.niceMin * MIN; }

  // The deadline from now: none for elves, none while the clock stands.
  dueFrom(p, t) {
    return this.on && p.role !== 'elf' ? t + this.niceMs : null;
  }

  // A new player: their deadline starts now (if the clock runs).
  onJoin(p, t) {
    p.dueAt = this.dueFrom(p, t);
    p.inSack = null;
    p.sackMs = 0;
    p.sackCount = 0;
    p.away = false;
    p.awayAuto = false;
  }

  // A pull-up: out of the sack, back from away, a fresh deadline.
  onRep(p, t, live) {
    if (p.away) this.setAway(p, false, t, false, live);
    if (p.inSack != null) {
      const ms = t - p.inSack;
      p.sackMs += ms;
      p.inSack = null;
      if (live) this.game.fx({ fx: 'redeemed', pid: p.id, ms });
    }
    p.dueAt = this.dueFrom(p, t);
  }

  // A guest becomes an elf (off the list, out of the sack) or a puller again (a fresh deadline).
  setRole(p, role, t) {
    p.role = role;
    if (p.inSack != null) { p.sackMs += t - p.inSack; p.inSack = null; }
    p.dueAt = p.away ? null : this.dueFrom(p, t);
  }

  apply(e, live) {
    const g = this.game;
    switch (e.e) {
      case 'clock':
        if (e.on) this.start(e.t, live); else this.pause(e.t, live);
        break;
      case 'naughty': {
        const caught = [];
        for (const pid of e.pids ?? []) {
          const p = g.players.get(pid);
          if (!p || p.away || p.inSack != null || p.role === 'elf') continue;
          p.inSack = e.t;
          p.sackCount += 1;
          p.dueAt = null;
          caught.push(pid);
        }
        if (live && caught.length) g.fx({ fx: 'naughty', pids: caught, why: e.why ?? 'time' });
        break;
      }
      case 'away': {
        const p = g.players.get(e.pid);
        if (p) this.setAway(p, Boolean(e.on), e.t, Boolean(e.auto), live);
        break;
      }
      default:
    }
  }

  setAway(p, on, t, auto, live) {
    if (p.away === on) return;
    p.away = on;
    p.awayAuto = on && auto;
    if (on) {
      if (p.inSack != null) { p.sackMs += t - p.inSack; p.inSack = null; }
      p.dueAt = null;
    } else {
      p.dueAt = this.dueFrom(p, t);
    }
    if (live) this.game.fx({ fx: 'away', pid: p.id, on, auto });
  }

  start(t, live) {
    if (this.on) return;
    const pause = this.pausedAt != null ? t - this.pausedAt : null;
    for (const p of this.game.players.values()) {
      if (p.away || p.inSack != null || p.role === 'elf') continue;
      p.dueAt = pause != null && p.dueAt != null ? p.dueAt + pause : t + this.niceMs;
    }
    this.on = true;
    this.startedAt ??= t;
    this.pausedAt = null;
    if (live) this.game.fx({ fx: 'clock', on: true });
  }

  pause(t, live) {
    if (!this.on) return;
    this.on = false;
    this.pausedAt = t;
    if (live) this.game.fx({ fx: 'clock', on: false });
  }

  // Deadlines that passed go in the sack together (one shaming on the TV for all of them).
  // Somebody in the sack for so long that they have not pulled for goneMin went home.
  tick(now) {
    const g = this.game;
    if (!this.on || g.gameOver) return;
    const due = [];
    for (const p of g.players.values()) {
      if (p.away || p.role === 'elf') continue;
      if (p.inSack == null && p.dueAt != null && now >= p.dueAt) due.push(p.id);
      const goneAfter = Math.max(1, g.settings.goneMin - g.settings.niceMin) * MIN;
      if (p.inSack != null && now - p.inSack >= goneAfter) g.commit({ e: 'away', pid: p.id, on: true, auto: true, t: now });
    }
    if (due.length) g.commit({ e: 'naughty', pids: due, why: 'time', t: now });
  }

  status(p, now) {
    if (p.away) return 'away';
    if (p.role === 'elf') return 'elf';
    if (p.inSack != null) return 'naughty';
    if (!this.on || p.dueAt == null) return 'idle';
    return p.dueAt - now <= this.game.settings.warnMin * MIN ? 'warn' : 'nice';
  }

  snapshot(now) {
    const g = this.game;
    const players = [...g.players.values()];
    return {
      on: this.on,
      startedAt: this.startedAt,
      pausedAt: this.pausedAt,
      niceMin: g.settings.niceMin,
      warnMin: g.settings.warnMin,
      sack: players.filter((p) => p.inSack != null).sort((a, b) => a.inSack - b.inSack).map((p) => p.id),
      watch: players.filter((p) => this.status(p, now) === 'warn').sort((a, b) => a.dueAt - b.dueAt).map((p) => p.id),
    };
  }
}
