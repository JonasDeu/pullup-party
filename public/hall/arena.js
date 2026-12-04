// The Power Hour on the TV and the kitchen screen: the whole screen becomes an arena. A
// fighting-game HP bar and clock on top, the bar cam (or the fighter) on the left, Krampus huge on
// the right, the whole party's hits along the bottom. Every pull-up flies off Krampus as damage
// with the athlete's face; he talks back, transforms at every quarter of his HP (unchained,
// enraged, Ur-Krampus), shouts CONTINUE? at an empty bar and the last ten seconds are counted.
// Built for a Fire TV stick: transforms and opacity only, no filters on big things.
import { h, fmt, fmtClock, clamp } from '/shared/util.js';
import { sfx } from '/shared/sfx.js';
import { say, prefetch } from '/shared/voice.js';
import { shake, flash, FIRE } from '/shared/fx.js';
import { Boss, bossPhase, FORMS, TAUNTS, pick } from '/shared/boss.js';
import { BigHead } from '/shared/bighead.js';
import { GHOST_IMG } from '/shared/heads.js';

const COMBO_WORDS = { 5: 'Combo!', 10: 'Super!', 15: 'Ultra!', 20: 'Monster!', 25: 'Godlike!', 30: 'Unreal!', 40: 'Legendary!', 50: 'Impossible!' };
const IDLE_TAUNT_MS = 30000;
const spriteKey = (p) => (p ? `${p.id}|${p.head}|${p.color}|${(p.gear ?? []).join()}` : '');

export class Arena {
  constructor(el, { particles }) {
    this.el = el;
    this.particles = particles;
    this.on = false;
    this.lastTaunt = 0;
    this.lastCount = null;
    this.contFor = null;
    this.contN = null;
    this.ticksKey = '';
    this.squadKey = '';
    this.raceKey = '';
    this.emptyKey = '';

    // top: name plate, HP bar, the race against the pace and the world records, the clock
    this.phaseEl = h('span.ar-phase');
    this.nameEl = h('b.t-spice', 'KRAMPUS');
    this.titleEl = h('span.ar-title', 'The Christmas Devil');
    this.hpFill = h('i.ar-hp-fill');
    this.hpTrail = h('i.ar-hp-trail');
    this.hpTicks = h('div.ar-hp-ticks');
    this.pace = h('div.ar-pace', h('img', { src: GHOST_IMG, alt: '' }));
    this.hpText = h('span.ar-hp-text.num');
    this.hp = h('div.ar-hp', this.hpTrail, this.hpFill, this.hpTicks, this.pace, this.hpText);
    this.race = h('div.ar-race');
    this.timer = h('div.ar-time.t-spice.num', '--:--');
    this.hits = h('div.ar-hits');
    const hud = h('div.ar-hud',
      h('div.ar-hud-l',
        h('div.ar-plate', this.nameEl, this.titleEl, this.phaseEl),
        this.hp, this.race),
      h('div.ar-clock', h('span.ar-cap', 'Time'), this.timer, this.hits));

    // left: whoever is on the bar
    this.cam = h('img.ar-cam', { alt: '' });
    this.camTag = h('span.ar-camtag', '● Live · bar cam');
    this.spriteBox = h('div.ar-sprite');
    this.label = h('div.ar-label');
    this.nameTag = h('div.ar-nick.t-spice');
    this.sub = h('div.ar-sub');
    this.comboN = h('div.ar-combo.t-spice.num');
    this.comboCap = h('div.ar-combo-cap');
    this.empty = h('div.ar-empty');
    this.callout = h('div.ar-callout.t-spice');
    this.fighter = h('div.ar-fighter', this.cam, this.camTag, this.spriteBox,
      h('div.ar-info', this.label, this.nameTag, this.sub), h('div.ar-count', this.comboN, this.comboCap), this.empty, this.callout);
    this.sprite = new BigHead(this.spriteBox);

    // right: Krampus
    this.bossBox = h('div.ar-boss');
    this.stage = h('div.ar-stage', h('div.ar-float', this.bossBox));
    this.boss = new Boss(this.bossBox);

    // bottom: everyone's hits
    this.squadTitle = h('div.ar-squad-t');
    this.squadRow = h('div.ar-squad-row');
    this.splash = h('div.ar-splash');
    this.count = h('div.ar-count10.t-spice.num');
    el.append(hud, h('div.ar-mid', this.fighter, this.stage), h('div.ar-squad', this.squadTitle, this.squadRow), this.splash, this.count);
  }

  // Krampus talks: a speech bubble, and for the big lines a deep voice.
  taunt(text, { cls = '', ms = 4200, voice = false } = {}) {
    this.boss.say(text, { cls, ms });
    this.lastTaunt = Date.now();
    if (voice) say(text, { voice: 'boss' });
  }

