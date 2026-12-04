# Game design

The party game for one pull-up bar and a flat full of people. Everyone plays together against the
clock and against Krampus, and climbs together: every pull-up lifts the whole party. This page explains the rules and the
reasons behind them, so you can change them without breaking what makes the night fun.

Current edition: **Revival of the Klimmzug**, Saturday 05.12.2026 (Krampus night).

## What we learned from the first party (October 2026)

18 guests, 3,656 pull-ups (3,130 before midnight), 730 sets, 91 photos.

| Observation | Change |
|---|---|
| Lots of small events (27 climb landmarks, quests, badges, double XP, five challenges) blurred into each other. | Only a few big moments: intro, three *Everybody Up!* raids, the Power Hour, milestones every 1,000, awards. |
| The boss fight was the highlight, but 500 HP fell after 30 of 60 minutes. | Krampus gets about 50 HP per guest (900 for 18), so it stays close to the end. |
| 1-vs-1 duels were used 3 times; nobody found them. | Removed. |
| Classes, XP and levels were ignored. | Removed. Pull-ups are the only number. |
| Photo missions were fun but hidden on the phone (23 guest photos, 68 bar-cam shots). | They are the main thing on the phone and a permanent advent calendar on the TV. |
| "Everybody on the bar now" challenges were loved and done in a minute. | They become the *Everybody Up!* raids, with a real consequence. |
| Half the guests waited more than 14 minutes between sets at some point; a few vanished for an hour. | The Naughty List: one pull-up every 30 minutes. |
| The time between the boss fight and the awards was the quietest part (75 pull-ups per 15 min). | The dead hang opens and a raid sits right there. |
| The climb's landmarks (the fridge … El Capitan) gave everybody something to pull toward. | A shorter climb stays: fewer, bigger landmarks, one moment each. |

The second party is smaller (about 14 guests), so it does not race the first one: no record to
beat, only the party's own climb.

## The four rules guests need to know

1. **Tap your face on the bar tablet for every pull-up.** Assisted pull-ups (band, a boost from a
   friend, jumping ones) count too. Nobody is left out.
