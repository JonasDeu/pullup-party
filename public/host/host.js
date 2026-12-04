// Host panel: run Revival of the Klimmzug from any phone. PIN protected (HOST_PIN in .env,
// default 666). Every button is one host command (server/host.js); the screens follow by
// themselves. Tabs: Now (status, big moments, run of show, voting), Guests, Photos, Settings,
// Lights & house, Setup (screens, dry run, reset).
import { connect } from '/shared/net.js';
import { $, h, byId, fmt, fmtClock, fmtHang } from '/shared/util.js';
import { newestPhotos, missionName, doors } from '/shared/photos.js';
import { bossPhase, FORMS, krampusImage } from '/shared/boss.js';

// ---------- small helpers ----------

const store = {
  get(k, d = null) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch { /* private mode: works for this visit */ } },
};
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const day = (t) => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'numeric' });
const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
const fmtM = (m) => (m < 10 ? m.toFixed(1) : fmt(m));
function until(at, now) {
  const m = Math.round((at - now) / 60000);
  if (m < 1) return 'in less than a minute';
  if (m < 60) return `in ${m} min`;
  if (m < 24 * 60) return `in ${Math.floor(m / 60)} h ${m % 60} min`;
  return `on ${day(at)}`;
}
const BOSS_ON = ['countdown', 'running', 'paused'];

// ---------- connection ----------

const app = $('#app');
let pin = store.get('vdop-host-pin', '');
let authed = false;
let state = null;
let P = {};
let lights = null;
let house = null;
let shows = [];
let haEntities = null;
let houseCheck = null;
let flatEl = null;
const TABS = [['now', 'Now'], ['guests', 'Guests'], ['photos', 'Photos'], ['settings', 'Settings'], ['house', 'Lights & house'], ['setup', 'Setup']];
let tab = store.get('vdop-host-tab', 'now');
if (!TABS.some(([id]) => id === tab)) tab = 'now';

const net = connect('host', { onOpen, onState, onMsg, onLights });
function cmd(c, args = {}) {
  if (!net.send({ t: 'host', cmd: c, args })) flash('Not connected to the party PC. Try again in a moment.', true);
}

function onOpen() { if (pin) net.send({ t: 'auth', pin }); }

const OK_TEXT = {
  setting: 'Saved.', player_upd: 'Saved.', ha_connect: 'Home Assistant connected. Token saved.',
  reset_all: 'Everything reset. The old log is archived.', photos_delete: 'All photos deleted.',
  sim_start: 'Dry run started.', sim_stop: 'Dry run stopped.', sim_clear: 'Dry run removed.',
  snap_show: 'On the TV now.', snap_del: 'Photo deleted.', player_del: 'Guest deleted.',
  light_test: 'Playing…', identify: 'Done blinking.', notify_test: 'Sent.',
  alert_test: 'Red alert on every screen.', announce: 'Sent to every screen.',
  intro: 'The intro is playing.', raid_start: 'Red alert, then Everybody Up!', boss_start: 'Krampus is coming.',
  energy: 'Red alert, then the energy shots call.', awards: 'Red alert, then the awards.', credits: 'Credits rolling.',
  sack: 'Into the sack.', adjust: 'Corrected.', away: 'Done.', cam_shots: 'Saved.',
};
let houseSaving = false;

function onMsg(m) {
  switch (m.type) {
    case 'auth': {
      const was = authed;
      authed = m.ok;
      if (m.ok) {
        flashEl?.remove();
        store.set('vdop-host-pin', pin);
        cmd('house_get');
        if (!was) renderAll();
      } else {
        if (pin) flash('Wrong PIN.', true);
        pin = '';
        store.set('vdop-host-pin', null);
        renderAll();
      }
      break;
    }
    case 'house':
      house = m.house;
      shows = m.shows ?? [];
      if (houseSaving) { houseSaving = false; flash('Saved.'); }
      if (tab === 'house') renderTab();
      break;
    case 'ha_entities':
      // Nothing found: keep the typed fields instead of empty lists.
      if (!m.lights?.length && !m.switches?.length) { flash('Home Assistant sent no lights or switches.', true); break; }
      haEntities = m;
      flash(`Found ${m.lights?.length ?? 0} lights and ${m.switches?.length ?? 0} switches.`);
      if (tab === 'house') renderTab();
      break;
    case 'house_check':
      houseCheck = m;
      if (tab === 'house') renderTab();
      break;
    case 'host_ok':
      if (m.cmd === 'ha_connect') { cmd('house_check'); if (tab === 'house') renderTab(); }
      if (m.cmd === 'ha_check') {
        const x = m.ha ?? {};
        flash(x.status === 'live' ? 'Home Assistant answers.' : `Home Assistant: ${x.status ?? '?'}${x.lastError ? ` (${x.lastError})` : ''}`, x.status !== 'live');
        break;
      }
      flash(OK_TEXT[m.cmd] ?? 'Done.');
      break;
    case 'error':
      flash(m.message, true);
      break;
    default:
  }
}

function onState(s) {
  const first = !state;
  state = s;
  P = byId(s);
  if (!authed) { if (first) renderAll(); return; }
  if (first || !$('#tab')) { renderAll(); return; }
  runUpdaters();
  updateHeader();
}

function onLights(l) {
  lights = l;
  updateFlat();
}

// ---------- live parts ----------

// Everything that changes is an updater: it runs on every state and once a second. A block
// rebuilds only when its key changes (so a half-confirmed button survives the clock ticking);
// a ticker only rewrites its text. Both drop out once their element left the page.
let updaters = [];
function runUpdaters() {
  const list = updaters;
  updaters = [];
  const keep = list.filter((u) => {
    try { return u() !== false; } catch (err) { console.error('[host]', err); return true; }
  });
  updaters = keep.concat(updaters); // the ones created while running stay too
}
const live = (fn) => { updaters.push(fn); };

function block(el, keyFn, build) {
  let key;
  let seen = false;
  const u = () => {
    if (el.isConnected) seen = true;
    else if (seen) return false;
    const k = keyFn();
    if (k !== key) {
      key = k;
      el.replaceChildren(...[build()].flat());
    }
    return true;
  };
  u();
  updaters.push(u);
  return el;
}

function ticker(fn, tag = 'span.num') {
  const el = h(tag);
  let seen = false;
  const u = () => {
    if (el.isConnected) seen = true;
    else if (seen) return false;
    const v = fn();
    if (el.textContent !== v) el.textContent = v;
    return true;
  };
  u();
  updaters.push(u);
  return el;
}

setInterval(() => { if (authed && state) runUpdaters(); }, 1000);

// ---------- building blocks ----------

// A section that folds away (remembered per phone).
function card(id, title, ...kids) {
  const key = `vdop-host-card-${id}`;
  const d = h('details.card.panel', { open: store.get(key) !== '0' }, h('summary', h('h2', title)), h('div.card-body', ...kids));
  d.addEventListener('toggle', () => store.set(key, d.open ? '1' : '0'));
  return d;
}

function btn(label, onclick, cls = '') {
  return h(`button.btn${cls ? `.${cls}` : ''}`, { type: 'button', onclick }, label);
}

// Two taps for anything big: the button, then "Yes". The question may be a function (read when asked).
function confirmBtn(label, action, cls = 'btn-red', question = 'Sure?') {
  const wrap = h('span.confirm');
  let timer = null;
  const reset = () => { clearTimeout(timer); wrap.classList.remove('asking'); wrap.replaceChildren(btn(label, ask, cls)); };
  const ask = () => {
    wrap.classList.add('asking');
    const q = typeof question === 'function' ? question() : question;
    wrap.replaceChildren(h('span.q', q), btn('Yes', () => { reset(); action(); }, 'btn-red'), btn('No', reset, 'btn-ghost'));
    timer = setTimeout(reset, 8000);
  };
  reset();
  return wrap;
}

