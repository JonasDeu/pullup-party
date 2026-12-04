// The bar tablet: tap your face once per pull-up. Every face shows the Naughty List (how long
// until Krampus puts you in his sack; elves are safe), Everybody Up! shows who still has to pull,
// and in the Power Hour every tap is a hit on Krampus. Hold a face (or tap ⋯) to undo a pull-up.
// Once the dead hang is open, ✊ Dead hang times a hang: pick the face, START, STOP.
import { connect } from '/shared/net.js';
import { $, h, byId, fmt, fmtClock, fmtHang, keepAwake } from '/shared/util.js';
import { sfx, unlockAudio } from '/shared/sfx.js';
import { floatText, centerOf } from '/shared/fx.js';
import { HeadBar } from '/shared/heads.js';
import { Creator } from '/shared/creator.js';
import { bossPhase, FORMS, krampusImage } from '/shared/boss.js';
import { letItSnow } from '/shared/snow.js';

// Krampus' sack, drawn on the faces of whoever is in it.
const SACK_IMG = 'data:image/svg+xml,' + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'>"
  + "<path d='M14 10C11 5 13 2 16 4l4 3 4-3c3-2 5 1 2 6z' fill='#8a5a2b' stroke='#000' stroke-width='2' stroke-linejoin='round'/>"
  + "<path d='M13 11C4 17 3 33 11 37h18c8-4 7-20-2-26z' fill='#b07a3c' stroke='#000' stroke-width='2.5' stroke-linejoin='round'/>"
  + "<path d='M12.5 11.5h15' stroke='#e8263f' stroke-width='3.2' stroke-linecap='round'/>"
  + "<path d='M15 21l3 3M25 19l1.5 4M17 30l4-1.5M26 29l-2 3' stroke='#6b4520' stroke-width='1.6' stroke-linecap='round'/>"
  + '</svg>',
);
const FIGHT = ['countdown', 'running', 'paused'];

let state = null;
let P = {};
let freshPid = null;
let undoPid = null;
let undoUntil = 0;
let modalKind = null;
const local = { pid: null, combo: 0, t: 0 }; // the set as this tablet counts it, before the server answers
const lastTap = new Map();                     // pid -> time of the last tap here
const net = connect('bar', { onState, onFx, onMsg });

const el = {
  grid: $('#grid'), empty: $('#empty'), top: $('#top-mid'), banner: $('#banner'), cont: $('#cont'),
  now: $('#now'), undo: $('#btn-undo'), done: $('#btn-done'), modal: $('#modal'), hang: $('#btn-hang'),
};

const play = (name, ...args) => { try { sfx[name]?.(...args); } catch { /* sound is optional */ } };
const gapMs = () => (state?.settings.setGapSec ?? 10) * 1000;
const tileOf = (pid) => el.grid.querySelector(`.tile[data-pid="${CSS.escape(pid)}"]`);
const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');
const clockTime = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const fmtM = (m) => (m < 10 ? m.toFixed(1) : fmt(m));
const raidReady = (r, now) => Boolean(r && now < r.startAt); // Everybody Up!, before GO

// ---------- the banner: Everybody Up! or the Power Hour ----------

const raidBox = {
  ttl: h('div.ttl'), what: h('div.what'), clock: h('div.clock.num'), count: h('div.count'),
};
raidBox.root = h('div.b-raid', raidBox.ttl, raidBox.what, h('div', raidBox.clock, raidBox.count));
const bossBox = {
  img: h('img.kr', { alt: 'Krampus' }), form: h('div.form'), bar: h('div'), arrive: h('div.arrive'),
  clock: h('div.clock.num'), clockSub: h('small'),
};
bossBox.root = h('div.b-boss', bossBox.img, h('div.info', bossBox.form, bossBox.arrive, bossBox.bar), h('div.clock', bossBox.clock, bossBox.clockSub));
const hpBar = new HeadBar(bossBox.bar, { height: 38, hp: true });
let bannerMode = null;
let krampusForm = null;

// ---------- state ----------

function onState(s) {
  const grew = !state || state.players.length !== s.players.length;
  state = s;
  P = byId(s);
  renderTop();
  renderBanner();
  renderGrid();
  renderNow();
  renderHang();
  if (grew) fitGrid();
}

function onMsg(m) {
  if (m.type === 'error') toast(m.message, 'bad');
}

// The Naughty List status right now (the state says it as of its last update).
function liveStatus(p, now) {
  if ((p.status === 'nice' || p.status === 'warn') && p.dueAt != null) {
    return p.dueAt - now <= (state.naughty.warnMin ?? 5) * 60000 ? 'warn' : 'nice';
  }
  return p.status ?? 'idle';
}

