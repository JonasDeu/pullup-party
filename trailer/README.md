# Revival of the Klimmzug: the trailer

A 26-second vertical trailer (1080×1920, 30 fps, H.264 + AAC, about 9 MB) made to be shared in
WhatsApp. Everything in it is drawn and synthesized by the code in this folder: no footage, no
samples, no photos or names of guests.

- `revival-trailer.mp4`: the trailer
- `poster.jpg`: a still of the title card (also shown in the first two frames, so chat apps
  pick it as the preview)

What it shows, on the beat:

| Time | Scene |
|---|---|
| 0.0 | Every pull-up lifts us all: the meters run up past Dortmund's Christmas tree, the Eiffel Tower and the Burj Khalifa (828 m). How high will we climb? |
| 2.7 | This December... the bar returns. |
| 5.4 | Krampus (licking his pull-up bar) is coming for the lazy ones: 1 pull-up every 30 minutes, or into the sack. The Naughty List. |
| 9.9 | Everybody Up! |
| 11.7 | Power Hour: every pull-up is a hit, four forms, K.O. |
| 16.2 | The dead hang: how long can you hang on? |
| 18.6 | Dress up your fighter, nothing to bring. Not pulling tonight? Come as an elf. |
| 21.0 | Revival of the Klimmzug, Sa 05.12.2026. The pull-up is back. |

## Render it again

Needs Node 22 or newer and Chrome (or Edge/Chromium; set `CHROME_PATH` if it is not found).

```sh
cd trailer
npm install
npm run render
```

That writes `soundtrack.wav`, then draws all 786 frames in headless Chrome and encodes them with
ffmpeg (installed by `npm install`). It takes about a minute.

- `npm run preview`: serves the folder on http://localhost:5180 to watch it in a browser with
  sound. `?t=12.5` freezes one moment.
- `npm run stills -- 6,9.5`: just these moments, as `stills/still-6.00.jpg` and so on.
- File too big? A higher CRF makes it smaller: `CRF=24 npm run render` (PowerShell:
  `$env:CRF=24; npm run render`).

## How it works

- `timeline.js`: the one clock. Every moment of the picture and every note of the music is
  derived from it (200 BPM; part A in 3/4, part B in 4/4), so they stay in sync by construction.
- `index.html` + `trailer.js`: the eight scenes. `window.renderAt(ms)` draws any moment as a pure
  function of time (seeded snow and particles, paused CSS animations), so frames are exact.
- `soundtrack.mjs`: the chiptune soundtrack, synthesized sample by sample: the ostinato of
  "Carol of the Bells" (Leontovych's Shchedryk) and "Jingle Bells" (Pierpont), both public domain,
  plus sleigh bells, thunder, chains, fight sounds and the ticking dead-hang clock.
- `render.mjs`: drives headless Chrome over the DevTools protocol and pipes the screenshots into
  ffmpeg.
- `assets/`: the fonts (Bungee, Press Start 2P, Barlow Condensed, from Fontsource under the SIL
  Open Font License), the outfit cards, the landmarks (copies from `public/shared/climbart.js`)
  and the other drawings (`art.js`), and a copy of Krampus from the party app (`krampus.js`, from
  `public/shared/boss.js`).

The faces are made-up pixel faces, not the guests.
