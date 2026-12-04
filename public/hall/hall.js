// The TV in the living room, and (with data-screen="pit") the kitchen screen next to the bar.
// Normal view: who is on the bar (the bar cam or their little fighter), the Naughty List and the
// advent calendar (taking turns with the dead hang board once that is open). The header shows the
// night's total and the climb. Everybody Up!, a dead hang and the Power Hour take the screen while
// they run; the big moments (stage.js) take over for a few seconds. The kitchen screen is the same page with a
// bigger athlete, no calendar, shorter takeovers and no voice (the TV speaks).
import { connect } from '/shared/net.js';
import { $, h, byId, fmt, fmtHang, query, pressStart, keepAwake } from '/shared/util.js';
import { sfx, unlockAudio, audioReady, setMuted } from '/shared/sfx.js';
import { enableVoice, say } from '/shared/voice.js';
import { Particles, floatText } from '/shared/fx.js';
import { BigHead } from '/shared/bighead.js';
import { Stage } from '/shared/stage.js';
import { NaughtyBoard } from '/shared/naughty.js';
import { RaidView } from '/shared/raid.js';
import { doors, rankPhotos, newestPhotos, polaroid, missionName } from '/shared/photos.js';
import { cheerFly } from '/shared/cheer.js';
import { climbArt, silhouette } from '/shared/climbart.js';
import { letItSnow } from '/shared/snow.js';
import { Boss } from '/shared/boss.js';
import { Arena } from '/hall/arena.js';
import { HangView } from '/hall/hangview.js';

const PIT = document.body.dataset.screen === 'pit';
const voiceOn = query('voice', PIT ? '0' : '1') !== '0';
const voicePrefer = query('voice') === 'browser' ? 'browser' : 'pc'; // the Fire TV can't speak: the PC's voice
const SLIDE_MS = 8000;
let state = null;
let P = {};
// A host can pin a view (null = automatic). Raids and the Power Hour always win over it.
const VIEWS = ['naughty', 'doors', 'hangs', 'photos', 'boss', 'join'];
let view = null;

// Fire TV sticks have weak GPUs: half-resolution particles.
const particles = new Particles({ scale: 0.5, max: 260 });
const net = connect(PIT ? 'pit' : 'hall', { onState, onFx, onBinary, onOpen: () => net.send({ t: 'cam_watch', on: true }) });
const stage = new Stage({ mode: PIT ? 'pit' : 'hall', particles, voice: voiceOn, getState: () => state, now: () => net.now() });

const el = {
  total: $('#total'), totalN: $('#total-n'), totalL: $('#total-l'), climb: $('#climb'), clock: $('#clock'), next: $('#next'),
  onbar: $('#onbar'), obCam: $('#ob-cam'), camImg: $('#cam-img'), obSprite: $('#ob-sprite'), obPhoto: $('#ob-photo'), obInfo: $('#ob-info'),
  naughty: $('#naughty'), cal: $('#cal'), calDoors: $('#cal-doors'), calCount: $('#cal-count'), wall: $('#wall'),
  raid: $('#raid'), arena: $('#arena'), ticker: $('#ticker-in'), joinv: $('#joinv'), bossv: $('#bossv'), hang: $('#hang'), hangs: $('#hangs'),
};

const sprite = new BigHead(el.obSprite);
const arena = new Arena(el.arena, { particles });
const board = new NaughtyBoard(el.naughty, { maxNice: PIT ? 24 : 40 });
const raidView = new RaidView(el.raid, { voice: voiceOn, particles });
const hangView = new HangView(el.hang, { voice: voiceOn, particles, now: () => net.now() });
letItSnow(document.body, PIT ? 25 : 45);

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fightOn = (s) => ['countdown', 'running', 'paused'].includes(s.boss.status);
const fightNow = () => Boolean(state && fightOn(state));
const raidNow = () => Boolean(state?.raid?.current);
const hangNow = () => Boolean(state?.hangs?.live);
const withPlayer = (pid, fn) => { const p = P[pid]; if (p) fn(p); };
const fmtM = (m) => (m < 10 ? m.toFixed(1) : fmt(m));
const spriteKey = (p) => (p ? `${p.id}|${p.head}|${p.color}|${(p.gear ?? []).join()}` : '');

