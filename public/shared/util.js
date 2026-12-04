// Small DOM and formatting helpers.

// Let replaceChildren skip empty slots (null / undefined / false) the way h() does,
// instead of printing "null" into the page.
const nativeReplace = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function replaceChildren(...kids) {
  return nativeReplace.apply(this, kids.flat().filter((k) => k != null && k !== false));
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// h('div.card#id', { style, onclick, ... }, children...)
export function h(tag, attrs = {}, ...kids) {
  const [base, ...rest] = tag.split(/(?=[.#])/);
  const el = document.createElement(base || 'div');
  for (const part of rest) {
    if (part[0] === '.') el.classList.add(part.slice(1));
    else if (part[0] === '#') el.id = part.slice(1);
  }
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = {};
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv);
        else el.style[sk] = sv;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const byId = (state) => Object.fromEntries((state?.players ?? []).map((p) => [p.id, p]));

export function fmtClock(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const fmt = (n) => Math.round(n).toLocaleString('en-US');

// A dead hang: 42.3 or 1:12.4 while it runs (tenths), 42 s or 1:12 as a result.
export function fmtHang(ms, live = false) {
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return live ? s.toFixed(1) : `${Math.floor(s)} s`;
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return live ? `${m}:${rest.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(rest)).padStart(2, '0')}`;
}

// The same, for the voice: "42 seconds", "1 minute 12".
export function sayHang(ms) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  if (s < 60) return `${s} seconds`;
  const m = Math.floor(s / 60);
  return `${m} minute${m === 1 ? '' : 's'}${s % 60 ? ` ${s % 60}` : ''}`;
}

export function headImg(p, cls = '') {
  const img = h('img.head' + (cls ? '.' + cls : ''), { src: p?.head || '', alt: '', draggable: false });
  return img;
}

export function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Keep screens awake where the browser allows it.
export async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* not on http */ }
}

// Ask once for a click so the browser lets us play sound (TV remotes: press OK).
export function pressStart(onStart, text = 'PRESS START') {
  const el = h('div.press-start', h('div', text));
  let started = false;
  const go = () => {
    if (started) return;
    started = true;
    el.remove();
    window.removeEventListener('keydown', go);
    onStart();
  };
  el.addEventListener('click', go);
  window.addEventListener('keydown', go);
  document.body.append(el);
}

export function query(name, fallback = null) {
  return new URLSearchParams(location.search).get(name) ?? fallback;
}
