// Dry run: fake guests check in (two of them as elves), pull, get lazy and land in Krampus' sack,
// answer an Everybody Up! raid, post photos for the advent calendar, try the dead hang and fight a
// short Power Hour. Everything it creates is flagged (sim) and removed again with clear(),
// including the shortened settings.
import fs from 'node:fs';
import path from 'node:path';
import { identiconSvg, PALETTE, GEAR_IDS, MISSIONS, FREE_SHOT } from './content.js';
import { newId } from './game/game.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Stand-in for a phone photo: the fake guest's pixel head on a wintry backdrop in their color.
function fakePhotoSvg(pid, color, label) {
  const head = identiconSvg(pid, color).replace('<svg ', '<svg x="290" y="90" width="220" height="220" ');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">'
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#06160f"/></linearGradient></defs>`
    + '<rect width="800" height="600" fill="url(#g)"/>'
    + head
    + `<text x="400" y="420" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="58" fill="#fff" stroke="#000" stroke-width="7" paint-order="stroke">${esc(label)}</text>`
    + '<text x="400" y="488" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" fill="#fff" opacity=".8">dry run photo</text>'
    + '</svg>';
}

const CAST = ['Lena', 'Bernd', 'Kai', 'Mira', 'Tom', 'Sven', 'Ida', 'Paul', 'Jule', 'Ole', 'Nina', 'Finn', 'Rosa', 'Max', 'Ella', 'Ben'];
const GEAR_LIST = [...GEAR_IDS];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// The dry run's own (short) timings, so a whole night fits into a few minutes.
const SIM_SETTINGS = { niceMin: 1.5, warnMin: 0.5, introReadySec: 6, raidReadySec: 8, raidMin: 1, bossMin: 2.5, bossHp: 150, bossCountdownSec: 10, idleWarnSec: 6, continueSec: 8 };
const ELVES = new Set([5, 9]); // these two cheer instead of pulling (mostly)

export class Simulator {
  constructor(app) {
    this.app = app;
    this.game = app.game;
    this.running = false;
    this.cast = [];
    this.timers = [];
  }

  status() {
    let players = 0;
    for (const p of this.game.players.values()) if (p.sim) players++;
    return { running: this.running, players };
  }

  later(ms, fn) {
    this.timers.push(setTimeout(() => { if (this.running) fn(); }, ms));
  }

  addPlayer(i) {
    const pid = `sim${newId().slice(0, 6)}`;
    const color = PALETTE[i % PALETTE.length];
    const file = `${pid}-head.svg`;
    fs.writeFileSync(path.join(this.app.media, file), identiconSvg(pid, color));
    const gear = Math.random() < 0.6 ? [pick(GEAR_LIST), ...(Math.random() < 0.3 ? [pick(GEAR_LIST)] : [])] : [];
    const name = i >= CAST.length ? `${CAST[i % CAST.length]} ${Math.floor(i / CAST.length) + 1}` : CAST[i];
    const elf = ELVES.has(i);
    if (elf) gear.unshift('elfhat');
    this.game.commit({ e: 'player', pid, name, color, photo: null, head: `/media/${file}`, gear: [...new Set(gear)], role: elf ? 'elf' : 'puller' });
    // Strong ones pull big sets; two lazy ones forget the Naughty List until Krampus gets them.
    this.cast.push({ pid, elf, strength: i % 3 === 0 ? rand(1.2, 1.8) : rand(0.25, 0.7), lazy: i === 1 || i === 4 });
  }

  start({ players = 10, autoBoss = true } = {}) {
    if (this.running) return;
    const g = this.game;
    this.running = true;
    g.simMode = true;
    for (const [key, value] of Object.entries(SIM_SETTINGS)) g.commit({ e: 'setting', key, value });
    const first = Math.max(2, players - 2);
    for (let i = 0; i < first; i++) this.addPlayer(i);
    if (!g.naughty.on && !g.gameOver) g.commit({ e: 'clock', on: true });
    this.later(20000, () => this.addPlayer(first));       // two late arrivals
    this.later(45000, () => this.addPlayer(first + 1));
    this.later(9000, () => this.snapLoop());
    this.later(12000, () => this.likeLoop());
    this.later(6000, () => this.cheerLoop());
    this.later(110000, () => { for (const c of this.cast) c.lazy = false; }); // the lazy ones wake up
    this.later(70000, () => this.app.director.raid('sim'));
    this.later(100000, () => this.app.director.runStep('hang', 'sim'));
    this.later(108000, () => this.hangLoop());
    if (autoBoss) this.later(150000, () => { if (!g.boss.isOn()) this.app.director.startBoss(); });
    this.loop();
  }