function renderTop() {
  const s = state;
  const parts = [h('span', h('b.num', fmt(s.totals.reps)), ' pull-ups')];
  const sack = s.naughty.sack.length;
  if (s.phase === 'over') parts.push(h('span', 'The end', s.totals.official != null ? ` · official ${fmt(s.totals.official)}` : ''));
  else if (sack) parts.push(h('span.sacked', h('b.num', String(sack)), ' in Krampus\' sack'));
  else if (s.naughty.on) parts.push(h('span.opt', `Naughty List: 1 pull-up every ${s.naughty.niceMin} min`));
  else if (s.phase === 'pre') parts.push(h('span.opt', 'The Naughty List starts with the intro'));
  else parts.push(h('span.opt', 'Naughty List paused'));
  // The climb: every pull-up lifts the party 55 cm. Last, so a narrow screen cuts it first.
  const c = s.climb;
  if (c && s.totals.reps > 0) {
    parts.push(h('span.opt.climb', h('b.num', `${fmtM(c.meters)} m`), c.next ? ` · ${c.next.name} in ${fmt(c.toGo)} pull-up${c.toGo === 1 ? '' : 's'}` : ' · the top!'));
  }
  el.top.replaceChildren(...parts);
}

function setBanner(mode) {
  if (mode === bannerMode) return;
  bannerMode = mode;
  el.banner.hidden = !mode;
  el.banner.className = `banner${mode ? ` ${mode}` : ''}`;
  el.banner.replaceChildren(mode === 'raid' ? raidBox.root : mode === 'boss' ? bossBox.root : '');
}

function renderBanner() {
  const s = state;
  const b = s.boss;
  const raid = s.raid.current;
  if (raid) {
    setBanner('raid');
    renderRaidBanner(net.now());
  } else if (FIGHT.includes(b.status)) {
    setBanner('boss');
    const form = bossPhase(b);
    const key = `${form}|${b.ko}`;
    if (key !== krampusForm) { krampusForm = key; bossBox.img.src = krampusImage(Math.min(form, 4), { ko: b.ko }); }
    const f = FORMS[form] ?? FORMS[1];
    bossBox.form.style.setProperty('--fc', f.color);
    bossBox.form.replaceChildren('Power Hour · ', h('b', b.ko ? 'K.O. · bonus stage' : f.name), b.status === 'paused' ? ' · paused' : '');
    bossBox.arrive.hidden = b.status !== 'countdown';
    bossBox.bar.hidden = b.status === 'countdown';
    if (b.status === 'countdown') bossBox.arrive.replaceChildren('Krampus arrives: ', h('span', `${fmt(b.hp)} HP`), ', get ready!');
    const segs = (b.contrib ?? []).map(([pid, n]) => ({ pid, n }));
    const rec = b.records;
    hpBar.update({
      segments: segs,
      max: b.ko && rec ? rec.men.reps : b.goal,
      players: P,
      leadPid: s.live.run?.pid ?? null,
      label: b.ko ? `BONUS ${fmt(b.damage)}` : `${fmt(b.hpLeft)} HP`,
      markers: b.ko && rec ? [{ at: rec.women.reps, cls: 'ghost', label: fmt(rec.women.reps) }, { at: rec.men.reps, cls: 'ghost', label: fmt(rec.men.reps) }] : [],
    });
  } else {
    setBanner(null);
  }
  updateBannerClock(net.now());
}

// Everybody Up!: first get ready (pull-ups count from GO), then who still has to pull.
let raidKey = '';
let raidGo = null;
function renderRaidBanner(now) {
  const raid = state.raid.current;
  if (!raid) return;
  const ready = raidReady(raid, now);
  const missing = raid.need.filter((pid) => !raid.done.includes(pid) && P[pid]).map((pid) => P[pid].name);
  const key = JSON.stringify([raid.id, ready, missing]);
  if (key === raidKey) return;
  raidKey = key;
  el.banner.classList.toggle('ready', ready);
  raidBox.ttl.replaceChildren(ready ? 'Get ready!' : raid.why === 'escape' ? 'Krampus escaped!' : 'Everybody up!');
  raidBox.what.replaceChildren(ready
    ? h('span', 'Everybody to the bar! ', h('b', 'One pull-up each'), ', counted from ', h('b', 'GO'), '.')
    : missing.length
      ? h('span', 'Everyone: ', h('b', 'one pull-up'), ', then tap your face. Still to pull: ', h('b', missing.slice(0, 6).join(', ')), missing.length > 6 ? ` +${missing.length - 6}` : '')
      : h('span', h('b', 'Everybody did it!')));
  raidBox.count.textContent = ready ? 'until GO' : `${raid.done.length}/${raid.need.length} done`;
  if (!ready && raidGo !== raid.id) {
    raidGo = raid.id;
    if (raid.startAt > (raid.readyAt ?? raid.startAt) && now - raid.startAt < 3000) { play('fight'); toast('GO! One pull-up each, then tap your face.', 'bad'); }
    renderGrid();
  }
}

