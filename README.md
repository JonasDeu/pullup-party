# Revival of the Klimmzug

**VDOP**, a co-op party game on one pull-up bar. This is the second edition: Krampus night
(Saturday 05.12.2026).

Everyone checks in on their phone and gets a sticker head cut from their photo. Every pull-up of
the night counts toward the flat's total. A few big moments carry the night:

- **The Naughty List:** one pull-up every 30 minutes, or Krampus puts you in his sack. Your face
  hangs on the TV until you do one.
- **Everybody Up!** The alarm goes off, everyone gets to the bar (45 seconds), then has 3 minutes
  to do one pull-up. Whoever is left goes into the sack.
- **The Power Hour:** a fighting-game boss fight against Krampus (about 50 HP per guest). Every
  pull-up is a hit. He transforms three times, laughs at an empty bar and escapes if the hour runs
  out.
- **The climb:** every pull-up lifts the whole party 55 cm, past landmarks from the fridge to the
  Zugspitze: Dortmund's giant Christmas tree, the Eiffel Tower, the Burj Khalifa. Each one gets
  its moment on the TV. A goal everybody pulls toward together, however many guests come.
- **The dead hang:** about two hours in, a new challenge opens: how long can you hang from the
  bar? The bar tablet times it, the TV runs the clock live, the longest hang wins *Iron grip*.
- **The advent calendar:** 12 photo missions on the phones. Each one opens a door on the TV.
- **The Krampus Awards** at the end: counted ones (most pull-ups, biggest set, Power Hour MVP, Iron
  grip, longest in the sack, …) and voted ones (comeback of the night, hype person, photo of the
  night).

Nobody has to bring anything: at check-in everyone **dresses up their fighter** (Santa hat, elf
hat, antlers, devil horns, ugly sweater, gold chain, cape, …) and the avatar wears it all night.
Not pulling tonight? Check in as an **elf**: no pull-ups needed, safe from the sack, cheering
everyone else on (a pull-up or a dead hang still counts if you feel like it).

Everything runs on one PC in the flat: no cloud, no accounts, no tracking. Home Assistant lights
and plugs join in if you connect them.

The rules and the reasons behind them are in [docs/DESIGN.md](docs/DESIGN.md). How the screens
talk to the server is in [docs/PROTOCOL.md](docs/PROTOCOL.md).

## Try it in two minutes

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm ci
npm run demo
```

`npm run demo` starts a separate copy on port **1993** with 12 fake guests. They check in, pull,
land in the sack, post photos and fight a short Power Hour. Its data lives in `.demo/`, and it never
touches the real data, `.env` or Home Assistant. Open `http://localhost:1993` for the launcher, then
the TV (`/hall`), the bar tablet (`/bar`), a phone (`/join`) and the host panel (`/host`, PIN `666`).
`npm run demo -- --empty` starts the same copy without fake guests.

## The screens

| Screen | Device | Address |
|---|---|---|
| **TV** | living-room TV (Fire TV browser) | `/hall` |
| **Kitchen** | second monitor next to the bar | `/pit` |
| **Bar tablet** | tablet at the bar: tap your face for every pull-up | `/bar` |
| **Bar cam** | spare tablet filming the bar for the TV | `https://<PC>:1443/cam` |
| **Guests** | phones (QR code on the TV): Naughty List clock, photo missions, cheering, voting | `/join` |
| **Host** | the hosts' phones, PIN protected | `/host` |

The launcher at `/` shows every address with a QR code.

## Party setup (Windows)

1. Double-click **`start-party.cmd`**. It installs once, starts the server on port 1992 and opens
   the launcher. Keep the window open; closing it stops the server.
2. The first time, Windows asks about the firewall: allow **private networks**, otherwise the
   tablets and the TV can't connect. All devices must be on the same Wi-Fi (not a guest network).
   Give the PC a fixed IP in the router if its address changes.
3. **Kitchen screen:** `open-pit-kiosk.cmd` opens it fullscreen on the second monitor with sound.
4. **TV:** open `http://<PC>:1992/hall` in the Fire TV's Silk browser and press OK once for sound.
   The announcer's voice comes from the PC (Windows' English voice), so the Fire TV speaks too.
5. **Bar tablet:** `/bar`, added to the home screen, screen timeout at the maximum. Its *New guest*
   button checks in guests without a phone.
