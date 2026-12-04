// The dead hang, live on the TV and the kitchen screen: whoever hangs, big, in their outfit, the
// clock running in tenths, their own best and the longest hang of the night to beat. The server
// keeps the time (state.hangs.live.startAt), so every screen shows the same clock. The fighter
// starts to tremble the longer it takes.
import { h, fmtHang } from '/shared/util.js';
import { BigHead } from '/shared/bighead.js';
import { sfx } from '/shared/sfx.js';
import { say } from '/shared/voice.js';

const CHEERS = ['Hang on!', "Don't let go!", 'Breathe…', 'Grip it!', 'Shoulders down, hang on!', 'Everybody cheer!', 'Stay with it!'];
const CALLS = [[30000, 'Thirty seconds!'], [60000, 'One minute!'], [90000, 'Ninety seconds!'], [120000, 'Two minutes!'], [180000, 'Three minutes! Unreal!']];

export class HangView {
  constructor(root, { voice = false, particles = null, now = Date.now } = {}) {
    this.root = root;
    this.voice = voice;
    this.p = particles;
    this.now = now;
    this.key = '';
    this.raf = 0;
    this.tick = this.tick.bind(this);
  }

  say(text, opts) { if (this.voice) say(text, opts); }

  // Every state while somebody hangs (hall.js render).
  render(s, P) {
    const live = s.hangs?.live;
    const p = live && P[live.pid];
    if (!p) { this.stop(); return; }
    const key = `${live.pid}|${live.startAt}`;
    if (key !== this.key) {
      this.key = key;
      this.build(s, P, p, live.startAt);
    }
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  build(s, P, p, startAt) {
    const board = (s.hangs.board ?? []).filter((x) => P[x.pid]);
    this.p0 = p;
    this.startAt = startAt;
    this.best = board.find((x) => x.pid === p.id)?.ms ?? null;
    const top = board[0] ?? null;
    this.top = top && top.pid !== p.id ? { ms: top.ms, who: P[top.pid] } : null;
    this.passed = new Set();
    this.calls = 0;
    this.cheerAt = 0;
    this.cheerI = 0;

    this.spriteBox = h('div.hv-sprite');
    this.clock = h('div.hv-time.t-spice.num', '0.0');
    this.cheer = h('div.hv-cheer.t-display', 'Hang on!');
    this.fill = h('i');
    this.marks = [];
    const mark = (cls, ms, label, head) => {
      const m = h(`div.hv-mark.${cls}`, h('span', head ? h('img.head', { src: head, alt: '' }) : null, label));
      this.marks.push({ el: m, ms, cls });
      return m;
    };
    this.track = h('div.hv-track', this.fill,
      this.best ? mark('pb', this.best, `your best ${fmtHang(this.best)}`) : null,
      this.top ? mark('top', this.top.ms, `${this.top.who.name} ${fmtHang(this.top.ms)}`, this.top.who.head) : null);
    this.goal = h('div.hv-goal', this.top ? `Longest tonight: ${this.top.who.name}, ${fmtHang(this.top.ms)}`
      : board.length ? 'You hold the longest hang tonight. Beat yourself!' : 'The first hang of the night. Set the time to beat!');
    this.root.replaceChildren(
      h('div.hv-left', this.spriteBox),
      h('div.hv-right',
        h('div.hv-label.t-pixel', '✊ Dead hang · live'),
        h('div.hv-name.t-spice', { style: { color: p.color } }, p.name),
        this.clock,
        this.cheer,
        this.track,
        this.goal,
        board.length ? h('div.hv-board', board.slice(0, 5).map((x, i) => h('figure', h('span.rk', String(i + 1)), h('img.head', { src: P[x.pid].head, alt: '' }), h('span', P[x.pid].name), h('b', fmtHang(x.ms))))) : null));
    this.sprite = new BigHead(this.spriteBox);
    this.sprite.setPlayer(p);
    this.scale();
  }

  // The track shows a bit more than the longest time on it, and grows when the hang does.
  scale(ms = 0) {
    const max = Math.max(45000, (this.top?.ms ?? 0) * 1.15, (this.best ?? 0) * 1.15, ms * 1.12);
    if (max === this.max) return;
    this.max = max;
    for (const m of this.marks) m.el.style.left = `${(m.ms / max) * 100}%`;
  }

  shout(text, { voice = text, cls = '' } = {}) {
    this.cheer.textContent = text;
    this.cheer.className = `hv-cheer t-display ${cls}`;
    void this.cheer.offsetWidth;
    this.cheer.classList.add('punch');
    this.cheerAt = performance.now();
    if (voice) this.say(voice, { loud: true });
  }

  tick() {
    this.raf = 0;
    if (!this.key || !this.root.isConnected) return;
    const ms = Math.max(0, this.now() - this.startAt);
    this.clock.textContent = fmtHang(ms, true);
    this.scale(ms);
    this.fill.style.width = `${Math.min(100, (ms / this.max) * 100)}%`;
    this.spriteBox.classList.toggle('t1', ms >= 20000 && ms < 45000);
    this.spriteBox.classList.toggle('t2', ms >= 45000 && ms < 75000);
    this.spriteBox.classList.toggle('t3', ms >= 75000);

    // Passing your own best, then the longest hang of the night.
    for (const m of this.marks) {
      if (ms < m.ms || this.passed.has(m.cls)) continue;
      this.passed.add(m.cls);
      m.el.classList.add('passed');
      if (m.cls === 'pb') { sfx.levelUp(); this.shout('New personal best!', { voice: 'Personal best!', cls: 'pb' }); }
      if (m.cls === 'top') {
        sfx.victory();
        this.p?.confetti(120);
        this.shout('Longest hang tonight!', { voice: `${this.p0.name} takes the lead!`, cls: 'top' });
      }
    }
    // The clock calls, and a new cheer every few seconds.
    if (this.calls < CALLS.length && ms >= CALLS[this.calls][0]) {
      const [, text] = CALLS[this.calls++];
      sfx.badge();
      this.shout(text);
    } else if (performance.now() - this.cheerAt > 6000) {
      this.shout(CHEERS[this.cheerI++ % CHEERS.length], { voice: null });
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.key = '';
  }
}