function updateBannerClock(now) {
  const s = state;
  if (bannerMode === 'raid' && s.raid.current) {
    renderRaidBanner(now);
    const r = s.raid.current;
    raidBox.clock.textContent = fmtClock((raidReady(r, now) ? r.startAt : r.endAt) - now);
  } else if (bannerMode === 'boss') {
    const b = s.boss;
    if (b.status === 'countdown') { bossBox.clock.textContent = fmtClock((b.startAt ?? now) - now); bossBox.clockSub.textContent = 'until the fight'; }
    else if (b.status === 'paused') { bossBox.clock.textContent = fmtClock(b.remainingMs); bossBox.clockSub.textContent = 'paused'; }
    else { bossBox.clock.textContent = fmtClock(b.remainingMs - (now - s.now)); bossBox.clockSub.textContent = 'left'; }
  }
}

// CONTINUE?: the bar is empty in the fight. Everyone who can should get on it.
function updateContinue(now) {
  const b = state.boss;
  const idle = b.idle;
  const warn = b.status === 'running' && idle && !state.live.run && now >= idle.warnAt && now < idle.endsAt && Date.now() - local.t > 1500;
  el.cont.hidden = !warn;
  if (warn) el.cont.textContent = `CONTINUE? ${Math.max(0, Math.ceil((idle.endsAt - now) / 1000))} · get on the bar!`;
}

// ---------- the faces ----------

// Tiles get as big as the screen allows for everyone to fit without scrolling.
const headFor = (w) => Math.round(Math.max(56, Math.min(140, w * 0.6)));
function fitGrid() {
  if (!state) return;
  const n = Math.max(1, state.players.length);
  const cs = getComputedStyle(el.grid);
  const gap = parseFloat(cs.columnGap) || 12;
  const W = el.grid.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const H = el.grid.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (W <= 0 || H <= 0) return;
  let tw = 116;
  let fits = false;
  for (let w = 250; w >= 116; w -= 2) {
    const cols = Math.max(1, Math.floor((W + gap) / (w + gap)));
    const rows = Math.ceil(n / cols);
    if (rows * (headFor(w) + 90) + (rows - 1) * gap <= H) { tw = w; fits = true; break; }
  }
  tw = Math.min(tw, Math.floor(W));
  el.grid.classList.toggle('fits', fits); // everyone fits: center them, otherwise scroll from the top
  el.grid.style.setProperty('--tw', `${tw}px`);
  el.grid.style.setProperty('--head', `${headFor(tw)}px`);
}
new ResizeObserver(() => fitGrid()).observe(el.grid);

