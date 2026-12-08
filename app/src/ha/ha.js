// Home Assistant adapter.
//   embedded : running in a same-origin iframe inside HA (sidebar panel / webpage card) — uses HA's own login
//   ws       : standalone page with a URL + long-lived token
//   demo     : offline demo with simulated entities
// Layout (device placement) is stored in Home Assistant by the gunsmoke_3d integration
// (/api/gunsmoke_3d/layout) so every tablet shares it, and cached in localStorage.
import { Demo } from './demo.js';

const CFG_KEY = 'g3177.ha';
export const loadCfg = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch { return {}; } };
export const saveCfg = (c) => { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch {} };

export class HA {
  constructor() { this.states = {}; this.listeners = new Set(); this.mode = 'demo'; this.status = 'Connecting…'; this.live = false; }
  onChange(fn) { this.listeners.add(fn); }
  emit(ids) { this.listeners.forEach(f => { try { f(ids); } catch (e) { console.warn(e); } }); }
  get(id) { return this.states[id]; }
  all(domain) { return Object.values(this.states).filter(s => s.entity_id.startsWith(domain + '.')); }
  name(id) { const s = this.states[id]; return (s && s.attributes.friendly_name) || (id || '').split('.')[1]?.replace(/_/g, ' ') || id; }

  async connect() {
    const cfg = loadCfg();
    if (cfg.forceDemo) return this.startDemo('Offline (demo)');
    try {
      if (window.parent !== window) {
        const el = window.parent.document.querySelector('home-assistant');
        if (el && el.hass) return this.startEmbedded(el);
      }
    } catch { /* cross-origin parent */ }
    const q = new URLSearchParams(location.search);
    const url = q.get('ha_url') || cfg.url, token = q.get('token') || cfg.token;
    if (url && token) {
      try { await this.startWS(url.replace(/\/$/, ''), token); return; }
      catch (e) { return this.startDemo('Connection failed: ' + e.message); }
    }
    this.startDemo('Not connected — demo');
  }

  startEmbedded(el) {
    this.mode = 'embedded'; this.live = true; this.status = 'Connected'; this._el = el;
    const sync = () => {
      const h = el.hass; if (!h) return; const changed = [];
      for (const [id, st] of Object.entries(h.states)) if (this.states[id] !== st) { this.states[id] = st; changed.push(id); }
      for (const id of Object.keys(this.states)) if (!h.states[id]) { delete this.states[id]; changed.push(id); }
      if (changed.length) this.emit(changed);
    };
    sync(); setInterval(sync, 300);
    this._call = (d, s, data) => el.hass.callService(d, s, data);
    this._api = (method, path, body) => el.hass.callApi(method, path, body);
    this.url = (p) => (el.hass.hassUrl ? el.hass.hassUrl(p) : p);
  }

  startWS(base, token) {
    return new Promise((resolve, reject) => {
      this.mode = 'ws'; this.base = base;
      const ws = new WebSocket(base.replace(/^http/, 'ws') + '/api/websocket');
      let id = 1; const pending = {};
      const send = (o) => ws.send(JSON.stringify(o));
      const req = (o) => new Promise(res => { const i = id++; pending[i] = res; send({ id: i, ...o }); });
      const timer = setTimeout(() => reject(new Error('timeout')), 8000);
      ws.onmessage = async (ev) => {
        const m = JSON.parse(ev.data);
        if (m.type === 'auth_required') send({ type: 'auth', access_token: token });
        else if (m.type === 'auth_invalid') { clearTimeout(timer); reject(new Error('token rejected')); }
        else if (m.type === 'auth_ok') {
          clearTimeout(timer);
          const r = await req({ type: 'get_states' }); r.result.forEach(s => { this.states[s.entity_id] = s; });
          await req({ type: 'subscribe_events', event_type: 'state_changed' });
          this.live = true; this.status = 'Connected';
          this._call = (domain, service, data) => req({ type: 'call_service', domain, service, service_data: data });
          this._api = async (method, path, body) => { const r = await fetch(`${base}/api/${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw new Error(r.status); return r.json(); };
          this.url = (p) => base + p;
          this.emit(Object.keys(this.states)); resolve();
        } else if (m.type === 'result' && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
        else if (m.type === 'event' && m.event.event_type === 'state_changed') {
          const d = m.event.data; if (d.new_state) this.states[d.entity_id] = d.new_state; else delete this.states[d.entity_id]; this.emit([d.entity_id]);
        }
      };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('cannot reach Home Assistant')); };
      ws.onclose = () => { if (this.live) { this.live = false; this.status = 'Reconnecting…'; this.emit([]); setTimeout(() => this.startWS(base, token).catch(() => {}), 4000); } };
    });
  }

  startDemo(status) {
    this.mode = 'demo'; this.live = false; this.status = status;
    this.demo = new Demo(this); this.demo.init();
    this.url = (p) => p;
  }

  call(domain, service, data = {}) {
    if (this.mode === 'demo') return this.demo.call(domain, service, data);
    return this._call(domain, service, data);
  }
  entityPicture(id) { const s = this.states[id], p = s && s.attributes && s.attributes.entity_picture; return p ? this.url(p) : null; }

  // ---- shared layout storage (falls back to this browser only)
  async loadLayout() {
    if (!this._api) return null;
    try { const r = await this._api('GET', 'gunsmoke_3d/layout'); return r && Array.isArray(r.devices) ? r : null; } catch { return null; }
  }
  async saveLayout(devices) {
    if (!this._api) return false;
    try { await this._api('POST', 'gunsmoke_3d/layout', { devices }); return true; } catch { return false; }
  }
}
