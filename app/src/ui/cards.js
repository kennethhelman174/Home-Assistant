// Device control cards (the popup you get when you tap a device pin).
import { icon, esc, typeIcon } from './icons.js';
import { summary, coverPos, avail } from '../scene/devices.js';

const slider = (id, min, max, val, step = 1, cls = '') => `<input type="range" id="${id}" class="rng ${cls}" min="${min}" max="${max}" step="${step}" value="${val}">`;
const tog = (id, on) => `<button id="${id}" class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}"><i></i></button>`;
const seg = (items) => `<div class="seg">${items.map(([lab, act, cls = '']) => `<button data-act="${act}" class="${cls}">${lab}</button>`).join('')}</div>`;

export function cardHTML(it, ha) {
  const cfg = it.cfg, s = ha.get(cfg.entity), sm = summary(cfg, s, ha), a = (s && s.attributes) || {};
  let body = '';
  if (s && avail(s)) switch (cfg.type) {
    case 'light': {
      const on = s.state === 'on', br = Math.round((a.brightness ?? 255) / 2.55), modes = a.supported_color_modes || [];
      const hasBR = !modes.length || modes.some(m => m !== 'onoff'), hasCT = modes.includes('color_temp') || a.min_color_temp_kelvin;
      body = `<div class="row big"><span>Power</span>${tog('t', on)}</div>` + (hasBR ? `<label class="lab">Brightness <b id="v1">${on ? br : 0}%</b></label>${slider('s1', 1, 100, on ? br : 50)}` : '') +
        (hasCT ? `<label class="lab">Warmth <b id="v2">${a.color_temp_kelvin || 2700}K</b></label>${slider('s2', a.min_color_temp_kelvin || 2000, a.max_color_temp_kelvin || 6500, a.color_temp_kelvin || 2700, 100, 'ct')}` : ''); break;
    }
    case 'fan': { const p = s.state === 'on' ? a.percentage ?? 100 : 0; body = `<div class="row big"><span>Power</span>${tog('t', s.state === 'on')}</div><label class="lab">Speed <b id="v1">${p}%</b></label>${slider('s1', 0, 100, p)}${seg([['Low', 'f33'], ['Med', 'f66'], ['High', 'f100']])}`; break; }
    case 'cover': { const p = Math.round(coverPos(s) * 100); body = seg([[icon('up', 16) + ' Open', 'open'], ['Stop', 'stop'], [icon('down', 16) + ' Close', 'close']]) + (cfg.sub === 'garage' ? '' : `<label class="lab">Position <b id="v1">${p}%</b></label>${slider('s1', 0, 100, p)}`); break; }
    case 'lock': body = seg([[icon('lock', 16) + ' Lock', 'lock', s.state === 'locked' ? 'act' : ''], [icon('unlock', 16) + ' Unlock', 'unlock', s.state === 'unlocked' ? 'act' : '']]); break;
    case 'climate': {
      const modes = a.hvac_modes || ['off', 'heat', 'cool', 'heat_cool'];
      body = `<div class="thermo"><button data-act="tdown">${icon('minus', 22)}</button><div><b>${a.temperature ?? '--'}°</b><small>now ${a.current_temperature ?? '--'}°</small></div><button data-act="tup">${icon('plus', 22)}</button></div>` +
        `<div class="seg wrap">${modes.map(m => `<button data-mode="${m}" class="${s.state === m ? 'act' : ''}">${m.replace('heat_cool', 'auto')}</button>`).join('')}</div>`; break;
    }
    case 'media': body = `<div class="seg">${[['power', 'pw'], ['pause', 'pp'], ['play', 'pl']].map(([i, k]) => `<button data-act="${k}">${icon(i, 18)}</button>`).join('')}</div>${a.volume_level != null ? `<label class="lab">Volume <b id="v1">${Math.round(a.volume_level * 100)}%</b></label>${slider('s1', 0, 100, Math.round(a.volume_level * 100))}` : ''}`; break;
    case 'switch': body = `<div class="row big"><span>Power</span>${tog('t', s.state === 'on')}</div>`; break;
    case 'vacuum': body = seg([['Start', 'vstart'], ['Pause', 'vpause'], ['Dock', 'vdock']]); break;
    case 'alarm': body = seg([['Disarm', 'disarm', s.state === 'disarmed' ? 'act' : ''], ['Home', 'home', s.state === 'armed_home' ? 'act' : ''], ['Away', 'away', s.state === 'armed_away' ? 'act' : '']]); break;
    case 'camera': { const pic = ha.entityPicture(cfg.entity); body = `<div class="cam">${pic ? `<img id="camimg" src="${esc(pic)}" alt="">` : '<div class="nocam">No picture available</div>'}</div>`; break; }
    default: body = `<p class="muted">Last changed ${new Date(s.last_changed).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>`;
  }
  else body = `<p class="muted">${s ? 'This device is unavailable in Home Assistant.' : `Entity <code>${esc(cfg.entity)}</code> was not found. Open <b>Edit</b> to pick the right one.`}</p>`;
  return `<div class="ch" style="--tint:${sm.tint}"><div class="dico ${sm.active ? 'on' : ''}">${icon(typeIcon(cfg, s), 20)}</div><div><b>${esc(cfg.name)}</b><span>${esc(sm.text)}</span></div><button class="x" data-close>${icon('close', 16)}</button></div><div class="cb">${body}</div>`;
}