function renderGrid() {
  const s = state;
  el.empty.hidden = s.players.length > 0;
  el.grid.hidden = s.players.length === 0;
  const run = s.live.run;
  const raid = s.raid.current;
  const need = new Set(raid?.need ?? []);
  const done = new Set(raid?.done ?? []);
  const gearIcon = Object.fromEntries((s.gear ?? []).map((g) => [g.id, g.icon]));
  const now = net.now();
  const ready = raidReady(raid, now);
  const existing = new Map([...el.grid.children].map((c) => [c.dataset.pid, c]));
  const keep = new Set();
  s.players.forEach((p, i) => {
    keep.add(p.id);
    const tile = existing.get(p.id) ?? makeTile(p.id);
    if (el.grid.children[i] !== tile) el.grid.insertBefore(tile, el.grid.children[i] ?? null); // check-in order
    tile.style.setProperty('--c', p.color);
    const img = tile.querySelector('.face img.head');
    if (img.getAttribute('src') !== p.head) img.setAttribute('src', p.head ?? '');
    setText(tile.querySelector('.nm'), p.name);
    setText(tile.querySelector('.tot'), fmt(p.total));
    setText(tile.querySelector('.gear'), (p.gear ?? []).map((g) => gearIcon[g] ?? '').join(''));
    const optimistic = local.pid === p.id && Date.now() - local.t < 1500;
    const isLive = run?.pid === p.id || optimistic;
    tile.classList.toggle('live', isLive);
    setText(tile.querySelector('.combo'), `×${Math.max(run?.pid === p.id ? run.count : 0, optimistic ? local.combo : 0)}`);
    const must = need.has(p.id) && !done.has(p.id);
    const got = need.has(p.id) && done.has(p.id);
    tile.classList.toggle('must', must);
    tile.classList.toggle('got', got);
    setText(tile.querySelector('.badge'), must ? (ready ? 'READY' : 'PULL!') : got ? '✓ DONE' : p.role === 'elf' ? '🧝' : '');
    updateDue(tile, p, now);
    if (p.id === freshPid) highlightFresh(tile);
  });
  for (const [pid, tile] of existing) if (!keep.has(pid)) tile.remove();
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

// The Naughty List on a face: time left until the sack, or the sack itself.
function updateDue(tile, p, now) {
  const st = liveStatus(p, now);
  if (tile.dataset.st !== st) {
    tile.classList.remove(`st-${tile.dataset.st}`);
    tile.classList.add(`st-${st}`);
    tile.dataset.st = st;
  }
  const nice = Math.max(1, (state.naughty.niceMin ?? 20) * 60000);
  let text = '';
  let frac = 0;
  if (st === 'naughty') { text = 'Sacked'; frac = 1; }
  else if (st === 'away') text = 'Away';
  else if (st === 'elf') text = 'Elf';
  else if ((st === 'nice' || st === 'warn') && p.dueAt != null) {
    const left = Math.max(0, p.dueAt - now);
    text = fmtClock(left);
    frac = Math.min(1, left / nice);
  }
  setText(tile.querySelector('.due-t'), text);
  const due = tile.querySelector('.due');
  due.classList.toggle('warn', st === 'warn');
  due.classList.toggle('naughty', st === 'naughty');
  const w = `${(frac * 100).toFixed(1)}%`;
  const bar = due.firstChild;
  if (bar.style.width !== w) bar.style.width = w;
  const label = st === 'naughty' ? 'in Krampus\' sack: one pull-up frees you'
    : st === 'warn' ? `Krampus is watching: pull-up due in ${text}`
      : st === 'nice' ? `next pull-up due in ${text}` : st === 'away' ? 'away' : st === 'elf' ? 'elf, safe from the sack' : '';
  const aria = `${p.name}, ${p.total} pull-ups${label ? `, ${label}` : ''}`;
  if (tile.getAttribute('aria-label') !== aria) tile.setAttribute('aria-label', aria);
}

function makeTile(pid) {
  const more = h('button.more', { type: 'button', 'aria-label': 'More: undo a pull-up' });
  const tile = h('div.tile', { role: 'button', tabindex: '0' },
    more,
    h('span.gear'),
    h('span.combo.num'),
    h('span.badge'),
    h('div.face', h('img.head', { alt: '' }), h('img.sack', { src: SACK_IMG, alt: '' })),
    h('span.nm'),
    h('span.row', h('b.tot.num'), h('span.due-t.num')),
    h('div.due', h('i')),
    h('span.cbar'));
  tile.dataset.pid = pid;
  const stop = (e) => e.stopPropagation();
  more.addEventListener('pointerdown', stop);
  more.addEventListener('pointerup', stop);
  more.addEventListener('click', (e) => { e.stopPropagation(); unlockAudio(); openMenu(pid); });

  let start = null;
  let timer = null;
  let long = false;
  const cancel = () => { clearTimeout(timer); tile.classList.remove('pressed'); start = null; };
  tile.addEventListener('pointerdown', (e) => {
    unlockAudio();
    long = false;
    start = { x: e.clientX, y: e.clientY };
    tile.classList.add('pressed');
    timer = setTimeout(() => {
      long = true;
      tile.classList.remove('pressed');
      navigator.vibrate?.(30);
      openMenu(pid);
    }, 550);
  });
  tile.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) cancel();
  });
  tile.addEventListener('pointerup', (e) => {
    const was = start;
    cancel();
    if (was && !long) tapRep(pid, e.clientX, e.clientY, tile);
  });
  tile.addEventListener('pointercancel', cancel);
  tile.addEventListener('pointerleave', cancel);
  tile.addEventListener('contextmenu', (e) => e.preventDefault());
  tile.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const c = centerOf(tile);
    tapRep(pid, c.x, c.y, tile);
  });
  return tile;
}

function tapRep(pid, x, y, tile) {
  const p = P[pid];
  if (!p) return;
  const now = Date.now();
  if (now - (lastTap.get(pid) ?? 0) < 120) return; // a double tap: the server would ignore it too
  const raid = state.raid.current;
  if (raidReady(raid, net.now()) && raid.need.includes(pid)) {
    toast(`Not yet, ${p.name}! Pull-ups count from GO (${fmtClock(raid.startAt - net.now())}).`, 'bad');
    play('warn');
    return;
  }
  if (!net.send({ t: 'rep', pid })) { toast('Not connected: that pull-up was not counted. Tap again in a moment.', 'bad'); play('undo'); return; }
  lastTap.set(pid, now);
  const run = state.live.run;
  if (local.pid === pid && now - local.t < gapMs()) local.combo += 1;
  else local.combo = run?.pid === pid ? run.count + 1 : 1;
  local.pid = pid;
  local.t = now;
  for (const t of el.grid.querySelectorAll('.tile.live')) if (t !== tile) t.classList.remove('live');
  tile.classList.add('live');
  setText(tile.querySelector('.combo'), `×${local.combo}`);
  bounce(tile);
  play('rep', local.combo);
  const fight = state.boss.status === 'running';
  floatText(x, y - 40, fight ? '-1 HP' : '+1', { color: fight ? '#ff5a6e' : p.color, size: 46 });
  if (fight) hpBar.bump();
  navigator.vibrate?.(12);
  undoPid = pid;
  undoUntil = now + 30000;
  renderNow();
}