  // The advent calendar: someone posts a photo now and then, mostly for doors still closed.
  snapLoop() {
    const g = this.game;
    const who = pick(this.cast);
    if (who) {
      const done = new Set([...g.photos.snaps.values()].map((s) => s.mission));
      const open = MISSIONS.filter((m) => !done.has(m.id));
      const m = open.length && Math.random() < 0.75 ? pick(open) : Math.random() < 0.5 ? FREE_SHOT : pick(MISSIONS);
      const file = `${who.pid}-snap-${newId().slice(0, 6)}.svg`;
      fs.writeFileSync(path.join(this.app.media, file), fakePhotoSvg(who.pid, g.players.get(who.pid)?.color ?? '#ffffff', m.name));
      g.commit({ e: 'snap', sid: newId(), pid: who.pid, url: `/media/${file}`, thumb: `/media/${file}`, mission: m.id });
    }
    this.later(rand(12000, 22000), () => this.snapLoop());
  }

  // Likes on the photo wall; older photos collect more of them.
  likeLoop() {
    const g = this.game;
    const snaps = [...g.photos.snaps.values()];
    const who = pick(this.cast);
    const s = snaps[Math.floor(Math.random() ** 2 * snaps.length)];
    if (s && who && s.pid !== who.pid && !s.likes.has(who.pid)) g.commit({ e: 'snap_like', sid: s.id, voter: who.pid, on: true });
    this.later(rand(1500, 4000), () => this.likeLoop());
  }

  // The dead hang: now and then someone tries it while the bar is free (elves too).
  hangLoop() {
    const g = this.game;
    const h = g.hangs;
    const who = pick(this.cast);
    if (who && h.open && !h.live && !g.run && !g.raids.current && !g.boss.isOn() && g.players.has(who.pid)) {
      h.start(who.pid);
      const ms = rand(12000, 45000) * (who.elf ? 0.7 : who.strength > 1 ? 1.4 : 1);
      this.later(ms, () => { if (h.live?.pid === who.pid) h.stop(); });
    }
    this.later(rand(30000, 50000), () => this.hangLoop());
  }

  cheerLoop() {
    const who = pick(this.cast);
    if (who && this.game.run && this.game.run.pid !== who.pid) this.game.cheer(who.pid);
    this.later(rand(700, 2500), () => this.cheerLoop());
  }

  // Who pulls next: in a raid, everyone who still has to (one lazy one may miss it); otherwise
  // whoever is due soonest on the Naughty List, with a bit of chance.
  nextUp(turn) {
    const g = this.game;
    const raid = g.raids.current;
    if (raid) {
      const todo = this.cast.filter((c) => raid.need.has(c.pid) && !raid.done.has(c.pid) && !(c.lazy && c.skipRaid));
      if (todo.length) return { who: todo[0], quick: true };
      return { who: null };
    }
    const awake = this.cast.filter((c) => !c.lazy && (!c.elf || Math.random() < 0.05));
    if (!awake.length) return { who: null };
    if (Math.random() < 0.5) {
      const due = awake.map((c) => g.players.get(c.pid)).filter((p) => p && p.dueAt).sort((a, b) => a.dueAt - b.dueAt)[0];
      if (due) return { who: this.cast.find((c) => c.pid === due.id) };
    }
    return { who: awake[turn % awake.length] };
  }

  async loop() {
    let turn = 0;
    for (const c of this.cast) c.skipRaid = c.lazy && Math.random() < 0.5;
    while (this.running) {
      if (this.game.hangs.live) { await sleep(1000); continue; } // someone is hanging: the bar is taken
      const { who, quick } = this.nextUp(turn);
      turn += 1;
      if (!who) { await sleep(1000); continue; }
      if (!quick && Math.random() < 0.04) { await sleep(rand(15000, 20000)); continue; } // the bar stays empty: CONTINUE?
      const reps = quick ? 1 + Math.floor(Math.random() * 2) : Math.max(1, Math.round(who.strength * rand(2, 12)));
      for (let r = 0; r < reps && this.running; r++) {
        if (this.game.players.has(who.pid)) this.game.commit({ e: 'rep', pid: who.pid, src: 'sim' });
        await sleep(quick ? rand(500, 900) : rand(850, 1600));
      }
      if (this.running && this.game.run?.pid === who.pid) this.game.commit({ e: 'run_end', pid: who.pid });
      await sleep(quick ? rand(300, 800) : rand(1200, 4000));
    }
  }

  stop() {
    this.running = false;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.game.simMode = false;
  }

  clear() {
    this.stop();
    const store = this.game.store;
    store.rewrite(store.events.filter((e) => !e.sim));
    for (const f of fs.readdirSync(this.app.media)) if (f.startsWith('sim')) fs.rmSync(path.join(this.app.media, f), { force: true });
    this.cast = [];
    this.game.feed = [];
    this.game.flags = {};
    this.game.celebrated.clear();
    this.game.rebuild();
  }
}
