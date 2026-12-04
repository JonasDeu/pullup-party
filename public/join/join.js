// Guest phones: check in, then your own live page. Your Naughty List clock (or your elf card),
// Everybody Up!, the Power Hour, the dead hang, the advent calendar (photo missions behind 12
// doors), the photo wall, the climb, cheering and voting. ?kiosk=1 turns it into a shared check-in station (a tablet at the door): after each
// guest it greets them and starts over for the next one.
import { connect } from '/shared/net.js';
import { $, h, byId, fmt, fmtClock, fmtHang, query, clamp } from '/shared/util.js';
import { Creator } from '/shared/creator.js';
import { photoList, doors, missionName, newestPhotos, polaroid } from '/shared/photos.js';
import { bossPhase, FORMS, krampusImage } from '/shared/boss.js';
import { letItSnow } from '/shared/snow.js';

const app = $('#app');
const KEY = 'klimmzug-player';
const kiosk = query('kiosk') === '1';
const MIN = 60000;
const WALL_MAX = 24;
// Where each door sits in the calendar: shuffled, like a real advent calendar.
const LAYOUT = [7, 2, 11, 5, 9, 1, 12, 4, 8, 3, 10, 6];

let state = null;
let P = {};
let mode = null; // 'create' | 'edit' | 'find' | 'welcome' | 'sheet' | 'snap'
let myId = null;
let fresh = null; // a guest who just checked in, until the server's state has them
let bossEnd = null;
let lastEff = null;
if (!kiosk) { try { myId = localStorage.getItem(KEY); } catch { /* private mode */ } }

function remember(id) {
  myId = id;
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* still works this session */ }
}

letItSnow(document.body, 30);
const net = connect('join', { onState, onFx, onMsg });

// ---------- small helpers ----------

const buzz = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* not on this phone */ } };
const clock24 = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const mins = (n) => `${Number(n.toFixed(1))} minute${n === 1 ? '' : 's'}`;
const kImg = {};
const kramp = (form, ko = false) => (kImg[`${form}${ko}`] ??= krampusImage(form, { ko }));
const gearOf = (p) => (state?.gear ?? []).filter((g) => p?.gear?.includes(g.id));
const fmtM = (m) => (m < 10 ? m.toFixed(1) : fmt(m));
const raidReady = (r) => Boolean(r && net.now() < r.startAt); // Everybody Up!, before GO

function partyDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s?.party?.date ?? '');
  if (!m) return '';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

// The Naughty List status, with "warn" switched on locally the moment the deadline gets close
// (the server only sends a new state when something happens).
function effectiveStatus(me) {
  if (me.status === 'nice' && me.dueAt && net.now() >= me.dueAt - state.settings.warnMin * MIN) return 'warn';
  return me.status;
}

let toastEl = null;
let toastTimer = null;
function toast(text, kind = '', ms = 3400) {
  toastEl?.remove();
  clearTimeout(toastTimer);
  toastEl = h(`div.jtoast${kind ? `.${kind}` : ''}`, { role: 'status' }, text);
  document.body.append(toastEl);
  const mine = toastEl;
  toastTimer = setTimeout(() => mine.remove(), ms);
}

// ---------- server messages ----------

function onMsg(m) {
  if (m.type !== 'error') return;
  for (const k of Object.keys(pendingVote)) delete pendingVote[k];
  pendingLike.clear();
  toast(m.message, 'bad', 4200);
  if (mode === 'sheet') updateSheet();
}

function onState(s) {
  state = s;
  P = byId(s);
  if (fresh) {
    if (P[fresh.player.id] || Date.now() > fresh.until) fresh = null;
    else P[fresh.player.id] = fresh.player;
  }
  bossEnd = s.boss?.status === 'running' ? s.now + s.boss.remainingMs : null;
  if (kiosk) {
    if (!mode) showCreator();
    return;
  }
  if (myId && !P[myId] && mode !== 'create') {
    // The guest was removed (or the party was reset).
    remember(null);
    if (mode !== 'find') mode = null;
  }
  if (!myId) {
    if (mode === 'find') { if (findKey !== playersKey()) showFind(); } else if (mode !== 'create') showCreator();
    return;
  }
  if (mode === 'sheet') updateSheet();
  else if (!mode || mode === 'find' || mode === 'create' || mode === 'welcome') renderSheet();
  watchMe();
  cheerBar.update();
  lightbox?.refresh();
}