function bounce(tile) {
  tile.classList.remove('hit');
  void tile.offsetWidth;
  tile.classList.add('hit');
}

function floatOver(pid, text, color, size = 44) {
  const tile = tileOf(pid);
  if (!tile || !el.modal.hidden) return; // not over the check-in form or a menu
  const r = tile.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  floatText(r.left + r.width / 2, r.top + r.height * 0.3, text, { color, size });
}

function highlightFresh(tile = tileOf(freshPid)) {
  if (!tile) return;
  freshPid = null;
  tile.scrollIntoView({ behavior: 'smooth', block: 'center' });
  tile.classList.remove('fresh');
  void tile.offsetWidth;
  tile.classList.add('fresh');
  setTimeout(() => tile.classList.remove('fresh'), 2200);
}

// ---------- the set on the bar (bottom) ----------

let nowKey = '';
function renderNow() {
  if (!state) return;
  const s = state;
  const run = s.live.run;
  const optimistic = local.pid && Date.now() - local.t < 1500 ? local : null;
  const pid = optimistic?.pid ?? run?.pid ?? null;
  const p = pid ? P[pid] : null;
  if (p) {
    const count = Math.max(run?.pid === pid ? run.count : 0, optimistic?.pid === pid ? optimistic.combo : 0);
    const best = run?.pid === pid ? run.prevBest : p.best;
    const pb = p.sets > 0 && count > best;
    const key = `run|${pid}|${count}|${pb}|${best}|${p.head}`;
    if (key !== nowKey) {
      nowKey = key;
      el.now.replaceChildren(
        h('img.head', { src: p.head, alt: '' }),
        h('div.who', h('b', { style: { color: p.color } }, p.name),
          h(`small${pb ? '.pb' : ''}`, pb ? `New best set! (was ${best})` : best ? `Best set: ${best}` : 'On the bar')),
        h('span.cnt.num', `×${count}`));
    }
    el.done.hidden = false;
    el.done.onclick = () => {
      net.send({ t: 'run_end', pid });
      play('setEnd', count >= 10);
      local.pid = null;
      undoPid = pid;
      undoUntil = Date.now() + 30000;
      renderGrid();
      renderNow();
    };
    showUndo(pid, 'Undo');
    return;
  }
  el.done.hidden = true;
  const sack = s.naughty.sack.map((id) => P[id]?.name).filter(Boolean);
  const key = `hint|${sack.join(',')}|${Boolean(s.raid.current)}`;
  if (key !== nowKey) {
    nowKey = key;
    el.now.replaceChildren(h('div.hint',
      s.raid.current ? h('div', h('b', 'Everybody up!'), ' One pull-up each, then tap your face.')
        : h('div', 'Tap your face after ', h('b', 'every'), ' pull-up · hold a face to undo'),
      sack.length ? h('div.sacked', `In Krampus' sack: ${names(sack.slice(0, 5))}${sack.length > 5 ? ` +${sack.length - 5}` : ''} · one pull-up gets you out`) : null));
  }
  if (undoPid && Date.now() < undoUntil && P[undoPid]) showUndo(undoPid, `Undo ${P[undoPid].name}`.slice(0, 24));
  else el.undo.hidden = true;
}

function showUndo(pid, label) {
  el.undo.hidden = false;
  if (el.undo.textContent !== label) el.undo.textContent = label;
  el.undo.onclick = () => {
    net.send({ t: 'undo', pid });
    play('undo');
    if (local.pid === pid) local.combo = Math.max(0, local.combo - 1);
    toast(`Took back one pull-up from ${P[pid]?.name ?? 'them'}.`);
  };
}

// ---------- live effects ----------

