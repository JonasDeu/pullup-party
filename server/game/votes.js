// Voting on the phones at the end of the night: Best gear, Hype person and Photo of the night.
//
// Events: votes_open {open, finalists}, vote {cat, voter, target}. One vote per guest and
// category; a new vote replaces the old one.

import { VOTE_CATEGORIES } from '../content.js';

export class Votes {
  constructor(game) {
    this.game = game;
    this.handles = ['votes_open', 'vote'];
    this.reset();
  }

  reset() {
    this.open = false;
    this.finalists = [];
    this.ballots = {}; // cat -> { voter: target }
  }

  apply(e, live) {
    switch (e.e) {
      case 'votes_open':
        this.open = Boolean(e.open);
        if (e.open && e.finalists) this.finalists = e.finalists;
        if (live) this.game.fx({ fx: 'votes_open', open: this.open });
        break;
      case 'vote':
        (this.ballots[e.cat] ??= {})[e.voter] = e.target;
        break;
      default:
    }
  }

  // Checks a vote from a phone; returns an error message or null.
  check(cat, voter, target) {
    const g = this.game;
    if (!this.open) return 'Voting is closed right now.';
    if (!g.players.has(voter)) return 'Pick your player first.';
    if (cat === 'photo') {
      const s = g.photos.snaps.get(target);
      if (!s || !this.finalists.includes(s.id)) return 'Pick one of the finalists.';
      if (s.pid === voter) return 'No voting for your own photo.';
      return null;
    }
    if (!VOTE_CATEGORIES.some((c) => c.id === cat)) return 'Unknown category.';
    if (!g.players.has(target)) return 'Pick a guest.';
    if (voter === target) return 'No voting for yourself.';
    return null;
  }

  // Votes per target, most first.
  tally(cat) {
    const counts = new Map();
    for (const target of Object.values(this.ballots[cat] ?? {})) counts.set(target, (counts.get(target) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }

  snapshot() {
    const cats = [...VOTE_CATEGORIES, ...(this.finalists.length ? [{ id: 'photo', name: 'Photo of the night', q: 'The best photo of the night?' }] : [])];
    return {
      open: this.open,
      categories: cats,
      finalists: this.finalists,
      voters: new Set(Object.values(this.ballots).flatMap((b) => Object.keys(b))).size,
      ballots: this.ballots,
    };
  }
}
