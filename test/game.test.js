// The game rules, without a server: run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game/game.js';
import { computeAwards } from '../server/game/awards.js';
import { LANDMARKS } from '../server/content.js';

const MIN = 60000;
const T0 = new Date(2026, 11, 5, 19, 30).getTime();

// An in-memory log instead of data/events.ndjson.
class MemoryStore {
  constructor() { this.events = []; }
  append(e) { this.events.push(e); }
}

function setup(names = ['Ann', 'Ben', 'Cem'], { elves = [] } = {}) {
  const game = new Game(new MemoryStore());
  const fx = [];
  game.on('fx', (f) => fx.push(f));
  names.forEach((name, i) => game.commit({ e: 'player', pid: `p${i}`, name, color: '#ff2d55', role: elves.includes(name) ? 'elf' : 'puller', t: T0 + i }));
  return { game, fx, at: (min) => T0 + min * MIN };
}

const rep = (game, pid, t) => game.commit({ e: 'rep', pid, t });
const startParty = (game, t) => game.commit({ e: 'plan_done', step: 'intro', at: t, how: 'now', t });

test('taps close together are one set, a pause ends it', () => {
  const { game, at } = setup();
  rep(game, 'p0', at(1));
  rep(game, 'p0', at(1) + 2000);
  rep(game, 'p0', at(1) + 4000);
  rep(game, 'p0', at(2)); // a minute later: a new set
  game.tick(at(3));
  const p = game.players.get('p0');
  assert.equal(p.total, 4);
  assert.equal(p.sets, 2);
  assert.equal(p.best, 3);
});

test('the Naughty List waits for the intro, then catches whoever skips the bar', () => {
  const { game, fx, at } = setup();
  game.tick(at(60));
  assert.equal(game.naughty.snapshot(at(60)).sack.length, 0, 'no clock before the intro');

  startParty(game, at(30));
  rep(game, 'p0', at(45));
  game.tick(at(59));
  assert.equal(game.naughty.status(game.players.get('p1'), at(54)), 'nice');
  assert.equal(game.naughty.status(game.players.get('p1'), at(56)), 'warn', 'Krampus is watching for the last 5 minutes');

  game.tick(at(60));
  const sack = game.naughty.snapshot(at(60)).sack;
  assert.deepEqual(sack.sort(), ['p1', 'p2'], 'both missed their first 30 minutes');
  assert.deepEqual(fx.find((f) => f.fx === 'naughty').pids.sort(), ['p1', 'p2'], 'one shaming for both');

  rep(game, 'p1', at(65));
  assert.equal(game.players.get('p1').inSack, null, 'one pull-up gets you out');
  assert.equal(game.players.get('p1').sackMs, 5 * MIN);
  assert.ok(fx.some((f) => f.fx === 'redeemed' && f.pid === 'p1'));
  assert.equal(game.players.get('p1').dueAt, at(95));
});

test('a pause moves every deadline back', () => {
  const { game, at } = setup(['Ann']);
  startParty(game, at(0));
  assert.equal(game.players.get('p0').dueAt, at(30));
  game.commit({ e: 'clock', on: false, t: at(10) });
  game.tick(at(40));
  assert.equal(game.players.get('p0').inSack, null, 'nobody goes in the sack during a pause');
  game.commit({ e: 'clock', on: true, t: at(40) });
  assert.equal(game.players.get('p0').dueAt, at(60));
});

test('away guests are left alone, and come back with a pull-up', () => {
  const { game, at } = setup(['Ann', 'Ben']);
  startParty(game, at(0));
  game.commit({ e: 'away', pid: 'p1', on: true, t: at(5) });
  rep(game, 'p0', at(29));
  game.tick(at(31));
  assert.equal(game.players.get('p1').inSack, null);
  rep(game, 'p1', at(40));
  assert.equal(game.players.get('p1').away, false);
  assert.equal(game.players.get('p1').dueAt, at(70));
});

test('in the sack for too long counts as gone home', () => {
  const { game, at } = setup(['Ann']);
  startParty(game, at(0));
  game.tick(at(30));
  assert.ok(game.players.get('p0').inSack != null);
  game.tick(at(89));
  assert.equal(game.players.get('p0').away, false);
  game.tick(at(90));
  const p = game.players.get('p0');
  assert.equal(p.away, true, '90 minutes without a pull-up');
  assert.equal(p.inSack, null);
  assert.equal(p.sackMs, 60 * MIN);
});

test('Everybody Up!: all done is a win', () => {
  const { game, fx, at } = setup(['Ann', 'Ben']);
  startParty(game, at(0));
  game.commit({ e: 'raid_start', rid: 'r1', durMs: 3 * MIN, need: ['p0', 'p1'], why: 'host', t: at(10) });
  rep(game, 'p0', at(10.5));
  rep(game, 'p1', at(11));
  game.tick(at(11) + 300);
  const end = fx.find((f) => f.fx === 'raid_end');
  assert.equal(end.result, 'won');
  assert.equal(end.tookMs, 1 * MIN);
  assert.equal(game.raids.current, null);
});