function onFx(fx) {
  const p = P[fx.pid];
  switch (fx.fx) {
    case 'rep': {
      const tile = tileOf(fx.pid);
      const mine = Date.now() - (lastTap.get(fx.pid) ?? 0) < 1500;
      if (tile && !mine) {
        bounce(tile);
        if (fx.damage != null) { floatOver(fx.pid, '-1 HP', '#ff5a6e', 36); hpBar.bump(); }
      }
      break;
    }
    case 'player_new':
      if (fx.pid === freshPid) setTimeout(() => highlightFresh(), 400);
      break;
    case 'pb':
      if (p) { play('highScore'); toast(`New best set: ${p.name}, ${fx.combo}! (was ${fx.prev})`, 'good'); }
      break;
    case 'combo':
      if (p && fx.combo >= 10) floatOver(fx.pid, `×${fx.combo}!`, '#ffcc4d', 50);
      break;
    case 'alert':
      play('warn');
      flashRed(fx.ms);
      toast(fx.name ? `Look at the TV: ${fx.name}` : 'Look at the TV!');
      break;
    case 'raid_start':
      play('fight');
      if (fx.readyMs > 0) toast(`${fx.why === 'escape' ? 'Krampus escaped! ' : ''}Everybody up! Get to the bar: pull-ups count from GO.`, 'bad');
      else toast(fx.why === 'escape' ? 'Krampus escaped! Everybody up: one pull-up each, right now!' : 'Everybody up! One pull-up each, then tap your face.', 'bad');
      break;
    case 'raid_hit':
      if (p) { play('badge'); floatOver(fx.pid, '✓', '#4be38a', 54); }
      break;
    case 'raid_end': {
      if (fx.result === 'won') { play('victory'); toast(`Everybody did it! All ${fx.need}${fx.tookMs ? ` in ${Math.round(fx.tookMs / 1000)} s` : ''}.`, 'good'); }
      else if (fx.result === 'lost') {
        const missed = (fx.missed ?? []).map((id) => P[id]?.name).filter(Boolean);
        play('penalty');
        toast(missed.length ? `Time! ${names(missed)} missed it: straight into Krampus' sack.` : 'Time!', 'bad');
      }
      break;
    }
    case 'naughty': {
      const caught = (fx.pids ?? []).map((id) => P[id]?.name).filter(Boolean);
      if (caught.length && fx.why !== 'raid') {
        play('penalty');
        toast(`${names(caught)} ${caught.length === 1 ? 'is' : 'are'} in Krampus' sack! One pull-up gets ${caught.length === 1 ? 'you' : 'each of you'} out.`, 'bad');
      }
      break;
    }
    case 'redeemed':
      if (p) { play('badge'); toast(`${p.name} escaped the sack!`, 'good'); }
      break;
    case 'energy':
      toast(`Energy shots at the bar! Krampus comes at ${clockTime(fx.bossAt)}.`, 'good');
      break;
    case 'boss_countdown':
      play('challenger');
      toast('Krampus is coming: the Power Hour! Every pull-up hits him.', 'bad');
      break;
    case 'boss_start':
      play('fight');
      toast('FIGHT! Every pull-up is a hit on Krampus.', 'bad');
      break;
    case 'boss_mark':
      if (fx.kind === 'quarter') { play('mutate'); toast(`${FORMS[fx.form]?.name ?? 'Krampus'}! Keep pulling!`, 'bad'); }
      else if (fx.kind === 'defeated') { play('victory'); toast('KRAMPUS IS DOWN! Bonus stage: keep pulling for the world records.', 'good'); }
      else if (fx.kind === 'beast') toast('666 hits: the number of the beast!');
      else if (fx.kind === 'wr_women' || fx.kind === 'wr_men') toast(`${fmt(fx.damage)} in the Power Hour: past a one-hour world record!`, 'good');
      break;
    case 'laugh':
      play('penalty');
      toast('Krampus laughs at the empty bar. Get on it!', 'bad');
      break;
    case 'boss_final5':
      toast('Five minutes left in the Power Hour!');
      break;
    case 'boss_end':
      if (fx.result === 'won') { play('victory'); toast(`The Power Hour is over: ${fmt(fx.damage)} hits on Krampus!`, 'good'); }
      else { play('gameOver'); toast(`Krampus escaped with ${fmt(fx.goal - fx.damage)} HP left. Everybody up in a moment…`, 'bad'); }
      break;
    case 'boss_pause':
      toast('Power Hour paused.');
      break;
    case 'boss_resume':
      toast('Power Hour: back on!');
      break;
    case 'milestone':
      play('quest');
      toast(`${fmt(fx.n)} pull-ups tonight!${p ? ` ${p.name} did the ${fmt(fx.n)}th.` : ''}`, 'good');
      break;
    case 'landmark':
      play(fx.small ? 'badge' : 'quest');
      toast(`⛰ ${fx.name}! ${fmtM(fx.m)} m climbed together.${fx.next ? ` Next: ${fx.next.name}.` : ''}`, 'good');
      break;
    case 'role':
      if (p) toast(fx.role === 'elf' ? `${p.name} is an elf now: safe from the sack.` : `${p.name} is pulling again: one pull-up every ${state.settings.niceMin} minutes.`);
      break;
    case 'hang_open':
      play('quest');
      toast('The dead hang is open! Tap ✊ Dead hang, top right.', 'good');
      renderHang();
      break;
    case 'hang_start':
    case 'hang_cancel':
      if (fx.fx === 'hang_cancel' && fx.why === 'short') toast('Too quick: a slip under 1.5 seconds does not count.', 'bad');
      if (fx.fx === 'hang_cancel' && fx.why === 'forgotten') toast('The dead hang clock was stopped: nobody pressed STOP.');
      break;
    case 'hang_end':
      if (p) {
        play(fx.longest ? 'victory' : 'levelUp');
        toast(`${p.name}: ${fmtHang(fx.ms)}${fx.longest ? '. The longest dead hang tonight!' : fx.pb ? '. Personal best!' : fx.rank ? `, number ${fx.rank} tonight.` : '.'}`, 'good');
      }
      break;
    case 'votes_open':
      if (fx.open) toast('Voting is open: on your phones!');
      break;
    case 'awards':
      toast('The Krampus Awards: look at the TV!', 'good');
      break;
    case 'game_over':
      if (fx.on) { play('gameOver'); toast(`That's the end! Official count: ${fmt(fx.official ?? state?.totals.reps ?? 0)}. The bar stays open.`, 'good'); }
      break;
    case 'announce':
      if (fx.text) toast(fx.text, fx.loud ? 'bad' : '');
      break;
    case 'snap':
      if (fx.cam && p) toast(`📸 ${p.name}, caught on camera!`);
      break;
    default:
  }
}