// For things that cannot be undone: type a word first.
function typedConfirm(label, word, action, cls = 'btn-red', what = '') {
  const wrap = h('span.confirm.typed');
  const reset = () => { wrap.classList.remove('asking'); wrap.replaceChildren(btn(label, ask, cls)); };
  const ask = () => {
    const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', placeholder: word, 'aria-label': `Type ${word} to confirm` });
    input.spellcheck = false;
    const go = () => {
      if (input.value.trim().toUpperCase() !== word) return flash(`Type ${word} to confirm.`, true);
      reset();
      action();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    wrap.classList.add('asking');
    wrap.replaceChildren(h('span.q', what || `Type ${word}:`), input, btn(label, go, 'btn-red'), btn('Cancel', reset, 'btn-ghost'));
    setTimeout(() => input.focus(), 30);
  };
  reset();
  return wrap;
}

function field(label, input) {
  return h('div.field', h('label', label), input);
}

function headChip(p, extra = null) {
  return h('span.hchip', { style: { '--c': p.color } }, h('img.head', { src: p.head || '', alt: '' }), h('span.hn', p.name), extra);
}

function gearIcons(p) {
  const G = Object.fromEntries((state.gear ?? []).map((g) => [g.id, g]));
  return (p.gear ?? []).map((id) => G[id]).filter(Boolean).map((g) => h('span.gi', { title: g.name, 'aria-label': g.name }, g.icon));
}

let flashEl = null;
function flash(text, err = false) {
  flashEl?.remove();
  flashEl = h(`div.flash${err ? '.err' : ''}`, { role: err ? 'alert' : 'status' }, text);
  document.body.append(flashEl);
  const mine = flashEl;
  setTimeout(() => mine.remove(), err ? 5000 : 1800);
}

// ---------- shell ----------

function renderAll() {
  if (!authed) return renderLogin();
  if (!state) { app.replaceChildren(h('p.note.center', 'Connecting to the party PC…')); return; }
  app.replaceChildren(
    h('header.hd',
      h('div.hd-title', h('img.hd-k', { src: krampusImage(1), alt: '' }),
        h('div', h('div.t-spice', 'Host'), h('div.hd-sub', state.party?.name ?? 'Pull-up party'))),
      h('div.pills#pills')),
    h('div.tabbar', h('nav.tabs', { role: 'tablist', 'aria-label': 'Host panel' }, TABS.map(([id, label]) => h(`button${tab === id ? '.on' : ''}`, {
      type: 'button', role: 'tab', 'aria-selected': String(tab === id), 'data-tab': id, onclick: () => setTab(id),
    }, label)))),
    h('main#tab'),
  );
  updateHeader();
  renderTab();
}

function renderLogin() {
  const input = h('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', placeholder: 'PIN', 'aria-label': 'Host PIN' });
  const go = () => {
    pin = input.value.trim();
    if (!pin) return flash('Enter the PIN.', true);
    if (!net.send({ t: 'auth', pin })) flash('Not connected to the party PC yet.', true);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  app.replaceChildren(h('div.login',
    h('img.login-k', { src: krampusImage(1), alt: '' }),
    h('div.t-spice', 'Host panel'),
    h('div.login-sub', state?.party?.name ?? 'Revival of the Klimmzug'),
    h('p.note', 'Enter the host PIN. It is HOST_PIN in the .env file on the party PC (default 666).'),
    input,
    h('button.btn.btn-fire', { type: 'button', onclick: go }, 'Enter')));
  setTimeout(() => input.focus(), 50);
}

function setTab(id) {
  tab = id;
  store.set('vdop-host-tab', id);
  for (const b of document.querySelectorAll('.tabs button')) {
    const on = b.dataset.tab === id;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  }
  renderTab();
  window.scrollTo({ top: 0 });
}

function renderTab() {
  const box = $('#tab');
  if (!box || !state) return;
  updaters = [];
  flatEl = null;
  const build = { now: tabNow, guests: tabGuests, photos: tabPhotos, settings: tabSettings, house: tabHouse, setup: tabSetup }[tab] ?? tabNow;
  box.replaceChildren(build());
  runUpdaters();
}

function updateHeader() {
  const pills = $('#pills');
  if (!pills || !state) return;
  const s = state;
  const ha = s.house.ha;
  const simData = s.players.some((p) => p.sim);
  pills.replaceChildren(
    h(`span.pill.${{ on: 'ok', over: 'bad' }[s.phase] ?? 'info'}`, { pre: 'Before the intro', on: 'Night on', over: 'The end' }[s.phase] ?? s.phase),
    h('span.pill.info', `${plural(s.players.length, 'guest')} · ${fmt(s.totals.reps)} pull-ups`),
    h(`span.pill.${ha.status === 'live' ? 'ok' : ha.status === 'mock' ? 'warn' : 'bad'}`, { title: 'Home Assistant' }, ha.status === 'mock' ? 'HA: off' : `HA: ${ha.status}`),
    !s.house.fxEnabled ? h('span.pill.info', 'Lights: preview')
      : ha.status === 'live' ? h('span.pill.ok', 'Lights: real') : h('span.pill.warn', 'Lights: wait for HA'),
    s.house.sim.running ? h('span.pill.sim', 'Dry run running') : simData ? h('span.pill.warn', 'Dry run data') : null,
  );
}

// ---------- Now ----------

function tabNow() {
  return h('div.grid2', statusCard(), actionsCard(), planCard(), votingCard(), feedCard());
}

function statusCard() {
  const score = block(h('div.block.score'), () => {
    const s = state;
    return JSON.stringify([s.totals, s.climb?.reps, s.live.run?.pid, s.live.run?.count, s.phase]);
  }, () => {
    const s = state;
    const c = s.climb;
    return [
      h('div.score-main', h('b.num', fmt(s.totals.reps)), h('span', ' pull-ups tonight')),
      c ? h('div.sub', `⛰ ${fmtM(c.meters)} m climbed`, c.prev ? ` · past ${c.prev.name}` : '',
        c.next ? [' · next: ', h('b.t-gold', c.next.name), ` in ${plural(c.toGo, 'pull-up')}`] : ' · the top!') : null,
      h('div.sub', s.totals.players ? `${s.totals.present} of ${plural(s.totals.players, 'guest')} here` : 'Nobody checked in yet',
        s.live.run ? ` · on the bar: ${P[s.live.run.pid]?.name ?? '?'} ×${s.live.run.count}` : ' · the bar is free'),
      s.phase === 'over' ? h('div.sub', h('b.st-naughty', 'The night is over.'), ` Official count: ${fmt(s.totals.official ?? s.totals.reps)}.`) : null,
    ];
  });

  const naughty = block(h('div.block'), () => {
    const n = state.naughty;
    return JSON.stringify([n.on, n.startedAt, n.pausedAt, n.niceMin, n.sack, n.watch]);
  }, () => {
    const n = state.naughty;
    const sack = n.sack.map((pid) => P[pid]).filter(Boolean);
    const watch = n.watch.map((pid) => P[pid]).filter(Boolean);
    return [
      h('div.row-between',
        h('div', h('b.lbl', 'Naughty List'),
          h('div.sub', n.on ? `On: one pull-up every ${n.niceMin} min, or into Krampus' sack.`
            : n.startedAt ? `Paused since ${clock(n.pausedAt)}. Nobody's clock runs.` : 'Not started. It starts with the intro.')),
        n.on ? confirmBtn('Pause', () => cmd('clock', { on: false }), 'btn-ghost', "Pause everyone's clock?")
          : btn(n.startedAt ? 'Resume' : 'Start now', () => cmd('clock', { on: true }), 'btn-lime')),
      sack.length
        ? h('div.heads', h('span.sub', `In the sack (${sack.length}):`), sack.map((p) => headChip(p, ticker(() => fmtClock(net.now() - p.inSack), 'small.num'))))
        : n.startedAt ? h('div.sub', 'Nobody in the sack.') : null,
      watch.length
        ? h('div.heads', h('span.sub', 'Due soon:'), watch.map((p) => headChip(p, ticker(() => (P[p.id]?.dueAt ? fmtClock(P[p.id].dueAt - net.now()) : ''), 'small.num'))))
        : null,
    ];
  });

  const raid = block(h('div.block'), () => {
    const r = state.raid;
    return JSON.stringify([r.current, r.last?.id, r.last?.result, r.count, r.won]);
  }, () => {
    const r = state.raid;
    const c = r.current;
    if (c) {
      const missing = c.need.filter((pid) => !c.done.includes(pid)).map((pid) => P[pid]).filter(Boolean);
      return [
        h('div.row-between',
          h('div', h('b.lbl.st-naughty', 'Everybody Up! is on'),
            h('div.sub', `${c.done.length} of ${c.need.length} done · `, ticker(() => `${fmtClock(c.endAt - net.now())} left`))),
          confirmBtn('Stop', () => cmd('raid_stop'), 'btn-ghost', 'Stop it? Nobody goes in the sack.')),
        h('div.meter.gold', h('i', { style: { width: `${(100 * c.done.length) / Math.max(1, c.need.length)}%` } })),
        missing.length ? h('div.heads', h('span.sub', 'Still to pull:'), missing.map((p) => headChip(p))) : null,
      ];
    }
    return h('div.row-between',
      h('div', h('b.lbl', 'Everybody Up!'),
        h('div.sub', r.last ? `Last one ${raidResult(r.last)} · ${r.won} of ${r.count} won tonight.` : 'None yet. They start by themselves (run of show).')),
      confirmBtn('Start now', () => cmd('raid_start'), 'btn-fire', 'Everybody up, now?'));
  });

  const boss = h('div.block', bossInfo(), bossControls());

  const hang = block(h('div.block'), () => JSON.stringify([state.hangs?.open, state.hangs?.live, (state.hangs?.board ?? []).slice(0, 3)]), () => {
    const hg = state.hangs ?? {};
    const live = hg.live && P[hg.live.pid] ? hg.live : null;
    const top = (hg.board ?? []).filter((x) => P[x.pid]).slice(0, 3);
    return h('div.row-between',
      h('div', h('b.lbl', '✊ Dead hang'),
        h('div.sub', live ? [`${P[live.pid].name} is hanging · `, ticker(() => fmtHang(net.now() - live.startAt, true))]
          : hg.open ? (top.length ? top.map((x, i) => `${i + 1}. ${P[x.pid].name} ${fmtHang(x.ms)}`).join(' · ') : 'Open. Nobody has tried yet.')
            : 'Opens with its step of the run of show. The bar tablet times it.')),
      live ? confirmBtn('Cancel hang', () => cmd('hang_cancel'), 'btn-ghost', 'Cancel it? It does not count.') : null);
  });

  const night = block(h('div.pills'), () => JSON.stringify([state.votes.open, state.votes.voters, state.gameOver]), () => [
    state.votes.open ? h('span.pill.ok', `Voting open · ${plural(state.votes.voters, 'guest')} voted`) : h('span.pill.info', 'Voting closed'),
    state.gameOver ? h('span.pill.bad', 'The end: the count is frozen') : null,
  ]);

  return card('status', 'Right now', score, naughty, raid, boss, hang, night);
}

function raidResult(last) {
  if (last.result === 'won') return `was won${last.tookMs != null ? ` in ${fmtClock(last.tookMs)}` : ''}`;
  if (last.result === 'lost') return `was lost: ${plural(last.missed.length, 'guest')} into the sack`;
  return 'was stopped';
}

function bossInfo() {
  return block(h('div.bossinfo'), () => {
    const b = state.boss;
    return JSON.stringify([b.status, b.hp, b.damage, b.ko, b.startAt, b.durMs, b.nextHp, b.history.length, state.settings.bossHp, state.settings.bossMin]);
  }, () => {
    const b = state.boss;
    const title = (t, sub) => h('div', h('b.lbl', t), sub ? h('div.sub', sub) : null);
    if (b.status === 'idle') {
      const last = b.history.at(-1);
      return title('Power Hour vs Krampus', `Not started. Krampus would get ${fmt(b.nextHp)} HP (${state.settings.bossHp > 0 ? 'fixed in Settings' : 'from the guests here'}), ${state.settings.bossMin} min.${last ? ` Last one: ${last.result === 'won' ? 'K.O.' : 'he escaped'} (${fmt(last.damage)} hits).` : ''}`);
    }
    if (b.status === 'countdown') {
      return [title('Krampus is coming', `${fmt(b.hp)} HP · ${+(b.durMs / 60000).toFixed(1)} min`),
        h('div.big-time', ticker(() => fmtClock(b.startAt - net.now())))];
    }
    if (b.status === 'ended') {
      if (b.ko) return title('Krampus is down! K.O.', `${fmt(b.damage)} hits (he had ${fmt(b.hp)} HP).`);
      if (!b.damage) return title('Power Hour cancelled', 'It never started.');
      return title('Krampus escaped', `${fmt(b.damage)} hits of ${fmt(b.hp)} HP. Then: Everybody Up!`);
    }
    const form = FORMS[bossPhase(b)];
    const left = () => (b.status === 'paused' ? state.boss.remainingMs : state.boss.remainingMs - (net.now() - state.now));
    return [
      h('div.row-between',
        h('div', h('b.lbl', { style: { color: form.color } }, b.ko ? 'K.O.! Bonus stage' : form.name),
          h('div.sub', b.ko ? `${fmt(b.damage)} hits: the world records are next.` : `${fmt(b.hpLeft)} of ${fmt(b.hp)} HP left · ${fmt(b.damage)} hits`)),
        h('div.big-time', ticker(() => fmtClock(left())), b.status === 'paused' ? h('small', ' paused') : null)),
      h('div.meter.hp', h('i', { style: { width: `${b.ko ? 100 : (100 * b.damage) / Math.max(1, b.hp)}%` } })),
    ];
  });
}

function bossControls() {
  return block(h('div.btns'), () => JSON.stringify([state.boss.status, state.boss.ko]), () => {
    const b = state.boss;
    const start = (label, cls) => confirmBtn(label, () => cmd('boss_start'), cls, () =>
      `Start now? ${state.settings.bossCountdownSec} s countdown, then ${state.settings.bossMin} min.${state.raid.current ? ' It stops Everybody Up!' : ''}`);
    switch (b.status) {
      case 'idle': return start('Start the Power Hour', 'btn-fire');
      case 'countdown': return confirmBtn('Cancel', () => cmd('boss_stop'), 'btn-ghost', 'Cancel the Power Hour?');
      case 'running': return [btn('Pause', () => cmd('boss_pause')),
        confirmBtn('Stop', () => cmd('boss_stop'), 'btn-red', b.ko ? 'End the bonus stage now?' : 'Stop now? Krampus escapes, Everybody Up! follows.')];
      case 'paused': return [btn('Resume', () => cmd('boss_resume'), 'btn-lime'),
        confirmBtn('Stop', () => cmd('boss_stop'), 'btn-red', b.ko ? 'End the bonus stage now?' : 'Stop now? Krampus escapes, Everybody Up! follows.')];
      case 'ended': return [start('Start another', 'btn-fire'),
        confirmBtn('Clear the result', () => cmd('boss_reset'), 'btn-ghost', 'Clear the result from the screens?')];
      default: return null;
    }
  });
}

const VIEWS = [[null, 'Automatic'], ['naughty', 'Naughty List'], ['doors', 'Advent calendar'], ['hangs', 'Dead hang board'], ['photos', 'Photo wall'], ['boss', 'Power Hour'], ['join', 'Join QR']];
let tvPick; // the button just pressed, until the server's state confirms it

function actionsCard() {
  const ann = h('input', { type: 'text', maxLength: 80, placeholder: 'FOOD IS READY', enterKeyHint: 'send', 'aria-label': 'Announcement' });
  const send = () => {
    const t = ann.value.trim();
    if (!t) return flash('Type something first.', true);
    cmd('announce', { text: t.toUpperCase() });
    ann.value = '';
  };
  ann.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  const toggles = block(h('div.big-acts'), () => JSON.stringify([state.votes.open, state.gameOver]), () => [
    state.votes.open ? confirmBtn('Close voting', () => cmd('votes_open', { open: false }), 'btn-ghost', 'Close voting?')
      : confirmBtn('Open voting', () => cmd('votes_open', { open: true }), 'btn-lime', 'Open voting on every phone?'),
    state.gameOver ? confirmBtn('Undo the end', () => cmd('game_over', { on: false }), 'btn-ghost', 'Back to the night?')
      : confirmBtn('End the night', () => cmd('game_over', { on: true }), 'btn-red', 'End now? The count freezes.'),
  ]);
  // The server remembers the pick (state.house.view), so every host phone shows the same one.
  const pick = () => (tvPick !== undefined ? tvPick : state.house?.view ?? null);
  const views = block(h('div.seg', { role: 'group', 'aria-label': 'What the TV shows' }), () => String(pick()), () => VIEWS.map(([what, label]) => h(`button${pick() === what ? '.on' : ''}`, {
    type: 'button', 'aria-pressed': String(pick() === what), onclick: () => { tvPick = what; cmd('show', { what }); setTimeout(() => { tvPick = undefined; }, 1500); },
  }, label)));
  return card('actions', 'Big moments',
    h('p.note', 'Every one starts with the red alert on all screens. Most also run by themselves at their time (run of show).'),
    h('div.big-acts',
      confirmBtn('Intro', () => cmd('intro'), 'btn-fire', 'Play the intro? It starts the Naughty List.'),
      confirmBtn('Everybody Up!', () => cmd('raid_start'), 'btn-fire', 'Everybody up, now?'),
      confirmBtn('Power Hour', () => cmd('boss_start'), 'btn-fire', 'Krampus, now?'),
      confirmBtn('Energy shots', () => cmd('energy'), 'btn-gold', 'Call everyone for energy shots?'),
      confirmBtn('Krampus Awards', () => cmd('awards'), 'btn-gold', 'Start the awards on the TV?'),
      confirmBtn('Credits', () => cmd('credits'), 'btn-gold', 'Roll the credits?')),
    toggles,
    h('div.inline', field('Announce on every screen', ann), btn('Send', send, 'btn-fire')),
    h('div.field', h('label', 'What the TV shows'), views, h('p.note', 'Automatic lets the TV choose by itself.')),
    h('div.btns', btn('Alert test', () => cmd('alert_test'), 'btn-cyan'), h('span.note', 'Red alert, alarm and voice on every screen.')));
}

function planCard() {
  const date = h('input', { type: 'date', value: state.settings.partyDate, 'aria-label': 'Party date' });
  date.addEventListener('change', () => { if (date.value) cmd('setting', { key: 'partyDate', value: date.value }); });
  live(() => { if (document.activeElement !== date) date.value = state.settings.partyDate; });
  const rows = block(h('div.plist'), () => JSON.stringify([state.plan, state.settings.partyDate]), () => state.plan.map(planRow));
  return card('plan', 'Run of show',
    h('p.note', 'Each step starts by itself at its time on the party date (times after midnight belong to the night). Clear a time to skip that step. Doing a step by hand replaces its timed run.'),
    h('div.inline', field('Party date', date)),
    rows);
}

function planRow(st) {
  const time = h('input.time', { type: 'time', value: state.settings[st.key] || '', 'aria-label': `Time: ${st.name}` });
  time.addEventListener('change', () => cmd('setting', { key: st.key, value: time.value }));
  return h(`div.planrow${st.done ? '.done' : ''}${st.raid ? '.raid' : ''}`,
    h('div.plan-main', h('b', `${st.done ? '✔ ' : ''}${st.name}`), ticker(() => planStatus(st), 'div.sub')),
    h('div.btns', time,
      st.done ? confirmBtn('Undo', () => cmd('plan_undo', { step: st.id }), 'btn-ghost', 'Undo? It runs again at its time.')
        : st.at ? confirmBtn('Skip', () => cmd('plan_skip', { step: st.id }), 'btn-ghost', 'Skip this step?') : null,
      confirmBtn('Run now', () => cmd('plan_run', { step: st.id }), st.raid ? 'btn-fire' : 'btn-gold', 'Now?')));
}

function planStatus(st) {
  const now = net.now();
  if (!st.at) return 'Off: no time set';
  const t = clock(st.at);
  if (st.done) return `${t} · ${{ auto: 'done on time', now: 'done by hand', manual: 'done by hand', skip: 'skipped' }[st.how] ?? 'done'}`;
  if (st.at > now) return `${t} · ${until(st.at, now)}`;
  if (st.raid && BOSS_ON.includes(state.boss.status)) return `${t} · waits for the Power Hour to end`;
  return now - st.at < 20 * 60000 ? `${t} · starting…` : `${t} · missed (run it by hand if you want it)`;
}

function votingCard() {
  const controls = block(h('div.row-between'), () => JSON.stringify([state.votes.open, state.votes.voters]), () => [
    h('div.sub', state.votes.open ? h('b.st-nice', `Voting is open · ${plural(state.votes.voters, 'guest')} voted`)
      : `Voting is closed${state.votes.voters ? ` · ${plural(state.votes.voters, 'guest')} voted` : ''}.`),
    state.votes.open ? confirmBtn('Close voting', () => cmd('votes_open', { open: false }), 'btn-ghost', 'Close voting?')
      : confirmBtn('Open voting', () => cmd('votes_open', { open: true }), 'btn-lime', 'Open voting on every phone?'),
  ]);
  const tally = block(h('div.tallies'), () => JSON.stringify([state.votes, state.photos.list.length]), () => {
    const v = state.votes;
    const photoLabel = (sid) => {
      const x = state.photos.list.find((y) => y.sid === sid);
      return x ? `${missionName(state, x.mission)} by ${P[x.pid]?.name ?? '?'}` : 'a deleted photo';
    };
    return [
      ...v.categories.map((c) => {
        const counts = new Map();
        for (const target of Object.values(v.ballots?.[c.id] ?? {})) counts.set(target, (counts.get(target) ?? 0) + 1);
        const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
        const label = (id) => (c.id === 'photo' ? photoLabel(id) : P[id]?.name ?? '?');
        return h('div.tally', h('b', c.name), h('span.sub', top.length ? top.map(([id, n]) => `${label(id)} (${n})`).join(' · ') : 'no votes yet'));
      }),
      v.finalists.length ? null : h('p.note', 'Photo of the night: when voting opens, the most liked photos become the finalists (needs at least 2 photos).'),
    ];
  });
  return card('voting', 'Voting & the Krampus Awards', controls, tally,
    h('p.note', 'The awards count the night (most pull-ups, biggest set, Power Hour MVP, Iron grip for the longest dead hang, photo hunter, longest in the sack, never naughty) plus these votes. Starting them closes voting.'),
    h('div.btns', confirmBtn('The Krampus Awards', () => cmd('awards'), 'btn-gold', 'Start the awards on the TV?')));
}

function feedCard() {
  const list = block(h('div.feed'), () => JSON.stringify(state.feed.map((f) => f.t)), () => (state.feed.length
    ? state.feed.slice(-10).reverse().map((f) => h('div.feed-item', h('span.num.t-dim', clock(f.t)), ' ', f.text))
    : h('p.note', 'Nothing yet.')));
  return card('feed', 'Ticker', list);
}

// ---------- Guests ----------

let guestSort = store.get('vdop-host-sort', 'status');
const openGuests = new Set();
const STATUS_ORDER = { naughty: 0, warn: 1, nice: 2, idle: 3, elf: 4, away: 5 };

function sortGuests(list) {
  return list.slice().sort((a, b) => {
    if (guestSort === 'name') return a.name.localeCompare(b.name);
    if (guestSort === 'total') return b.total - a.total || a.name.localeCompare(b.name);
    return ((STATUS_ORDER[a.status] ?? 5) - (STATUS_ORDER[b.status] ?? 5))
      || (a.status === 'naughty' ? a.inSack - b.inSack : 0)
      || ((a.dueAt ?? Infinity) - (b.dueAt ?? Infinity))
      || a.name.localeCompare(b.name);
  });
}

// What the Naughty List says about one guest, right now.
function guestStatus(p, now) {
  const n = state.naughty;
  if (p.away) return { cls: 'away', text: 'Gone home' };
  if (p.role === 'elf') return { cls: 'elf', text: '🧝 Elf · safe' };
  if (p.inSack != null) return { cls: 'naughty', text: `In the sack ${fmtClock(now - p.inSack)}` };
  if (!n.on) {
    if (n.startedAt && n.pausedAt && p.dueAt) return { cls: 'idle', text: `Paused · ${fmtClock(p.dueAt - n.pausedAt)} left` };
    return { cls: 'idle', text: n.startedAt ? 'Clock paused' : 'Clock not started' };
  }
  if (!p.dueAt) return { cls: 'idle', text: '–' };
  const left = p.dueAt - now;
  if (left <= 0) return { cls: 'naughty', text: 'Due now!' };
  const warn = left <= n.warnMin * 60000;
  return { cls: warn ? 'warn' : 'nice', text: `${warn ? 'Due in' : 'Nice'} ${fmtClock(left)}` };
}

function tabGuests() {
  const summary = block(h('p.note'), () => JSON.stringify([state.totals, state.naughty.sack.length]),
    () => `${plural(state.totals.players, 'guest')} · ${state.totals.present} here · ${state.naughty.sack.length} in the sack. Tap a guest for corrections, elf or pulling, outfit, dead hangs, gone home or the sack.`);
  const sort = h('select', { 'aria-label': 'Sort guests' }, [['status', 'Naughty List first'], ['name', 'By name'], ['total', 'Most pull-ups']]
    .map(([v, l]) => h('option', { value: v, selected: v === guestSort }, l)));
  const list = h('div.glist');
  const empty = h('p.note', 'Nobody checked in yet.');
  const rows = new Map();
  let order = '';
  const sync = () => {
    const players = sortGuests(state.players);
    const ids = new Set(players.map((p) => p.id));
    for (const [pid, r] of rows) if (!ids.has(pid)) { r.el.remove(); rows.delete(pid); openGuests.delete(pid); }
    for (const p of players) {
      if (!rows.has(p.id)) rows.set(p.id, guestRow(p.id));
      rows.get(p.id).update();
    }
    // Rows stay put while a guest is open, so nothing moves under a finger.
    const k = players.map((p) => p.id).join();
    if (k !== order && !openGuests.size) {
      order = k;
      list.replaceChildren(...players.map((p) => rows.get(p.id).el));
    } else {
      for (const p of players) if (!rows.get(p.id).el.isConnected) list.append(rows.get(p.id).el);
    }
    empty.hidden = players.length > 0;
  };
  sort.addEventListener('change', () => { guestSort = sort.value; store.set('vdop-host-sort', guestSort); order = ''; sync(); });
  openGuests.clear();
  live(sync);
  return card('guests', 'Guests', summary, h('div.inline', field('Order', sort)), empty, list,
    h('p.note', 'Corrections (+/−) count toward the totals, not toward sets or best sets.'));
}

function guestRow(pid) {
  const sum = h('button.gsum', { type: 'button', 'aria-expanded': 'false' });
  const stat = h('span.gstat');
  const edit = h('div.gedit', { hidden: true });
  const el = h('div.grow', sum, edit);
  let key = '';
  sum.addEventListener('click', () => {
    const open = edit.hidden;
    edit.hidden = !open;
    sum.setAttribute('aria-expanded', String(open));
    el.classList.toggle('open', open);
    if (open) { openGuests.add(pid); edit.replaceChildren(guestEditor(pid)); } else { openGuests.delete(pid); edit.replaceChildren(); }
  });
  const update = () => {
    const p = P[pid];
    if (!p) return;
    const k = JSON.stringify([p.name, p.color, p.head, p.gear, p.role, p.total, p.best, p.sim]);
    if (k !== key) {
      key = k;
      sum.replaceChildren(
        h('img.head', { src: p.head || '', alt: '' }),
        h('span.gmain',
          h('span.gname', { style: { color: p.color } }, p.name, p.role === 'elf' ? ' 🧝' : '', p.sim ? h('small.t-dim', ' (dry run)') : null),
          h('span.ggear', gearIcons(p))),
        stat,
        h('span.gnum.num', h('b', fmt(p.total)), h('small', `best ${p.best}`)),
        h('span.gchev', { 'aria-hidden': 'true' }, '▾'));
    }
    const st = guestStatus(p, net.now());
    stat.className = `gstat st-${st.cls}`;
    stat.textContent = st.text;
  };
  return { el, update };
}

function guestEditor(pid) {
  const p0 = P[pid];
  const name = h('input', { type: 'text', value: p0.name, maxLength: 24, autocomplete: 'off', 'aria-label': 'Name' });
  let color = p0.color;
  const gear = new Set(p0.gear ?? []);
  const swatches = h('div.swatches', { role: 'group', 'aria-label': 'Color' });
  const drawSwatches = () => swatches.replaceChildren(...state.palette.map((c) => h(`button.sw${c === color ? '.on' : ''}`, {
    type: 'button', style: { background: c }, 'aria-label': `Color ${c}`, 'aria-pressed': String(c === color),
    onclick: () => { color = c; drawSwatches(); },
  })));
  drawSwatches();
  const gearBox = h('div.gearpick', { role: 'group', 'aria-label': 'Gear' });
  const drawGear = () => gearBox.replaceChildren(...(state.gear ?? []).map((g) => h(`button.gchip${gear.has(g.id) ? '.on' : ''}`, {
    type: 'button', 'aria-pressed': String(gear.has(g.id)),
    onclick: () => { if (gear.has(g.id)) gear.delete(g.id); else gear.add(g.id); drawGear(); },
  }, h('span', { 'aria-hidden': 'true' }, g.icon), ` ${g.name}`)));
  drawGear();
  const save = () => {
    const n = name.value.trim();
    if (!n) return flash('The name cannot be empty.', true);
    cmd('player_upd', { pid, name: n, color, gear: [...gear] });
  };
  const delta = h('input', { type: 'number', step: 1, placeholder: '10 or -3', 'aria-label': 'Correction' });
  const applyDelta = () => {
    const d = Math.trunc(Number(delta.value));
    if (!d) return flash('Enter a number like 10 or -3.', true);
    cmd('adjust', { pid, delta: d });
    delta.value = '';
  };
  delta.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyDelta(); });
  const quick = block(h('div.btns'), () => { const p = P[pid]; return JSON.stringify([p?.away, p?.inSack, state.naughty.on]); }, () => {
    const p = P[pid];
    if (!p) return null;
    return [
      btn('+1', () => cmd('adjust', { pid, delta: 1 }), 'btn-lime'),
      btn('−1', () => cmd('adjust', { pid, delta: -1 })),
      p.away ? btn('Back at the party', () => cmd('away', { pid, on: false }), 'btn-cyan')
        : confirmBtn('Gone home', () => cmd('away', { pid, on: true }), 'btn-ghost', 'Mark as gone home?'),
      state.naughty.on && !p.away && p.inSack == null
        ? confirmBtn('Into the sack', () => cmd('sack', { pid }), 'btn-red', `${p.name} to Krampus?`) : null,
    ];
  });
  // Pulling or elf (no pull-ups, safe from the sack): switches right away.
  const role = block(h('div.btns'), () => P[pid]?.role ?? 'puller', () => [['puller', '💪 Pulling'], ['elf', '🧝 Elf']].map(([r, label]) => {
    const on = (P[pid]?.role ?? 'puller') === r;
    return btn(label, () => { if (!on) cmd('player_upd', { pid, role: r }); }, on ? 'btn-lime' : 'btn-ghost');
  }));
  // Their dead hangs: a host can take back a wrong one (a STOP pressed far too late).
  const hangs = block(h('div.heads'), () => JSON.stringify((state.hangs?.list ?? []).filter((x) => x.pid === pid)), () => {
    const list = (state.hangs?.list ?? []).filter((x) => x.pid === pid).sort((a, b) => b.ms - a.ms);
    if (!list.length) return h('span.sub', 'No dead hang yet.');
    return list.map((x) => confirmBtn(`✊ ${fmtHang(x.ms)} ✕`, () => cmd('hang_del', { hid: x.hid }), 'btn-ghost', `Delete the ${fmtHang(x.ms)} hang?`));
  });
  return h('div.gedit-in',
    quick,
    h('div.inline', field('Correct the count', delta), btn('Apply', applyDelta, 'btn-cyan')),
    h('div.field', h('label', 'Tonight'), role),
    field('Name', name),
    h('div.field', h('label', 'Color (also the bar lamp)'), swatches),
    h('div.field', h('label', 'Outfit (drawn on their fighter)'), gearBox),
    h('div.btns', btn('Save name, color & outfit', save, 'btn-fire')),
    h('div.field', h('label', 'Dead hangs'), hangs),
    h('div.btns.danger', typedConfirm('Delete guest', 'DELETE', () => cmd('player_del', { pid }), 'btn-red', `Removes ${p0.name} and all their pull-ups. Type DELETE:`)));
}

