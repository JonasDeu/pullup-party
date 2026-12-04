// The numbers a host can change during the party (host panel → Settings). Every change is an
// event in the log, so a restart keeps it.
import { PARTY } from './content.js';

export const DEFAULT_SETTINGS = {
  // the party
  partyDate: PARTY.date,
  planIntro: '20:00',
  planRaid1: '20:45',
  planBoss: '21:30',
  planHang: '22:40',
  planRaid2: '23:00',
  planVoting: '23:15',
  planRaid3: '23:30',
  planAwards: '23:45',
  planEnd: '00:00',
  // pull-ups
  setGapSec: 10,        // a pause longer than this ends a set
  // the Naughty List
  niceMin: 30,          // minutes between pull-ups before Krampus puts you in the sack
  warnMin: 5,           // "Krampus is watching" this long before the deadline
  goneMin: 90,          // no pull-up for this long: probably gone home, off the list
  // the intro
  introReadySec: 60,    // after the alarm: "the show starts in…", everybody to the TV
  // Everybody Up!
  raidReadySec: 45,     // after the alarm: everybody to the bar, then the clock starts
  raidMin: 3,
  // Power Hour
  bossMin: 60,
  bossHpPerGuest: 50,   // Krampus' HP per guest who is present (at least 300)...
  bossHp: 0,            // ...unless this is set: a fixed HP
  bossCountdownSec: 60, // after the alarm: Krampus is here, fighters line up
  idleWarnSec: 8,       // the bar empty this long in the fight: CONTINUE?
  continueSec: 10,
};

const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;
// Settings where 0 means "off" or "automatic".
const ZERO_OK = new Set(['bossHp', 'warnMin', 'introReadySec', 'raidReadySec']);

export function settingValue(key, raw) {
  if (!(key in DEFAULT_SETTINGS)) return { error: `Unknown setting ${key}` };
  const def = DEFAULT_SETTINGS[key];
  if (typeof def === 'number') {
    const v = Number(raw);
    if (!Number.isFinite(v) || v < 0 || (v === 0 && !ZERO_OK.has(key))) return { error: 'Enter a positive number.' };
    return { value: v };
  }
  const v = String(raw ?? '').trim();
  if (key === 'partyDate') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? { value: v } : { error: 'Date as YYYY-MM-DD, e.g. 2026-12-05.' };
  if (key.startsWith('plan')) return !v || TIME.test(v) ? { value: v } : { error: 'Time as HH:MM, or empty to skip that step.' };
  return { error: `Unknown setting ${key}` };
}

// A run-of-show time ("21:30") on the party night. Before noon = after midnight.
export function clockAt(settings, hhmm) {
  const tm = TIME.exec(hhmm || '') && /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(settings.partyDate || '');
  if (!tm || !dm) return null;
  const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]), 0, 0);
  if (Number(tm[1]) < 12) d.setDate(d.getDate() + 1);
  return d.getTime();
}