function onFx(fx) {
  if (kiosk || !myId || !state) return;
  const me = P[myId];
  switch (fx.fx) {
    case 'alert':
      alertBar(fx);
      break;
    case 'raid_hit':
      if (fx.pid === myId) toast('✓ Done! Krampus has to wait.', 'good');
      break;
    case 'raid_end': {
      if (fx.result === 'stopped') break;
      if (fx.result === 'won') toast(`Everybody made it${fx.tookMs ? ` in ${fmtClock(fx.tookMs)}` : ''}! 🎉`, 'good', 4500);
      else if (fx.missed?.includes(myId)) toast('Too late: into the sack with you! One pull-up gets you out.', 'bad', 5000);
      else if (fx.missed?.length) toast(`Too late for ${fx.missed.map((pid) => P[pid]?.name).filter(Boolean).slice(0, 4).join(', ')}: into the sack!`, 'warn', 4500);
      break;
    }
    case 'snap':
      if (fx.pid === myId && fx.first && fx.door) toast(`You opened door ${fx.door}! 🎄`, 'good', 4500);
      break;
    case 'energy':
      toast(`⚡ Energy shots at the bar! The Power Hour starts at ${clock24(fx.bossAt)}.`, 'gold', 6000);
      break;
    case 'boss_end':
      toast(fx.result === 'won' ? 'Krampus is down! 🎉' : 'Krampus escaped… Everybody Up! is coming.', fx.result === 'won' ? 'good' : 'bad', 5000);
      break;
    case 'milestone':
      toast(`${fmt(fx.n)} pull-ups together! 🎉${fx.pid === myId ? ' And you did that one!' : ''}`, 'gold', 5000);
      break;
    case 'landmark':
      toast(`⛰ ${fx.name}! ${fmtM(fx.m)} m climbed together.${fx.pid === myId ? ' You pulled the last metre!' : fx.next ? ` Next: ${fx.next.name}.` : ''}`, 'gold', fx.small ? 3400 : 5000);
      break;
    case 'hang_open':
      buzz([80, 60, 80]);
      toast('✊ The dead hang is open! How long can you hang? Bar tablet → Dead hang.', 'gold', 6000);
      break;
    case 'hang_end':
      if (fx.pid === myId) toast(`✊ ${fmtHang(fx.ms)}!${fx.longest ? ' The longest hang tonight! 🏆' : fx.pb ? ' Personal best! 💪' : fx.rank ? ` Number ${fx.rank} tonight.` : ''}`, 'good', 5000);
      else if (fx.longest && P[fx.pid]) toast(`✊ ${P[fx.pid].name} hung on for ${fmtHang(fx.ms)}: the longest tonight!`, 'gold', 4500);
      break;
    case 'role':
      if (fx.pid === myId) toast(fx.role === 'elf' ? '🧝 You are an elf now: safe from the sack.' : '💪 You are pulling: Krampus is watching.', 'good', 4500);
      break;
    case 'pb':
      if (fx.pid === myId) toast(`New personal best: ${fx.combo} in one set! 💪`, 'good', 4500);
      break;
    case 'announce':
      if (fx.text) toast(fx.text, 'gold', fx.ms ?? 6000);
      break;
    case 'votes_open':
      if (fx.open && me) toast('Voting is open! Scroll down to vote. 🗳️', 'gold', 5000);
      break;
    default:
  }
}

// Vibrations (and a line) when Krampus gets close, when he gets you and when a raid starts.
const seen = { init: false, eff: null, warnFor: null, inSack: null, raid: null };
function watchMe() {
  const s = state;
  const me = P[myId];
  if (!s || !me) return;
  const eff = effectiveStatus(me);
  const raid = s.raid?.current ?? null;
  if (seen.init) {
    if (eff === 'warn' && seen.warnFor !== me.dueAt) {
      buzz([150, 80, 150]);
      toast('👀 Krampus is watching you. Time for a pull-up!', 'warn', 5000);
    }
    if (eff === 'naughty' && me.inSack && seen.inSack !== me.inSack) {
      buzz([400, 150, 400, 150, 400]);
      toast('Krampus got you! One pull-up gets you out of the sack.', 'bad', 5000);
    }
    if (seen.eff === 'naughty' && eff !== 'naughty' && eff !== 'away') toast('Out of the sack! 😇', 'good');
    if (raid && raid.id !== seen.raid && raid.need.includes(me.id)) buzz([300, 100, 300, 100, 300]);
  }
  seen.init = true;
  seen.eff = eff;
  if (eff === 'warn') seen.warnFor = me.dueAt;
  if (me.inSack) seen.inSack = me.inSack;
  seen.raid = raid?.id ?? null;
}

// The red alert before every announcement: a bar across the top of the phone too.
let alertEl = null;
function alertBar(fx) {
  alertEl?.remove();
  const end = net.now() + (fx.ms ?? 5000);
  alertEl = h('div.alertbar', { role: 'alert' }, h('b', `🚨 ${fx.name ?? 'Alert'}`), h('span.num', { 'data-end': end }, fmtClock(fx.ms ?? 5000)));
  document.body.append(alertEl);
  buzz([80, 60, 80]);
  const mine = alertEl;
  setTimeout(() => mine.remove(), (fx.ms ?? 5000) + 600);
}

// ---------- before check-in ----------

function bigHero() {
  const s = state;
  return h('header.j-hero',
    h('span.j-date.t-pixel', [s?.party?.series, partyDate(s)].filter(Boolean).join(' · ')),
    h('h1.t-spice', s?.party?.name ?? 'Pull-up party'),
    s?.party?.tagline ? h('p.j-tag', s.party.tagline) : null);
}

function miniHero() {
  const s = state;
  return h('header.j-hero.mini', h('span.t-spice', s?.party?.name ?? 'Pull-up party'), h('span.j-date.t-pixel', partyDate(s)));
}

