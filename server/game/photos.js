// Photo missions: the advent calendar. Each mission is a door; the first photo for it opens the
// door on the TV. Guests like each other's photos on their phones; the most liked ones become the
// finalists for Photo of the night.
//
// Events: snap {sid, pid, url, thumb, mission, cam}, snap_del {sid}, snap_like {sid, voter, on}.

import { MISSIONS, missionById } from '../content.js';

export class Photos {
  constructor(game) {
    this.game = game;
    this.handles = ['snap', 'snap_del', 'snap_like'];
    this.reset();
  }

  reset() {
    this.snaps = new Map(); // sid -> photo, in the order they came in
  }

  // The photo that opened a door: the first one still there.
  opener(mission) {
    for (const s of this.snaps.values()) if (s.mission === mission) return s;
    return null;
  }

  apply(e, live) {
    const g = this.game;
    switch (e.e) {
      case 'snap': {
        if (!g.players.has(e.pid) || this.snaps.has(e.sid)) break;
        const mission = missionById[e.mission] ? e.mission : 'free';
        const first = MISSIONS.some((m) => m.id === mission) && !this.opener(mission);
        const s = { id: e.sid, pid: e.pid, url: e.url, thumb: e.thumb ?? e.url, mission, t: e.t, cam: Boolean(e.cam), likes: new Set() };
        this.snaps.set(s.id, s);
        if (live) g.fx({ fx: 'snap', ...this.view(s), first, door: missionById[mission]?.door ?? null });
        break;
      }
      case 'snap_del':
        this.snaps.delete(e.sid);
        if (live) g.fx({ fx: 'snap_del', sid: e.sid });
        break;
      case 'snap_like': {
        const s = this.snaps.get(e.sid);
        if (!s || !g.players.has(e.voter)) break;
        if (e.on) s.likes.add(e.voter); else s.likes.delete(e.voter);
        break;
      }
      default:
    }
  }

  view(s) {
    return { sid: s.id, pid: s.pid, url: s.url, thumb: s.thumb, mission: s.mission, t: s.t, cam: s.cam, likes: s.likes.size };
  }

  // Doors each player has opened or added to (their own missions, not the bar cam's).
  missionsOf(pid) {
    const set = new Set();
    for (const s of this.snaps.values()) if (s.pid === pid && !s.cam && MISSIONS.some((m) => m.id === s.mission)) set.add(s.mission);
    return [...set];
  }

  finalists(n) {
    return [...this.snaps.values()].sort((a, b) => b.likes.size - a.likes.size || a.t - b.t).slice(0, n).map((s) => s.id);
  }

  snapshot() {
    const doors = MISSIONS.map((m) => {
      const all = [...this.snaps.values()].filter((s) => s.mission === m.id);
      const o = all[0];
      return { ...m, count: all.length, opener: o ? { sid: o.id, pid: o.pid, thumb: o.thumb, url: o.url } : null };
    });
    return {
      doors,
      opened: doors.filter((d) => d.opener).length,
      list: [...this.snaps.values()].map((s) => ({ ...this.view(s), liked: [...s.likes] })),
    };
  }
}
