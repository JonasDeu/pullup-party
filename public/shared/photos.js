// Photos on the screens: the advent calendar (photo missions behind 12 doors), the photo wall's
// ranking and polaroid frames. Everything tolerates a state without photos, so screens never break.
import { h } from './util.js';

export const photoList = (s) => s?.photos?.list ?? [];

// The 12 doors: {id, door, name, hint, count, opener: {sid, pid, thumb, url} | null}.
export const doors = (s) => s?.photos?.doors ?? [];

export function missionName(s, id) {
  if (id === 'cam') return 'Caught on camera';
  return (s?.missions ?? []).find((m) => m.id === id)?.name ?? 'Photo';
}

// Most liked first. On a tie the earlier photo wins: it had to wait longer for its likes.
export const rankPhotos = (s) => photoList(s).slice().sort((a, b) => b.likes - a.likes || a.t - b.t);

export const newestPhotos = (s) => photoList(s).slice().sort((a, b) => b.t - a.t);

// A photo in a polaroid frame: the mission, who took it, its likes.
// caption: false leaves a plain frame (when the text sits next to it anyway).
export function polaroid(snap, s, P, { thumb = false, likes = true, caption = true, cls = '' } = {}) {
  const p = P[snap.pid];
  const door = !snap.cam ? doors(s).find((d) => d.id === snap.mission)?.door : null;
  return h(`figure.pol${caption ? '' : '.bare'}${cls ? `.${cls}` : ''}`,
    h('img.pol-img', { src: thumb ? snap.thumb : snap.url, alt: '', decoding: 'async' }),
    door ? h('span.pol-door.num', String(door)) : null,
    caption ? h('figcaption',
      p ? h('img.head', { src: p.head, alt: '' }) : null,
      h('span.pol-txt', h('b', missionName(s, snap.mission)), h('small', p ? (snap.cam ? `${p.name}, caught on camera` : `by ${p.name}`) : '')),
      likes ? h('span.pol-like.num', `❤ ${snap.likes}`) : null) : null);
}
