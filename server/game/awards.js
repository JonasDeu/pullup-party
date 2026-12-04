// The Krampus Awards: who won what, counted from the night and from the votes.
// Pure: it reads the game and returns the list the screens show, in the order they show it.

import { COUNTED_AWARDS, VOTE_CATEGORIES } from '../content.js';

const top = (players, value, min = 1) => {
  const best = Math.max(0, ...players.map(value));
  return best >= min ? players.filter((p) => value(p) === best).map((p) => p.id) : [];
};

export function computeAwards(game, now = Date.now()) {
  const players = [...game.players.values()].filter((p) => !p.sim || game.simMode);
  const byId = Object.fromEntries(COUNTED_AWARDS.map((a) => [a.id, a]));
  const sackMs = (p) => p.sackMs + (p.inSack != null ? now - p.inSack : 0);
  const fmtMin = (ms) => `${Math.max(1, Math.round(ms / 60000))} min`;
  const fmtHang = (ms) => { const s = Math.floor(ms / 1000); return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`; };
  const hangMs = (p) => game.hangs.best(p.id)?.ms ?? 0;
  const out = [];
  const add = (id, winners, text) => { if (winners.length) out.push({ ...byId[id], winners, text }); };

  add('most', top(players, (p) => p.total), (p) => `${p.total} pull-ups`);
  add('set', top(players, (p) => p.best), (p) => `${p.best} in one set`);
  add('mvp', top(players, (p) => p.bossHits ?? 0), (p) => `${p.bossHits} hits on Krampus`);
  add('hang', top(players, hangMs, 3000), (p) => `${fmtHang(hangMs(p))} dead hang`);
  add('photos', top(players, (p) => game.photos.missionsOf(p.id).length), (p) => `${game.photos.missionsOf(p.id).length} doors`);
  add('sack', top(players, sackMs, 60000), (p) => `${fmtMin(sackMs(p))} in the sack`);
  // Never naughty: a group award, everyone on the list who pulled tonight and never landed in the sack.
  if (game.naughty.startedAt != null) {
    const nice = players.filter((p) => p.total > 0 && p.sackCount === 0 && p.role !== 'elf').map((p) => p.id);
    add('nice', nice, () => 'never in the sack');
  }

  for (const c of VOTE_CATEGORIES) {
    const t = game.votes.tally(c.id);
    if (!t.length) continue;
    const n = t[0][1];
    out.push({ id: c.id, name: c.name, blurb: c.q, voted: true, winners: t.filter((x) => x[1] === n).map((x) => x[0]), text: () => `${n} vote${n === 1 ? '' : 's'}` });
  }
  const photo = game.votes.tally('photo');
  if (photo.length) {
    const n = photo[0][1];
    const sids = photo.filter((x) => x[1] === n).map((x) => x[0]).filter((sid) => game.photos.snaps.has(sid));
    if (sids.length) out.push({ id: 'photo', name: 'Photo of the night', blurb: 'Voted by everyone.', voted: true, photos: sids, winners: sids.map((sid) => game.photos.snaps.get(sid).pid), text: () => `${n} vote${n === 1 ? '' : 's'}` });
  }

  // The texts per winner, resolved now (the screens just print them).
  return out.map((a) => ({
    id: a.id, name: a.name, blurb: a.blurb, voted: Boolean(a.voted), photos: a.photos ?? null,
    winners: a.winners.map((pid) => ({ pid, text: a.text(game.players.get(pid)) })),
  }));
}
