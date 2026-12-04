# Pull-up Club (Home Assistant card)

Not part of the party game: a small Lovelace card for the months between parties, kept here because
it shares the idea (and the faces). It runs entirely inside Home Assistant.

Monthly pull-up tracker on the dashboard **Überblick → Pull-ups** (`/cowork-uebersicht/pullups`).
A small version of the party game: tap a face once per pull-up, the team climbs landmarks every month.

| What | Where |
|---|---|
| Card | `pullup-card.js` → HA `/config/www/pullup/pullup-card.js` |
| Resource | `/local/pullup/pullup-card.js?v=1.0.0` (Settings → Dashboards → Resources) |
| Data | Local to-do list **Pull-ups** (`todo.pull_ups`), one item per player and one per player per month |
| Tab | panel view `pullups` with `custom:pullup-card` |
| Test page | `dev/index.html` (fake Home Assistant, serve this folder on localhost) |

Updating the card: upload the new `pullup-card.js` to `www/pullup/` with the File editor, raise
`PU_VERSION` in the file and the `?v=` of the resource, then reload the dashboard.

Live camera only works over https (or localhost). Over `http://homeassistant:8123`, "Foto machen"
opens the device's camera app instead; on a PC it opens a file picker.