// ---------- modals ----------

function openModal(content, cls = '', kind = 'menu') {
  modalKind = kind;
  el.modal.replaceChildren(h(`div.sheet.panel${cls ? `.${cls}` : ''}`, content));
  el.modal.hidden = false;
}

function closeModal() {
  el.modal.hidden = true;
  el.modal.replaceChildren();
  modalKind = null;
}

// A tap next to a menu closes it; the check-in form only closes with its own button.
el.modal.addEventListener('click', (e) => { if (e.target === el.modal && modalKind === 'menu') closeModal(); });

function openMenu(pid) {
  const p = P[pid];
  if (!p) return;
  play('tap');
  const now = net.now();
  const st = liveStatus(p, now);
  const status = {
    nice: `Next pull-up due in ${fmtClock((p.dueAt ?? now) - now)}. Miss it and Krampus puts you in his sack.`,
    warn: `Krampus is watching! Pull-up due in ${fmtClock((p.dueAt ?? now) - now)}.`,
    naughty: `In Krampus' sack for ${fmtClock(now - (p.inSack ?? now))}. One pull-up gets you out.`,
    away: 'Marked away (gone home?). One pull-up brings you back.',
    elf: 'Elf: cheering the fighters on, safe from the sack. Pull-ups still count!',
    idle: state.phase === 'over' ? 'The night is over. Pull-ups still count, just for fun.' : 'The Naughty List starts with the intro.',
  }[st] ?? '';
  const gear = (p.gear ?? []).map((id) => state.gear?.find((g) => g.id === id)).filter(Boolean);
  const hang = (state.hangs?.board ?? []).find((x) => x.pid === pid);
  openModal(h('div.menu',
    h('div.face', h('img.head', { src: p.head, alt: '' }), st === 'naughty' ? h('img.sack', { src: SACK_IMG, alt: '' }) : null),
    h('div.nm', { style: { color: p.color } }, p.name),
    h('div.sub', `${fmt(p.total)} pull-ups · best set ${p.best} · ${p.sets} sets${p.sackCount ? ` · ${p.sackCount}× in the sack` : ''}${hang ? ` · dead hang ${fmtHang(hang.ms)}` : ''}`),
    h(`div.sub.st-${st}`, status),
    gear.length ? h('div.gear-list', gear.map((g) => h('span', `${g.icon} ${g.name}`))) : null,
    h('div.acts',
      h('button.btn.btn-red', {
        type: 'button',
        disabled: p.total === 0,
        onclick: () => {
          net.send({ t: 'undo', pid });
          play('undo');
          if (local.pid === pid) local.combo = Math.max(0, local.combo - 1);
          closeModal();
          toast(`Took back one pull-up from ${p.name}.`);
        },
      }, 'Undo last pull-up'),
      state.hangs?.open ? h('button.btn.btn-cyan', { type: 'button', onclick: () => hangReady(pid) }, '✊ Dead hang') : null,
      h('button.btn.btn-ghost', { type: 'button', onclick: closeModal }, 'Close'))));
}

// ---------- the dead hang ----------

// The button shows once the dead hang is open. Pick the face, grab the bar, START; a friend taps
// STOP the moment the hanger lets go. The server keeps the clock (state.hangs.live), so the TV
// runs the same one.
const hangBlocked = () => Boolean(state.raid.current) || FIGHT.includes(state.boss.status);

function renderHang() {
  if (!state) return;
  el.hang.hidden = !state.hangs?.open || hangBlocked();
  const live = state.hangs?.live;
  if (live && P[live.pid]) { if (modalKind !== 'hang-live') hangLive(); return; }
  if (modalKind === 'hang-live') closeModal();
  if (modalKind === 'hang-ready' && hangBlocked()) closeModal();
}