function onState(s) {
  state = s;
  P = byId(s);
  const v = VIEWS.includes(s.house?.view) ? s.house.view : null;
  if (v !== view) setView(v);
  render();
  renderCalendar();
  renderHangs();
  renderTicker();
  renderView();
}

function setView(v) {
  view = v;
  wallKey = '';
  joinKey = '';
  bossKey = '';
  if (state) { renderView(); render(); }
}

function renderView() {
  if (view === 'photos') renderWall();
  else if (view === 'join') renderJoin();
  else if (view === 'boss') renderBossPreview();
}

// ---------- the bar cam ----------

const cam = { at: 0, url: null };
const camLive = () => Date.now() - cam.at < 3000;

function onBinary(blob) {
  const url = URL.createObjectURL(blob);
  const prev = cam.url;
  cam.url = url;
  cam.at = Date.now();
  el.camImg.src = url;
  if (prev) setTimeout(() => URL.revokeObjectURL(prev), 1500);
}

// ---------- every state, and twice a second for the clocks ----------

const localRep = { pid: null, t: 0 };

function render() {
  const s = state;
  if (!s) return;
  const now = net.now();
  el.clock.textContent = clock(now);
  renderHeader(s, now);

  const fight = fightOn(s);
  const raid = Boolean(s.raid.current);
  const hang = Boolean(s.hangs?.live) && !fight && !raid;
  document.body.classList.toggle('fight', fight);
  document.body.classList.toggle('raid-on', raid && !fight);
  document.body.classList.toggle('hang-on', hang);
  for (const v of VIEWS) document.body.classList.toggle(`view-${v}`, view === v && !fight && !raid && !hang);
  el.arena.hidden = !fight;
  el.raid.hidden = !raid || fight;
  el.hang.hidden = !hang;
  renderHangs();
  el.wall.hidden = view !== 'photos';
  el.joinv.hidden = view !== 'join';
  el.bossv.hidden = view !== 'boss';

  if (fight) {
    if (sprite.player) sprite.setPlayer(null);
    const activePid = s.live.run?.pid ?? (Date.now() - localRep.t < 1500 ? localRep.pid : null);
    arena.render(s, now, P, { activePid, camLive: camLive(), camUrl: cam.url });
    return;
  }
  arena.stop();
  if (raid) {
    hangView.stop();
    raidView.render(s, now, P);
    return;
  }
  if (hang) {
    if (sprite.player) sprite.setPlayer(null);
    hangView.render(s, P);
    return;
  }
  hangView.stop();
  renderOnBar(s, now);
  board.render(s, now);
}

function renderHeader(s, now) {
  const over = s.phase === 'over';
  if (!totalAnim) el.totalN.textContent = fmt(s.totals.reps);
  el.totalL.innerHTML = over ? 'pull-ups<br>· the bar is open' : 'pull-ups<br>tonight';
  // The climb: every pull-up lifts the party 55 cm, past the landmarks (the next one, drawn).
  const c = s.climb;
  const key = c ? `${c.reps}|${c.next?.id ?? ''}` : '';
  if (c && el.climb.dataset.key !== key) {
    el.climb.dataset.key = key;
    const target = c.next ?? c.prev;
    const from = c.prev?.reps ?? 0;
    const pct = c.next ? Math.max(0, Math.min(1, (c.reps - from) / Math.max(1, c.next.reps - from))) : 1;
    el.climb.style.setProperty('--c', target ? climbArt(target.id).c : 'var(--gold)');
    el.climb.replaceChildren(
      target ? h('span.hc-art', { html: `<svg viewBox="0 0 100 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${silhouette(target.id)}</svg>` }) : null,
      h('div.hc-text',
        h('div.hc-line', c.next ? ['Next: ', h('b.hc-next', c.next.name)] : h('b.hc-next', 'The top of the climb!')),
        h('div.hc-row',
          c.next ? h('div.hc-bar', h('i', { style: { width: `${(pct * 100).toFixed(1)}%` } })) : null,
          h('span.hc-togo', h('b', `${fmtM(c.meters)} m`), ' climbed', c.next ? ` · ${fmt(c.toGo)} pull-up${c.toGo === 1 ? '' : 's'} to go` : ' together'))));
  }
  el.next.textContent = nextText(s, now);
}

