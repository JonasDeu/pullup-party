// Check-in: name and role (pulling, or an elf who cheers), a photo that gets cut into a round
// sticker head (used on every screen tonight), your light color and your fighter's outfit
// (virtual: nobody brings anything). Used on guest phones and on the bar tablet.
//
//   new Creator(root, { palette, gear, players, onDone(player), onCancel, edit, niceMin })
//
// niceMin (optional): the Naughty List's minutes, for the line on the last step.
// It posts the guest itself (POST /api/players, or /api/players/:id when editing) and hands the
// server's player to onDone.
import { h } from './util.js';
import { sfx, unlockAudio } from './sfx.js';
import { BigHead } from './bighead.js';

const HEAD_SIZE = 256;
const PORTRAIT_SIZE = 480;
const STEPS = ['Name', 'Photo', 'Color', 'Outfit', 'Go'];
const ROLE_TEXT = {
  puller: ['💪', 'Pulling', 'On Krampus\' list: one pull-up now and then. Can\'t do one yet? Jump up and lower slowly, it counts.'],
  elf: ['🧝', 'Elf', 'No pull-ups needed: you cheer, take the photos, vote. Not on the Naughty List. (You still can pull or try the dead hang, any time.)'],
};

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // Downscale big phone photos once so framing stays smooth.
      const max = 1600;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo. Try another one.')); };
    img.src = url;
  });
}