test('Everybody Up!: whoever misses it goes in the sack', () => {
  const { game, fx, at } = setup(['Ann', 'Ben', 'Cem']);
  startParty(game, at(0));
  game.commit({ e: 'raid_start', rid: 'r1', durMs: 3 * MIN, need: ['p0', 'p1', 'p2'], why: 'plan', t: at(10) });
  rep(game, 'p0', at(11));
  game.tick(at(13) + 100);
  const end = fx.find((f) => f.fx === 'raid_end');
  assert.equal(end.result, 'lost');
  assert.deepEqual(end.missed.sort(), ['p1', 'p2']);
  assert.ok(game.players.get('p1').inSack != null);
  assert.equal(game.players.get('p0').inSack, null);
  // A replay of the log ends in the same place.
  const sackBefore = game.naughty.snapshot(at(14)).sack;
  game.rebuild();
  assert.deepEqual(game.naughty.snapshot(at(14)).sack, sackBefore);
});

test('Everybody Up!: the clock starts after the get-ready, pull-ups before it do not count', () => {
  const { game, fx, at } = setup(['Ann', 'Ben']);
  startParty(game, at(0));
  game.commit({ e: 'raid_start', rid: 'r1', durMs: 3 * MIN, readyMs: 45000, need: ['p0', 'p1'], why: 'plan', t: at(10) });
  assert.equal(game.raids.current.startAt, at(10) + 45000);
  assert.equal(game.raids.current.endAt, at(13) + 45000);
  rep(game, 'p0', at(10.5)); // still getting ready
  assert.equal(game.raids.current.done.size, 0);
  rep(game, 'p0', at(11));
  rep(game, 'p1', at(12));
  game.tick(at(12) + 100);
  assert.equal(fx.find((f) => f.fx === 'raid_end').result, 'won');
});

test('elves cheer: no Naughty List, no Everybody Up!, no extra HP for Krampus', () => {
  const { game, fx, at } = setup(['Ann', 'Elf'], { elves: ['Elf'] });
  startParty(game, at(0));
  assert.equal(game.players.get('p1').dueAt, null);
  game.tick(at(45));
  assert.deepEqual(game.naughty.snapshot(at(45)).sack, ['p0'], 'only the puller goes in the sack');
  assert.equal(game.naughty.status(game.players.get('p1'), at(45)), 'elf');
  assert.deepEqual(game.raids.present(), ['p0']);
  assert.equal(game.boss.hpFor(), 300);
  // An elf's pull-up still counts for the party.
  rep(game, 'p1', at(46));
  assert.equal(game.partyReps, 1);
  // Becoming a puller: a fresh deadline. Becoming an elf: out of the sack.
  game.commit({ e: 'player_upd', pid: 'p1', role: 'puller', t: at(50) });
  assert.equal(game.players.get('p1').dueAt, at(80));
  game.commit({ e: 'player_upd', pid: 'p0', role: 'elf', t: at(55) });
  assert.equal(game.players.get('p0').inSack, null);
  assert.equal(game.players.get('p0').sackMs, 10 * MIN);
  assert.ok(fx.some((f) => f.fx === 'role' && f.pid === 'p0' && f.role === 'elf'));
});

test('dead hang: the server times it, the best hang of each guest counts', () => {
  const { game, fx } = setup(['Ann', 'Ben']);
  assert.equal(game.hangs.open, false);
  const t = Date.now();
  assert.equal(game.hangs.start('p0', t), null);
  assert.match(game.hangs.start('p1', t + 100), /hanging right now/);
  assert.equal(game.hangs.stop(t + 42000), null);
  game.hangs.start('p1', t + 60000);
  game.hangs.stop(t + 60000 + 50000);
  game.hangs.start('p0', t + 120000);
  game.hangs.stop(t + 120000 + 30000); // worse than Ann's first: her best stays 42 s
  game.hangs.start('p1', t + 200000);
  game.hangs.stop(t + 200000 + 800); // a slip: not counted
  assert.deepEqual(game.hangs.board().map((x) => [x.pid, x.ms]), [['p1', 50000], ['p0', 42000]]);
  assert.equal(game.hangs.open, true);
  const ends = fx.filter((f) => f.fx === 'hang_end');
  assert.deepEqual(ends.map((f) => [f.pid, f.rank, f.longest]), [['p0', 1, true], ['p1', 1, true], ['p0', 0, false]]);
  assert.ok(fx.some((f) => f.fx === 'hang_cancel' && f.why === 'short'));
  const awards = computeAwards(game);
  assert.deepEqual(awards.find((a) => a.id === 'hang').winners, [{ pid: 'p1', text: '50 seconds dead hang' }]);
  game.rebuild();
  assert.deepEqual(game.hangs.board().map((x) => x.ms), [50000, 42000], 'the log keeps the hangs');
});