2. **One pull-up every 30 minutes, or Krampus puts you in his sack.** Your face goes on the
   Naughty List on the TV until you do one. Elves (guests who don't pull tonight) are safe.
3. **Everybody Up!** When the alarm goes off, everyone gets to the bar; from GO they have 3
   minutes to do one pull-up.
4. **Photo missions** are on your phone. Every mission opens a door of the advent calendar on the TV.

## Elves

At check-in everyone picks: *pulling* or *elf*. Elves don't have to do anything: they are not on
the Naughty List, not in the raids and give Krampus no extra HP. They cheer (their face flies up
on the TV), take the photos and vote. A pull-up or a dead hang still counts if they feel like it.
They can switch on their phone (Edit my page) or a host can switch them.

## The Naughty List

- Every guest has a deadline: 30 minutes (`niceMin`) after their last pull-up, or after they
  checked in. Elves have none.
- The clock starts with the intro and stops at the end. The host can pause it (e.g. for food).
- 5 minutes before the deadline (`warnMin`) the guest shows up under *Krampus is watching* on the TV
  and in the kitchen, and their phone buzzes.
- At the deadline they are **in the sack**: a short shaming takeover on the TV (several guests who
  run out together share one), then their face stays on the Naughty List with the time they have
  been in there.
- One pull-up gets them out (a small banner, no takeover).
- Guests who leave can be marked as *gone* in the host panel. Somebody without a pull-up for 90
  minutes (`goneMin`) counts as gone automatically; their next pull-up brings them back.
- The awards name the guest who spent the longest in the sack and celebrate everyone who never
  landed in it.

## Everybody Up! (raids)

- A red alert, then 45 seconds (`raidReadySec`) to get to the bar, then everyone who is present
  has 3 minutes (`raidMin`) to do one pull-up. Pull-ups count from GO.
- The TV shows every face; faces light up as they are done.
- Everyone done: a big win with a light show. Anyone left: Krampus takes them straight into the
  sack.
- Three raids in the run of show (one fills the gap after the Power Hour); the host can start one
  any time. The TV only says "anytime", so they stay a surprise.

## Power Hour: Krampus

- The red alert, a one-minute countdown (`bossCountdownSec`), then 60 minutes. Every pull-up is
  one hit.
- Krampus has `hpPerGuest` (50) HP per guest who is present, at least 300. The host can set a
  fixed number instead.
- He changes form at 75 %, 50 % and 25 %: **Krampus**, **Unchained**, **Enraged**, **Ur-Krampus**.
- If nobody pulls for 8 seconds, *CONTINUE?* counts down 10 seconds; when it runs out Krampus laughs
  at the empty bar (and the lights flash). He never heals: every hit stays a hit.
- K.O. before the hour is over: the bonus stage, with the one-hour world records as ghosts.
- Time is up first: Krampus escapes, and an *Everybody Up!* raid starts on the spot.

## The climb and the milestones

- Every pull-up lifts the whole party 55 cm (`METERS_PER_REP`). The TV's header shows how high we
  are and the next landmark; each landmark gets a climb show on the TV (the drawing, everybody's
  face going up its side, a flag on top) and its own light show. The first two (the fridge, a
  giraffe) are just a toast. See `LANDMARKS` in `server/content.js`.
- With about 14 guests the Burj Khalifa (828 m, about 1,500 pull-ups) is a real goal; the
  Zugspitze is there for the legends.
- Every 1,000 pull-ups the whole flat celebrates (takeover, light show, voice).

## The dead hang

- Its step of the run of show (about two hours in, after the Power Hour) opens it: an alarm, a
  takeover explaining it, a card on every phone.
- At the bar tablet: ✊ Dead hang, pick your face, grab the bar, START; a friend taps STOP when the
  hanger lets go. The server keeps the clock, the TV and the kitchen screen show it live (the
  fighter trembles more the longer it takes) with the hanger's best and the longest hang tonight.
- Anyone can try as often as they like (elves too). Each guest's best hang counts. Under 1.5
  seconds is a slip; a hang nobody stops ends itself after 8 minutes.
- Once open, the dead hang board takes turns with the advent calendar on the TV. The longest hang
  wins *Iron grip*.

## Photo missions (the advent calendar)

12 doors. Each door is a mission (see `server/content.js`). The first photo for a mission opens its
door on the TV; more photos for the same door are welcome. Every photo pops up on the TV for a few
seconds. The bar cam adds automatic shots that don't open doors. The best photos are up for
*Photo of the night*.

## Outfits

Nobody has to bring anything. At check-in everyone dresses up their fighter (Santa hat, elf hat,
antlers, devil horns, headband, shades, ugly sweater, gold chain, cape, sweatbands) and sees it
live; the avatar wears it all night and it can be changed on the phone. No effect on the game.

## Awards

Counted: most pull-ups, biggest set, Power Hour MVP, Iron grip (longest dead hang), photo hunter,
Krampus' favourite (longest in the sack), never naughty (every puller who never landed in the
sack). Voted on the phones: comeback of the night, hype person, photo of the night.

## Run of show (defaults, all editable in the host panel)

| Time | Step |
|---|---|
| 19:30 | Doors open: check in on your phone, dress up your fighter |
| 20:00 | Intro (after a one-minute get-ready countdown): Krampus arrives, the rules, the Naughty List starts |
| 20:45 | Everybody Up! |
| 21:30 | Power Hour (until 22:30) |
| 22:40 | The dead hang opens |
| 23:00 | Everybody Up! |
| 23:15 | Voting opens |
| 23:30 | Everybody Up! (last call) |
| 23:45 | Awards |
| 00:00 | The end: credits. The bar stays open, the Naughty List stops. |

## Ideas we did not build (yet)

- Teams (red vs green) for the raids.
- A Nikolaus gift table: real treats for each milestone, announced on the TV.
- Recognising reps from the bar cam.