function showCreator(edit = null) {
  mode = edit ? 'edit' : 'create';
  cheerBar.hide();
  closeModal();
  const box = h('div.panel.cr-panel');
  const already = !edit && !kiosk && state.players.length
    ? h('p.note.center', 'Already checked in? ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); showFind(); } }, 'Find yourself'))
    : null;
  app.replaceChildren(edit ? miniHero() : bigHero(),
    kiosk ? h('p.note.center', 'Check-in station: check in, then hand over to the next guest.') : null,
    box, already);
  window.scrollTo(0, 0);
  new Creator(box, {
    palette: state.palette,
    gear: state.gear,
    players: state.players,
    niceMin: state.settings?.niceMin,
    edit,
    onCancel: edit ? () => { renderSheet(); window.scrollTo(0, 0); } : null,
    onDone: (p) => {
      if (kiosk) return showWelcome(p);
      if (!p) return;
      if (!edit) { fresh = { player: p, until: Date.now() + 8000 }; P[p.id] = p; }
      remember(p.id);
      window.scrollTo(0, 0);
      renderSheet();
      toast(edit ? 'Saved!' : `Welcome, ${p.name}! 🎄`, 'good');
    },
  });
}

// A phone that lost its memory (other browser, private tab): pick yourself again.
let findKey = '';
const playersKey = () => (state?.players ?? []).map((p) => `${p.id}${p.head}${p.name}`).join('|');
function showFind() {
  mode = 'find';
  findKey = playersKey();
  cheerBar.hide();
  const list = state.players.slice().sort((a, b) => a.name.localeCompare(b.name));
  app.replaceChildren(miniHero(), h('div.panel.sec',
    h('h2', 'Which one is you?'),
    list.length ? h('div.votes', list.map((p) => h('button', {
      type: 'button',
      onclick: () => { remember(p.id); seen.init = false; renderSheet(); window.scrollTo(0, 0); },
    }, h('img.head', { src: p.head, alt: '' }), h('span', p.name)))) : h('p.note', 'Nobody has checked in yet.'),
    h('div.row-btns', h('button.btn.btn-fire', { type: 'button', onclick: () => showCreator() }, 'I am new: check in'))));
}

function showWelcome(p) {
  mode = 'welcome';
  window.scrollTo(0, 0);
  app.replaceChildren(bigHero(), h('div.panel.welcome', { style: { '--c': p.color } },
    h('img.head', { src: p.head, alt: '' }),
    h('b.welcome-name', p.name),
    h('p.note', 'You are in! Every pull-up counts: tap your head on the bar tablet.'),
    h('p.note', 'Scan the QR code on the TV with your phone and pick "Find yourself": your own Naughty List clock and the photo missions.'),
    h('button.btn.btn-fire', { type: 'button', onclick: () => showCreator() }, 'Next guest')));
  setTimeout(() => { if (mode === 'welcome') showCreator(); }, 12000);
}

// ---------- my page ----------

const box = {};
function renderSheet() {
  mode = 'sheet';
  closeModal();
  const sheet = h('div.sheet');
  for (const k of ['banners', 'me', 'vote', 'hang', 'doors', 'wall', 'stats', 'party', 'foot']) {
    box[k] = { el: h(`section.blk.blk-${k}`), key: null };
    sheet.append(box[k].el);
  }
  app.replaceChildren(miniHero(), sheet);
  updateSheet();
  cheerBar.update();
}

// Each part of the page is rebuilt only when its own content changed, so scrolling stays calm.
function put(name, key, build) {
  const b = box[name];
  if (!b) return;
  const k = JSON.stringify(key);
  if (b.key === k) return;
  b.key = k;
  b.el.replaceChildren(build());
}

function updateSheet() {
  const s = state;
  const me = P[myId];
  if (!s || !me || mode !== 'sheet') return;
  const eff = effectiveStatus(me);
  lastEff = eff;
  const r = s.raid?.current;
  const b = s.boss ?? {};
  const myHits = (b.contrib ?? []).find(([pid]) => pid === me.id)?.[1] ?? 0;
  put('banners', [s.phase, s.totals.official, r ? [r.id, raidReady(r), r.done.length, r.need.length, r.need.includes(me.id), r.done.includes(me.id), r.need.filter((pid) => !r.done.includes(pid)), me.role] : null,
    b.status, b.status === 'idle' || b.status === 'ended' ? null : [bossPhase(b), b.damage, b.hp, b.ko, myHits, b.startAt, b.status === 'paused' ? b.remainingMs : Math.round((bossEnd ?? 0) / 1000)],
    s.votes?.open], () => banners(s, me));
  put('me', [me.name, me.head, me.color, me.gear, me.role, eff, me.dueAt, me.inSack, me.away, me.sackCount, s.settings.niceMin, s.naughty?.on, s.naughty?.startedAt, s.phase,
    s.live.run?.pid === me.id ? s.live.run.count : -1, s.plan?.find((x) => x.id === 'intro')?.at], () => meCard(s, me, eff));
  put('vote', voteKey(s, me), () => (s.votes?.open ? voteSection(s, me) : null));
  const hg = s.hangs ?? {};
  put('hang', [hg.open, (hg.board ?? []).map((x) => [x.pid, x.ms, P[x.pid]?.head]), hg.live?.pid, hg.live?.startAt, s.plan?.find((x) => x.id === 'hang')?.at], () => hangSection(s, me));
  put('doors', [doors(s).map((d) => [d.opener?.sid, d.count]), me.missions], () => doorsSection(s, me));
  const n = photoList(s).length;
  put('wall', [n, wall.showAll], () => wallSection(n));
  wall.update(s);
  put('stats', [me.total, me.best, me.missions?.length, me.bossHits, me.sackCount, me.role, Math.round(me.sackMs / MIN), doors(s).length, (hg.board ?? []).find((x) => x.pid === me.id)?.ms], () => statsSection(s, me));
  put('party', [s.totals.reps, s.climb?.next?.id, s.milestone?.next, s.naughty?.sack, s.plan?.map((x) => [x.at, x.done]), Math.floor(net.now() / MIN)], () => partySection(s));
  put('foot', [me.id], () => footSection());
  tick();
}

// ---------- banners: what's on right now ----------

function banners(s, me) {
  const out = [];
  if (s.phase === 'over') {
    out.push(h('div.ban.ban-over',
      h('div.ban-top', h('span.ban-tag', 'The end')),
      h('div.ban-big', `${fmt(s.totals.official ?? s.totals.reps)} pull-ups`),
      h('p.ban-note', 'That is the official count. Thank you for pulling! The bar stays open.')));
  }
  if (s.raid?.current) out.push(raidBanner(s, me));
  if (['countdown', 'running', 'paused'].includes(s.boss?.status)) out.push(bossBanner(s, me));
  if (s.votes?.open) {
    out.push(h('div.ban.ban-vote',
      h('div.ban-top', h('span.ban-tag', 'Voting is open')),
      h('div.ban-big', 'The Krampus Awards'),
      h('button.btn.btn-gold', { type: 'button', onclick: () => box.vote?.el.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, 'Vote now ▼')));
  }
  return out;
}

function raidBanner(s, me) {
  const r = s.raid.current;
  const need = r.need.includes(me.id);
  const done = r.done.includes(me.id);
  const missing = r.need.filter((pid) => !r.done.includes(pid)).map((pid) => P[pid]).filter(Boolean);
  const pct = (r.done.length / Math.max(1, r.need.length)) * 100;
  const ready = raidReady(r);
  let big = 'Everybody up!';
  let note = me.role === 'elf' ? `Elves are safe: cheer them on! ${r.done.length} of ${r.need.length} done.`
    : `You checked in after it started, so this one is not for you. ${r.done.length} of ${r.need.length} done.`;
  if (need && done) { big = '✓ You are done!'; note = `Now cheer the others on. ${r.done.length} of ${r.need.length} done.`; }
  if (need && !done) { big = 'Your turn: one pull-up!'; note = `Everyone pulls once before the time runs out. Anyone left goes into Krampus' sack. ${r.done.length} of ${r.need.length} done.`; }
  if (ready) {
    big = need ? 'Get to the bar!' : 'Everybody up!';
    note = need ? 'Your pull-up counts from GO. Then tap your face on the bar tablet.' : 'Elves: cheer them on! It starts at GO.';
  }
  return h(`div.ban.ban-raid${need && !done ? '.todo' : ''}`,
    h('div.ban-top', h('span.ban-tag', ready ? 'Get ready · GO in' : 'Everybody Up!'), h('span.ban-time.num', { 'data-end': ready ? r.startAt : r.endAt }, fmtClock((ready ? r.startAt : r.endAt) - net.now()))),
    h('div.ban-big', big),
    h('p.ban-note', note),
    h('div.meter.raid', h('i', { style: { width: `${pct}%` } })),
    missing.length ? h('div.ban-missing',
      h('small', 'Still missing:'),
      h('div.hq', { style: { '--s': '34px' } }, missing.slice(0, 16).map((p) => h('img.head.todo', { src: p.head, alt: p.name, title: p.name }))),
      missing.length > 16 ? h('small', `+${missing.length - 16}`) : null) : null);
}

function bossBanner(s, me) {
  const b = s.boss;
  if (b.status === 'countdown') {
    return h('div.ban.ban-boss', { style: { '--fc': FORMS[1].color } },
      h('div.ban-top', h('span.ban-tag', 'Power Hour'), h('span.ban-time.num', { 'data-end': b.startAt }, fmtClock(b.startAt - net.now()))),
      h('div.boss-row', h('img.boss-img', { src: kramp(1), alt: '' }),
        h('div.boss-txt', h('b', 'Krampus is coming!'), h('small', `Every pull-up is a hit. He has ${fmt(b.hp)} HP.`))));
  }
  const form = bossPhase(b);
  const F = FORMS[form];
  const myHits = (b.contrib ?? []).find(([pid]) => pid === me.id)?.[1] ?? 0;
  const frac = b.ko ? 0 : b.hpLeft / Math.max(1, b.hp);
  const time = b.status === 'running' && bossEnd
    ? h('span.ban-time.num', { 'data-end': bossEnd }, fmtClock(bossEnd - net.now()))
    : h('span.ban-time.num', fmtClock(b.remainingMs));
  const wr = b.records;
  return h('div.ban.ban-boss', { style: { '--fc': F.color } },
    h('div.ban-top', h('span.ban-tag', b.status === 'paused' ? 'Power Hour · paused' : 'Power Hour'), time),
    h('div.boss-row', h('img.boss-img', { src: kramp(form, b.ko), alt: '' }),
      h('div.boss-txt',
        h('b', b.ko ? 'K.O.! Bonus stage' : F.name),
        h('small', b.ko
          ? `${fmt(b.damage)} hits so far. Now chase the one-hour world records${wr ? `: ${fmt(wr.women.reps)} and ${fmt(wr.men.reps)}` : ''}.`
          : `${fmt(b.hpLeft)} of ${fmt(b.hp)} HP left`))),
    b.ko ? null : h('div.hpbar', h('i', { style: { width: `${frac * 100}%` } })),
    h('p.ban-note', myHits ? `Your hits: ${myHits}. Keep coming back!` : 'Every pull-up hits him. Get on the bar!'));
}

// ---------- me and the Naughty List ----------

function meCard(s, me, eff) {
  const gear = gearOf(me);
  const onBar = s.live.run?.pid === me.id;
  return h('div.me', { style: { '--c': me.color } },
    h('div.me-id',
      h('img.head.me-head', { src: me.head, alt: '' }),
      h('div.me-txt',
        h('b.me-name', me.name),
        me.role === 'elf' ? h('span.elf-pill', '🧝 Elf · cheering') : null,
        gear.length ? h('span.me-gear', gear.map((g) => h('span', { title: g.name }, g.icon))) : h('small.me-nogear', 'No outfit yet? Dress up your fighter under Edit my page.'),
        onBar ? h('span.live-pill', `On the bar · ×${s.live.run.count}`) : null)),
    naughtyCard(s, me, eff));
}

function naughtyCard(s, me, eff) {
  const n = s.settings.niceMin;
  const due = (cls) => h(`div.due${cls}`, h('i', { 'data-due': me.dueAt, style: { width: `${clamp((me.dueAt - net.now()) / (n * MIN)) * 100}%` } }));
  switch (eff) {
    case 'naughty':
      return h('div.nl.nl-naughty',
        h('img.nl-krampus', { src: kramp(1), alt: '' }),
        h('div.nl-tag', 'Naughty!'),
        h('div.nl-big', "In Krampus' sack"),
        h('div.nl-line', 'One pull-up gets you out.'),
        me.inSack ? h('div.nl-since', 'In the sack for ', h('b.num', { 'data-since': me.inSack }, fmtClock(net.now() - me.inSack))) : null,
        h('p.nl-note', 'Your face is on the TV until you pull. Go, go, go!'));
    case 'warn':
      return h('div.nl.nl-warn',
        h('div.nl-tag', '👀 Krampus is watching you'),
        h('div.nl-label', 'Next pull-up due in'),
        h('div.nl-clock.num', { 'data-end': me.dueAt }, fmtClock(me.dueAt - net.now())),
        due('.warn'),
        h('p.nl-note', 'Get on the bar now: one pull-up resets your clock.'));
    case 'nice':
      return h('div.nl.nl-nice',
        h('div.nl-tag', '😇 Nice'),
        h('div.nl-label', 'Next pull-up due in'),
        h('div.nl-clock.num', { 'data-end': me.dueAt }, fmtClock(me.dueAt - net.now())),
        due(''),
        h('p.nl-note', `One pull-up every ${mins(n)} keeps Krampus away. Every pull-up resets the clock.`));
    case 'elf':
      return h('div.nl.nl-elf',
        h('div.nl-tag', '🧝 Elf'),
        h('div.nl-big', 'Safe from the sack'),
        h('p.nl-note', 'No pull-ups needed tonight: cheer the fighters on! When someone is on the bar, tap the cheer button and your face flies up on the TV. Pull-ups still count if you do one.'),
        h('p.nl-note', 'Changed your mind? Edit my page → Pulling.'));
    case 'away':
      return h('div.nl.nl-away',
        h('div.nl-tag', '🏠 Gone home?'),
        h('div.nl-big', 'Marked as gone home'),
        h('p.nl-note', 'Still here? One pull-up brings you back. Krampus leaves you alone until then.'));
    default: {
      const nl = s.naughty ?? {};
      if (s.phase === 'over') {
        return h('div.nl.nl-idle',
          h('div.nl-tag', 'The Naughty List'),
          h('div.nl-big', 'Closed for tonight'),
          h('p.nl-note', me.sackCount ? `Krampus got you ${me.sackCount} time${me.sackCount === 1 ? '' : 's'}. He will remember you.` : 'Never in the sack all night. Very nice!'));
      }
      if (nl.startedAt && !nl.on) {
        return h('div.nl.nl-idle',
          h('div.nl-tag', 'The Naughty List'),
          h('div.nl-big', 'Paused'),
          h('p.nl-note', 'Your clock waits. It starts again where it stopped.'));
      }
      const intro = s.plan?.find((x) => x.id === 'intro')?.at;
      return h('div.nl.nl-idle',
        h('div.nl-tag', 'The Naughty List'),
        h('div.nl-big', `One pull-up every ${mins(n)}`),
        h('p.nl-note', `It starts with the intro${intro ? ` at ${clock24(intro)}` : ''}. From then on, miss your time and Krampus puts you in his sack, with your face on the TV. One pull-up gets you out.`));
    }
  }
}

// ---------- voting ----------

const pendingVote = {};
function voteKey(s, me) {
  const v = s.votes;
  if (!v?.open) return [false];
  for (const c of Object.keys(pendingVote)) if (v.ballots?.[c]?.[me.id] === pendingVote[c]) delete pendingVote[c];
  return [true, v.categories?.map((c) => c.id), v.finalists, (v.categories ?? []).map((c) => v.ballots?.[c.id]?.[me.id] ?? null), { ...pendingVote },
    s.players.map((p) => [p.id, p.name, p.head, p.gear]), photoList(s).filter((x) => v.finalists?.includes(x.sid)).map((x) => x.thumb)];
}

function vote(cat, target, own = false) {
  if (own) { toast('That one is yours. Pick another!', 'warn'); return; }
  pendingVote[cat] = target;
  net.send({ t: 'vote', cat, voter: myId, target });
  buzz(15);
  updateSheet();
}

function voteSection(s, me) {
  const v = s.votes;
  return h('div.panel.sec.vote',
    h('h2', '🗳️ Vote: The Krampus Awards'),
    h('p.note', 'Tap to vote. You can change your mind until voting closes.'),
    (v.categories ?? []).map((cat) => {
      const mine = pendingVote[cat.id] ?? v.ballots?.[cat.id]?.[me.id] ?? null;
      if (cat.id === 'photo') {
        const fin = (v.finalists ?? []).map((sid) => photoList(s).find((x) => x.sid === sid)).filter(Boolean);
        if (!fin.length) return null;
        return h('div.votecat',
          h('h3', `${cat.name}${mine ? ' ✓' : ''}`),
          h('p', cat.q),
          h('div.finalists', fin.map((x) => h(`button.finalist${mine === x.sid ? '.sel' : ''}${x.pid === me.id ? '.own' : ''}`,
            { type: 'button', onclick: () => vote('photo', x.sid, x.pid === me.id) },
            polaroid(x, s, P, { thumb: true, likes: false })))));
      }
      const others = s.players.filter((p) => p.id !== me.id).sort((a, b) => a.name.localeCompare(b.name));
      return h('div.votecat',
        h('h3', `${cat.name}${mine ? ' ✓' : ''}`),
        h('p', cat.q),
        h('div.votes', others.map((p) => h(`button${mine === p.id ? '.sel' : ''}`,
          { type: 'button', onclick: () => vote(cat.id, p.id) },
          h('img.head', { src: p.head, alt: '' }),
          h('span', p.name),
          cat.id === 'gear' && p.gear?.length ? h('small.vote-gear', gearOf(p).map((g) => g.icon).join('')) : null))));
    }));
}

// ---------- the advent calendar ----------

function doorsSection(s, me) {
  const list = doors(s);
  if (!list.length) return null;
  const mine = new Set(me.missions ?? []);
  const byNum = new Map(list.map((d) => [d.door, d]));
  const order = [...LAYOUT.filter((n) => byNum.has(n)), ...list.map((d) => d.door).filter((n) => !LAYOUT.includes(n))];
  const opened = list.filter((d) => d.opener).length;
  return h('div.panel.sec.cal',
    h('div.sec-head', h('h2', '🎄 Advent calendar'), h('span.sec-count.num', `${opened}/${list.length} open`)),
    h('p.note', 'Behind every door waits a photo mission. The first photo opens the door on the TV, and more photos are always welcome.'),
    h('div.cal-grid', order.map((n) => doorTile(byNum.get(n), mine.has(byNum.get(n).id)))),
    h('div.row-btns',
      h('button.btn.btn-cyan', { type: 'button', onclick: () => pickPhoto('free', true) }, '📸 Free photo'),
      h('button.btn.btn-ghost', { type: 'button', onclick: () => pickPhoto('free', false) }, 'From gallery')));
}

function doorTile(d, mine) {
  return h(`button.door.c${d.door % 3}${d.opener ? '.open' : ''}${mine ? '.mine' : ''}`, {
    type: 'button',
    onclick: () => openDoor(d.id),
    'aria-label': `Door ${d.door}: ${d.name}${d.opener ? ', open' : ', closed'}`,
  },
  d.opener ? h('img.door-img', { src: d.opener.thumb, alt: '', loading: 'lazy' }) : h('span.door-ribbon'),
  h('span.door-n.num', String(d.door)),
  d.opener ? h('span.door-name', `${d.name}${d.count > 1 ? ` · ${d.count}` : ''}`) : null,
  mine ? h('span.door-mine', '✓') : null);
}

let modalEl = null;
function closeModal() {
  modalEl?.remove();
  modalEl = null;
}

function openDoor(id) {
  const d = doors(state).find((x) => x.id === id);
  if (!d) return;
  const me = P[myId];
  const opener = d.opener ? P[d.opener.pid] : null;
  closeModal();
  modalEl = h('div.modal', { onclick: (e) => { if (e.target === modalEl) closeModal(); } },
    h('div.modal-card.panel', { role: 'dialog', 'aria-label': `Door ${d.door}` },
      h('div.modal-top', h('span.door-badge.num', String(d.door)), h('h2', d.name), h('button.btn.btn-ghost.modal-x', { type: 'button', onclick: closeModal, 'aria-label': 'Close' }, '✕')),
      h('p.modal-hint', d.hint),
      d.opener
        ? h('div.modal-open', h('img', { src: d.opener.thumb, alt: '' }),
          h('p.note', `Opened by ${opener?.name ?? 'someone'}. ${d.count} photo${d.count === 1 ? '' : 's'} so far.${me?.missions?.includes(d.id) ? ' One of them is yours ✓' : ' Add yours!'}`))
        : h('p.note', 'Still closed. Be the first: your photo opens the door on the TV!'),
      h('div.row-btns',
        h('button.btn.btn-fire.big', { type: 'button', onclick: () => { pickPhoto(d.id, true); closeModal(); } }, '📸 Take the photo'),
        h('button.btn.btn-ghost', { type: 'button', onclick: () => { pickPhoto(d.id, false); closeModal(); } }, 'From gallery'))));
  document.body.append(modalEl);
}

// Hidden file inputs for the camera and the gallery. Phones only open them from inside a tap.
const camInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
const libInput = h('input', { type: 'file', accept: 'image/*', hidden: true });
document.body.append(camInput, libInput);
let pickMission = 'free';

function pickPhoto(mission, camera) {
  pickMission = mission;
  const input = camera ? camInput : libInput;
  input.value = '';
  input.click();
}

for (const input of [camInput, libInput]) {
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    if (f) showComposer(f, pickMission);
  });
}

