// npm run check: a syntax check of every script in the repo (server, screens, tests, tools),
// so a typo in a screen fails CI instead of the party.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dirs = ['server', 'public', 'test', 'scripts', 'trailer'];
const skip = new Set(['node_modules', '.demo', 'data', 'out', 'frames']);
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(e.name)) files.push(p);
  }
};
for (const d of dirs) if (fs.existsSync(path.join(root, d))) walk(path.join(root, d));

let bad = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (err) {
    bad++;
    console.error(`✗ ${path.relative(root, f)}\n${String(err.stderr || err.message).trim()}\n`);
  }
}
console.log(`${files.length - bad} of ${files.length} files OK`);
process.exit(bad ? 1 : 0);