function nextText(s, now) {
  if (s.phase === 'over') return 'The end · the bar stays open';
  if (fightOn(s)) return s.boss.status === 'countdown' ? 'Power Hour: get ready' : 'Power Hour · every pull-up is a hit';
  if (s.raid.current) return 'Everybody Up!';
  if (s.votes.open) return 'Vote now on your phone';
  const step = s.plan.find((x) => x.at && !x.done && !x.raid && x.at > now - 60000);
  if (!step) return '';
  const label = { intro: 'Intro', boss: 'Power Hour', hang: 'Dead hang', voting: 'Voting', awards: 'Krampus Awards', end: 'The end' }[step.id] ?? step.name;
  return `${label} · ${clock(step.at)}`;
}

// ---------- on the bar ----------

let obKey = '';
let obCount = null;
let obCheers = null;
let obCap = null;
let cheers = { pid: null, n: 0 };
const slides = { i: 0, at: 0, sid: null, next: null };

function renderOnBar(s, now) {
  const live = camLive();
  const activePid = s.live.run?.pid ?? (Date.now() - localRep.t < 1500 ? localRep.pid : null);
  const p = P[activePid];
  el.onbar.classList.toggle('cam', live);
  el.onbar.classList.toggle('live', Boolean(p));
  el.onbar.style.setProperty('--c', p?.color ?? 'var(--gold)');
  el.obCam.hidden = !live;

  if (p) {
    el.obPhoto.hidden = true;
    el.obSprite.hidden = live;
    if (!live && spriteKey(sprite.player) !== spriteKey(p)) sprite.setPlayer(p);
    const run = s.live.run?.pid === p.id ? s.live.run : null;
    const key = `p|${p.id}|${p.head}|${p.color}`;
    if (key !== obKey) {
      obKey = key;
      obCount = h('div.ob-combo.t-spice.num');
      obCheers = h('div.ob-cheers');
      obCap = h('div.ob-cap');
      el.obInfo.replaceChildren(
        h('div.ob-label.t-pixel', 'On the bar'),
        h('div.ob-name.t-spice', { style: { color: p.color } }, p.name),
        h('div.ob-row', obCount, obCap),
        obCheers);
    }
    const count = run?.count ?? 0;
    if (obCount.textContent !== String(count)) obCount.textContent = String(count);
    const capKey = `${run?.pb ? 1 : 0}|${p.best}|${p.total}`;
    if (obCap.dataset.key !== capKey) {
      obCap.dataset.key = capKey;
      obCap.replaceChildren(
        run?.pb ? h('b.ob-pb', 'New personal best!') : h('span', p.best ? `best set: ${p.best}` : 'first set tonight'),
        h('small', `${fmt(p.total)} pull-up${p.total === 1 ? '' : 's'} tonight`));
    }
    const n = cheers.pid === p.id ? cheers.n : 0;
    const t = n ? `🔥 ${n} cheer${n === 1 ? '' : 's'}` : 'Cheer from your phone: your face flies up here';
    if (obCheers.textContent !== t) { obCheers.textContent = t; obCheers.classList.toggle('hint', !n); }
    return;
  }

  // Nobody on the bar: the photos of the night take turns (newest first), or the next names.
  if (sprite.player) sprite.setPlayer(null);
  const photos = newestPhotos(s).slice(0, 12);
  if (photos.length && !live) {
    el.obSprite.hidden = true;
    el.obPhoto.hidden = false;
    if (Date.now() - slides.at > SLIDE_MS || !photos.some((x) => x.sid === slides.sid)) {
      slides.at = Date.now();
      const nextSnap = photos.find((x) => x.sid === slides.next);
      slides.next = null;
      const snap = nextSnap ?? photos[slides.i++ % photos.length];
      slides.sid = snap.sid;
      el.obPhoto.replaceChildren(polaroid(snap, s, P, { cls: 'ob-pol' }));
    }
  } else {
    el.obPhoto.hidden = true;
    el.obSprite.hidden = live;
  }
  const watch = s.naughty.watch.map((id) => P[id]).filter(Boolean);
  const key = `idle|${watch.map((x) => x.id).join()}|${s.phase}|${s.naughty.sack.length}`;
  if (key !== obKey) {
    obKey = key;
    el.obInfo.replaceChildren(
      h('div.ob-label.t-pixel', 'The bar is free'),
      watch.length ? h('div.ob-name.t-spice.st-warn', watch.slice(0, 3).map((x) => x.name).join(', '))
        : h('div.ob-name.t-spice', 'Step up!'),
      h('div.ob-sub', watch.length ? 'Krampus is watching you. One pull-up, quick!'
        : s.phase === 'pre' ? 'Tap your face on the tablet after every pull-up.'
          : s.naughty.sack.length ? `${s.naughty.sack.length} in Krampus' sack: one pull-up gets you out.`
            : 'Every pull-up counts. Tap your face on the tablet.'));
  }
}

