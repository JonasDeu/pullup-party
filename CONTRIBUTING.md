# Contributing

Thanks for helping! This is a party game first: every change should make the night more fun for
the people in the room, including the ones who can't do a single pull-up yet.

## Getting started

```sh
npm ci
npm run demo      # a copy with fake guests on http://localhost:1993 (host PIN 666)
npm test          # the rules, replayed from events
npm run check     # syntax check of every script
```

`npm run demo` keeps its data in `.demo/` and never talks to Home Assistant, so it is safe to run
next to a real party server. Delete `.demo/` to start fresh.

No build step, no framework: the server is plain Node (ESM), the screens are plain ES modules
served from `public/`. Open a screen, edit a file, reload.

## How it fits together

- **Event sourcing.** Everything that happens is one line in `data/events.ndjson`. `server/game/`
  replays the file on start and applies new events as they come (`Game.commit`). A rule may only
  use the event's own time (`e.t`), never `Date.now()`, so a replay gives the same result.
- **State and effects.** After every change the server broadcasts the whole state (throttled);
  effects (`fx`) are the one-off moments: sounds, banners, takeovers. A screen must draw itself
  correctly from the state alone. See [docs/PROTOCOL.md](docs/PROTOCOL.md).
- **The director** (`server/director.js`) runs the show: the plan steps, the 5-second alerts before
  them, the energy call before the Power Hour.
- **Lights** (`server/lights.js`) turn effects into Home Assistant calls; the host panel shows a
  preview of what the real lights would do.
- **Content** (party name, outfits, photo missions, landmarks, awards) is in
  `server/content.js`. A new party theme starts there and in `public/shared/theme.css`.

## Guidelines

- **Big moments over many small ones.** The first party had dozens of small events and guests
  remembered none of them. Before adding a feature, read the table at the top of
  [docs/DESIGN.md](docs/DESIGN.md).
- **The TV is a Fire TV stick.** Animate transforms and opacity, avoid filters and big blurs on
  large elements, size things in `vh`/`vw`.
- **Plain words on screen.** Guests read the TV from across the room, after a few drinks.
- **No personal data in the repo.** Guest names, photos and party data stay in `data/` on the party
  PC. Test data uses invented names.
- Keep the style of the surrounding code: 2 spaces, single quotes, semicolons, small modules with a
  comment at the top that says what the file is for.
- Add or update a test in `test/` when you change a rule in `server/game/`.

## Pull requests

1. Fork, branch, change.
2. `npm test` and `npm run check` pass (CI runs both).
3. Describe what changes for the guests, with a screenshot if a screen changed.

## Testing with real lights

Home Assistant calls only happen when a token is saved and *Real lights & plugs* is on in the host
panel. If you test light shows at night, mind the neighbours: the alerts flash every light red.