// Phone photos are huge: send a 1280 px version for the TV and a small one for the photo wall.
function preparePhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const draw = (max, quality) => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', quality);
      };
      try {
        resolve({ photo: draw(1280, 0.82), thumb: draw(360, 0.72) });
      } catch {
        reject(new Error('Could not read that photo. Try another one.'));
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo. Try another one.')); };
    img.src = url;
  });
}

async function showComposer(file, mission) {
  mode = 'snap';
  cheerBar.hide();
  closeModal();
  window.scrollTo(0, 0);
  const d = doors(state).find((x) => x.id === mission);
  const card = h('div.panel.sec.composer', h('h2', 'Post to the TV'), h('p.note', 'Getting the photo ready…'));
  app.replaceChildren(miniHero(), card);
  let img;
  try {
    img = await preparePhoto(file);
  } catch (e) {
    renderSheet();
    toast(e.message, 'bad');
    return;
  }
  const err = h('p.note.err');
  const post = h('button.btn.btn-fire.big', { type: 'button' }, 'Post to the TV');
  const back = () => { renderSheet(); box.doors?.el.scrollIntoView({ block: 'start' }); };
  post.addEventListener('click', async () => {
    post.disabled = true;
    post.textContent = 'Posting…';
    err.textContent = '';
    try {
      const res = await fetch('/api/snaps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pid: myId, mission: d ? d.id : 'free', photo: img.photo, thumb: img.thumb }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Posting failed. Try again.');
      back();
      toast('Posted! Look at the TV 📸', 'good');
    } catch (e) {
      err.textContent = e.message === 'Failed to fetch' ? 'No connection to the party server. Try again.' : e.message;
      post.disabled = false;
      post.textContent = 'Post to the TV';
    }
  });
  card.replaceChildren(
    h('h2', d ? `Door ${d.door}: ${d.name}` : 'Free photo'),
    d ? h('p.note', d.hint) : h('p.note', 'Anything goes. It shows up on the TV and on everyone\'s photo wall.'),
    h('img.snap-preview', { src: img.photo, alt: '' }),
    err,
    h('div.row-btns.composer-btns', post, h('button.btn.btn-ghost', { type: 'button', onclick: back }, 'Cancel')));
}

