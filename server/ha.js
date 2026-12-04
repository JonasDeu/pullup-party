// Minimal Home Assistant client: REST for service calls and states.
// Without a token it runs in mock mode and the lights only exist in the host preview.
import { EventEmitter } from 'node:events';

export class HomeAssistant extends EventEmitter {
  constructor({ url, token }) {
    super();
    this.configure({ url, token });
  }

  // Also used when a host pastes a new token: the next calls use it.
  configure({ url, token }) {
    this.url = (url || '').replace(/\/+$/, '');
    this.token = token || '';
    this.enabled = Boolean(this.url && this.token);
    this.status = this.enabled ? 'connecting' : 'mock';
    this.lastError = null;
    this.calls = 0;
    this.errors = 0;
  }

  info() {
    return { enabled: this.enabled, status: this.status, lastError: this.lastError, calls: this.calls, errors: this.errors, url: this.url };
  }

  async request(path, { method = 'GET', body } = {}) {
    const res = await fetch(`${this.url}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async call(domain, service, data = {}) {
    if (!this.enabled) return null;
    this.calls += 1;
    try {
      const out = await this.request(`/api/services/${domain}/${service}`, { method: 'POST', body: data });
      if (this.status !== 'live') { this.status = 'live'; this.emit('status'); }
      this.lastError = null;
      return out;
    } catch (err) {
      this.errors += 1;
      this.lastError = `${domain}.${service}: ${err.message}`;
      if (this.status !== 'error') { this.status = 'error'; this.emit('status'); }
      throw err;
    }
  }

  async check() {
    if (!this.enabled) return this.info();
    try {
      await this.request('/api/');
      this.status = 'live';
      this.lastError = null;
    } catch (err) {
      this.status = 'error';
      this.lastError = err.message;
    }
    this.emit('status');
    return this.info();
  }

  async states() {
    if (!this.enabled) return [];
    return this.request('/api/states');
  }

  async setSensor(entityId, state, attributes = {}) {
    if (!this.enabled) return;
    try {
      await this.request(`/api/states/${entityId}`, { method: 'POST', body: { state: String(state), attributes } });
    } catch { /* sensors are a nice-to-have */ }
  }
}