test('Power Hour: hits, forms, K.O.', () => {
  const { game, fx, at } = setup(['Ann']);
  game.commit({ e: 'boss_countdown', hp: 8, durMs: 60 * MIN, cdMs: 30000, t: at(0) });
  assert.equal(game.boss.statusAt(at(0.25)), 'countdown');
  rep(game, 'p0', at(0.25)); // before the start: no hit
  assert.equal(game.boss.b.damage, 0);
  for (let i = 0; i < 8; i++) rep(game, 'p0', at(1) + i * 1000);
  const forms = fx.filter((f) => f.fx === 'boss_mark' && f.kind === 'quarter').map((f) => f.form);
  assert.deepEqual(forms, [2, 3, 4]);
  assert.ok(fx.some((f) => f.fx === 'boss_mark' && f.kind === 'defeated'));
  assert.equal(game.players.get('p0').bossHits, 8);
  assert.equal(game.boss.snapshot(at(2)).ko, true);
});

test('Power Hour HP grows with the guests, a host can fix it', () => {
  const { game } = setup(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
  assert.equal(game.boss.hpFor(), 500);
  game.commit({ e: 'away', pid: 'p0', on: true });
  assert.equal(game.boss.hpFor(), 450);
  game.commit({ e: 'player_upd', pid: 'p1', role: 'elf' });
  assert.equal(game.boss.hpFor(), 400, 'elves add no HP');
  game.commit({ e: 'setting', key: 'bossHp', value: 777 });
  assert.equal(game.boss.hpFor(), 777);
});

test('the climb: landmarks and milestones are celebrated once', () => {
  const { game, fx, at } = setup(['Ann']);
  const empire = LANDMARKS.find((l) => l.id === 'empire');
  for (let i = 0; i < empire.reps; i++) game.commit({ e: 'rep', pid: 'p0', src: 'adjust', t: at(1) + i });
  const passed = LANDMARKS.filter((l) => l.reps <= empire.reps).map((l) => l.id);
  assert.deepEqual(fx.filter((f) => f.fx === 'landmark').map((f) => f.id), passed);
  assert.equal(fx.find((f) => f.fx === 'landmark' && f.id === 'empire').next.id, 'skytree');
  game.undoLast('p0');
  rep(game, 'p0', at(10));
  assert.equal(fx.filter((f) => f.fx === 'landmark' && f.id === 'empire').length, 1, 'an undo does not repeat a landmark');
  const c = game.snapshot().climb;
  assert.equal(c.prev.id, 'empire');
  assert.equal(c.next.id, 'skytree');
  assert.equal(c.toGo, c.next.reps - empire.reps);
  for (let i = empire.reps; i < 1000; i++) game.commit({ e: 'rep', pid: 'p0', src: 'adjust', t: at(20) + i });
  assert.deepEqual(fx.filter((f) => f.fx === 'milestone').map((f) => f.n), [1000]);
});

test('photos open doors; awards count the night', () => {
  const { game, fx, at } = setup(['Ann', 'Ben']);
  startParty(game, at(0));
  game.commit({ e: 'snap', sid: 's1', pid: 'p0', url: '/media/a.jpg', mission: 'selfie', t: at(1) });
  game.commit({ e: 'snap', sid: 's2', pid: 'p1', url: '/media/b.jpg', mission: 'selfie', t: at(2) });
  const snaps = fx.filter((f) => f.fx === 'snap');
  assert.deepEqual(snaps.map((f) => f.first), [true, false]);
  assert.equal(game.photos.snapshot().opened, 1);
  rep(game, 'p0', at(3));
  game.tick(at(31)); // Ben never pulled: in the sack at minute 30
  const awards = computeAwards(game, at(40));
  const by = Object.fromEntries(awards.map((a) => [a.id, a]));
  assert.deepEqual(by.most.winners.map((w) => w.pid), ['p0']);
  assert.deepEqual(by.nice.winners.map((w) => w.pid), ['p0']);
  assert.deepEqual(by.sack.winners.map((w) => w.pid), ['p1']);
});

test('the run of show fires each step once', () => {
  const { game } = setup(['Ann']);
  const due = [];
  game.on('plan_due', (id) => { due.push(id); game.markPlan(id, 'auto', Date.now()); });
  const intro = game.planAt({ key: 'planIntro' });
  game.commit({ e: 'plan_done', step: 'intro', at: intro, how: 'auto', t: intro });
  game.tick(intro + 1000);
  assert.deepEqual(due, []);
  const raid1 = game.planAt({ key: 'planRaid1' });
  game.tick(raid1 + 1000);
  game.tick(raid1 + 2000);
  assert.deepEqual(due, ['raid1']);
});

test('the dead hang waits for a late Power Hour to end', () => {
  const { game } = setup(['Ann']);
  const due = [];
  game.on('plan_due', (id) => { due.push(id); game.markPlan(id, 'auto', Date.now()); });
  const hang = game.planAt({ key: 'planHang' });
  game.commit({ e: 'boss_countdown', hp: 500, durMs: 60 * MIN, cdMs: 30000, t: hang - 20 * MIN });
  game.tick(hang + 1000);
  assert.deepEqual(due, []);
  game.commit({ e: 'boss_stop', t: hang + 5 * MIN });
  game.tick(hang + 5 * MIN + 1000);
  assert.deepEqual(due, ['hang']);
});