export function bindCard(root, it, ha) {
  const cfg = it.cfg, e = cfg.entity, s = ha.get(e), a = (s && s.attributes) || {}, $ = (q) => root.querySelector(q);
  const call = (d, sv, x = {}) => ha.call(d, sv, { entity_id: e, ...x });
  const domain = e.split('.')[0];
  root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const k = b.dataset.act;
    ({
      open: () => call('cover', 'open_cover'), close: () => call('cover', 'close_cover'), stop: () => call('cover', 'stop_cover'),
      lock: () => call('lock', 'lock'), unlock: () => call('lock', 'unlock'),
      f33: () => call('fan', 'set_percentage', { percentage: 33 }), f66: () => call('fan', 'set_percentage', { percentage: 66 }), f100: () => call('fan', 'set_percentage', { percentage: 100 }),
      tup: () => call('climate', 'set_temperature', { temperature: (a.temperature ?? 72) + 1 }), tdown: () => call('climate', 'set_temperature', { temperature: (a.temperature ?? 72) - 1 }),
      pw: () => call('media_player', s.state === 'off' ? 'turn_on' : 'turn_off'), pp: () => call('media_player', 'media_pause'), pl: () => call('media_player', 'media_play'),
      vstart: () => call('vacuum', 'start'), vpause: () => call('vacuum', 'pause'), vdock: () => call('vacuum', 'return_to_base'),
      disarm: () => call('alarm_control_panel', 'alarm_disarm'), home: () => call('alarm_control_panel', 'alarm_arm_home'), away: () => call('alarm_control_panel', 'alarm_arm_away'),
    })[k]?.();
  });
  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => call('climate', 'set_hvac_mode', { hvac_mode: b.dataset.mode }));
  const t = $('#t'); if (t) t.onclick = () => call(domain === 'light' || domain === 'fan' || domain === 'switch' ? domain : 'homeassistant', 'toggle');
  const s1 = $('#s1'), v1 = $('#v1');
  if (s1) {
    s1.oninput = () => { v1.textContent = s1.value + '%'; };
    s1.onchange = () => {
      const v = +s1.value;
      if (cfg.type === 'light') call('light', 'turn_on', { brightness_pct: v });
      else if (cfg.type === 'fan') call('fan', 'set_percentage', { percentage: v });
      else if (cfg.type === 'cover') call('cover', 'set_cover_position', { position: v });
      else if (cfg.type === 'media') call('media_player', 'volume_set', { volume_level: v / 100 });
    };
  }
  const s2 = $('#s2'); if (s2) { s2.oninput = () => { $('#v2').textContent = s2.value + 'K'; }; s2.onchange = () => call('light', 'turn_on', { color_temp_kelvin: +s2.value }); }
}

// one-tap action for room lists (null if the device has none)
export function quickToggle(it, ha) {
  const cfg = it.cfg, s = ha.get(cfg.entity); if (!s || !avail(s)) return null; const e = cfg.entity;
  switch (cfg.type) {
    case 'light': case 'fan': case 'switch': return { on: s.state === 'on', fn: () => ha.call(cfg.type, 'toggle', { entity_id: e }) };
    case 'lock': return { on: s.state === 'locked', fn: () => ha.call('lock', s.state === 'locked' ? 'unlock' : 'lock', { entity_id: e }) };
    case 'cover': return { on: coverPos(s) > 0, fn: () => ha.call('cover', coverPos(s) > 0 ? 'close_cover' : 'open_cover', { entity_id: e }) };
    case 'media': return { on: s.state !== 'off', fn: () => ha.call('media_player', s.state === 'off' ? 'turn_on' : 'turn_off', { entity_id: e }) };
  }
  return null;
}