// ---------- the photo wall ----------

function wallSection(n) {
  if (!n) return h('p.note.center.wall-empty', 'No photos yet. Open a door!');
  return h('div.panel.sec.wallsec',
    h('div.sec-head', h('h2', '📸 Photo wall'), h('span.sec-count.num', String(n))),
    h('p.note', 'Tap ❤ on the photos you love. The most liked become the finalists for Photo of the night.'),
    wall.el,
    n > WALL_MAX && !wall.showAll ? h('button.btn.btn-ghost.more', { type: 'button', onclick: () => { wall.showAll = true; updateSheet(); } }, `Show all ${n}`) : null);
}

// Likes: one per photo and guest, not on your own. Shown at once, confirmed by the server.
const pendingLike = new Map();
function likeState(x) {
  const server = x.liked?.includes(myId) ?? false;
  if (pendingLike.get(x.sid) === server) pendingLike.delete(x.sid);
  const mine = pendingLike.has(x.sid) ? pendingLike.get(x.sid) : server;
  return { mine, count: x.likes + (mine === server ? 0 : mine ? 1 : -1), own: x.pid === myId };
}

function toggleLike(sid) {
  const x = photoList(state).find((p) => p.sid === sid);
  if (!x || !myId) return;
  if (x.pid === myId) { toast('That one is yours. Like the others!', 'warn'); return; }
  const { mine } = likeState(x);
  pendingLike.set(sid, !mine);
  net.send({ t: 'snap_like', sid, voter: myId, on: !mine });
  buzz(10);
  wall.update(state);
  lightbox?.refresh();
}