6. **Bar cam:** open the https address from the launcher on a spare tablet and accept the
   certificate warning once (*Advanced → Proceed*; the PC made the certificate itself). Allow the
   camera and put the tablet a few meters from the bar. Nothing is recorded except a few automatic
   photos at big moments (switch them off in Host → Photos).
7. **Hosts:** `/host` on your phones. The PIN is `HOST_PIN` in `.env` (default `666`, see
   [.env.example](.env.example)).

### Home Assistant (optional)

Host → **Lights & house** → *Connect Home Assistant*: create a long-lived access token in your HA
profile (Security, at the bottom), paste it and press *Connect*. It is checked, saved in `.env` and
goes live without a restart. Then *Load devices from Home Assistant*, check the roles (bar lamp,
hallway bulbs, room lights, fan plug, phones for notifications) and save. **Real lights & plugs**
lets the game drive the flat; switching it off restores how the lights looked before. Until then
the lights only exist in the host panel's preview. The *Setup check* there lists every role and can
blink each device.

### Before the guests arrive

| When | What |
|---|---|
| The day before | `npm run demo` and watch every screen once. |
| Before | Host → Setup → **Reset everything** (archives test data). Setup check all green, then real lights on. Start the bar cam. |
| 19:30 | Doors open: guests check in on their phones (QR code on the TV). |
| 20:00 | Host → Now → **Intro**. The Naughty List starts with it. |
| During | The run of show runs by itself (raids, energy call, Power Hour, voting, awards). The host panel can move, skip or start any step. |
| After | Host → Photos → **Delete all photos**. |

## Run of show (defaults)

| Time | Step |
|---|---|
| 19:30 | Doors open: check in on your phone, dress up your fighter |
| 20:00 | Intro: Krampus arrives, the rules, the Naughty List starts |
| 20:45 | Everybody Up! |
| 21:20 | Energy call: shots at the bar, the Power Hour is coming |
| 21:30 | Power Hour (60 minutes) |
| 22:40 | The dead hang opens (waits if the Power Hour runs late) |
| 23:00 | Everybody Up! |
| 23:15 | Voting opens on the phones |
| 23:30 | Everybody Up! (last call) |
| 23:45 | The Krampus Awards |
| 00:00 | The end: credits. The bar stays open. |

Every announcement starts with a 5-second red alert on all screens and lights, then a get-ready
countdown: a minute before the intro and the Power Hour, 45 seconds before Everybody Up!. All times
and numbers (minutes per pull-up, raid length, Krampus' HP, the countdowns, …) are in
Host → Settings.

## Data and restarts

Every pull-up and action is appended to `data/events.ndjson` the moment it happens and the state is
rebuilt from it on start. Restarting the PC, the server, a tablet or a phone loses nothing (the Power
Hour clock included). Photos live in `data/media/`. `data/`, `.env` and `certs/` are local only and
never committed.

## Troubleshooting

- **A screen says "Connection lost":** same Wi-Fi? Firewall allowed for private networks? Check the
  address on the launcher.
- **No sound:** browsers need one click or OK press first; the screens ask for it.
- **The bar cam page doesn't open:** use the https address (port 1443) and accept the warning once.
- **Home Assistant error in the host panel:** connect again with a new token.

## Project layout

```
server/            Node server (no framework): http.js, sockets.js, host.js (host commands)
  game/            the rules, event-sourced: naughty list, raids, Power Hour, photos, votes, awards
  content.js       party name, outfits, photo missions, landmarks of the climb, awards
  director.js      runs the show: plan steps, alerts, energy call
  lights.js, ha.js light shows and Home Assistant
  sim.js           the dry run (fake guests)
public/            the screens (plain ES modules, no build step)
  shared/          theme, sounds, voice, Krampus, avatars, takeovers
  hall/ pit/ bar/ join/ host/ cam/
docs/              DESIGN.md (rules), PROTOCOL.md (screens ↔ server)
test/              node --test
trailer/           the WhatsApp trailer (rendered from HTML)
extras/            a Home Assistant card for the months between parties
```

## Contributing

Ideas, fixes and new light shows are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The fonts (Bungee, Bungee Spice, Press Start 2P, Barlow Condensed) come from
[Fontsource](https://fontsource.org) under the SIL Open Font License.
