// Everybody Up! on the TV and the kitchen screen: while a raid runs it takes the main area. First
// the get-ready phase (raidReadySec: everybody to the bar, pull-ups count from GO), then the
// clock, how many are done, and everyone who has to pull: grey and wobbling until their pull-up
// lands, then in color with a tick. Krampus takes whoever is left when the clock runs out.
import { h, fmtClock } from './util.js';
import { sfx } from './sfx.js';
import { say, prefetch } from './voice.js';

export class RaidView {
  constructor(el, { voice = true, particles = null } = {}) {
    this.el = el;
    this.voice = voice;
    this.p = particles;
    this.rid = null;
    this.key = '';
    this.lastSec = null;
    this.saidMinute = false;
    this.figs = new Map();
    this.timer = h('div.rv-time.t-spice.num', '--:--');
    this.cap = h('div.rv-cap.t-pixel', 'Time left');
    this.alarm = h('div.rv-alarm.t-pixel', '⚠ Everybody up! ⚠');
    this.sub = h('div.rv-sub', 'Everyone does ONE pull-up. Can\'t? Jump up and lower slowly: it counts.');
    this.count = h('div.rv-count.t-display.num');
    this.fill = h('i');
    this.grid = h('div.rv-grid');
    el.classList.add('rv');
    el.append(
      h('div.rv-top',
        h('div.rv-title',
          this.alarm,
          h('h1.t-spice', 'Everybody Up!'),
          this.sub),
        h('div.rv-clock', this.cap, this.timer, this.count)),
      h('div.rv-bar', this.fill),
      this.grid,
      h('div.rv-foot', 'Whoever is left when the clock hits zero goes into Krampus\' sack.'));
  }

  say(text, opts) { if (this.voice) say(text, opts); }

  render(s, now, P) {
    const r = s.raid.current;
    if (!r) return;
    const ready = now < r.startAt;
    if (r.id !== this.rid) {
      this.rid = r.id;
      this.saidMinute = false;
      this.lastSec = null;
      this.key = '';
      this.went = !ready;
      const min = Math.round((r.endAt - r.startAt) / 60000);
      const sec = Math.round((r.startAt - now) / 1000);
      this.say(ready
        ? `${r.why === 'escape' ? 'Krampus escaped! ' : ''}Everybody up! Everybody to the bar! In ${sec} seconds, everyone does one pull-up. You will have ${min} minutes.`
        : r.why === 'escape' ? `Krampus escaped! Everybody up! One pull-up each. ${min} minutes!`
          : `Everybody up! One pull-up each. You have ${min} minutes. Go!`, { urgent: true, loud: true });
      for (const n of ['1', '2', '3', '4', '5']) prefetch(n, 'count');
    }
    this.el.classList.toggle('ready', ready);
    if (ready) {
      this.alarm.textContent = '⚠ Get ready ⚠';
      this.sub.textContent = 'Everybody to the bar! Pull-ups count from GO.';
      this.cap.textContent = 'GO in';
    } else if (!this.went) {
      // GO: the clock starts, pull-ups count.
      this.went = true;
      this.alarm.textContent = '⚠ Everybody up! ⚠';
      this.sub.textContent = 'Everyone does ONE pull-up. Can\'t? Jump up and lower slowly: it counts.';
      this.cap.textContent = 'Time left';
      this.lastSec = null;
      sfx.fight();
      this.p?.burst(innerWidth / 2, innerHeight / 2, { n: 90, speed: 16 });
      this.timer.classList.remove('punch'); void this.timer.offsetWidth; this.timer.classList.add('punch');
      this.say('Go! Everybody up!', { urgent: true, loud: true });
    }
    const done = new Set(r.done);
    const need = r.need.map((id) => P[id]).filter(Boolean);
    const key = JSON.stringify(need.map((p) => [p.id, p.head]));
    if (key !== this.key) {
      this.key = key;
      this.figs.clear();
      const n = Math.max(1, need.length);
      const size = n <= 8 ? 15 : n <= 15 ? 11.5 : n <= 24 ? 9 : 7;
      this.grid.style.setProperty('--sz', `${size}vh`);
      this.grid.replaceChildren(...need.map((p) => {
        const fig = h('figure.rv-p', { style: { '--c': p.color } }, h('img.head', { src: p.head, alt: '' }), h('figcaption', p.name), h('span.rv-tick', '✓'));
        this.figs.set(p.id, fig);
        return fig;
      }));
    }
    for (const [pid, fig] of this.figs) fig.classList.toggle('done', done.has(pid));
    if (ready) {
      const left = r.startAt - now;
      this.timer.textContent = fmtClock(left);
      this.timer.classList.toggle('hot', left < 10000);
      this.count.textContent = `${r.need.length} to pull`;
      this.fill.style.width = '0%';
      const sec = left > 0 && left <= 5500 ? Math.ceil(left / 1000) : null;
      if (sec !== this.lastSec) {
        this.lastSec = sec;
        if (sec != null) {
          sfx.countdown(sec <= 3);
          if (sec <= 3) this.say(String(sec), { voice: 'count', urgent: true, loud: true });
        }
      }
      return;
    }
    const left = Math.max(0, r.endAt - now);
    this.timer.textContent = fmtClock(left);
    this.timer.classList.toggle('hot', left < 30000);
    this.count.textContent = `${done.size} / ${r.need.length} done`;
    this.fill.style.width = `${(done.size / Math.max(1, r.need.length)) * 100}%`;
    if (!this.saidMinute && left <= 60000 && left > 50000 && r.endAt - r.startAt > 90000) {
      this.saidMinute = true;
      const todo = need.filter((p) => !done.has(p.id));
      this.say(todo.length <= 3 && todo.length ? `One minute! Still missing: ${todo.map((p) => p.name).join(', ')}!` : 'One minute left!', { loud: true });
    }
    const sec = left > 0 && left <= 10500 ? Math.ceil(left / 1000) : null;
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      if (sec != null) {
        sfx.countdown(sec <= 3);
        if (sec <= 5) this.say(String(sec), { voice: 'count', urgent: true, loud: true });
      }
    }
  }

  hit(fx) {
    const fig = this.figs.get(fx.pid);
    if (!fig) return;
    fig.classList.add('done', 'pop');
    setTimeout(() => fig.classList.remove('pop'), 700);
    sfx.badge();
    const r = fig.getBoundingClientRect();
    this.p?.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 26, colors: [getComputedStyle(fig).getPropertyValue('--c') || '#ffcc4d', '#ffffff', '#4be38a'], speed: 10 });
  }

  stop() {
    this.rid = null;
    this.lastSec = null;
    this.el.classList.remove('ready');
  }
}