// ---------- the advent calendar ----------

let calKey = '';
let freshDoor = null;

function renderCalendar() {
  const s = state;
  const list = doors(s);
  const key = JSON.stringify([list.map((d) => [d.id, d.opener?.sid, d.opener?.thumb, d.count]), freshDoor]);
  el.calCount.textContent = `${s.photos.opened} / ${list.length} open`;
  if (key === calKey) return;
  calKey = key;
  el.calDoors.replaceChildren(...list.map((d) => {
    const by = d.opener ? P[d.opener.pid] : null;
    return d.opener
      ? h(`div.door.open${freshDoor === d.id ? '.fresh' : ''}`, h('img', { src: d.opener.thumb, alt: '' }), h('span.n', String(d.door)),
        h('span.door-by', by ? h('img.head', { src: by.head, alt: '' }) : null, h('span', d.name)), d.count > 1 ? h('span.door-more', `+${d.count - 1}`) : null)
      : h('div.door', h('span.n', String(d.door)), h('small', d.name));
  }));
}

// ---------- the dead hang board ----------

// Once the dead hang is open it takes turns with the advent calendar (20 s each); a host can pin
// it. The kitchen screen has neither.
const HANGS_TURN_MS = 20000;
let hangsKey = '';
let hangsFrom = 0;

function renderHangs() {
  const s = state;
  if (!s) return;
  const pinned = view === 'hangs';
  const turn = !PIT && !view && s.hangs?.open && Math.floor((Date.now() - hangsFrom) / HANGS_TURN_MS) % 2 === 0;
  el.hangs.hidden = !(pinned || turn);
  el.cal.hidden = Boolean(turn);
  if (el.hangs.hidden) return;
  const board = (s.hangs?.board ?? []).filter((x) => P[x.pid]);
  const key = JSON.stringify([board.map((x) => [x.pid, x.ms, P[x.pid].head]), pinned]);
  if (key === hangsKey) return;
  hangsKey = key;
  el.hangs.replaceChildren(
    h('div.panel-title', h('span', '✊ Dead hang · longest tonight'), h('span', 'Bar tablet → Dead hang')),
    board.length
      ? h('div.hb-list', board.slice(0, pinned ? 12 : 8).map((x, i) => h(`div.hb-row${i === 0 ? '.first' : ''}`,
        h('img.head', { src: P[x.pid].head, alt: '' }), h('span.rk', String(i + 1)),
        h('div', h('b', { style: { color: P[x.pid].color } }, P[x.pid].name), h('span.t', fmtHang(x.ms))))))
      : h('div.hb-empty', h('span', { style: { fontSize: '8vh' } }, '✊'), h('div', h('b', 'Nobody has tried yet.'), 'How long can you hang from the bar? Elves too!')));
}

// ---------- the photo wall (when a host pins it) ----------

let wallKey = '';
function renderWall() {
  const s = state;
  const top = rankPhotos(s).slice(0, 10);
  const key = top.map((x) => `${x.sid}:${x.likes}`).join();
  if (key === wallKey) return;
  wallKey = key;
  el.wall.replaceChildren(h('div.panel-title', h('span', 'Photos of the night'), h('span', 'Like them on your phone')),
    top.length ? h('div.wall-grid', top.map((x) => polaroid(x, s, P, { thumb: true }))) : h('div.wall-empty', 'No photos yet. Open a door of the advent calendar on your phone!'));
}