// Built once and updated in place, so images and scrolling stay put while likes come in.
const wall = {
  el: h('div.wall'),
  tiles: new Map(),
  showAll: false,
  update(s) {
    const all = newestPhotos(s);
    const list = this.showAll ? all : all.slice(0, WALL_MAX);
    const keep = new Set();
    for (const x of list) {
      keep.add(x.sid);
      let t = this.tiles.get(x.sid);
      if (!t) {
        t = h('div.wtile',
          h('img.wimg', { src: x.thumb, alt: '', loading: 'lazy', onclick: () => openLightbox(x.sid) }),
          h('div.wcap', h('img.head', { alt: '' }), h('span')),
          h('button.wlike', { type: 'button', onclick: () => toggleLike(x.sid) }));
        this.tiles.set(x.sid, t);
      }
      this.el.append(t);
      const p = P[x.pid];
      const head = t.querySelector('.wcap img');
      if (p && head.getAttribute('src') !== p.head) head.setAttribute('src', p.head);
      t.querySelector('.wcap span').textContent = `${missionName(s, x.mission)} · ${p?.name ?? ''}`;
      const f = likeState(x);
      const b = t.querySelector('.wlike');
      b.textContent = `❤ ${f.count}`;
      b.classList.toggle('on', f.mine);
      b.classList.toggle('own', f.own);
      b.setAttribute('aria-label', f.own ? `Your photo, ${f.count} likes` : f.mine ? `Liked, ${f.count} likes` : `Like, ${f.count} likes`);
    }
    for (const [sid, t] of this.tiles) if (!keep.has(sid)) { t.remove(); this.tiles.delete(sid); }
  },
};

