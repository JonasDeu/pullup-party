// Append-only event log. Every rep, check-in and host action is one JSON line,
// so the whole party can be rebuilt after a crash or restart.
import fs from 'node:fs';

export class EventStore {
  constructor(file) {
    this.file = file;
    this.events = [];
    this.backlog = []; // lines a failed write still owes the file
  }

  load() {
    this.events = [];
    if (!fs.existsSync(this.file)) return this.events;
    for (const line of fs.readFileSync(this.file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { this.events.push(JSON.parse(line)); } catch { /* torn last line after a crash */ }
    }
    return this.events;
  }

  // A full disk or a locked file for a moment must not stop the party: the event stays in
  // memory and goes to the file with the next one. The leading newline after a failure puts
  // any half-written line on its own, where load() skips it.
  append(evt) {
    this.events.push(evt);
    const retry = this.backlog.length > 0;
    this.backlog.push(JSON.stringify(evt) + '\n');
    try {
      fs.appendFileSync(this.file, (retry ? '\n' : '') + this.backlog.join(''));
      if (retry) console.log(`  [store] saved ${this.backlog.length} delayed events`);
      this.backlog = [];
    } catch (err) {
      if (!retry) console.error(`  [store] could not save to ${this.file} (${err.code ?? err.message}). Keeping it in memory, retrying with the next event.`);
    }
  }

  rewrite(events) {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, events.map((e) => JSON.stringify(e) + '\n').join(''));
    fs.renameSync(tmp, this.file);
    this.events = events;
    this.backlog = [];
  }

  archive() {
    if (!fs.existsSync(this.file)) return null;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = this.file.replace(/\.ndjson$/, `.${stamp}.ndjson`);
    fs.renameSync(this.file, dest);
    this.events = [];
    this.backlog = [];
    return dest;
  }
}