// ---------- join: the QR code, big (pinned by a host while guests arrive) ----------

let joinKey = '';
function renderJoin() {
  const s = state;
  if (joinKey === s.url) return;
  joinKey = s.url;
  el.joinv.replaceChildren(
    h('div.jv-qr', h('img', { src: '/api/qr.svg?path=/join', alt: 'QR code to join' })),
    h('div.jv-text',
      h('div.panel-title', h('span', `${s.party?.name ?? 'Revival of the Klimmzug'} · check in`)),
      h('h1.t-spice', 'Scan me!'),
      h('ol',
        h('li', 'Scan the code with your phone camera'),
        h('li', 'Check in: name, photo, dress up your fighter'),
        h('li', 'Not pulling tonight? Check in as an elf and cheer'),
        h('li', 'Tap your face on the bar tablet after every pull-up')),
      h('div.jv-url.num', `${s.url.replace('http://', '').replace('https://', '')}/join`)));
}

// ---------- the Power Hour, coming up (pinned by a host) ----------

let bossKey = '';
let bossArt = null;
function renderBossPreview() {
  const s = state;
  const b = s.boss;
  const at = s.plan.find((x) => x.id === 'boss')?.at;
  const key = JSON.stringify([b.status, b.nextHp, b.ko, b.damage, at, s.settings.bossMin]);
  if (key === bossKey) return;
  bossKey = key;
  const ended = b.status === 'ended';
  const art = h('div.bv-art');
  el.bossv.replaceChildren(art, h('div.bv-text',
    h('div.panel-title', h('span', ended ? 'The Power Hour' : 'Coming up')),
    h('h1.t-spice', ended ? (b.ko ? 'Krampus is down!' : 'Krampus escaped') : 'Power Hour'),
    ended ? h('div.bv-when', `${fmt(b.damage)} hits`) : h('div.bv-when', at && !s.plan.find((x) => x.id === 'boss')?.done ? `Today at ${clock(at)}` : 'Tonight'),
    ended ? null : h('div.bv-hp.num', `${fmt(b.nextHp)} HP`),
    h('p', ended ? 'Thank you, fighters. He will be back next year.'
      : `${s.settings.bossMin} minutes. Every pull-up is a hit. He transforms at 75, 50 and 25 %. Nobody on the bar? He laughs at you.`)));
  bossArt = new Boss(art);
  if (ended && b.ko) bossArt.ko?.(true);
}

// ---------- the ticker ----------

let tickerKey = null;
function renderTicker() {
  const feed = state.feed ?? [];
  const items = feed.slice(-10).reverse();
  const key = items.map((f) => f.t).join();
  if (key === tickerKey) return;
  tickerKey = key;
  const cm = Math.round((state.climb?.perRep ?? 0.55) * 100);
  const tips = [
    'Scan the code: your phone shows your Naughty List clock',
    `One pull-up every ${state.settings.niceMin} minutes keeps you out of the sack`,
    'Can\'t do one? Jump up and lower slowly: it counts',
    `Every pull-up lifts the whole party ${cm} cm. How high do we climb tonight?`,
    'Not pulling tonight? Check in as an elf: cheer the fighters on, safe from the sack',
    state.hangs?.open ? 'The dead hang is open: how long can you hang? Bar tablet → Dead hang' : null,
    'Open the doors of the advent calendar: photo missions on your phone',
  ].filter(Boolean);
  const row = (list) => list.map((f) => h('span', P[f.pid] ? h('img.head', { src: P[f.pid].head, alt: '' }) : '✦', f.text));
  const content = items.length ? row(items) : tips.map((t) => h('span', '✦', t));
  // twice, for a seamless loop
  el.ticker.replaceChildren(...content, ...content.map((n) => n.cloneNode(true)));
  // a steady reading speed, however long the line is
  el.ticker.style.animationDuration = `${Math.max(30, el.ticker.scrollWidth / 2 / 110)}s`;
}

// ---------- the total ----------

let totalAnim = null;
function bumpTotal(n, color) {
  el.totalN.textContent = fmt(n);
  el.totalN.style.color = color;
  clearTimeout(totalAnim);
  totalAnim = setTimeout(() => { totalAnim = null; el.totalN.style.color = ''; }, 900);
}

