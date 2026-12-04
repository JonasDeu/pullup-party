// The dead hang: how long can you hang from the bar? Anyone can try (elves too), as often as
// they like; each guest's best hang counts. It opens with its step of the run of show, about two
// hours in, when the first rush is over (a host can run the step early).
//
// The server times a hang, so every screen shows the same clock: the bar tablet says start (the
// TV shows the running clock, fx hang_start) and stop. Only the result goes in the log.
//
// Events: hang {pid, ms} (its id is the event's id), hang_del {hid}.

const MAX_MS = 8 * 60000;   // nobody hangs for eight minutes: a forgotten stop
const MIN_MS = 1500;        // a slip, not a hang

export class Hangs {
  constructor(game) {
    this.game = game;
    this.handles = ['hang', 'hang_del'];
    this.live = null;   // live only, not in the log: { pid, startAt }
    this.reset();
  }

  reset() {
    this.list = [];     // every hang: { id, pid, ms, t }
  }

  // Open once its step ran (not skipped), or as soon as somebody hung anyway.
  get open() {
    const d = this.game.planDone.get('hang');
    return Boolean(d && d.how !== 'skip') || this.list.length > 0;
  }

  best(pid) {
    let b = null;
    for (const x of this.list) if (x.pid === pid && (!b || x.ms > b.ms)) b = x;
    return b;
  }

  // Each guest's best hang, longest first.
  board() {
    const best = new Map();
    for (const x of this.list) {
      if (!this.game.players.has(x.pid)) continue;
      const b = best.get(x.pid);
      if (!b || x.ms > b.ms) best.set(x.pid, x);
    }
    return [...best.values()].sort((a, b) => b.ms - a.ms || a.t - b.t);
  }

  apply(e, live) {
    const g = this.game;
    switch (e.e) {
      case 'hang': {
        if (!g.players.has(e.pid) || !(e.ms > 0)) break;
        const before = this.board();
        const prev = this.best(e.pid);
        this.list.push({ id: e.id, pid: e.pid, ms: e.ms, t: e.t });
        if (!live) break;
        const board = this.board();
        const rank = board.findIndex((x) => x.id === e.id) + 1; // 0: not their best
        const longest = rank === 1 && (!before[0] || e.ms > before[0].ms);
        g.fx({ fx: 'hang_end', hid: e.id, pid: e.pid, ms: e.ms, rank, longest, of: board.length, prev: prev?.ms ?? null, pb: Boolean(prev && e.ms > prev.ms) });
        const secs = Math.floor(e.ms / 1000);
        const time = secs < 60 ? `${secs} seconds` : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} min`;
        g.pushFeed({ k: 'hang', pid: e.pid, text: `${g.name(e.pid)} hung on for ${time}${longest ? ': the longest dead hang tonight!' : ''}` });
        break;
      }
      case 'hang_del':
        this.list = this.list.filter((x) => x.id !== e.hid);
        break;
      default:
    }
  }

  // ---------- the clock (the bar tablet) ----------

  start(pid, now = Date.now()) {
    const g = this.game;
    if (!g.players.has(pid)) return 'Pick a guest first.';
    if (g.boss.isOn(now)) return 'Not during the Power Hour: the bar is busy.';
    if (g.raids.current) return 'Not during Everybody Up!';
    if (this.live) return `${g.name(this.live.pid)} is hanging right now.`;
    this.live = { pid, startAt: now };
    const board = this.board();
    g.fx({ fx: 'hang_start', pid, startAt: now, best: this.best(pid)?.ms ?? null, top: board.slice(0, 3).map((x) => ({ pid: x.pid, ms: x.ms })) });
    g.changed();
    return null;
  }

  // The hanger dropped: the result goes in the log (a slip under 1.5 s does not count).
  stop(now = Date.now()) {
    const l = this.live;
    if (!l) return 'Nobody is hanging.';
    this.live = null;
    const ms = Math.min(MAX_MS, now - l.startAt);
    if (ms < MIN_MS) { this.game.fx({ fx: 'hang_cancel', pid: l.pid, why: 'short' }); this.game.changed(); return null; }
    this.game.commit({ e: 'hang', pid: l.pid, ms, t: now });
    return null;
  }

  cancel(why = 'cancel') {
    const l = this.live;
    if (!l) return;
    this.live = null;
    this.game.fx({ fx: 'hang_cancel', pid: l.pid, why });
    this.game.changed();
  }

  tick(now) {
    if (this.live && now - this.live.startAt > MAX_MS) this.cancel('forgotten');
  }

  snapshot() {
    return {
      open: this.open,
      live: this.live ? { ...this.live } : null,
      board: this.board().map((x) => ({ hid: x.id, pid: x.pid, ms: x.ms, t: x.t })),
      list: this.list.map((x) => ({ hid: x.id, pid: x.pid, ms: x.ms, t: x.t })),
    };
  }
}
