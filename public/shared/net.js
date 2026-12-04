// WebSocket link to the party server with auto-reconnect and server-clock sync.

export function connect(screen, handlers = {}) {
  let ws = null;
  let backoff = 500;
  let offset = 0;
  let state = null;
  let banner = null;

  const showBanner = (on) => {
    if (on && !banner) {
      banner = document.createElement('div');
      banner.className = 'conn';
      banner.textContent = 'Connection lost. Reconnecting…';
      document.body.append(banner);
    } else if (!on && banner) {
      banner.remove();
      banner = null;
    }
  };

  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => {
      backoff = 500;
      showBanner(false);
      send({ t: 'hello', screen });
      handlers.onOpen?.();
    };
    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') { handlers.onBinary?.(ev.data); return; } // bar cam frames
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.type === 'state') {
        state = m.state;
        offset = m.state.now - Date.now();
        handlers.onState?.(state);
      } else if (m.type === 'fx') {
        handlers.onFx?.(m.fx);
      } else if (m.type === 'lights') {
        handlers.onLights?.(m.lights);
      } else {
        handlers.onMsg?.(m);
      }
    };
    ws.onclose = () => {
      showBanner(true);
      setTimeout(open, backoff);
      backoff = Math.min(backoff * 2, 5000);
    };
    ws.onerror = () => {};
  };

  const send = (msg) => {
    if (ws && ws.readyState === 1) { ws.send(JSON.stringify(msg)); return true; }
    return false;
  };

  // Binary data (the bar cam's JPEG frames). Skips a frame while the line is still busy.
  const sendBinary = (data, maxBuffered = 256 * 1024) => {
    if (ws && ws.readyState === 1 && ws.bufferedAmount < maxBuffered) { ws.send(data); return true; }
    return false;
  };

  open();
  return {
    send,
    sendBinary,
    get buffered() { return ws?.bufferedAmount ?? 0; },
    get open() { return ws?.readyState === 1; },
    now: () => Date.now() + offset,
    get state() { return state; },
  };
}