// ---------- live effects ----------

function onFx(fx) {
  const busy = fightNow() || raidNow() || hangNow();
  switch (fx.fx) {
    case 'rep': {
      localRep.pid = fx.pid;
      localRep.t = Date.now();
      const p = P[fx.pid];
      if (!p) return;
      bumpTotal(fx.party, p.color);
      if (fx.damage != null) { arena.hit(fx, p); return; }
      if (raidNow()) return;
      if (!camLive()) {
        if (sprite.player?.id !== p.id) sprite.setPlayer(p);
        sprite.rep();
      }
      if (PIT) sfx.rep(fx.combo || 1);
      if (obCount?.isConnected) { obCount.textContent = String(fx.combo || 1); obCount.classList.remove('punch'); void obCount.offsetWidth; obCount.classList.add('punch'); }
      return;
    }
    case 'combo':
      return withPlayer(fx.pid, (p) => {
        if (fightNow()) { arena.combo(fx, p); return; }
        if (busy) return;
        sfx.combo(fx.combo);
        const r = el.onbar.getBoundingClientRect();
        floatText(r.left + r.width * 0.62, r.top + r.height * 0.35, `${fx.combo} in a row!`, { color: p.color, size: PIT ? 70 : 54 });
        if (fx.combo >= 10) particles.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 30 + fx.combo * 2, colors: [p.color, '#ffffff', '#ffcc4d'], speed: 12 });
      });
    case 'pb':
      if (busy) return;
      sfx.highScore();
      return withPlayer(fx.pid, (p) => { if (!PIT) say(`${p.name}! New personal best!`); });
    case 'cheer':
      return withPlayer(fx.pid, (p) => {
        if (fx.on) cheers = cheers.pid === fx.on ? { pid: fx.on, n: cheers.n + 1 } : { pid: fx.on, n: 1 };
        const box = fightNow() ? arena.fighter : el.onbar;
        cheerFly(box, p, { size: fightNow() ? 72 : 60, rise: fightNow() ? 320 : 200 });
      });
    case 'set_end':
      if (cheers.pid === fx.pid) cheers = { pid: null, n: 0 };
      return;
    case 'player_new':
      return withPlayer(fx.pid, (p) => (busy ? stage.toast(p, `${p.name} checked in`, p.role === 'elf' ? 'Welcome, elf!' : 'Welcome to Krampus night') : stage.challenger(p)));
    case 'role':
      return withPlayer(fx.pid, (p) => stage.toast(p, fx.role === 'elf' ? `${p.name} is an elf now` : `${p.name} is pulling again`, fx.role === 'elf' ? 'Cheering, safe from the sack' : 'One pull-up every ' + state.settings.niceMin + ' minutes'));
    case 'naughty':
      if (busy && fx.why !== 'raid') {
        const list = (fx.pids ?? []).map((id) => P[id]).filter(Boolean);
        if (list.length) { stage.toast(list[0], `Into the sack: ${list.map((p) => p.name).join(', ')}`, 'One pull-up gets you out'); sfx.sack(); }
        return;
      }
      return stage.naughty(fx);
    case 'redeemed': return stage.redeemed(fx);
    case 'clock':
      if (!fx.on && state?.naughty?.startedAt) stage.toast(null, 'The Naughty List is paused', 'The clocks are stopped');
      return;
    case 'alert': return stage.alert(fx);
    case 'ready': return stage.ready(fx);
    case 'intro': return stage.intro(fx.duration);
    case 'raid_start': stage.dropQueued(); stage.closeCurrent(); render(); return;
    case 'raid_hit': return raidView.hit(fx);
    case 'raid_end': raidView.stop(); return stage.raidEnd(fx);
    case 'energy': return stage.energy(fx);
    case 'boss_countdown': arena.reset(); return stage.bossCountdown(fx);
    case 'boss_start': arena.start(); return;
    case 'boss_mark':
      if (fx.kind === 'hundred') { arena.showSplash(`${fmt(fx.damage)} hits!`, state?.boss?.ko ? 'Bonus stage' : 'Krampus is hurting', { ms: 2200 }); sfx.combo(20); return; }
      if (fx.kind === 'quarter') { arena.mutate(fx.form ?? 1 + Math.round(fx.q * 4)); return; }
      if (fx.kind === 'defeated') arena.ko();
      return stage.bossMark(fx);
    case 'boss_final5':
      arena.final5();
      arena.showSplash('Final 5 minutes!', 'Everybody on the bar!', { ms: 3500 });
      if (voiceOn) say('Final five minutes! Everybody on the bar!', { loud: true });
      return;
    case 'boss_end': return stage.bossEnd(fx);
    case 'boss_reset': arena.reset(); return;
    case 'boss_pause': arena.showSplash('Paused', 'The clock is stopped', { ms: 3000 }); return;
    case 'boss_resume': arena.showSplash('Fight!', '', { ms: 2000 }); sfx.fight(); return;
    case 'laugh': arena.laugh(); return;
    case 'milestone':
      el.total.classList.remove('gold'); void el.total.offsetWidth; el.total.classList.add('gold');
      if (fightNow()) {
        arena.showSplash(`${fmt(fx.n)} pull-ups!`, 'The whole party tonight', { ms: 4000 });
        particles.fireworks(5);
        if (voiceOn) say(`${fmt(fx.n)} pull-ups tonight!`, { loud: true });
        return;
      }
      return stage.milestone(fx);
    case 'landmark':
      if (fightNow()) {
        if (fx.small) return;
        arena.showSplash(`${fx.name}!`, `${fmtM(fx.m)} m climbed together`, { ms: 3500 });
        particles.fireworks(4);
        if (voiceOn) say(`${fx.name}! ${fmt(fx.m)} metres!`, { loud: true });
        return;
      }
      if (raidNow() || hangNow()) { withPlayer(fx.pid, (p) => stage.toast(p, `Climbed: ${fx.name}`, `${fmtM(fx.m)} m together`)); sfx.badge(); return; }
      return stage.landmark(fx);
    case 'hang_open':
      hangsFrom = Date.now();
      hangsKey = '';
      renderHangs();
      return stage.hangOpen(fx);
    case 'hang_start':
      stage.makeRoom(); // the clock is the show now
      return withPlayer(fx.pid, (p) => {
        sfx.fight();
        if (voiceOn) say(`${p.name} is hanging! ${fx.best ? `Personal best: ${Math.floor(fx.best / 1000)} seconds.` : 'Hold on!'}`, { loud: true });
        render();
      });
    case 'hang_end':
      hangView.stop();
      render();
      return stage.hangEnd(fx);
    case 'hang_cancel':
      hangView.stop();
      render();
      if (fx.why === 'short') withPlayer(fx.pid, (p) => stage.toast(p, 'Too quick!', 'A slip under 1.5 seconds does not count. Try again!'));
      return;
    case 'snap':
      if (!fx.cam) slides.next = fx.sid;
      if (fx.first) { freshDoor = fx.mission; calKey = ''; setTimeout(() => { if (freshDoor === fx.mission) { freshDoor = null; calKey = ''; if (state) renderCalendar(); } }, 4000); }
      if (busy) { if (fx.first && !fx.cam) stage.toast(P[fx.pid], `Door ${fx.door} is open!`, missionName(state, fx.mission), fx.thumb); return; }
      return stage.snap(fx);
    case 'votes_open': if (fx.open) stage.votesOpen(); return;
    case 'awards': return stage.awards(fx);
    case 'credits': return stage.credits(fx.duration);
    case 'game_over': render(); return stage.gameOver(fx);
    case 'announce': return stage.announce(fx.text, { ms: fx.ms ?? (fx.host ? 12000 : 3500), loud: fx.host || fx.loud });
    case 'show':
      setView(VIEWS.includes(fx.what) ? fx.what : null);
      return;
    default:
  }
}

setInterval(render, 500);
if (query('mute') === '1') setMuted(true);
unlockAudio(0.5);
setTimeout(() => {
  if (audioReady()) { enableVoice(voiceOn, { prefer: voicePrefer }); keepAwake(); return; }
  pressStart(() => {
    unlockAudio(0.5);
    enableVoice(voiceOn, { prefer: voicePrefer });
    keepAwake();
    document.documentElement.requestFullscreen?.().catch(() => {});
  }, 'PRESS OK TO START');
}, 400);