// ---------- Photos ----------

function tabPhotos() {
  return h('div.grid2', doorsCard(), photosCard());
}

function doorsCard() {
  const summary = block(h('p.note'), () => String(state.photos.opened),
    () => `${state.photos.opened} of ${doors(state).length} doors open. The first photo for a mission opens its door on the TV.`);
  const grid = block(h('div.doors'), () => JSON.stringify(doors(state).map((d) => [d.id, d.count, d.opener?.sid])), () => doors(state).map((d) => h(`div.door${d.opener ? '.open' : ''}`, { title: d.hint },
    d.opener ? h('img', { src: d.opener.thumb, alt: '', loading: 'lazy' }) : null,
    h('span.door-n.num', String(d.door)),
    h('span.door-name', d.name),
    h('span.door-c', d.count ? plural(d.count, 'photo') : 'closed'))));
  return card('doors', 'Advent calendar', summary, grid);
}

function photosCard() {
  const summary = block(h('p.note'), () => JSON.stringify([state.photos.list.length, state.photos.list.filter((x) => x.cam).length]), () => {
    const all = state.photos.list;
    const cam = all.filter((x) => x.cam).length;
    return all.length ? `${plural(all.length, 'photo')}${cam ? ` (${cam} from the bar cam)` : ''}, newest first. Delete anything that should not be on the TV.`
      : 'No photos yet. Guests post them from their phones (the advent calendar missions).';
  });
  const shots = h('input', { type: 'checkbox', checked: state.house.cam?.shots !== false });
  shots.addEventListener('change', () => cmd('cam_shots', { on: shots.checked }));
  live(() => { if (document.activeElement !== shots) shots.checked = state.house.cam?.shots !== false; });
  const grid = h('div.photos');
  const tiles = new Map();
  let order = '';
  live(() => {
    const list = newestPhotos(state);
    const ids = new Set(list.map((x) => x.sid));
    for (const [sid, t] of tiles) if (!ids.has(sid)) { t.el.remove(); tiles.delete(sid); }
    for (const x of list) {
      if (!tiles.has(x.sid)) tiles.set(x.sid, photoTile(x));
      tiles.get(x.sid).update(x);
    }
    const k = list.map((x) => x.sid).join();
    if (k !== order) { order = k; grid.replaceChildren(...list.map((x) => tiles.get(x.sid).el)); }
  });
  return card('photos', 'Photos', summary,
    h('label.check', shots, ' The bar cam saves a photo at big moments (best sets, sets of 10, out of the sack)'),
    grid,
    h('div.btns.danger', typedConfirm('Delete all photos', 'DELETE', () => cmd('photos_delete'), 'btn-red', 'Deletes every photo and the check-in faces. Type DELETE:')));
}

