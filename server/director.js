// The director runs the night: the steps of the run of show (intro, Everybody Up!, Power Hour,
// the dead hang, voting, awards, the end), the red alert before every announcement, the
// get-ready countdown after it (so the people in the kitchen make it to the TV or the bar), and
// what follows the big moments (Krampus escaping the Power Hour starts a raid). The rules
// themselves are in game/.
import { PLAN, AWARDS_NAME, PHOTO_FINALISTS } from './content.js';
import { introLength } from '../public/shared/timeline.js';
import { computeAwards } from './game/awards.js';

export const ALERT_MS = 5000;            // lights blink red and the screens sound the alarm this long first
const ENERGY_MS = 30000;                 // the energy-shots call before the Power Hour stays up this long
const ESCAPE_RAID_DELAY = 16000;         // Krampus escapes: his victory screen first, then Everybody Up!
const OVERTIME_LIGHTS_MS = 20 * 60000;   // after the end, the flat gets its lights back after 20 quiet minutes

export class Director {
  constructor(app) {
    this.app = app;
    this.game = app.game;
    this.lastAlertAt = 0;
    this.awardsTimer = null;
    this.ready = null;       // a get-ready countdown that is running: { kind, startAt, timer }
    const g = this.game;
    g.on('plan_due', (id) => {
      try { this.runStep(id, 'auto'); } catch (err) { console.error('[plan]', err); }
    });
    g.on('energy', (bossAt) => {
      g.emit('notify', { title: 'Power Hour in 10 minutes', message: 'Krampus is coming. Energy shots at the bar, then warm up!' });
      this.alertThen('boss', 'Krampus', () => g.fx({ fx: 'energy', bossAt, ms: ENERGY_MS }));
    });
    g.on('boss_end', ({ won, damage }) => {
      g.emit('notify', { title: 'Power Hour over', message: won ? `Krampus is down! ${damage} hits.` : `Krampus escaped with ${damage} hits taken.` });
      if (!won) setTimeout(() => this.raid('escape'), ESCAPE_RAID_DELAY);
    });
    setInterval(() => this.overtimeLights(), 30000).unref?.();
  }

  // The red alert, then the announcement itself.
  alertThen(kind, name, fn) {
    this.lastAlertAt = Date.now();
    this.game.fx({ fx: 'alert', kind, name, ms: ALERT_MS });
    setTimeout(() => {
      try { fn(); } catch (err) { console.error('[alert]', err); }
    }, ALERT_MS);
  }

  // A step of the run of show: by its time (how = 'auto') or by a host ('now').
  runStep(id, how) {
    const g = this.game;
    const step = PLAN.find((s) => s.id === id);
    if (!step) return 'Unknown step.';
    if (step.raid && g.raids.current) return 'Everybody Up! is already on.';
    if (step.raid && g.boss.isOn()) return 'Not during the Power Hour.';
    const at = g.planAt(step);
    if (at && !g.planDoneFor(step, at)) g.commit({ e: 'plan_done', step: id, at, how });
    switch (id) {
      case 'intro': this.intro(); break;
      case 'boss': if (!g.boss.isOn()) this.startBoss(); break;
      case 'hang': this.alertThen('hang', 'Dead hang', () => this.openHangs()); break;
      case 'voting': this.alertThen('vote', 'Voting', () => this.openVoting()); break;
      case 'awards': this.alertThen('awards', AWARDS_NAME, () => this.startAwards()); break;
      case 'end': this.endGame(); break;
      default: if (step.raid) this.raid('plan');
    }
    return null;
  }

  // After the alarm: "… starts in 0:60" on every screen, then fn. One at a time.
  countdown(kind, sec, fn) {
    if (this.ready) return;
    const ms = Math.max(0, sec) * 1000;
    if (!ms) { fn(); return; }
    const startAt = Date.now() + ms;
    this.game.fx({ fx: 'ready', kind, startAt, ms });
    this.ready = { kind, startAt, timer: setTimeout(() => {
      this.ready = null;
      try { fn(); } catch (err) { console.error('[ready]', err); }
    }, ms) };
  }