// The round sticker: the face in a white ring with a dark outline.
export function renderHead(src, cx, cy, r, size = HEAD_SIZE) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const mid = size / 2;
  const ring = size * 0.045;
  const R = mid - ring - size * 0.02;
  g.beginPath(); g.arc(mid, mid, R + ring + size * 0.015, 0, Math.PI * 2); g.fillStyle = '#020507'; g.fill();
  g.beginPath(); g.arc(mid, mid, R + ring, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
  g.save();
  g.beginPath(); g.arc(mid, mid, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#1b2a26'; g.fillRect(0, 0, size, size);
  g.drawImage(src, cx - r, cy - r, r * 2, r * 2, mid - R, mid - R, R * 2, R * 2);
  g.restore();
  return c.toDataURL('image/png');
}

// A square portrait around the face (head and shoulders), for the big screens.
export function renderPortrait(src, cx, cy, r) {
  const half = Math.min(r * 1.8, src.width / 2, src.height / 2);
  const x = Math.max(0, Math.min(src.width - half * 2, cx - half));
  const y = Math.max(0, Math.min(src.height - half * 2, cy + r * 0.55 - half));
  const c = document.createElement('canvas');
  c.width = c.height = PORTRAIT_SIZE;
  c.getContext('2d').drawImage(src, x, y, half * 2, half * 2, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
  return c.toDataURL('image/jpeg', 0.86);
}

const shakeEl = (el) => el.animate?.([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 240);

export class Creator {
  constructor(root, { palette = [], gear = [], players = [], onDone, onCancel, edit = null, niceMin = null } = {}) {
    this.root = root;
    this.niceMin = Number(niceMin) > 0 ? Number(niceMin) : null;
    this.palette = palette?.length ? palette : ['#ff2d55'];
    this.gearList = Array.isArray(gear) ? gear : [];
    this.players = (players ?? []).filter((p) => p.id !== edit?.id);
    this.onDone = onDone;
    this.onCancel = onCancel;
    this.edit = edit;
    const used = new Set(this.players.map((p) => p.color));
    this.data = edit
      ? { name: edit.name ?? '', role: edit.role === 'elf' ? 'elf' : 'puller', color: edit.color ?? this.palette[0], gear: [...(edit.gear ?? [])], head: null, photo: null }
      : { name: '', role: 'puller', color: this.palette.find((c) => !used.has(c)) ?? this.palette[0], gear: [], head: null, photo: null };
    this.gearTouched = Boolean(edit);
    this.src = null;
    this.step = 0;
    root.classList.add('creator');
    this.render();
  }

  shell(title, body, actions) {
    this.root.replaceChildren(
      h('div.cr-top',
        h('div.cr-steps', STEPS.map((s, i) => h(`span${i === this.step ? '.on' : ''}${i < this.step ? '.done' : ''}`, s))),
        this.onCancel ? h('button.btn.btn-ghost.cr-x', { type: 'button', onclick: () => this.onCancel(), 'aria-label': 'Close' }, '✕') : null),
      h('h2.cr-title.t-spice', title),
      h('div.cr-body', body),
      h('div.cr-actions', actions),
    );
  }

  go(step) {
    this.step = step;
    sfx.tap();
    this.render();
    this.root.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }

  render() {
    unlockAudio();
    [this.stepName, this.stepPhoto, this.stepColor, this.stepGear, this.stepGo][this.step].call(this);
  }

  // ---------- 1: name, and pulling or elf ----------

  stepName() {
    const input = h('input#cr-name', { type: 'text', maxLength: 24, placeholder: 'Your name', value: this.data.name, autocomplete: 'off', enterKeyHint: 'next', 'aria-label': 'Your name' });
    const roleHint = h('p.cr-hint.cr-role-hint', ROLE_TEXT[this.data.role][2]);
    const roles = h('div.cr-roles', { role: 'radiogroup', 'aria-label': 'Tonight I am' }, Object.entries(ROLE_TEXT).map(([id, [ic, label]]) => h(
      `button.cr-role${this.data.role === id ? '.sel' : ''}`,
      {
        type: 'button', role: 'radio', 'aria-checked': this.data.role === id ? 'true' : 'false',
        onclick: (ev) => {
          this.data.role = id;
          sfx.tap();
          for (const b of roles.children) { b.classList.toggle('sel', b === ev.currentTarget); b.setAttribute('aria-checked', b === ev.currentTarget ? 'true' : 'false'); }
          roleHint.textContent = ROLE_TEXT[id][2];
        },
      },
      h('span.cr-role-ic', ic), h('b', label))));
    const err = h('p.cr-err');
    const next = () => {
      const v = input.value.replace(/[<>]/g, '').trim();
      if (!v) { input.focus(); shakeEl(input); return; }
      if (this.players.some((p) => p.name.toLowerCase() === v.toLowerCase())) {
        err.textContent = `${v} is already here. Add a letter (like ${v} B), or find yourself in the list.`;
        shakeEl(input);
        return;
      }
      this.data.name = v;
      this.go(1);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') next(); });
    input.addEventListener('input', () => { err.textContent = ''; });
    this.shell(this.edit ? 'Your name' : 'Who are you?', [h('p.cr-hint', 'The name your friends call you. It shows up on the TV.'), input, err,
      h('div.cr-label', 'Tonight I am'), roles, roleHint],
      [h('button.btn.btn-fire.cr-next', { type: 'button', onclick: next }, 'Next ▶')]);
    if (matchMedia('(pointer: fine)').matches || !this.edit) setTimeout(() => input.focus({ preventScroll: true }), 60);
  }

  // ---------- 2: photo (optional) ----------

  stepPhoto() {
    if (this.src) return this.stepFrame();
    const fileCam = h('input', { type: 'file', accept: 'image/*', capture: 'user', hidden: true });
    const fileLib = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const err = h('p.cr-err');
    const onFile = async (input) => {
      const f = input.files?.[0];
      if (!f) return;
      err.textContent = 'Loading the photo…';
      try {
        this.src = await loadImage(f);
        await this.autoFrame();
        this.render();
      } catch (e) { err.textContent = e.message; }
    };
    fileCam.addEventListener('change', () => onFile(fileCam));
    fileLib.addEventListener('change', () => onFile(fileLib));
    const current = this.data.head ?? this.edit?.head;
    this.shell('Your face', [
      h('p.cr-hint', 'A selfie becomes your round sticker head. It shows up on the TV every time you pull.'),
      current && this.edit ? h('div.cr-current', h('img.head', { src: current, alt: 'Your current head' }), h('small', 'Your head now')) : null,
      h('div.cr-photo-btns',
        h('button.btn.btn-fire.cr-big', { type: 'button', onclick: () => fileCam.click() }, '📸 Take a selfie'),
        h('button.btn.btn-cyan', { type: 'button', onclick: () => fileLib.click() }, 'From gallery')),
      err, fileCam, fileLib,
    ], [
      h('button.btn.btn-ghost', { type: 'button', onclick: () => this.go(0) }, '◀ Back'),
      this.edit
        ? h('button.btn', { type: 'button', onclick: () => { this.data.head = null; this.data.photo = null; this.go(2); } }, 'Keep my photo ▶')
        : h('button.btn', { type: 'button', onclick: () => { this.data.head = null; this.data.photo = null; this.go(2); } }, 'Skip: be a pixel monster'),
    ]);
  }

  async autoFrame() {
    const s = this.src;
    this.frame = { cx: s.width / 2, cy: s.height * 0.42, r: Math.min(s.width, s.height) * 0.28 };
    if ('FaceDetector' in window) {
      try {
        const faces = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(s);
        const b = faces[0]?.boundingBox;
        if (b) this.frame = { cx: b.x + b.width / 2, cy: b.y + b.height * 0.45, r: Math.max(b.width, b.height) * 0.8 };
      } catch { /* manual framing */ }
    }
  }

  stepFrame() {
    const s = this.src;
    const view = h('canvas.cr-frame');
    const preview = h('img.head.cr-preview', { alt: 'Your sticker head' });
    const slider = h('input.cr-zoom', { type: 'range', min: 8, max: 70, step: 1, value: Math.round((this.frame.r / Math.min(s.width, s.height)) * 100), 'aria-label': 'Head size' });
    const V = 340;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    view.width = V * dpr;
    view.height = V * dpr;
    const k = Math.min(V / s.width, V / s.height);
    const ox = (V - s.width * k) / 2;
    const oy = (V - s.height * k) / 2;
    const g = view.getContext('2d');
    const draw = () => {
      const f = this.frame;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#020507'; g.fillRect(0, 0, V, V);
      g.drawImage(s, ox, oy, s.width * k, s.height * k);
      g.fillStyle = 'rgba(2,5,7,.62)';
      g.beginPath(); g.rect(0, 0, V, V); g.arc(ox + f.cx * k, oy + f.cy * k, f.r * k, 0, Math.PI * 2, true); g.fill('evenodd');
      g.setLineDash([8, 6]); g.lineWidth = 3; g.strokeStyle = '#ffcc4d';
      g.beginPath(); g.arc(ox + f.cx * k, oy + f.cy * k, f.r * k, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    };
    let pending = false;
    const refresh = () => {
      draw();
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; preview.src = renderHead(s, this.frame.cx, this.frame.cy, this.frame.r, 160); });
    };
    let drag = null;
    view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: this.frame.cx, cy: this.frame.cy }; });
    view.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const scale = V / view.getBoundingClientRect().width;
      this.frame.cx = Math.max(0, Math.min(s.width, drag.cx + ((e.clientX - drag.x) * scale) / k));
      this.frame.cy = Math.max(0, Math.min(s.height, drag.cy + ((e.clientY - drag.y) * scale) / k));
      refresh();
    });
    view.addEventListener('pointerup', () => { drag = null; });
    view.addEventListener('pointercancel', () => { drag = null; });
    slider.addEventListener('input', () => { this.frame.r = (Number(slider.value) / 100) * Math.min(s.width, s.height); refresh(); });
    this.shell('Frame your head', [
      h('div.cr-frame-wrap', view, h('div.cr-preview-box', preview, h('small', 'Your sticker'))),
      h('p.cr-hint', 'Drag the circle onto your face. The slider sets how much head you get.'),
      slider,
    ], [
      h('button.btn.btn-ghost', { type: 'button', onclick: () => { this.src = null; this.render(); } }, 'Retake'),
      h('button.btn.btn-fire.cr-next', {
        type: 'button',
        onclick: () => {
          const f = this.frame;
          this.data.head = renderHead(s, f.cx, f.cy, f.r);
          this.data.photo = renderPortrait(s, f.cx, f.cy, f.r);
          this.go(2);
        },
      }, 'Looks good ▶'),
    ]);
    refresh();
  }

  // ---------- 3: color ----------

  stepColor() {
    const used = new Set(this.players.map((p) => p.color));
    const head = this.data.head ?? this.edit?.head;
    const swatches = h('div.cr-colors', this.palette.map((col) => h(
      `button.cr-color${this.data.color === col ? '.sel' : ''}${used.has(col) ? '.used' : ''}`,
      { type: 'button', style: { '--c': col }, 'aria-label': `Color ${col}${used.has(col) ? ' (someone has it already)' : ''}`, onclick: () => { this.data.color = col; sfx.tap(); this.render(); } },
    )));
    this.shell('Your color', [
      h('div.cr-color-show', { style: { '--c': this.data.color } },
        head ? h('img.head', { src: head, alt: '' }) : h('span.cr-monster', '👾'),
        h('b', this.data.name)),
      h('p.cr-hint', 'The lamp at the bar glows in your color while you pull. Colors with a dot are taken already, but you can share.'),
      swatches,
    ], [
      h('button.btn.btn-ghost', { type: 'button', onclick: () => this.go(1) }, '◀ Back'),
      h('button.btn.btn-fire.cr-next', { type: 'button', onclick: () => this.go(this.gearList.length ? 3 : 4) }, 'Next ▶'),
    ]);
  }

  // ---------- 4: the outfit (virtual, just for show) ----------

  // The fighter in its door frame, dressed live as you tap. Tap it for a pull-up.
  stepGear() {
    // An elf who has not picked anything yet starts with the hat.
    if (!this.gearTouched && this.data.role === 'elf' && !this.data.gear.length) this.data.gear = ['elfhat'];
    const chosen = new Set(this.data.gear);
    const stage = h('div.cr-fit-preview', { title: 'Tap me' });
    const fighter = new BigHead(stage);
    const dress = () => fighter.setPlayer({ id: 'preview', color: this.data.color, head: this.data.head ?? this.edit?.head ?? null, gear: [...chosen] });
    dress();
    stage.addEventListener('click', () => { fighter.rep(); sfx.tap(); });
    const chips = h('div.cr-gear', this.gearList.map((g) => h(
      `button.cr-chip${chosen.has(g.id) ? '.sel' : ''}`,
      {
        type: 'button',
        'aria-pressed': chosen.has(g.id) ? 'true' : 'false',
        onclick: (ev) => {
          const on = !chosen.has(g.id);
          if (on) chosen.add(g.id); else chosen.delete(g.id);
          this.gearTouched = true;
          this.data.gear = this.gearList.filter((x) => chosen.has(x.id)).map((x) => x.id);
          const b = ev.currentTarget;
          b.classList.toggle('sel', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.querySelector('.cr-chip-ok')?.remove();
          if (on) b.append(h('span.cr-chip-ok', '✓'));
          next.textContent = chosen.size ? 'Next ▶' : 'Just me ▶';
          dress();
          if (on) fighter.rep();
          sfx.tap();
        },
      },
      h('span.cr-chip-ic', g.icon ?? '✨'), h('span', g.name), chosen.has(g.id) ? h('span.cr-chip-ok', '✓') : null,
    )));
    const next = h('button.btn.btn-fire.cr-next', { type: 'button', onclick: () => this.go(4) }, chosen.size ? 'Next ▶' : 'Just me ▶');
    this.shell('Dress up your fighter', [
      h('p.cr-hint', 'Nothing to bring: your fighter wears it on the TV every time you pull. Mix whatever you like.'),
      h('div.cr-fit', stage, chips),
    ], [
      h('button.btn.btn-ghost', { type: 'button', onclick: () => this.go(2) }, '◀ Back'),
      next,
    ]);
  }

  // ---------- 5: summary and check-in ----------

  stepGo() {
    const d = this.data;
    const err = h('p.cr-err');
    const btn = h('button.btn.btn-gold.cr-big.cr-next', { type: 'button' }, this.edit ? 'Save' : 'Check in');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      err.textContent = '';
      try {
        const body = this.edit ? this.changes() : { name: d.name, role: d.role, color: d.color, gear: d.gear, head: d.head, photo: d.photo };
        const res = await fetch(this.edit ? `/api/players/${encodeURIComponent(this.edit.id)}` : '/api/players', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || 'Check-in failed. Try again.');
        if (!this.edit) sfx.challenger();
        this.onDone?.(out.player);
      } catch (e) {
        err.textContent = e.message === 'Failed to fetch' ? 'No connection to the party server. Same Wi-Fi? Try again.' : e.message;
        btn.disabled = false;
      }
    });
    const shownHead = d.head ?? this.edit?.head;
    const gear = this.gearList.filter((g) => d.gear.includes(g.id));
    this.shell(this.edit ? 'All good?' : 'Ready?', [
      h('div.cr-card', { style: { '--c': d.color } },
        shownHead ? h('img.head.cr-card-head', { src: shownHead, alt: '' }) : h('div.cr-card-monster', 'Pixel monster incoming'),
        h('div.cr-card-txt',
          h('b.t-spice', d.name),
          h('span.cr-card-role', `${ROLE_TEXT[d.role][0]} ${d.role === 'elf' ? 'Elf: cheering, no pull-ups needed' : 'Pulling: on Krampus\' list'}`),
          gear.length ? h('span.cr-card-gear', gear.map((g) => h('span', { title: g.name }, g.icon))) : h('small', 'No outfit. You can dress up later.'),
          h('span.cr-card-color', h('i'), 'Your light color'))),
      this.edit ? null : h('p.cr-hint', d.role === 'elf'
        ? 'Tonight: cheer from your phone (your face flies up on the TV), open the doors of the advent calendar and vote at the end. Later: the dead hang challenge, for everyone.'
        : `Tonight: one pull-up ${this.niceMin ? `every ${Number(this.niceMin.toFixed(1))} minutes` : 'now and then'} keeps Krampus away. Photo missions wait behind the doors of the advent calendar.`),
      err,
    ], [
      h('button.btn.btn-ghost', { type: 'button', onclick: () => this.go(this.gearList.length ? 3 : 2) }, '◀ Back'),
      btn,
    ]);
  }

  // Edit: only what changed (the server keeps the rest).
  changes() {
    const d = this.data;
    const e = this.edit;
    const out = { gear: d.gear };
    if (d.name && d.name !== e.name) out.name = d.name;
    if (d.role !== (e.role ?? 'puller')) out.role = d.role;
    if (d.color && d.color !== e.color) out.color = d.color;
    if (d.head) out.head = d.head;
    if (d.photo) out.photo = d.photo;
    return out;
  }
}