function photoTile(x) {
  const likes = h('span.num');
  const door = doors(state).find((d) => d.id === x.mission)?.door;
  const el = h('div.ph',
    h('img', { src: x.thumb, alt: '', loading: 'lazy' }),
    h('div.sub', h('b', `${door && !x.cam ? `${door} · ` : ''}${missionName(state, x.mission)}`), h('br'),
      `${x.cam ? 'bar cam · ' : ''}${P[x.pid]?.name ?? '?'} · ${clock(x.t)} · ❤ `, likes),
    h('div.btns', btn('On TV', () => cmd('snap_show', { sid: x.sid }), 'btn-cyan.sm'), confirmBtn('Delete', () => cmd('snap_del', { sid: x.sid }), 'btn-red.sm', 'Delete?')));
  return { el, update: (y) => { likes.textContent = String(y.likes); } };
}

// ---------- Settings ----------

const SETTINGS = [
  ['naughty', 'Naughty List', [
    ['niceMin', 'Minutes between pull-ups', 'Everyone does one pull-up this often, or Krampus puts them in his sack.', 'min'],
    ['warnMin', 'Due soon', 'This long before their deadline a guest shows up as due soon. 0 = no warning.', 'min'],
    ['goneMin', 'Gone home after', 'No pull-up for this long: marked as gone home and left alone.', 'min'],
  ]],
  ['show', 'The intro', [
    ['introReadySec', 'Get ready', 'After the alarm: a countdown on the TV so everybody can come over before the intro starts. 0 = straight away.', 's'],
  ]],
  ['raid', 'Everybody Up!', [
    ['raidReadySec', 'Get ready', 'After the alarm: time to get to the bar. Pull-ups count from GO. (After an escaped Krampus at most 15 s.)', 's'],
    ['raidMin', 'Time to pull', 'How long everyone has for their one pull-up.', 'min'],
  ]],
  ['boss', 'Power Hour', [
    ['bossMin', 'Length', 'How long the fight against Krampus lasts.', 'min'],
    ['bossHpPerGuest', 'HP per guest', 'Krampus gets this many HP per guest who is here (at least 300).', 'HP'],
    ['bossHp', 'Fixed HP', '0 = automatic, from the guests here. Anything else: exactly this many.', 'HP'],
    ['bossCountdownSec', 'Countdown', 'After the alarm, before the fight starts: Krampus on the TV, first fighter to the bar.', 's'],
    ['idleWarnSec', 'Empty bar', 'The bar can stay empty this long in the fight before the screens ask CONTINUE?', 's'],
    ['continueSec', 'CONTINUE? countdown', 'At 0 Krampus laughs and the screens call for the next one.', 's'],
  ]],
  ['reps', 'Pull-ups', [
    ['setGapSec', 'Rest between sets', 'A pause longer than this ends a set.', 's'],
  ]],
];

