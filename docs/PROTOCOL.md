# Screens ↔ server

Every screen opens one WebSocket to `/ws` (see `public/shared/net.js`, which reconnects and keeps a
server-clock offset: use `net.now()` for every countdown). The server sends three kinds of
messages; screens send small JSON messages back. Uploads (new guests, photos) are plain HTTP.

## Server → screens

| message | when | what |
|---|---|---|
| `{type:'state', state}` | on connect, after every change (at most every 150 ms), every 10 s | the full state, below |
| `{type:'fx', fx}` | as it happens | a live effect: sounds, banners, takeovers. Never needed to draw the screen correctly |
| `{type:'lights', lights}` | when the light preview changes | what the real lights show (host panel preview) |
| `{type:'auth', ok}` / `{type:'host_ok', cmd}` / `{type:'error', message}` | replies | host panel and phones |
| binary | bar cam running | one JPEG frame (only to screens that sent `cam_watch`) |

### The state

```js
{
  now,                       // server time (ms); net.now() follows it
  party: { series, name, tagline, date },
  settings: { partyDate, planIntro … planEnd (with planHang), setGapSec, niceMin, warnMin, goneMin,
              introReadySec, raidReadySec, raidMin, bossMin, bossHpPerGuest, bossHp,
              bossCountdownSec, idleWarnSec, continueSec },
  palette: ['#ff2d55', …],   // player colors
  gear: [{ id, name, icon }],          // the outfit a guest's fighter can wear (cosmetic)
  missions: [{ id, door, name, hint }], // the 12 advent-calendar photo missions + { id:'free' }
  phase: 'pre' | 'on' | 'over',        // before the intro, the night, after the end
  players: [{
    id, name, color, head, photo, gear: ['santa', …], sim,
    role: 'puller' | 'elf',    // elves: no Naughty List, no raids, no extra HP for Krampus
    total, sets, best, lastRepAt, bossHits,
    status: 'idle' | 'nice' | 'warn' | 'naughty' | 'away' | 'elf',   // the Naughty List
    dueAt,      // next pull-up due by (ms) while the clock runs, null otherwise
    inSack,     // since when in Krampus' sack (ms) or null
    sackMs, sackCount, away,
    missions: ['selfie', …],  // doors this guest added a photo to
  }],
  totals: { reps, sets, players, present, pullers, official },   // official: frozen count after the end
  live: { run: { pid, count, startT, lastT, prevBest, pb } | null, lastRun },
  climb: { reps, meters, perRep, reached, prev, next, toGo,   // every pull-up lifts the party perRep m
           landmarks: [{ id, name, m, reps, small }] },          // prev/next: landmarks; toGo: pull-ups to next
  milestone: { every: 1000, next },
  naughty: { on, startedAt, pausedAt, niceMin, warnMin, sack: [pid], watch: [pid] },  // watch: due within warnMin
  raid: { current: { id, readyAt, startAt, endAt, why, need: [pid], done: [pid] } | null, last, count, won },
                             // readyAt → startAt: get to the bar; pull-ups count from startAt (GO)
  hangs: { open, live: { pid, startAt } | null,              // the dead hang; live: somebody hangs now
           board: [{ hid, pid, ms, t }],                     // each guest's best, longest first
           list: [{ hid, pid, ms, t }] },                    // every hang
  boss: { status: 'idle'|'countdown'|'running'|'paused'|'ended', hp, damage, hpLeft, ko, koAt,
          startAt, durMs, remainingMs, endedAt, contrib: [[pid, hits]], idle, nextHp, records, history },
  photos: { doors: [{ id, door, name, hint, count, opener: { sid, pid, thumb, url } | null }], opened,
            list: [{ sid, pid, url, thumb, mission, t, cam, likes, liked: [pid] }] },
  votes: { open, categories: [{ id, name, q }], finalists: [sid], voters, ballots: { cat: { voter: target } } },
  plan: [{ id, name, key, raid, at, done, how }],     // the run of show
  gameOver,
  feed: [{ k, pid, text, t }],                         // the ticker
  url, secureUrl,                                      // join address, bar cam (https) address
  house: { fxEnabled, ha, sim: { running, players }, cam: { live, shots }, voice,
           view },  // view: what a host pinned on the TV (naughty / doors / hangs / photos / boss / join) or null
}
```

Krampus' form during the Power Hour: `bossPhase(state.boss)` in `public/shared/boss.js` (1–4, 5 = K.O.).

### Live effects (`fx.fx`)

