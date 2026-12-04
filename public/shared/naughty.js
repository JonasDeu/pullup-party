// The Naughty List on the TV and the kitchen screen: who is in Krampus' sack (and how long), who
// he is watching (a pull-up due within warnMin), everyone else's clock as a ring around their
// head that empties towards the sack, and the elves (no pull-ups, safe from the sack). Rebuilds
// only when the groups change; the clocks tick in place.
import { h, fmtClock } from './util.js';

const SACK_SVG = '<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M38 30 Q60 40 82 30 L78 44 Q104 62 100 92 Q96 116 60 116 Q24 116 20 92 Q16 62 42 44 Z" fill="#7a5530" stroke="#020507" stroke-width="5" stroke-linejoin="round"/><path d="M40 44 Q60 52 80 44" fill="none" stroke="#c9a46a" stroke-width="6" stroke-linecap="round"/><path d="M48 70 q6 8 0 16 M72 66 q-5 9 2 18" fill="none" stroke="#5a3b22" stroke-width="4" stroke-linecap="round"/></svg>';

const mins = (ms) => {
  const m = Math.floor(ms / 60000);
  return m < 1 ? `${Math.floor(ms / 1000)} s` : `${m} min`;
};

export class NaughtyBoard {
  constructor(el, { maxNice = 40 } = {}) {
    this.el = el;
    this.maxNice = maxNice;
    this.key = '';
    this.refs = [];
    el.classList.add('nb');
    this.countEl = h('span.nb-count');
    this.body = h('div.nb-body');
    el.append(h('div.panel-title', h('span', 'The Naughty List'), this.countEl), this.body);
  }

  render(s, now) {
    const n = s.naughty;
    const P = Object.fromEntries(s.players.map((p) => [p.id, p]));
    const sack = n.sack.map((id) => P[id]).filter(Boolean);
    const watch = n.watch.map((id) => P[id]).filter((p) => p && p.inSack == null);
    const shown = new Set([...sack, ...watch].map((p) => p.id));
    const elves = s.players.filter((p) => !p.away && p.role === 'elf' && !shown.has(p.id));
    const nice = s.players.filter((p) => !p.away && p.role !== 'elf' && !shown.has(p.id))
      .sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
    const away = s.players.filter((p) => p.away).length;
    const state = s.phase === 'over' ? 'over' : !n.on ? (n.startedAt ? 'paused' : 'pre') : 'on';
    const key = JSON.stringify([state, sack.map((p) => [p.id, p.head]), watch.map((p) => [p.id, p.head]), nice.map((p) => [p.id, p.head]), elves.map((p) => [p.id, p.head]), away]);
    if (key !== this.key) {
      this.key = key;
      this.build(s, state, sack, watch, nice, away, elves);
    }
    this.tick(s, now);
  }

  build(s, state, sack, watch, nice, away, elves = []) {
    this.refs = [];
    const min = s.settings.niceMin;
    const kids = [];
    if (sack.length) {
      kids.push(h('section.nb-sack',
        h('div.nb-sack-art', { html: SACK_SVG }),
        h('div.nb-h', `In Krampus' sack · ${sack.length}`),
        h('div.nb-sack-list', sack.map((p) => {
          const t = h('small.num');
          this.refs.push({ kind: 'sack', p, el: t });
          return h('figure.nb-bad', { style: { '--c': p.color } }, h('img.head', { src: p.head, alt: '' }), h('figcaption', h('b', p.name), t));
        })),
        h('div.nb-free', 'One pull-up gets you out')));
    }
    if (watch.length) {
      kids.push(h('section.nb-watch',
        h('div.nb-h', 'Krampus is watching'),
        h('div.nb-watch-list', watch.map((p) => {
          const t = h('b.num');
          this.refs.push({ kind: 'due', p, el: t });
          return h('figure.nb-warn', { style: { '--c': p.color } }, h('img.head', { src: p.head, alt: '' }), h('figcaption', h('span', p.name), t));
        }))));
    }
    if (nice.length) {
      const list = nice.slice(0, this.maxNice);
      kids.push(h('section.nb-nice',
        h('div.nb-h', state === 'pre' ? `Checked in · ${nice.length}` : `Nice · ${nice.length}`),
        h('div.nb-nice-list', { style: { '--rs': list.length <= 10 ? '8vh' : list.length <= 20 ? '6.4vh' : '5.2vh' } }, list.map((p) => {
          const ring = h('span.nb-ring', { style: { '--c': p.color } }, h('img.head', { src: p.head, alt: '', title: p.name }));
          this.refs.push({ kind: 'ring', p, el: ring });
          return ring;
        }), nice.length > list.length ? h('span.nb-more', `+${nice.length - list.length}`) : null)));
    }
    if (elves.length) {
      kids.push(h('section.nb-elves',
        h('div.nb-h', `Elves · ${elves.length} · cheering, safe from the sack`),
        h('div.nb-elf-list', elves.slice(0, 16).map((p) => h('span.nb-elf', { title: p.name }, h('img.head', { src: p.head, alt: '' }), h('i', '🧝'))))));
    }
    if (!sack.length && state === 'on' && s.players.length) {
      kids.push(h('section.nb-empty', h('div.nb-sack-art', { html: SACK_SVG }), h('div', h('b', "Krampus' sack is empty."), h('span', 'For now.'))));
    }
    const note = state === 'pre' ? `Starts with the intro: one pull-up every ${min} minutes, or into the sack.`
      : state === 'paused' ? 'Paused: the clocks are stopped.'
        : state === 'over' ? 'Krampus has gone home. The bar stays open.'
          : !s.players.length ? 'Nobody here yet. Scan the code!'
            : `One pull-up every ${min} minutes keeps you off the list.${away ? ` · ${away} gone home` : ''}`;
    kids.push(h('div.nb-note', note));
    this.body.replaceChildren(...kids);
    this.countEl.textContent = state === 'on' ? (sack.length ? `${sack.length} naughty` : 'all nice') : '';
    this.el.classList.toggle('has-sack', sack.length > 0);
  }

  tick(s, now) {
    const span = s.settings.niceMin * 60000;
    for (const r of this.refs) {
      const p = r.p;
      if (r.kind === 'sack') {
        const t = mins(Math.max(0, now - (p.inSack ?? now)));
        if (r.el.textContent !== t) r.el.textContent = t;
      } else if (r.kind === 'due') {
        const t = p.dueAt ? fmtClock(p.dueAt - now) : '';
        if (r.el.textContent !== t) r.el.textContent = t;
      } else {
        const frac = p.dueAt && s.naughty.on ? Math.max(0, Math.min(1, (p.dueAt - now) / span)) : 1;
        r.el.style.setProperty('--p', frac.toFixed(3));
      }
    }
  }
}
