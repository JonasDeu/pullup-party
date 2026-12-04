// Host panel commands (PIN protected). Each one is a small action on the game, the director or
// the house; the panel shows the reply ("host_ok" or an error).
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA, writeEnv, clean } from './config.js';
import { PALETTE, GEAR_IDS, ROLES, PLAN } from './content.js';
import { settingValue } from './settings.js';
import { SHOW_NAMES } from './lights.js';

const ENTITY = (v, dom) => (typeof v === 'string' && new RegExp(`^(${dom})\\.[\\w]+$`).test(v) ? v : null);

export async function hostCommand(app, ws, cmd, a) {
  const { game, director, lights, ha, sockets } = app;
  const reply = (msg) => sockets.send(ws, msg);
  const ok = (extra = {}) => reply({ type: 'host_ok', cmd, ...extra });
  const err = (message) => reply({ type: 'error', message });
  const player = (pid) => game.players.get(pid);

  switch (cmd) {
    // ---------- the night ----------
    case 'plan_run': {
      const e = director.runStep(a.step, 'now');
      return e ? err(e) : ok();
    }
    case 'plan_skip': {
      const step = PLAN.find((s) => s.id === a.step);
      const at = step && game.planAt(step);
      if (at) game.commit({ e: 'plan_done', step: step.id, at, how: 'skip' });
      return ok();
    }
    case 'plan_undo': game.commit({ e: 'plan_undo', step: a.step }); return ok();
    case 'intro': director.intro(); game.markPlan('intro'); return ok();
    case 'raid_start': {
      const e = director.raid('host');
      if (!e) game.markNextRaid();
      return e ? err(e) : ok();
    }
    case 'raid_stop': game.raids.stop(); return ok();
    case 'clock': game.commit({ e: 'clock', on: Boolean(a.on) }); return ok();
    case 'boss_start':
      if (game.boss.isOn()) return err('The Power Hour is already on.');
      director.startBoss();
      game.markPlan('boss');
      return ok();
    case 'boss_pause': game.commit({ e: 'boss_pause' }); return ok();
    case 'boss_resume': game.commit({ e: 'boss_resume' }); return ok();
    case 'boss_stop': game.commit({ e: 'boss_stop' }); return ok();
    case 'boss_reset': game.commit({ e: 'boss_reset' }); return ok();
    case 'votes_open':
      if (a.open) { director.alertThen('vote', 'Voting', () => director.openVoting()); game.markPlan('voting'); } else game.commit({ e: 'votes_open', open: false });
      return ok();
    case 'awards': director.alertThen('awards', 'The Krampus Awards', () => director.startAwards()); game.markPlan('awards'); return ok();
    case 'credits': game.fx({ fx: 'credits', duration: director.creditsMs() }); return ok();
    case 'game_over':
      if (a.on) director.endGame(); else game.commit({ e: 'game_over', on: false });
      return ok();
    case 'announce': game.fx({ fx: 'announce', text: clean(a.text, 80), host: true }); return ok();
    case 'alert_test':
      director.alertThen('test', 'Test', () => game.fx({ fx: 'announce', text: 'THIS IS ONLY A TEST', loud: true, ms: 5000 }));
      return ok();
    case 'energy': {
      const at = game.planAt(PLAN.find((x) => x.id === 'boss'));
      const bossAt = at && at > Date.now() ? at : Date.now() + 10 * 60000;
      director.alertThen('boss', 'Krampus', () => game.fx({ fx: 'energy', bossAt, ms: 30000 }));
      return ok();
    }
    case 'show':
      // Remembered (not in the event log), so a reloaded TV and a second host phone know the view.
      app.tvView = clean(a.what, 20) || null;
      game.fx({ fx: 'show', what: app.tvView });
      sockets.scheduleState();
      return ok();
    case 'setting': {
      const v = settingValue(a.key, a.value);
      if (v.error) return err(v.error);
      game.commit({ e: 'setting', key: a.key, value: v.value });
      return ok();
    }

    // ---------- guests ----------
    case 'player_upd': {
      if (!player(a.pid)) return err('Unknown guest.');
      const upd = { e: 'player_upd', pid: a.pid };
      if (a.name) upd.name = clean(a.name, 24);
      if (a.color && PALETTE.includes(a.color)) upd.color = a.color;
      if (Array.isArray(a.gear)) upd.gear = a.gear.filter((g) => GEAR_IDS.has(g));
      if (ROLES.includes(a.role)) upd.role = a.role;
      game.commit(upd);
      return ok();
    }
    case 'player_del': game.commit({ e: 'player_del', pid: a.pid }); return ok();
    case 'away': if (player(a.pid)) game.commit({ e: 'away', pid: a.pid, on: Boolean(a.on) }); return ok();
    case 'sack':
      // A host sends someone to Krampus by hand (only while the Naughty List runs).
      if (!game.naughty.on) return err('The Naughty List is not running.');
      if (player(a.pid)) game.commit({ e: 'naughty', pids: [a.pid], why: 'host' });
      return ok();
    case 'adjust': game.adjust(a.pid, Math.trunc(Number(a.delta) || 0)); return ok();

    // ---------- the dead hang ----------
    case 'hang_del': if (game.hangs.list.some((x) => x.id === a.hid)) game.commit({ e: 'hang_del', hid: a.hid }); return ok();
    case 'hang_cancel': game.hangs.cancel('host'); return ok();

    // ---------- photos ----------
    case 'snap_del': {
      const s = game.photos.snaps.get(a.sid);
      if (!s) return ok();
      game.commit({ e: 'snap_del', sid: s.id });
      app.removeMediaFiles([s.url, s.thumb]);
      return ok();
    }
    case 'snap_show': {
      const s = game.photos.snaps.get(a.sid);
      if (s) game.fx({ fx: 'snap', ...game.photos.view(s), replay: true });
      return ok();
    }
    case 'cam_shots': app.house.camShots = Boolean(a.on); app.saveHouse(); sockets.scheduleState(); return ok();

    // ---------- lights and house ----------
    case 'fx_enable': await app.setFx(Boolean(a.on)); return ok();
    case 'light_test': lights.test(a.name); return ok();
    case 'identify': {
      if (!ha.enabled) return err('Connect Home Assistant first.');
      const done = await lights.identify(String(a.entity ?? ''));
      return done ? ok() : err('That device did not answer. Is it switched on at the wall?');
    }
    case 'house_check': {
      // Which roles are filled, and is each device actually reachable right now?
      const h = app.house;
      const roles = [['barLight', 'Bar lamp'], ...h.hallBulbs.map((e, i) => [`hall${i}`, `Hallway bulb ${i + 1}`, e]),
        ['ceiling', 'Ceiling light'], ...(h.darkLights ?? []).map((e, i) => [`dark${i}`, `Room light ${i + 2}`, e]), ['fan', 'Fan plug']];
      let states = [];
      if (ha.enabled) { try { states = await ha.states(); } catch (e) { return err(`Home Assistant: ${e.message}`); } }
      const items = roles.map(([role, label, ent]) => {
        const entity = ent ?? h[role] ?? null;
        const st = entity ? states.find((x) => x.entity_id === entity) : null;
        return { role, label, entity, name: st?.attributes?.friendly_name ?? null, state: entity ? (st ? st.state : ha.enabled ? 'missing' : 'unknown') : 'not set' };
      });
      return reply({ type: 'house_check', items, ha: ha.info() });
    }
    case 'house_get': return reply({ type: 'house', house: app.house, shows: SHOW_NAMES });
    case 'house_set': {
      const h = a.house ?? {};
      Object.assign(app.house, {
        barLight: ENTITY(h.barLight, 'light'),
        hallBulbs: (h.hallBulbs ?? []).map((v) => ENTITY(v, 'light')).filter(Boolean).slice(0, 8),
        ceiling: ENTITY(h.ceiling, 'switch|light'),
        darkLights: (h.darkLights ?? []).map((v) => ENTITY(v, 'switch|light')).filter(Boolean).slice(0, 6),
        fan: ENTITY(h.fan, 'switch|fan'),
        notify: (h.notify ?? []).map((s) => clean(s, 60)).filter((s) => /^[\w]+$/.test(s)),
        notifyEnabled: Boolean(h.notifyEnabled),
        sensorsEnabled: Boolean(h.sensorsEnabled),
        camShots: h.camShots !== false,
      });
      app.saveHouse();
      lights.setHouse(app.house);
      return reply({ type: 'house', house: app.house, shows: SHOW_NAMES });
    }
    case 'ha_connect': {
      const url = clean(a.url || ha.url || 'http://homeassistant:8123', 200).replace(/\/+$/, '');
      const token = String(a.token ?? '').trim();
      if (!/^https?:\/\/[\w.-]+(:\d+)?$/.test(url)) return err('The address should look like http://homeassistant:8123');
      if (token.length < 20 || /\s/.test(token)) return err('That does not look like a token. Copy the whole long string from Home Assistant.');
      try {
        const res = await fetch(`${url}/api/`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000) });
        if (res.status === 401 || res.status === 403) return err('Home Assistant rejected that token. Create a new one and paste it again.');
        if (!res.ok) return err(`Home Assistant answered with HTTP ${res.status}.`);
      } catch (e) {
        return err(`Could not reach ${url} (${e.cause?.code ?? e.message}). Same network? Try http://homeassistant.local:8123`);
      }
      writeEnv({ HA_URL: url, HA_TOKEN: token });
      ha.configure({ url, token });
      await ha.check();
      console.log(`  Home Assistant: ${ha.status} (token saved to .env)`);
      sockets.scheduleState();
      return ok({ ha: ha.info() });
    }
    case 'ha_entities': {
      try {
        const states = await ha.states();
        const pick = (re) => states.filter((s) => re.test(s.entity_id)).map((s) => ({ id: s.entity_id, name: s.attributes?.friendly_name ?? s.entity_id, state: s.state }));
        return reply({ type: 'ha_entities', lights: pick(/^light\./), switches: pick(/^(switch|fan)\./), roomLights: pick(/^(switch|light)\./) });
      } catch (e) {
        return err(`Home Assistant: ${e.message}`);
      }
    }
    case 'ha_check': await ha.check(); sockets.scheduleState(); return ok({ ha: ha.info() });
    case 'notify_test':
      if (!ha.info().enabled) return err('Connect Home Assistant first.');
      if (!app.house.notify?.length) return err('No phones picked for notifications yet (Device roles).');
      for (const svc of app.house.notify ?? []) ha.call('notify', svc, { title: 'Pull-up party test', message: 'Krampus says hi. 💪' }).catch(() => {});
      return ok();

    // ---------- dry run and reset ----------
    case 'sim_start': app.sim.start(a); sockets.scheduleState(); return ok();
    case 'sim_stop': app.sim.stop(); sockets.scheduleState(); return ok();
    case 'sim_clear': app.sim.clear(); sockets.scheduleState(); return ok();
    case 'reset_all': {
      app.sim.stop();
      const archived = app.store.archive();
      game.feed = [];
      game.celebrated.clear();
      game.flags = {};
      game.rebuild();
      return ok({ archived });
    }
    case 'photos_delete': {
      for (const s of [...game.photos.snaps.values()]) game.commit({ e: 'snap_del', sid: s.id });
      for (const f of fs.readdirSync(MEDIA)) if (/-(photo|head|snap|snapthumb|cam)-/.test(f)) fs.rmSync(path.join(MEDIA, f), { force: true });
      for (const pl of game.players.values()) game.commit({ e: 'player_upd', pid: pl.id, photo: null, head: app.writeIdenticon(pl.id, pl.color) });
      return ok();
    }
    default:
      return err(`Unknown command ${cmd}`);
  }
}