| fx | payload | meaning |
|---|---|---|
| `rep` | pid, combo, total, party, src, damage | one pull-up (damage: Krampus' hits so far, during the Power Hour) |
| `combo` | pid, combo | 5, 10, 15, 20, 25, 30, 40, 50 in one set |
| `pb` | pid, combo, prev | beat their own best set |
| `set_end` | pid, count, pb, best | the set is over (10 s without a pull-up, or "done" on the tablet) |
| `undo` | pid | a pull-up was taken back |
| `player_new` | pid | a guest checked in |
| `role` | pid, role | a guest switched between pulling and elf |
| `cheer` | pid, on | a guest cheered from their phone (on: who is on the bar) |
| `clock` | on | the Naughty List started / paused |
| `naughty` | pids, why: time / raid / host | Krampus put them in the sack (shame them!) |
| `redeemed` | pid, ms | out of the sack with a pull-up after ms |
| `away` | pid, on, auto | marked gone home / back |
| `alert` | kind, name, ms | red alert before every announcement (ms = 5000) |
| `ready` | kind: intro, startAt, ms | after the alarm: the show starts at startAt (everybody to the TV) |
| `intro` | duration | the intro cutscene (timeline: `public/shared/timeline.js`) |
| `raid_start` | rid, startAt, endAt, readyMs, need, why | Everybody Up!: get to the bar until startAt (GO), then everyone in `need` pulls once before endAt |
| `raid_hit` | pid, done, need | one more done |
| `raid_end` | rid, result: won / lost / stopped, done, missed, tookMs, need | |
| `energy` | bossAt, ms | energy shots at the bar, the Power Hour starts at bossAt |
| `boss_countdown` | startAt, hp, durMs | Krampus arrives at startAt |
| `boss_start` | hp | the fight is on |
| `boss_mark` | kind: quarter (q, form) / defeated / hundred / beast / wr_women / wr_men, damage, goal, pid | |
| `continue` | endsAt | the bar is empty in the fight: CONTINUE? counts down to endsAt |
| `laugh` | | nobody came: Krampus laughs |
| `boss_final5` | | five minutes left |
| `boss_end` | result: won / lost, damage, goal | lost: Krampus escapes, Everybody Up! follows 16 s later |
| `boss_pause` / `boss_resume` / `boss_reset` | | host controls |
| `milestone` | n, pid | every 1,000 pull-ups (pid did that one) |
| `landmark` | id, name, m, reps, small, pid, next: { id, name, m, reps } | the party climbed a landmark (pid pulled the last metre) |
| `hang_open` | top: [{ pid, ms }] | the dead hang challenge opens |
| `hang_start` | pid, startAt, best, top | somebody hangs (the clock runs from startAt) |
| `hang_end` | hid, pid, ms, rank, longest, of, prev, pb | they let go (rank: on the board if it is their best, longest: the night's longest) |
| `hang_cancel` | pid, why: short / cancel / host / raid / boss / forgotten | the hang does not count |
| `snap` | sid, pid, url, thumb, mission, t, cam, likes, first, door | a new photo (first: it opened a door) |
| `snap_del` | sid | |
| `votes_open` | open | |
| `awards` | awards: [{ id, name, blurb, voted, photos, winners: [{ pid, text }] }], duration | The Krampus Awards |
| `credits` | duration | the closing credits |
| `game_over` | on, official | the end |
| `announce` | text, host, loud, ms | a host message on every screen |
| `show` | what | a host switches the TV view (null = automatic; also in `state.house.view`) |

## Screens → server

| message | from | what |
|---|---|---|
| `{t:'hello', screen}` | all | `hall`, `pit`, `bar`, `join`, `host`, `cam` |
| `{t:'rep', pid}` | bar | one pull-up |
| `{t:'undo', pid}` | bar | take the last one back |
| `{t:'run_end', pid}` | bar | the set is done |
| `{t:'hang_start', pid}` | bar | the dead hang clock starts |
| `{t:'hang_stop'}` | bar | they let go: the time counts |
| `{t:'hang_cancel'}` | bar | a false start: it does not count |
| `{t:'cheer', pid}` | phone | cheer for whoever is on the bar |
| `{t:'vote', cat, voter, target}` | phone | target: a pid, or a sid for `photo` |
| `{t:'snap_like', sid, voter, on}` | phone | |
| `{t:'snap_remove', sid, pid}` | phone | take back your own photo |
| `{t:'cam_watch', on}` | TV, host | receive the bar cam frames |
| `{t:'auth', pin}` then `{t:'host', cmd, args}` | host | see `server/host.js` for every command |

HTTP: `POST /api/players` `{name, role, color, gear, photo?, head?}` (data URLs) → `{player}`;
`POST /api/players/:id` (same fields, to edit); `POST /api/snaps` `{pid, mission, photo, thumb}`;
`GET /api/qr.svg?path=/join`; `GET /api/tts?t=text&v=announcer` (a WAV of the PC's voice).
