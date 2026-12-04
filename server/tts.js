// The announcer's voice for screens that can't speak by themselves (the Fire TV browser): this PC
// says each line into a WAV file once (Windows speech, tts.ps1) and the screens play it. Lines are
// cached on disk, so a line the screens heard before comes back at once.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

// How each voice is made: the PC speaks a little fast, the screens play it back slower and deeper
// (playback rate in voice.js), which turns a plain voice into an announcer or a boss.
export const VOICES = {
  announcer: { rate: 1 },
  boss: { rate: 3 },
  count: { rate: 2 },
};

const JOB_MS = 10000;

export class Tts {
  constructor(dir) {
    this.dir = dir;
    this.proc = null;
    this.ready = false;
    this.voice = null;
    this.jobs = new Map(); // id -> { resolve, reject, timer }
    this.pending = new Map(); // file -> promise (two screens asking for the same line at once)
    this.readyWaiters = []; // callers waiting for the worker to say READY
    this.failures = 0;
    this.buf = '';
    fs.mkdirSync(dir, { recursive: true });
  }

  info() {
    return { ready: this.ready, voice: this.voice };
  }

  start() {
    if (process.platform !== 'win32' || this.proc || this.stopped || this.failures > 3) return;
    const script = path.join(import.meta.dirname, 'tts.ps1');
    let proc;
    try {
      proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    } catch {
      this.failures += 1;
      return;
    }
    this.proc = proc;
    proc.on('error', () => {});
    proc.stdin.on('error', () => {});
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        this.onLine(line);
      }
    });
    proc.on('exit', () => {
      this.proc = null;
      this.ready = false;
      this.failures += 1;
      for (const [id, j] of this.jobs) { clearTimeout(j.timer); j.reject(new Error('voice stopped')); this.jobs.delete(id); }
      this.settleReady(new Error('voice stopped'));
      if (!this.stopped) setTimeout(() => this.start(), 3000);
    });
  }

  stop() {
    this.stopped = true;
    try { this.proc?.kill(); } catch { /* gone */ }
  }

  onLine(line) {
    if (line.startsWith('READY ')) {
      this.ready = true;
      this.failures = 0;
      this.voice = line.slice(6);
      console.log(`  Announcer voice: ${this.voice.split('|')[1]}`);
      this.settleReady(null);
      return;
    }
    if (line === 'NOVOICE') {
      this.failures = 99; // no English voice on this PC: the screens use their own
      console.log('  Announcer voice: no English voice on this PC, screens use their own');
      this.settleReady(new Error('no English voice'));
      return;
    }
    const m = /^(OK|ERR) (\S+)\s*(.*)$/.exec(line);
    const job = m && this.jobs.get(m[2]);
    if (!job) return;
    this.jobs.delete(m[2]);
    clearTimeout(job.timer);
    if (m[1] === 'OK') job.resolve();
    else job.reject(new Error(m[3] || 'speech failed'));
  }

  settleReady(err) {
    for (const w of this.readyWaiters) { clearTimeout(w.timer); if (err) w.reject(err); else w.resolve(); }
    this.readyWaiters = [];
  }

  whenReady() {
    if (this.ready) return Promise.resolve();
    this.start();
    if (!this.proc) return Promise.reject(new Error('no voice on this PC'));
    return new Promise((resolve, reject) => {
      const w = { resolve, reject, timer: setTimeout(() => { this.readyWaiters = this.readyWaiters.filter((x) => x !== w); reject(new Error('voice not ready')); }, 15000) };
      this.readyWaiters.push(w);
    });
  }

  write(job) {
    this.jobs.set(job.id, job);
    job.timer = setTimeout(() => {
      this.jobs.delete(job.id);
      job.reject(new Error('speech timed out'));
    }, JOB_MS);
    this.proc.stdin.write(`${job.id}\t${job.rate}\t${job.file}\t${Buffer.from(job.text, 'utf8').toString('base64')}\n`);
  }

  // Resolves to the WAV file for this line in this voice, making it first if needed.
  async file(text, preset = 'announcer') {
    const v = VOICES[preset] ?? VOICES.announcer;
    text = String(text ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!text) throw new Error('nothing to say');
    await this.whenReady();
    const key = crypto.createHash('sha1').update(`${this.voice ?? ''}|${v.rate}|${text}`).digest('hex').slice(0, 20);
    const file = path.join(this.dir, `${key}.wav`);
    if (fs.existsSync(file)) return file;
    if (this.pending.has(file)) return this.pending.get(file);
    const p = new Promise((resolve, reject) => {
      this.write({ id: crypto.randomBytes(4).toString('hex'), rate: v.rate, file, text, resolve, reject });
    }).then(() => file).finally(() => this.pending.delete(file));
    this.pending.set(file, p);
    return p;
  }

  // Lines that must come without delay (the countdown): made once at startup.
  warm(lines) {
    for (const [text, preset] of lines) this.file(text, preset).catch(() => {});
  }
}