  // The intro: the alarm, a minute for everyone to come to the TV, then the cutscene. The
  // Naughty List starts with it.
  intro() {
    if (this.ready?.kind === 'intro') return;
    this.alertThen('intro', 'The show', () => this.countdown('intro', this.game.settings.introReadySec, () => this.introNow()));
  }

  introNow() {
    const g = this.game;
    g.fx({ fx: 'intro', duration: introLength(g.order.length) });
    if (!g.naughty.on && !g.gameOver) g.commit({ e: 'clock', on: true });
  }

  // The dead hang challenge opens: the TV explains it, the phones get a card.
  openHangs() {
    const g = this.game;
    const board = g.hangs.board();
    g.fx({ fx: 'hang_open', top: board.slice(0, 3).map((x) => ({ pid: x.pid, ms: x.ms })) });
    g.emit('notify', { title: 'Dead hang challenge', message: 'How long can you hang? Try it at the bar tablet.' });
    g.changed();
  }

  // Everybody Up!: the red alert, then the raid. why: plan, host or escape (Krampus got away).
  raid(why) {
    const g = this.game;
    if (g.raids.current || g.boss.isOn() || !g.players.size) return 'Not now: a raid or the Power Hour is on, or nobody is here.';
    this.alertThen('raid', 'Everybody Up!', () => {
      const err = g.raids.start(why);
      if (err) console.log(`  [raid] ${err}`);
    });
    return null;
  }

  // The Power Hour: the alarm, then Krampus' countdown (bossCountdownSec) on every screen.
  startBoss() {
    const g = this.game;
    if (this.bossPending) return;
    this.bossPending = true;
    this.alertThen('boss', 'Krampus', () => {
      this.bossPending = false;
      if (g.boss.isOn()) return;
      if (g.raids.current) g.raids.stop(); // the Power Hour takes the screens
      if (g.hangs.live) g.hangs.cancel('boss');
      g.commit({ e: 'boss_countdown', hp: g.boss.hpFor(), durMs: g.settings.bossMin * 60000, cdMs: g.settings.bossCountdownSec * 1000 });
    });
  }

  openVoting() {
    const g = this.game;
    if (!g.votes.open) g.commit({ e: 'votes_open', open: true, finalists: g.photos.snaps.size >= 2 ? g.photos.finalists(PHOTO_FINALISTS) : [] });
  }

  startAwards() {
    const g = this.game;
    if (g.votes.open) g.commit({ e: 'votes_open', open: false });
    const awards = computeAwards(g);
    const duration = 6000 + awards.length * 11000;
    g.fx({ fx: 'awards', awards, duration });
    clearTimeout(this.awardsTimer);
    this.awardsTimer = setTimeout(() => g.fx({ fx: 'credits', duration: this.creditsMs() }), duration + 1500);
  }

  creditsMs() {
    const g = this.game;
    return Math.max(45000, g.players.size * 5000 + 30000 + Math.ceil(Math.min(12, g.photos.snaps.size) / 3) * 7000);
  }

  // The end: the official count freezes and the Naughty List stops. The bar stays open.
  endGame() {
    const g = this.game;
    if (g.raids.current) g.raids.stop();
    if (g.boss.isOn()) g.commit({ e: 'boss_stop' });
    if (g.votes.open) g.commit({ e: 'votes_open', open: false });
    if (!g.gameOver) g.commit({ e: 'game_over', on: true });
  }

  overtimeLights() {
    const g = this.game;
    if (!g.gameOver || !this.app.lights.enabled) return;
    const quietSince = Math.max(g.reps.at(-1)?.t ?? 0, g.gameOverAt ?? 0);
    if (Date.now() - quietSince > OVERTIME_LIGHTS_MS) {
      console.log('  Overtime: the bar has been quiet for 20 minutes, handing the lights back.');
      this.app.setFx(false).catch(() => {});
    }
  }
}