let lightbox = null;
function openLightbox(sid) {
  const x = photoList(state).find((p) => p.sid === sid);
  if (!x) return;
  const p = P[x.pid];
  const likeBtn = h('button.btn.big', { type: 'button', onclick: () => toggleLike(sid) });
  const close = () => { lb.remove(); lightbox = null; };
  const remove = h('span.confirm');
  const removeBtn = h('button.btn.btn-ghost', {
    type: 'button',
    onclick: () => remove.replaceChildren(
      h('button.btn.btn-red', { type: 'button', onclick: () => { net.send({ t: 'snap_remove', sid, pid: myId }); close(); toast('Photo removed.'); } }, 'Yes, remove it'),
      h('button.btn.btn-ghost', { type: 'button', onclick: () => remove.replaceChildren(removeBtn) }, 'No')),
  }, 'Remove my photo');
  if (x.pid === myId) remove.append(removeBtn);
  const lb = h('div.lightbox', { onclick: (e) => { if (e.target === lb) close(); } },
    h('figure.lb-fig',
      h('img', { src: x.url, alt: '' }),
      h('figcaption', p ? h('img.head', { src: p.head, alt: '' }) : null,
        h('div', h('b', missionName(state, x.mission)), h('small', p ? (x.cam ? `${p.name}, caught on the bar cam` : `by ${p.name}`) : '')))),
    h('div.row-btns', likeBtn, h('button.btn.btn-ghost', { type: 'button', onclick: close }, 'Close')),
    remove);
  lightbox = {
    refresh() {
      const cur = photoList(state).find((y) => y.sid === sid);
      if (!cur) { close(); return; }
      const f = likeState(cur);
      likeBtn.textContent = f.own ? `❤ ${f.count} · your photo` : f.mine ? `❤ ${f.count} · liked!` : `❤ Like it (${f.count})`;
      likeBtn.classList.toggle('btn-gold', f.mine);
      likeBtn.classList.toggle('btn-fire', !f.mine);
      likeBtn.disabled = f.own;
    },
  };
  lightbox.refresh();
  document.body.append(lb);
}

// ---------- numbers, the party, the footer ----------

// ---------- the dead hang ----------

// Before it opens: when. After: your best, the top five, and who is hanging right now.
function hangSection(s, me) {
  const hg = s.hangs ?? {};
  const at = s.plan?.find((x) => x.id === 'hang')?.at;
  if (!hg.open) {
    return at ? h('div.panel.sec.hang.soon', h('h2', '✊ Dead hang'), h('p.note', `Opens at ${clock24(at)}: how long can you hang from the bar? Elves too.`)) : null;
  }
  const board = (hg.board ?? []).filter((x) => P[x.pid]);
  const i = board.findIndex((x) => x.pid === me.id);
  const live = hg.live && P[hg.live.pid] ? hg.live : null;
  return h('div.panel.sec.hang',
    h('div.sec-head', h('h2', '✊ Dead hang'), i >= 0 ? h('span.sec-count.num', fmtHang(board[i].ms)) : null),
    live ? h('div.hang-live', h('img.head', { src: P[live.pid].head, alt: '' }), h('span', `${live.pid === me.id ? 'You are' : `${P[live.pid].name} is`} hanging: `), h('b.num', { 'data-since': live.startAt }, fmtClock(net.now() - live.startAt))) : null,
    h('p.note', i >= 0 ? `Your best: ${fmtHang(board[i].ms)}, number ${i + 1} of ${board.length}. Beat it!`
      : 'How long can you hang from the bar? At the bar tablet: ✊ Dead hang, pick your face, START. A friend taps STOP when you let go.'),
    board.length ? h('ol.hang-board', board.slice(0, 5).map((x) => h(`li${x.pid === me.id ? '.me' : ''}`,
      h('img.head', { src: P[x.pid].head, alt: '' }), h('span', P[x.pid].name), h('b.num', fmtHang(x.ms))))) : null,
    h('p.note', 'The longest hang of the night wins the Iron grip award.'));
}

function stat(v, label) {
  return h('div.panel.stat', h('b.num', v), h('span', label));
}