function settingRow(key, label, help, unit) {
  const input = h('input', { type: 'number', value: state.settings[key], min: 0, step: 'any', 'aria-label': label });
  let dirty = false;
  input.addEventListener('input', () => { dirty = true; });
  const save = () => {
    if (input.value === '') return flash('Enter a number.', true);
    cmd('setting', { key, value: input.value });
    dirty = false;
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  live(() => { if (!dirty && document.activeElement !== input) input.value = state.settings[key]; });
  return h('div.setrow',
    h('div.setinfo', h('b', label), h('span.sub', help)),
    h('div.setin', input, h('span.unit', unit), btn('Save', save, 'btn-cyan.sm')));
}

function tabSettings() {
  const date = h('input', { type: 'date', value: state.settings.partyDate, 'aria-label': 'Party date' });
  live(() => { if (document.activeElement !== date) date.value = state.settings.partyDate; });
  const hpNote = block(h('p.note'), () => JSON.stringify([state.boss.nextHp, state.settings.bossHp, state.settings.bossHpPerGuest, state.totals.present]), () => (state.settings.bossHp > 0
    ? `Krampus gets exactly ${fmt(state.settings.bossHp)} HP. Set Fixed HP to 0 for automatic.`
    : `Right now Krampus would get ${fmt(state.boss.nextHp)} HP: ${state.totals.present} guests here × ${state.settings.bossHpPerGuest}, at least 300, rounded to 50.`));
  return h('div.grid2',
    ...SETTINGS.map(([id, title, rows]) => card(`set-${id}`, title, ...rows.map((r) => settingRow(...r)), id === 'boss' ? hpNote : null)),
    card('set-date', 'Party date',
      h('p.note', 'The run of show runs on this date. Times after midnight belong to the same night.'),
      h('div.setin', date, btn('Save', () => { if (date.value) cmd('setting', { key: 'partyDate', value: date.value }); }, 'btn-cyan.sm'))),
    card('set-note', 'Good to know', h('p.note', 'Every change is saved in the party log, so a restart keeps it. The run of show times are on the Now tab.')));
}

// ---------- Lights & house ----------

function tabHouse() {
  const fxToggle = h('button.toggle', { type: 'button', role: 'switch', 'aria-label': 'Real lights and plugs' });
  const fxText = h('p.note');
  live(() => {
    fxToggle.classList.toggle('on', state.house.fxEnabled);
    fxToggle.setAttribute('aria-checked', String(state.house.fxEnabled));
    fxText.textContent = state.house.ha.status === 'mock'
      ? 'Home Assistant is not connected yet, so everything below is a preview.'
      : state.house.fxEnabled ? 'The real lights and plugs follow the game, also after a restart. Turning this off gives the flat its lights back.'
        : 'The lights only play in the preview. Turn this on when the party starts.';
  });
  fxToggle.addEventListener('click', () => cmd('fx_enable', { on: !state.house.fxEnabled }));
  flatEl = h('div.flat');
  const showBtns = h('div.btns', (shows.length ? shows : ['alert', 'victory', 'party', 'lightning']).map((s) => btn(s, () => cmd('light_test', { name: s }), 'sm')));
  setTimeout(updateFlat, 0);
  if (!houseCheck && state.house.ha.status !== 'mock') setTimeout(() => cmd('house_check'), 0);
  // Not connected yet: connecting comes first.
  const haLive = state.house.ha.status === 'live';
  return h('div.grid2',
    ...(haLive ? [setupCheckCard(), haCard()] : [haCard(), setupCheckCard()]),
    card('fx', 'Real lights & plugs', h('div.switch', fxToggle, h('b.t-display', 'Lights follow the game')), fxText,
      h('div.btns', btn('Check the connection', () => cmd('ha_check'), 'btn-cyan'), btn('Test push message', () => {
        if (state.house.ha.status !== 'live') return flash('Connect Home Assistant first.', true);
        if (!house?.notify?.length) return flash('Add a notify service under "Which device does what" first.', true);
        cmd('notify_test');
      }, 'btn-ghost'))),
    card('flat', 'The flat (live preview)', flatEl),
    card('shows', 'Test a light show', h('p.note', 'Plays in the preview, and on the real lights when they follow the game.'), showBtns),
    camCard(),
    rolesForm());
}

// Is every device there and reachable? Blink one to see which it is.
function setupCheckCard() {
  const hc = houseCheck;
  const haUp = hc?.ha?.status === 'live'; // without Home Assistant nothing could be checked
  const ok = (st) => haUp && (['on', 'off'].includes(st) || /^\d{4}-/.test(st) || st === 'unknown');
  const icon = (st) => (st === 'not set' ? '·' : !haUp ? '?' : ok(st) ? '✔' : '✖');
  const sub = (x) => {
    if (!x.entity) return 'not set';
    if (!haUp) return `${x.entity} · not checked`;
    return [x.name !== x.entity ? x.name : null, x.entity, x.state].filter(Boolean).join(' · ');
  };
  const hallDown = haUp ? hc.items.filter((x) => x.role.startsWith('hall') && x.entity && !ok(x.state)).length : 0;
  return card('check', 'Setup check',
    h('p.note', 'Every role, its device and whether Home Assistant reaches it right now. Blink flashes one device so you see which one it is (then it goes back to how it was).'),
    !hc ? h('p.note', state.house.ha.status === 'mock' ? 'Connect Home Assistant first (the card above).' : 'Checking…')
      : [haUp ? null : h('p.note.bad-txt', 'Home Assistant is not connected, so no device could be checked.'),
        h('div.plist', hc.items.map((x) => h(`div.qitem${ok(x.state) ? '.done' : ''}`,
          h('div', h('b', `${icon(x.state)} ${x.label}`), h('div.sub', sub(x))),
          h('div.btns', x.entity && /^(light|switch|fan)\./.test(x.entity) && ok(x.state)
            ? btn('Blink', () => { cmd('identify', { entity: x.entity }); flash('Watch the device…'); }, 'btn-cyan.sm') : null))))],
    hallDown ? h('p.note.bad-txt', `${hallDown} hallway bulb${hallDown === 1 ? ' is' : 's are'} unavailable. Smart bulbs drop out when their wall switch is off: switch it on and leave it on all night (tape over it).`) : null,
    h('div.btns', btn('Check again', () => { houseCheck = null; renderTab(); cmd('house_check'); }, 'btn-cyan')));
}

function haCard() {
  const ha = state.house.ha;
  const url = h('input', { type: 'text', value: ha.url || 'http://homeassistant:8123', autocomplete: 'off', 'aria-label': 'Home Assistant address' });
  const token = h('input', { type: 'password', placeholder: 'paste the long token here', autocomplete: 'off', 'aria-label': 'Token' });
  url.spellcheck = false;
  token.spellcheck = false;
  const statusLine = block(h('p.note'), () => JSON.stringify(state.house.ha), () => {
    const x = state.house.ha;
    return x.status === 'live' ? h('b.st-nice', `Connected to ${x.url}.`)
      : x.status === 'mock' ? 'Not connected yet: the lights only play in the preview.'
        : x.status === 'connecting' ? 'Connecting…' : h('b.bad-txt', `Problem: ${x.lastError ?? x.status}`);
  });
  const connectBtn = btn('Connect', () => {
    if (!token.value.trim()) return flash('Paste the token first.', true);
    cmd('ha_connect', { url: url.value.trim(), token: token.value.trim() });
    token.value = '';
    flash('Checking the token…');
  }, 'btn-fire');
  const securityUrl = `${(ha.url || 'http://homeassistant:8123').replace(/\/+$/, '')}/profile/security`;
  return card('ha', 'Connect Home Assistant',
    statusLine,
    h('ol.note.steps',
      h('li', 'Open ', h('a', { href: securityUrl, target: '_blank', rel: 'noopener' }, 'your Home Assistant profile → Security'), ' (on the party PC, where you are logged in).'),
      h('li', 'At the bottom: Long-lived access tokens → Create token, name it VDOP, copy it.'),
      h('li', 'Paste it here and press Connect. It is checked, then saved in the .env file on the party PC. No restart needed.')),
    field('Home Assistant address', url),
    field('Token', token),
    h('div.btns', connectBtn));
}

function camCard() {
  const url = state.secureUrl ? `${state.secureUrl}/cam` : null;
  const status = block(h('p.note'), () => JSON.stringify(state.house.cam), () => [
    state.house.cam?.live ? h('b.st-nice', 'The bar cam is live.') : 'The bar cam is off.',
    ` Photos at big moments: ${state.house.cam?.shots !== false ? 'on' : 'off'} (switch on the Photos tab).`,
  ]);
  return card('cam', 'Bar cam',
    status,
    h('p.note', 'A spare tablet or phone films the bar for the TV. Open this address on it (scan the code), accept the browser warning once (Advanced → Proceed: it is your own PC), allow the camera, put it sideways on a shelf a few meters from the bar and plug it in.'),
    url ? h('div.qrs', h('a', { href: url, target: '_blank', rel: 'noopener' }, h('img', { src: `/api/qr.svg?abs=${encodeURIComponent(url)}`, alt: '' }), 'Bar cam', h('small', url)))
      : h('p.note', 'No certificate: restart the server once.'));
}

function rolesForm() {
  if (!house) return card('roles', 'Which device does what', h('p.note', 'Loading…'));
  const ents = haEntities;
  const pickFrom = (list, value, label) => {
    if (!list) {
      const input = h('input', { type: 'text', value: value ?? '', placeholder: 'entity_id', autocomplete: 'off', 'aria-label': label });
      input.spellcheck = false;
      return input;
    }
    const sel = h('select', { 'aria-label': label }, h('option', { value: '' }, '(none)'), list.map((e) => h('option', { value: e.id, selected: e.id === value }, `${e.name} · ${e.id}`)));
    if (value && !list.some((e) => e.id === value)) sel.append(h('option', { value, selected: true }, value));
    return sel;
  };
  const slots = (have, min, max) => Math.min(max, Math.max(min, have + 1));
  const f = {
    barLight: pickFrom(ents?.lights, house.barLight, 'Bar lamp'),
    hall: Array.from({ length: slots(house.hallBulbs?.length ?? 0, 4, 8) }, (_, i) => pickFrom(ents?.lights, house.hallBulbs?.[i], `Hallway bulb ${i + 1}`)),
    ceiling: pickFrom(ents?.switches, house.ceiling, 'Ceiling light'),
    dark: Array.from({ length: slots(house.darkLights?.length ?? 0, 2, 6) }, (_, i) => pickFrom(ents?.roomLights ?? ents?.switches, house.darkLights?.[i], `Room light ${i + 2}`)),
    fan: pickFrom(ents?.switches, house.fan, 'Fan plug'),
    notify: h('input', { type: 'text', value: (house.notify ?? []).join(', '), autocomplete: 'off', 'aria-label': 'Push messages to' }),
    notifyEnabled: h('input', { type: 'checkbox', checked: house.notifyEnabled !== false }),
    sensorsEnabled: h('input', { type: 'checkbox', checked: house.sensorsEnabled !== false }),
  };
  f.notify.spellcheck = false;
  const save = () => { houseSaving = true; cmd('house_set', {
    house: {
      barLight: f.barLight.value || null,
      hallBulbs: f.hall.map((x) => x.value).filter(Boolean),
      ceiling: f.ceiling.value || null,
      darkLights: f.dark.map((x) => x.value).filter(Boolean),
      fan: f.fan.value || null,
      notify: f.notify.value.split(',').map((s) => s.trim()).filter(Boolean),
      notifyEnabled: f.notifyEnabled.checked,
      sensorsEnabled: f.sensorsEnabled.checked,
      camShots: state.house.cam?.shots !== false,
    },
  }); };
  return card('roles', 'Which device does what',
    h('div.rolesform',
      h('p.note', 'Which device plays which part in the light shows. The fan can be any smart plug.'),
      h('div.btns', btn(ents ? 'Reload devices' : 'Load devices from Home Assistant', () => {
        if (state.house.ha.status !== 'live') return flash('Connect Home Assistant first. Until then, type the entity ids.', true);
        cmd('ha_entities');
      }, 'btn-cyan')),
      field('Bar lamp (glows in the color of whoever pulls)', f.barLight),
      ...f.hall.map((x, i) => field(`Hallway bulb ${i + 1} (Krampus' HP bar, light shows)`, x)),
      field('Ceiling light (off during the light shows, the intro and the credits)', f.ceiling),
      ...f.dark.map((x, i) => field(`Room light ${i + 2} (also off during the shows)`, x)),
      field('Fan plug (on during the Power Hour)', f.fan),
      field('Push messages to (notify services, comma separated)', f.notify),
      h('label.check', f.notifyEnabled, ' Send push messages (Power Hour coming, results, every 1,000)'),
      h('label.check', f.sensorsEnabled, ' Publish sensor.vdop_total_reps to Home Assistant'),
      h('div.btns', btn('Save', save, 'btn-fire'))));
}

function updateFlat() {
  if (!flatEl || !lights) return;
  const css = (d) => {
    if (!d || !d.on || !d.rgb) return { background: 'var(--bg2)', boxShadow: 'none' };
    const a = 0.25 + 0.75 * ((d.bri ?? 100) / 100);
    const c = `rgba(${d.rgb.join(',')},${a})`;
    return { background: c, boxShadow: `0 0 ${10 + 24 * a}px ${c}` };
  };
  const label = (d, name) => `${name}${d?.entity ? '' : ' (not set)'}`;
  flatEl.replaceChildren(
    h('div.flat-row', ...(lights.hall.length ? lights.hall : [null, null, null, null]).map((d, i) => h('div.dev', h('div.bulb', { style: css(d) }), label(d, `Hall ${i + 1}`)))),
    h('div.flat-row',
      h('div.dev', h('div.lamp', { style: css(lights.bar) }), h('div.pole'), label(lights.bar, 'Bar lamp')),
      h('div.dev', h(`div.fanico${lights.fan?.on ? '.on' : ''}`, '✣'), label(lights.fan, 'Fan')),
      h('div.dev', h(`div.ceil${lights.ceiling?.on !== false ? '.on' : ''}`), label(lights.ceiling, lights.ceiling?.count > 1 ? `Room lights (${lights.ceiling.count})` : 'Ceiling'))),
    h('p.note', lights.enabled && lights.ha?.status === 'live' ? 'Mirrors what the real devices are told.' : 'Preview only: the real devices are not touched.'),
  );
}

// ---------- Setup ----------

function tabSetup() {
  const s = state;
  const pages = [
    ['/hall', 'TV', 'living room, the big screen'], ['/pit', 'Kitchen', 'second screen'],
    ['/bar', 'Bar tablet', 'next to the pull-up bar'], ['/join', 'Guests', 'phones (the TV shows this code too)'], ['/host', 'Hosts', 'this panel'],
  ];
  const camUrl = s.secureUrl ? `${s.secureUrl}/cam` : null;
  const n = h('input', { type: 'number', value: 10, min: 2, max: 16, step: 1, 'aria-label': 'Fake guests' });
  const simCount = () => state.players.filter((p) => p.sim).length;
  const simStatus = block(h('p.note'), () => JSON.stringify([state.house.sim, simCount()]), () => (state.house.sim.running
    ? h('b.st-nice', `Dry run running: ${plural(simCount(), 'fake guest')} here.`)
    : state.players.some((p) => p.sim) ? 'Dry run stopped. Its guests and pull-ups stay until you remove them.' : 'No dry run.'));
  const voice = block(h('p.note'), () => JSON.stringify(state.house.voice), () => {
    const v = state.house.voice;
    return v?.ready ? `Announcer voice: ${String(v.voice).split('|')[1] ?? v.voice}, made on the party PC (the TV and the kitchen play it).`
      : 'Announcer voice: not ready yet (the party PC makes it).';
  });
  return h('div.grid2',
    card('screens', 'Open the screens',
      h('p.note', 'Scan with the device, or type the address. Everything must be on your Wi-Fi (not a guest network).'),
      h('div.qrs', pages.map(([path, name, sub]) => h('a', { href: path, target: '_blank', rel: 'noopener' },
        h('img', { src: `/api/qr.svg?path=${encodeURIComponent(path)}`, alt: '' }), name, h('small', `${s.url}${path}`), h('small', sub))),
      camUrl ? h('a', { href: camUrl, target: '_blank', rel: 'noopener' }, h('img', { src: `/api/qr.svg?abs=${encodeURIComponent(camUrl)}`, alt: '' }), 'Bar cam', h('small', camUrl), h('small', 'spare tablet or phone (https)')) : null)),
    card('sim', 'Dry run',
      h('p.note', 'Fake guests check in, pull, land in the sack, answer an Everybody Up! and fight a short Power Hour, all on short timings, so you can watch every screen (and the lights) before the party. Remove takes all of it out again, the short timings too.'),
      simStatus,
      h('div.inline', field('Fake guests', n)),
      h('div.btns',
        btn('Start', () => cmd('sim_start', { players: Math.max(2, Math.min(16, Math.round(Number(n.value)) || 10)) }), 'btn-fire'),
        btn('Stop', () => cmd('sim_stop')),
        confirmBtn('Remove dry run', () => cmd('sim_clear'), 'btn-ghost', 'Remove all dry run guests, pull-ups and photos?'))),
    card('voice', 'Voice', voice),
    card('data', 'Data',
      h('p.note', 'Every pull-up is saved the moment it happens (the data folder on the party PC), so a restart of the PC or the server loses nothing.'),
      h('div.btns.danger', typedConfirm('Reset everything', 'RESET', () => cmd('reset_all'), 'btn-red', 'Starts from zero: guests, pull-ups, photos. The old log is archived. Type RESET:'))));
}

renderAll();