function hangPick() {
  if (!state) return;
  play('tap');
  const best = new Map((state.hangs?.board ?? []).map((x) => [x.pid, x.ms]));
  openModal(h('div.hang-pick',
    h('h2', '✊ Dead hang'),
    h('p', 'How long can you hang from the bar? Pick your face.'),
    h('div.hang-faces', state.players.filter((p) => !p.away).map((p) => h('button', { type: 'button', onclick: () => hangReady(p.id) },
      h('img.head', { src: p.head, alt: '' }), h('span', { style: { color: p.color } }, p.name), h('small', best.has(p.id) ? fmtHang(best.get(p.id)) : '')))),
    h('button.btn.btn-ghost', { type: 'button', onclick: closeModal }, 'Close')));
}

function hangReady(pid) {
  const p = P[pid];
  if (!p) return;
  play('tap');
  const best = (state.hangs?.board ?? []).find((x) => x.pid === pid);
  const top = (state.hangs?.board ?? [])[0];
  openModal(h('div.hang-go',
    h('img.head', { src: p.head, alt: '' }),
    h('div.nm', { style: { color: p.color } }, p.name),
    h('div.sub', 'Grab the bar, arms straight, feet off the floor. Then tap START. A friend taps STOP the moment you let go.'),
    h('div.sub', [best ? `Your best: ${fmtHang(best.ms)}` : 'Your first hang tonight', top && top.pid !== pid && P[top.pid] ? `Longest: ${P[top.pid].name}, ${fmtHang(top.ms)}` : ''].filter(Boolean).join(' · ')),
    h('button.btn.big.btn-start', { type: 'button', onclick: () => { net.send({ t: 'hang_start', pid }); play('fight'); } }, 'START'),
    h('button.btn.btn-ghost', { type: 'button', onclick: closeModal }, 'Cancel')), '', 'hang-ready');
}

let hangClock = null;
function hangLive() {
  const live = state.hangs.live;
  const p = P[live.pid];
  const clock = h('div.clock', '0.0');
  openModal(h('div.hang-go',
    h('img.head', { src: p.head, alt: '' }),
    h('div.nm', { style: { color: p.color } }, `${p.name} is hanging`),
    clock,
    h('button.btn.big.btn-stop', { type: 'button', onclick: () => { net.send({ t: 'hang_stop' }); play('badge'); } }, 'STOP · let go'),
    h('button.btn.btn-ghost', { type: 'button', onclick: () => { net.send({ t: 'hang_cancel' }); closeModal(); } }, 'False start: cancel')), '', 'hang-live');
  clearInterval(hangClock);
  hangClock = setInterval(() => {
    const l = state?.hangs?.live;
    if (!l || modalKind !== 'hang-live') { clearInterval(hangClock); return; }
    clock.textContent = fmtHang(net.now() - l.startAt, true);
  }, 100);
}

el.hang.addEventListener('click', () => { unlockAudio(); hangPick(); });

$('#btn-new').addEventListener('click', () => {
  unlockAudio();
  if (!state) return;
  const box = h('div');
  openModal(box, 'creator-sheet', 'creator');
  new Creator(box, {
    palette: state.palette,
    gear: state.gear,
    players: state.players,
    niceMin: state.settings?.niceMin,
    onCancel: closeModal,
    onDone: (p) => {
      closeModal();
      if (!p) return;
      freshPid = p.id;
      highlightFresh();
      toast(`Welcome to the party, ${p.name}! Tap your face after every pull-up.`, 'good');
    },
  });
});

$('#btn-full').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen is not available here.'));
});

// ---------- the clock ----------

function tick() {
  if (!state) return;
  const now = net.now();
  for (const tile of el.grid.children) {
    const p = P[tile.dataset.pid];
    if (p) updateDue(tile, p, now);
  }
  updateBannerClock(now);
  updateContinue(now);
  if (local.pid && Date.now() - local.t > gapMs()) {
    local.pid = null;
    renderGrid();
  }
  renderNow();
}
setInterval(tick, 250);

// ---------- misc ----------

// The red alert before an announcement: the tablet's edges glow red too.
let alertTimer = null;
function flashRed(ms = 5000) {
  document.body.classList.add('alerting');
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => document.body.classList.remove('alerting'), ms);
}

let toastEl = null;
function toast(text, kind = '') {
  toastEl?.remove();
  toastEl = h(`div.msg${kind ? `.${kind}` : ''}`, { role: 'status' }, text);
  document.body.append(toastEl);
  const mine = toastEl;
  setTimeout(() => mine.remove(), Math.max(2800, text.length * 60));
}

document.addEventListener('pointerdown', () => { unlockAudio(); keepAwake(); }, { once: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
letItSnow(document.body, 20);