function statsSection(s, me) {
  const sackMin = Math.round(me.sackMs / MIN);
  const hang = (s.hangs?.board ?? []).find((x) => x.pid === me.id);
  return h('div.stats',
    stat(fmt(me.total), 'Pull-ups'),
    stat(String(me.best), 'Best set'),
    stat(hang ? fmtHang(hang.ms) : '–', 'Dead hang'),
    stat(`${me.missions?.length ?? 0}/${doors(s).length || 12}`, 'Doors'),
    stat(fmt(me.bossHits ?? 0), 'Krampus hits'),
    stat(me.sackCount ? `${sackMin} min` : '0', me.sackCount ? `In the sack (${me.sackCount}×)` : 'In the sack'));
}

function partySection(s) {
  const c = s.climb;
  const sack = (s.naughty?.sack ?? []).map((pid) => P[pid]).filter(Boolean);
  const plan = (s.plan ?? []).filter((x) => x.at);
  const now = net.now();
  // The climb: every pull-up lifts the party 55 cm, past the landmarks.
  const from = c?.prev?.reps ?? 0;
  const pct = c?.next ? clamp((c.reps - from) / Math.max(1, c.next.reps - from)) * 100 : 100;
  return h('div.panel.sec.party',
    h('h2', 'The party'),
    h('div.party-big', h('b.num', fmt(s.totals.reps)), h('span', 'pull-ups together')),
    c ? h('div.climb',
      h('div.climb-top', h('b', `⛰ ${fmtM(c.meters)} m`), h('span', c.prev ? `past ${c.prev.name}` : `every pull-up lifts us ${Math.round(c.perRep * 100)} cm`)),
      c.next ? h('div.meter.climb-m', h('i', { style: { width: `${pct}%` } })) : null,
      h('small', c.next ? `Next: ${c.next.name} (${fmtM(c.next.m)} m), ${fmt(c.toGo)} pull-up${c.toGo === 1 ? '' : 's'} to go` : 'The top of the climb. Legendary!')) : null,
    s.milestone?.next ? h('p.note', `Next milestone: ${fmt(s.milestone.next)} (${fmt(s.milestone.next - s.totals.reps)} to go).`) : null,
    sack.length ? h('div.sackrow', h('small', "In Krampus' sack right now:"),
      h('div.hq', { style: { '--s': '38px' } }, sack.map((p) => h('img.head', { src: p.head, alt: p.name, title: p.name })))) : null,
    plan.length ? h('h3', 'Tonight') : null,
    plan.length ? h('div.sched', plan.map((x) => h(`div.sc${x.done || x.at < now - 60000 ? '.done' : ''}`, h('span.sc-t.num', clock24(x.at)), h('b', x.name)))) : null);
}

function footSection() {
  return h('div.row-btns.foot',
    h('button.btn.btn-cyan', { type: 'button', onclick: () => showCreator(P[myId]) }, 'Edit my page'),
    h('button.btn.btn-ghost', { type: 'button', onclick: () => { remember(null); seen.init = false; showFind(); } }, 'Not you? Switch'));
}

// ---------- cheer for whoever is on the bar ----------

// From the sofa, say: your face flies up next to them on the TV. Only while someone else pulls.
const cheerBar = {
  el: null,
  pid: null,
  mine: 0,
  last: 0,
  hide() { this.el?.remove(); this.el = null; this.pid = null; },
  update() {
    const run = state?.live?.run;
    const target = run && myId && P[myId] && run.pid !== myId && mode === 'sheet' ? P[run.pid] : null;
    if (!target) { this.hide(); return; }
    if (this.pid !== target.id) { this.pid = target.id; this.mine = 0; }
    if (!this.el) {
      this.el = h('button.cheerbar', { type: 'button', onclick: () => this.tap() });
      document.body.append(this.el);
    }
    this.el.style.setProperty('--c', target.color);
    if (this.el.dataset.pid !== target.id || this.el.dataset.head !== target.head) {
      this.el.dataset.pid = target.id;
      this.el.dataset.head = target.head;
      this.el.replaceChildren(h('img.head', { src: target.head, alt: '' }), h('span.cb-t', h('small', '🔥 Tap to cheer for'), h('b', target.name)), h('span.cb-n'));
    }
    this.el.querySelector('.cb-n').textContent = this.mine ? `×${this.mine}` : 'tap!';
  },
  tap() {
    const now = Date.now();
    if (!this.pid || now - this.last < 320) return;
    this.last = now;
    this.mine += 1;
    net.send({ t: 'cheer', pid: myId });
    buzz(15);
    this.el.querySelector('.cb-n').textContent = `×${this.mine}`;
    const pop = h('span.cb-pop', '🔥');
    pop.style.left = `${20 + Math.random() * 60}%`;
    this.el.append(pop);
    setTimeout(() => pop.remove(), 700);
  },
};

// ---------- clocks ----------

let shownReady = false;
function tick() {
  const now = net.now();
  for (const el of document.querySelectorAll('[data-end]')) el.textContent = fmtClock(Number(el.dataset.end) - now);
  for (const el of document.querySelectorAll('[data-since]')) el.textContent = fmtClock(now - Number(el.dataset.since));
  if (state) {
    const niceMs = state.settings.niceMin * MIN;
    for (const el of document.querySelectorAll('[data-due]')) el.style.width = `${clamp((Number(el.dataset.due) - now) / niceMs) * 100}%`;
  }
  if (mode === 'sheet' && state && myId && P[myId] && effectiveStatus(P[myId]) !== lastEff) {
    updateSheet();
    watchMe();
  }
  const ready = raidReady(state?.raid?.current);
  if (ready !== shownReady) {
    shownReady = ready;
    if (mode === 'sheet') updateSheet();
    if (!ready && state?.raid?.current?.need.includes(myId) && !state.raid.current.done.includes(myId)) { buzz([300, 100, 300]); toast('GO! One pull-up, then tap your face on the bar tablet.', 'bad', 4500); }
  }
}
setInterval(tick, 500);