  showSplash(big, small = '', { ms = 2800, cls = '' } = {}) {
    this.splash.className = `ar-splash on${cls ? ` ${cls}` : ''}`;
    this.splash.replaceChildren(h('div.ar-splash-big.t-spice.punch', big), small ? h('div.ar-splash-small.t-display.outline.rise', small) : null);
    clearTimeout(this.splashTimer);
    this.splashTimer = setTimeout(() => { this.splash.className = 'ar-splash'; }, ms);
  }

  center() {
    const r = this.bossBox.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.55, r };
  }

  // ---------- every state and twice a second ----------

  render(s, now, P, { activePid = null, camLive = false, camUrl = null } = {}) {
    const b = s.boss;
    const bonus = b.ko;
    const phase = bossPhase(b);
    const running = b.status === 'running';
    const left = b.remainingMs - (running ? now - s.now : 0);
    const final = running && b.durMs > 6 * 60000 && left <= 5 * 60000;
    // The paces: where the damage should be by now to knock him out in time, and the world records.
    const gone = clamp(1 - left / Math.max(1, b.durMs));
    const ghosts = { needed: b.goal * gone, women: b.records.women.reps * gone, men: b.records.men.reps * gone };
    this.on = true;
    this.el.className = `arena ph${phase}${bonus ? ' bonus' : ''}${final ? ' final' : ''}`;
    this.boss.sync(b);
    const form = FORMS[phase];
    if (this.phaseEl.textContent !== form.tag) {
      this.phaseEl.textContent = form.tag;
      // The K.O.'d boss keeps the name of its last form.
      if (phase < 5) { this.nameEl.textContent = form.name; this.titleEl.textContent = form.title; }
    }

    // HP bar; after the K.O. it turns into the bonus bar toward the world records
    const max = bonus ? b.records.men.reps : b.goal;
    const ticks = bonus
      ? [[666, '666'], [b.records.women.reps, `Elina ${fmt(b.records.women.reps)}`]].map(([at, t]) => [at / max, t])
      : [[0.25, ''], [0.5, ''], [0.75, '']];
    const tk = JSON.stringify(ticks);
    if (tk !== this.ticksKey) {
      this.ticksKey = tk;
      this.hpTicks.replaceChildren(...ticks.map(([at, t]) => h('b.ar-hp-tick', { style: { left: `${at * 100}%` } }, t ? h('span', t) : null)));
    }
    if (bonus) {
      this.hpFill.style.width = `${clamp(b.damage / max) * 100}%`;
      this.hpText.textContent = `Bonus stage · ${fmt(b.damage)} / ${fmt(max)}`;
      this.pace.hidden = true;
    } else {
      const frac = clamp(b.hpLeft / Math.max(1, b.goal));
      this.hpFill.style.width = `${frac * 100}%`;
      this.hpTrail.style.width = `${frac * 100}%`;
      this.hpText.textContent = `${fmt(b.hpLeft)} / ${fmt(b.goal)} HP`;
      // Where the HP should be by now to win in time (the bar drains toward Krampus on the right).
      this.pace.hidden = !running;
      if (running) this.pace.style.left = `${(1 - clamp((b.goal - ghosts.needed) / Math.max(1, b.goal))) * 100}%`;
    }

    const rk = running ? [Math.round(b.damage), Math.round(ghosts.needed), Math.round(ghosts.women), Math.round(ghosts.men), bonus].join() : b.status;
    if (rk !== this.raceKey) {
      this.raceKey = rk;
      const item = (name, at) => {
        const d = Math.round(b.damage - at);
        return h('span', h('img', { src: GHOST_IMG, alt: '' }), name, h(d >= 0 ? 'b.ahead' : 'b.behind', d >= 0 ? `+${d}` : String(d)));
      };
      this.race.replaceChildren(...(running ? [
        bonus ? null : item(`goal pace`, ghosts.needed),
        item(`Elina · women's record ${fmt(b.records.women.reps)}`, ghosts.women),
        item(`Milos · men's record ${fmt(b.records.men.reps)}`, ghosts.men),
      ] : [h('span', b.status === 'countdown' ? 'The fight starts in a moment' : 'Paused')]));
    }

    this.timer.textContent = b.status === 'countdown' ? 'READY' : b.status === 'paused' ? 'PAUSE' : fmtClock(left);
    this.timer.classList.toggle('hot', running && left < 60000);
    this.hits.textContent = `${fmt(b.damage)} hit${b.damage === 1 ? '' : 's'}`;

    this.renderFighter(s, now, P, activePid, camLive, camUrl, running, bonus);
    this.renderSquad(s, P, activePid);

    // the last ten seconds, big over everything
    const n = running && left > 0 && left <= 10500 ? Math.ceil(left / 1000) : null;
    if (n !== this.lastCount) {
      this.lastCount = n;
      this.count.textContent = n ?? '';
      this.count.classList.toggle('on', n != null);
      if (n != null) {
        this.count.classList.remove('punch');
        void this.count.offsetWidth;
        this.count.classList.add('punch');
        sfx.countdown(n <= 3);
        if (n <= 5) say(String(n), { voice: 'count', urgent: true, loud: true });
      }
    }

    // Krampus never shuts up for long
    if (running && Date.now() - this.lastTaunt > IDLE_TAUNT_MS) {
      this.taunt(pick(bonus ? TAUNTS.down : TAUNTS.idle[phase]));
    }
  }

  renderFighter(s, now, P, activePid, camLive, camUrl, running, bonus) {
    const b = s.boss;
    const p = P[activePid];
    const run = s.live.run;
    this.fighter.classList.toggle('on', Boolean(p));
    this.fighter.style.setProperty('--c', p?.color ?? '#e8263f');
    this.cam.hidden = !camLive;
    this.camTag.hidden = !camLive;
    if (camLive && camUrl && this.cam.getAttribute('src') !== camUrl) this.cam.src = camUrl;
    const spriteOn = Boolean(p) && !camLive;
    this.spriteBox.hidden = !spriteOn;
    if (spriteOn) {
      if (spriteKey(this.sprite.player) !== spriteKey(p)) this.sprite.setPlayer(p);
    } else if (this.sprite.player) this.sprite.setPlayer(null);

    if (p) {
      const count = run?.pid === p.id ? run.count : 0;
      const mine = b.contrib.find(([pid]) => pid === p.id)?.[1] ?? 0;
      this.label.textContent = bonus ? 'On the bar · bonus stage' : 'On the bar · hitting Krampus';
      this.nameTag.textContent = p.name;
      this.comboN.textContent = String(count);
      this.comboCap.textContent = count === 1 ? 'hit' : 'hits';
      this.sub.textContent = run?.pid === p.id && run.pb ? 'New personal best!' : `${fmt(mine)} hit${mine === 1 ? '' : 's'} on Krampus · best set ${p.best}`;
      this.emptyKey = '';
      this.contFor = null;
      return;
    }

    // Nobody on the bar: get ready, paused, or CONTINUE? and its countdown (once per empty stretch).
    const idle = b.idle;
    const cont = running && !bonus && idle && now >= idle.warnAt && now < idle.endsAt;
    if (cont) {
      const n = Math.max(0, Math.ceil((idle.endsAt - now) / 1000));
      if (this.contFor !== idle.since) {
        this.contFor = idle.since;
        this.taunt(pick(TAUNTS.empty));
      }
      if (this.emptyKey !== 'cont') {
        this.emptyKey = 'cont';
        this.contN = h('div.ar-cont-n.t-spice.num');
        this.empty.className = 'ar-empty cont';
        this.empty.replaceChildren(h('div.ar-empty-t', 'Continue?'), this.contN,
          h('div.ar-empty-s', 'The bar is empty! Get on the bar!'));
      }
      if (this.contN.textContent !== String(n)) {
        this.contN.textContent = String(n);
        this.contN.classList.remove('punch');
        void this.contN.offsetWidth;
        this.contN.classList.add('punch');
        if (n > 0) sfx.warn();
      }
      return;
    }
    const [key, title, text] = b.status === 'countdown' ? ['ready', 'Get ready', 'First fighter: step up to the bar!']
      : b.status === 'paused' ? ['paused', 'Paused', 'The clock is stopped.']
        : bonus ? ['bonus', 'Bonus stage', 'Krampus is down. Keep pulling: 666, then the world records!']
          : ['free', 'Get on the bar!', 'Every pull-up is a hit on Krampus. Can\'t do one? Jump up and lower slowly, or take a boost: it counts.'];
    if (this.emptyKey !== key) {
      this.emptyKey = key;
      this.empty.className = `ar-empty ${key}`;
      this.empty.replaceChildren(h('div.ar-empty-t.t-spice', title), h('div.ar-empty-s', text));
    }
  }

  renderSquad(s, P, activePid) {
    const hits = Object.fromEntries(s.boss.contrib);
    const list = s.players.filter((p) => !p.away || hits[p.id]).sort((a, b) => (hits[b.id] ?? 0) - (hits[a.id] ?? 0));
    const key = JSON.stringify([list.map((p) => [p.id, hits[p.id] ?? 0, p.head]), activePid]);
    if (key === this.squadKey) return;
    this.squadKey = key;
    const n = Math.max(1, list.length);
    const size = Math.max(28, Math.min(innerHeight * 0.075, (innerWidth * 0.94) / n - innerWidth * 0.008));
    this.squadRow.style.setProperty('--sq', `${size}px`);
    const fighters = list.filter((p) => hits[p.id]).length;
    this.squadTitle.textContent = `The party · ${fighters} of ${list.length} have hit Krampus`;
    this.squadRow.replaceChildren(...list.map((p) => h(`figure.sq${p.id === activePid ? '.live' : ''}${hits[p.id] ? '' : '.cold'}`, { style: { '--c': p.color } },
      h('img.head', { src: p.head, alt: '' }), h('figcaption.num', String(hits[p.id] ?? 0)))));
  }

  // ---------- moments ----------

  hit(fx, p) {
    if (!p || !this.on) return;
    this.boss.hit(1 + Math.min(1.5, (fx.combo ?? 1) / 15));
    sfx.hit();
    const box = this.stage.getBoundingClientRect();
    const { x, y, r } = this.center();
    // Off either side of the boss, so the numbers don't fly into its speech bubble.
    const side = Math.random() < 0.5 ? -1 : 1;
    const n = h('div.ar-dmg', { style: { '--c': p.color, left: `${x - box.left + side * r.width * (0.3 + Math.random() * 0.25)}px`, top: `${y - box.top - r.height * Math.random() * 0.25}px` } },
      h('img.head', { src: p.head, alt: '' }), '−1');
    this.stage.append(n);
    setTimeout(() => n.remove(), 1000);
    const old = this.stage.querySelectorAll('.ar-dmg');
    if (old.length > 10) old[0].remove();
    this.particles?.burst(x, y, { n: 12, colors: ['#ffffff', p.color, '#e8263f'], speed: 10, life: 30, size: 9 });
    shake(this.stage, 5, 220);
  }

  combo(fx, p) {
    const word = COMBO_WORDS[fx.combo];
    if (!word || !p || !this.on) return;
    this.callout.replaceChildren(h('b', `${fx.combo} hits`), h('small', word));
    this.callout.classList.remove('on');
    void this.callout.offsetWidth;
    this.callout.classList.add('on');
    sfx.combo(fx.combo);
    const r = this.fighter.getBoundingClientRect();
    this.particles?.burst(r.left + r.width / 2, r.top + r.height * 0.4, { n: 20 + fx.combo * 2, colors: [p.color, '#ffffff', '#ffcc4d'], speed: 12 });
    if (fx.combo >= 10) this.taunt(pick(TAUNTS.combo), { cls: 'hurt' });
    shake(this.el, Math.min(18, 4 + fx.combo / 2), 380);
  }

  // A quarter of his HP gone: Krampus turns into his next form.
  mutate(form) {
    const f = FORMS[form];
    if (!f?.say) return;
    this.showSplash('Krampus transforms!', f.name, { ms: 3600, cls: `form${form}` });
    this.boss.mutate(form);
    setTimeout(() => this.taunt(f.taunt, { cls: 'hurt', ms: 5000 }), 1400);
    say(f.say, { loud: true });
    sfx.mutate();
    flash(f.color);
    shake(this.el, 18, 900);
    const { x, y } = this.center();
    this.particles?.burst(x, y, { n: 110, colors: [f.color, '#ffffff', '#020507'], speed: 16, life: 60, size: 10 });
  }

  // CONTINUE? ran out: Krampus laughs at the empty bar (he never heals).
  laugh() {
    this.taunt(pick(TAUNTS.laugh), { voice: true });
    sfx.penalty();
    shake(this.stage, 10, 500);
  }

  start() {
    this.reset();
    for (const n of ['1', '2', '3', '4', '5']) prefetch(n, 'count');
    setTimeout(() => this.taunt(pick(TAUNTS.start), { ms: 5000, voice: true }), 2600);
  }

  final5() {
    this.taunt(pick(TAUNTS.final5), { voice: true });
  }

  ko() {
    const { x, y } = this.center();
    this.particles?.burst(x, y, { n: 140, colors: FIRE, speed: 18, life: 70, size: 11 });
    shake(this.el, 26, 800);
    setTimeout(() => this.taunt(pick(TAUNTS.ko), { ms: 6000 }), 900);
  }

  reset() {
    this.boss.reset();
    this.lastCount = null;
    this.contFor = null;
    this.emptyKey = '';
    this.lastTaunt = Date.now();
    for (const n of this.stage.querySelectorAll('.ar-dmg')) n.remove();
  }

  // The fight is over: stop drawing the fighter.
  stop() {
    if (!this.on) return;
    this.on = false;
    this.sprite.setPlayer(null);
    this.count.classList.remove('on');
    this.lastCount = null;
  }
}
