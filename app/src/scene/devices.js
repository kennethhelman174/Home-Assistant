// 3D smart-home devices driven by Home Assistant state.
// Device config: { type, name, entity, room, pos:[x,y,z] (plan inches), face (deg, plan direction the front faces:
//   0 = east/right, 90 = north/back, -90 = south/street), kind, sub, windows, door, target, humidity, outdoor, w }
import * as THREE from 'three';
import { M, S, toW } from './materials.js';
import { BOUNDS } from '../plan/house.js';

export function kelvinToColor(k = 2700) {
  const t = Math.min(Math.max(k, 1000), 12000) / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; } else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); }
  b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  const c = (v) => Math.min(255, Math.max(0, v)) / 255; return new THREE.Color().setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}
export const avail = (s) => s && s.state !== 'unavailable' && s.state !== 'unknown';
export function lightColor(s) {
  const a = s.attributes || {};
  if (a.rgb_color && (!a.color_mode || ['rgb', 'rgbw', 'rgbww', 'hs', 'xy'].includes(a.color_mode))) return new THREE.Color().setRGB(a.rgb_color[0] / 255, a.rgb_color[1] / 255, a.rgb_color[2] / 255, THREE.SRGBColorSpace);
  return kelvinToColor(a.color_temp_kelvin || 2700);
}
export const coverPos = (s) => { if (!s) return 0; const p = s.attributes && s.attributes.current_position; if (p != null) return p / 100; return s.state === 'open' ? 1 : s.state === 'closed' ? 0 : .5; };

// Short status text + colour for pins, room lists and cards
export function summary(cfg, s, ha) {
  if (!s) return { text: 'Not found in Home Assistant', active: false, tint: '#7a8794', off: true };
  if (!avail(s)) return { text: 'Unavailable', active: false, tint: '#7a8794', off: true };
  const a = s.attributes || {}; const cap = (x) => x ? x[0].toUpperCase() + x.slice(1).replace(/_/g, ' ') : '';
  switch (cfg.type) {
    case 'light': return s.state === 'on' ? { text: `On · ${Math.round((a.brightness ?? 255) / 2.55)}%`, active: true, tint: '#ffbf5e' } : { text: 'Off', active: false, tint: '#7a8794' };
    case 'fan': return s.state === 'on' ? { text: `On · ${a.percentage ?? 100}%`, active: true, tint: '#7fd1ff' } : { text: 'Off', active: false, tint: '#7a8794' };
    case 'cover': { const p = Math.round(coverPos(s) * 100); const g = cfg.sub === 'garage'; return { text: s.state === 'opening' ? 'Opening…' : s.state === 'closing' ? 'Closing…' : g ? (p ? `Open ${p}%` : 'Closed') : `${p}% open`, active: p > 0, tint: g && p > 0 ? '#ff7a6b' : '#9fb7ff' }; }
    case 'lock': return { text: cap(s.state), active: s.state !== 'locked', tint: s.state === 'locked' ? '#52d68a' : '#ff6b6b' };
    case 'climate': return { text: `${a.current_temperature != null ? Math.round(a.current_temperature) + '°' : '--'} → ${a.temperature ?? '--'}° · ${cap(a.hvac_action && a.hvac_action !== 'idle' ? a.hvac_action : s.state)}`, active: a.hvac_action === 'heating' || a.hvac_action === 'cooling', tint: a.hvac_action === 'heating' ? '#ff9a52' : a.hvac_action === 'cooling' ? '#62b8ff' : '#7a8794' };
    case 'media': return { text: s.state === 'off' ? 'Off' : (a.media_title ? `${cap(s.state)} · ${a.media_title}` : cap(s.state)), active: s.state === 'playing', tint: s.state === 'playing' ? '#b48cff' : '#7a8794' };
    case 'switch': return { text: s.state === 'on' ? 'On' : 'Off', active: s.state === 'on', tint: s.state === 'on' ? '#ffb347' : '#7a8794' };
    case 'motion': return { text: s.state === 'on' ? 'Motion' : 'Clear', active: s.state === 'on', tint: s.state === 'on' ? '#ffd23f' : '#7a8794' };
    case 'contact': return { text: s.state === 'on' ? 'Open' : 'Closed', active: s.state === 'on', tint: s.state === 'on' ? '#ff9a52' : '#7a8794' };
    case 'smoke': return { text: s.state === 'on' ? 'SMOKE DETECTED' : 'OK', active: s.state === 'on', tint: s.state === 'on' ? '#ff4d4d' : '#52d68a', alarm: s.state === 'on' };
    case 'leak': return { text: s.state === 'on' ? 'LEAK DETECTED' : 'Dry', active: s.state === 'on', tint: s.state === 'on' ? '#4db8ff' : '#52d68a', alarm: s.state === 'on' };
    case 'temp': { const h = cfg.humidity && ha && ha.get(cfg.humidity); const v = parseFloat(s.state); return { text: `${isNaN(v) ? s.state : v.toFixed(1) + '°'}${h ? ` · ${Math.round(h.state)}%` : ''}`, active: false, tint: '#7fd1ff' }; }
    case 'camera': return { text: cap(s.state), active: s.state === 'recording' || s.state === 'streaming', tint: '#8fa0ff' };
    case 'vacuum': return { text: cap(s.state), active: s.state === 'cleaning', tint: s.state === 'cleaning' ? '#52d68a' : '#7a8794' };
    case 'alarm': return { text: s.state === 'disarmed' ? 'Disarmed' : cap(s.state.replace('armed_', 'armed ')), active: s.state !== 'disarmed', tint: s.state === 'disarmed' ? '#52d68a' : s.state === 'armed_away' ? '#ff6b6b' : '#ffb347' };
  }
  return { text: cap(s.state), active: false, tint: '#7a8794' };
}

// ---- pooled point lights: constant shader light count no matter how many lamps are on
class LightPool {
  constructor(scene, n) { this.scene = scene; this.slots = []; this.setSize(n); }
  setSize(n) {
    while (this.slots.length > n) { const s = this.slots.pop(); this.scene.remove(s.l); }
    while (this.slots.length < n) { const l = new THREE.PointLight(0xffffff, 0, 8, 2); this.scene.add(l); this.slots.push({ l, em: null, cur: 0 }); }
  }
  update(emitters, cam, dt) {
    const score = (e) => e.target / (1 + e.pos.distanceToSquared(cam) * .05);
    const top = emitters.filter(e => e.target > .02).sort((a, b) => score(b) - score(a)).slice(0, this.slots.length), set = new Set(top);
    this.slots.forEach(s => { if (s.em && !set.has(s.em)) { s.cur += -s.cur * Math.min(1, dt * 8); if (s.cur < .05) { s.em = null; s.cur = 0; } } });
    const used = new Set(this.slots.map(s => s.em).filter(Boolean));
    top.forEach(e => { if (!used.has(e)) { const f = this.slots.find(s => !s.em); if (f) { f.em = e; f.cur = 0; f.l.position.copy(e.pos); f.l.color.copy(e.color); used.add(e); } } });
    this.slots.forEach(s => { if (s.em && set.has(s.em)) { s.cur += (s.em.target - s.cur) * Math.min(1, dt * 6); s.l.color.lerp(s.em.color, Math.min(1, dt * 8)); s.l.position.copy(s.em.pos); } s.l.intensity = s.cur; s.l.distance = s.em ? s.em.range : 8; });
  }
}

let _radial;
const radial = () => _radial || (_radial = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })());
const sprite = (color = 0xffd9a0, size = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.scale.setScalar(size); return s; };
const glowMat = (hex = 0xffffff) => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(hex), emissiveIntensity: 0, roughness: .4 });
export const faceRot = (deg = 0) => { const p = deg * Math.PI / 180; return Math.atan2(Math.cos(p), -Math.sin(p)); };

export class DeviceLayer {
  constructor(scene, house, ha) {
    this.scene = scene; this.house = house; this.ha = ha;
    this.root = new THREE.Group(); this.root.name = 'devices'; scene.add(this.root);
    this.items = []; this.emitters = []; this.pick = []; this.pool = new LightPool(scene, 12);
  }
  build(devs) {
    this.root.clear(); this.items = []; this.emitters = []; this.pick = [];
    devs.forEach((cfg, i) => { try { this.items.push(this.make(cfg, i)); } catch (e) { console.warn('device failed', cfg, e); this.items.push({ cfg, idx: i, group: new THREE.Group(), world: new THREE.Vector3() }); } });
    this.items.forEach(it => this.apply(it));
  }
  onStates(ids) { const set = new Set(ids); this.items.forEach(it => { if (set.has(it.cfg.entity) || (it.cfg.humidity && set.has(it.cfg.humidity))) this.apply(it); }); }
  apply(it) { const s = this.ha.get(it.cfg.entity); try { it.upd && it.upd(s); } catch (e) { console.warn(e); } }

  make(cfg, idx) {
    const g = new THREE.Group(); g.position.copy(toW(...cfg.pos)); g.rotation.y = faceRot(cfg.face || 0); this.root.add(g);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.device = idx; g.add(hit); this.pick.push(hit);
    const it = { cfg, idx, group: g, world: g.position.clone(), tick: null, upd: null };
    const B = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const Cy = (r, h, mat, x = 0, y = 0, z = 0, r2 = r, seg = 20) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const emitter = (off = [0, 0, 0], range = 8) => { const v = new THREE.Vector3(...off).applyEuler(g.rotation); const e = { pos: it.world.clone().add(v), color: new THREE.Color(1, .8, .5), target: 0, range }; this.emitters.push(e); return e; };
    const T = cfg.type;

    if (T === 'light') {
      const mat = glowMat(), glow = sprite(0xffd9a0, 1.4), k = cfg.kind || 'flush'; let eo = [0, -.15, 0];
      if (k === 'flush') { Cy(.2, .07, mat, 0, -.035, 0); Cy(.22, .015, M.trim, 0, .005, 0); glow.position.y = -.12; }
      else if (k === 'pendant') { Cy(.006, .6, M.black, 0, .3, 0); const sh = new THREE.Mesh(new THREE.ConeGeometry(.2, .22, 24, 1, true), M.steel); sh.rotation.x = Math.PI; sh.position.y = -.05; g.add(sh); const b = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 10), mat); b.position.y = -.08; g.add(b); glow.position.y = -.2; eo = [0, -.3, 0]; }
      else if (k === 'chandelier') { Cy(.006, .6, M.black, 0, .3, 0); const ring = new THREE.Mesh(new THREE.TorusGeometry(.28, .012, 8, 36), M.black); ring.rotation.x = Math.PI / 2; g.add(ring); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 8), mat); b.position.set(Math.cos(a) * .28, .04, Math.sin(a) * .28); g.add(b); } glow.scale.setScalar(1.8); eo = [0, -.1, 0]; }
      else if (k === 'lamp') { const len = cfg.pos[2] * S; Cy(.17, .02, M.black, 0, -len, 0); Cy(.012, len, M.black, 0, -len / 2, 0); mat.side = THREE.DoubleSide; const sh = new THREE.Mesh(new THREE.CylinderGeometry(.13, .19, .26, 20, 1, true), mat); g.add(sh); eo = [0, .05, 0]; }
      else if (k === 'sconce') { B(.09, .24, .05, M.black, 0, 0, .025); B(.12, .2, .12, mat, 0, 0, .1); glow.position.set(0, 0, .2); eo = [0, 0, .45]; }
      else if (k === 'strip') { B(1.2, .03, .08, mat); glow.position.y = -.08; glow.scale.set(2.6, 1.2, 1); eo = [0, -.25, 0]; }
      g.add(glow);
      const e = emitter(eo, cfg.outdoor ? 6 : 9);
      it.upd = (s) => {
        const on = s && s.state === 'on', br = on ? (s.attributes.brightness ?? 255) / 255 : 0, col = on ? lightColor(s) : new THREE.Color(0x333333);
        mat.emissive.copy(col); mat.emissiveIntensity = on ? 1.2 + br * 2.2 : 0;
        glow.material.color.copy(col); glow.material.opacity = on ? .25 + br * .55 : 0; glow.visible = on;
        e.color.copy(col); e.target = on ? (cfg.outdoor ? 3 : k === 'strip' ? 4 : 6.5) * br : 0;
      };
    } else if (T === 'fan') {
      Cy(.008, .14, M.black, 0, .07, 0); Cy(.09, .1, M.woodD, 0, -.05, 0);
      const rot = new THREE.Group(); rot.position.y = -.1; g.add(rot);
      for (let i = 0; i < 5; i++) { const arm = new THREE.Group(); arm.rotation.y = i * Math.PI * 2 / 5; const b = new THREE.Mesh(new THREE.BoxGeometry(.55, .012, .13), M.woodM); b.position.x = .38; b.rotation.z = -.08; b.castShadow = true; arm.add(b); rot.add(arm); }
      const lamp = glowMat(); const bowl = new THREE.Mesh(new THREE.SphereGeometry(.08, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lamp); bowl.position.y = -.14; g.add(bowl);
      it.speed = 0; it.tick = (dt) => { rot.rotation.y += it.speed * dt; };
      it.upd = (s) => { it.speed = s && s.state === 'on' ? (s.attributes.percentage ?? 60) / 100 * 11 : 0; };
    } else if (T === 'cover') {
      if (cfg.sub === 'garage') {
        B(.3, .15, .5, M.black); const led = new THREE.Mesh(new THREE.SphereGeometry(.02, 8, 8), glowMat(0x66ff99)); led.position.set(0, -.08, .2); g.add(led);
        it.upd = (s) => { const d = this.house.doors[cfg.target || 'garage_door']; if (d) d.set(coverPos(s)); led.material.emissiveIntensity = s && /ing$/.test(s.state) ? 5 : .6; led.material.emissive.set(coverPos(s) > 0 ? 0xff7a5a : 0x66ff99); };
      } else {
        B(.08, .05, .05, M.black);
        it.upd = (s) => { const p = coverPos(s); (cfg.windows || []).forEach(w => { const wi = this.house.windows[w]; if (wi) wi.setPos(p); }); };
      }
    } else if (T === 'lock') {
      B(.07, .16, .02, M.steel, 0, 0, .01); const knob = Cy(.022, .04, M.black, 0, .01, .03); knob.rotation.x = Math.PI / 2;
      const led = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 8), glowMat()); led.position.set(0, .06, .025); g.add(led);
      it.upd = (s) => { const lk = s && s.state === 'locked'; led.material.emissive.set(lk ? 0x33ff88 : 0xff4444); led.material.emissiveIntensity = 3; knob.rotation.z = lk ? 0 : Math.PI / 2; };
    } else if (T === 'contact') {
      B(.04, .1, .02, M.white, 0, 0, .01);
      it.upd = (s) => { const d = this.house.doors[cfg.door]; if (d && d.kind !== 'garage') d.set(s && s.state === 'on' ? 80 : d.rest); };
    } else if (T === 'climate') {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      B(.13, .13, .025, M.white, 0, 0, .0125); const face = new THREE.Mesh(new THREE.CircleGeometry(.055, 40), new THREE.MeshBasicMaterial({ map: tx })); face.position.z = .0262; g.add(face);
      it.upd = (s) => {
        const c = cv.getContext('2d'), a = (s && s.attributes) || {}, act = a.hvac_action, col = act === 'heating' ? '#ff8a3d' : act === 'cooling' ? '#4db3ff' : '#6b7684';
        c.fillStyle = '#10151c'; c.fillRect(0, 0, 256, 256); c.strokeStyle = col; c.lineWidth = 14; c.beginPath(); c.arc(128, 128, 112, Math.PI * .75, Math.PI * 2.25); c.stroke();
        c.fillStyle = '#fff'; c.font = '700 96px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(a.current_temperature != null ? Math.round(a.current_temperature) + '°' : '--', 128, 120);
        c.fillStyle = col; c.font = '600 28px system-ui,sans-serif'; c.fillText(((act && act !== 'idle') ? act : s ? s.state : '').toUpperCase(), 128, 192); tx.needsUpdate = true;
      };
    } else if (T === 'media') {
      if (cfg.sub === 'tv') {
        const w = cfg.w || 1.2, h = w * 9 / 16; B(w + .03, h + .03, .035, M.black, 0, h / 2, .018);
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 144; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const c = cv.getContext('2d');
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })); scr.position.set(0, h / 2, .037); g.add(scr);
        const e = emitter([0, h / 2, .6], 6); e.color.set(0x8fb4ff); let on = false, playing = false, acc = 0;
        const paint = (t) => {
          if (!on) { c.fillStyle = '#050607'; c.fillRect(0, 0, 256, 144); tx.needsUpdate = true; return; }
          c.fillStyle = '#0b1220'; c.fillRect(0, 0, 256, 144);
          for (let i = 0; i < 5; i++) { const x = 128 + Math.cos(t * (.6 + i * .17) + i) * 100, y = 72 + Math.sin(t * (.5 + i * .13) + i * 2) * 50, gr = c.createRadialGradient(x, y, 0, x, y, 90), hue = (t * 20 + i * 60) % 360; gr.addColorStop(0, `hsla(${hue},80%,60%,.85)`); gr.addColorStop(1, `hsla(${hue},80%,50%,0)`); c.fillStyle = gr; c.fillRect(0, 0, 256, 144); }
          if (!playing) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, 256, 144); c.fillStyle = '#fff'; c.fillRect(110, 52, 12, 40); c.fillRect(134, 52, 12, 40); }
          tx.needsUpdate = true;
        };
        it.tick = (dt, t) => { if (on && playing && (acc += dt) > .08) { acc = 0; paint(t); } };
        it.upd = (s) => { on = !!s && s.state !== 'off' && s.state !== 'standby' && avail(s); playing = !!s && s.state === 'playing'; paint(performance.now() / 1000); e.target = on ? (playing ? 4 : 1.5) : 0; };
      } else {
        Cy(.06, .2, M.black, 0, .1, 0); const ring = new THREE.Mesh(new THREE.TorusGeometry(.065, .006, 8, 30), glowMat(0x6fb8ff)); ring.rotation.x = Math.PI / 2; ring.position.y = .2; g.add(ring);
        const waves = []; for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.RingGeometry(.07, .075, 32), new THREE.MeshBasicMaterial({ color: 0x6fb8ff, transparent: true, opacity: 0, side: THREE.DoubleSide })); w.rotation.x = -Math.PI / 2; w.position.y = .2; g.add(w); waves.push(w); }
        let pl = false; it.tick = (dt, t) => waves.forEach((w, i) => { const k = pl ? ((t * .8 + i / 3) % 1) : 0; w.scale.setScalar(1 + k * 4); w.material.opacity = pl ? (1 - k) * .5 : 0; });
        it.upd = (s) => { pl = !!s && s.state === 'playing'; ring.material.emissiveIntensity = pl ? 3 : s && s.state !== 'off' ? 1 : 0; };
      }
    } else if (T === 'switch') {
      const sub = cfg.sub;
      if (sub === 'fireplace') {
        const flames = []; for (let i = 0; i < 5; i++) { const sp = sprite(i % 2 ? 0xff7a1a : 0xffc04a); sp.position.set((i - 2) * .06, .08, .08); sp.scale.set(.3, .4, 1); g.add(sp); flames.push(sp); }
        const e = emitter([0, .2, .5], 6); e.color.set(0xff8a2a); let on = false;
        it.tick = (dt, t) => { flames.forEach((f, i) => { const k = on ? .75 + Math.sin(t * (9 + i * 2.1) + i) * .25 : 0; f.material.opacity = on ? .85 * k : 0; f.scale.set(.28 + k * .1, .3 + k * .32, 1); }); if (on) e.target = 5 + Math.sin(t * 13) * .8 + Math.sin(t * 7.3) * .6; };
        it.upd = (s) => { on = !!s && s.state === 'on'; if (!on) e.target = 0; };
      } else if (sub === 'coffee') {
        B(.2, .28, .18, M.black, 0, .14, 0); Cy(.05, .12, M.glass, 0, .08, .1); const led = new THREE.Mesh(new THREE.SphereGeometry(.01, 8, 8), glowMat(0xff3030)); led.position.set(.07, .24, .092); g.add(led);
        const steam = []; for (let i = 0; i < 4; i++) { const sp = sprite(0xffffff); sp.material.blending = THREE.NormalBlending; g.add(sp); steam.push(sp); }
        let on = false; it.tick = (dt, t) => steam.forEach((sp, i) => { const k = on ? ((t * .5 + i / 4) % 1) : 0; sp.position.set(Math.sin(t + i) * .02, .32 + k * .35, .1); sp.scale.setScalar(.06 + k * .14); sp.material.opacity = on ? (1 - k) * .45 : 0; });
        it.upd = (s) => { on = !!s && s.state === 'on'; led.material.emissiveIntensity = on ? 4 : 0; };
      } else if (sub === 'sprinkler') {
        const heads = [[-1.2, 0], [0, .4], [1.2, 0], [2.4, .4]], N = 24, pts = new Float32Array(heads.length * N * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const pm = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9fd4ff, size: .05, transparent: true, opacity: 0, depthWrite: false })); pm.frustumCulled = false; g.add(pm);
        heads.forEach(h => Cy(.025, .06, M.black, h[0], .03, h[1]));
        let on = false; it.tick = (dt, t) => { pm.material.opacity = on ? .85 : 0; if (!on) return; const a = geo.attributes.position; heads.forEach((h, hi) => { for (let i = 0; i < N; i++) { const k = (t * 1.1 + i / N) % 1, ang = hi + (i % 6) * Math.PI / 3 + t * 1.5, r = 1.6 * k; a.setXYZ(hi * N + i, h[0] + Math.cos(ang) * r, .06 + Math.sin(k * Math.PI) * .9, h[1] + Math.sin(ang) * r); } }); a.needsUpdate = true; };
        it.upd = (s) => { on = !!s && s.state === 'on'; };
      } else if (sub === 'xmas') {
        const mats = [0xff2a2a, 0x2aff5a, 0x2a7aff, 0xffd02a].map(glowMat), n = 60;
        for (let i = 0; i <= n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), mats[i % 4]); m.position.copy(toW(BOUNDS.x1 * i / n, -16, 96)).sub(g.position); m.position.y -= Math.abs(Math.sin(i / n * Math.PI * 6)) * .06; g.add(m); }
        let on = false; it.tick = (dt, t) => mats.forEach((m, i) => { m.emissiveIntensity = on ? 1.5 + Math.sin(t * 3 + i * 1.6) * 1.4 : 0; });
        it.upd = (s) => { on = !!s && s.state === 'on'; };
      } else {
        B(.07, .1, .02, M.white, 0, 0, .01); const led = new THREE.Mesh(new THREE.SphereGeometry(.008, 8, 8), glowMat(0x33ff88)); led.position.set(0, .03, .022); g.add(led);
        it.upd = (s) => { led.material.emissiveIntensity = s && s.state === 'on' ? 4 : 0; };
      }
    } else if (T === 'motion') {
      Cy(.04, .03, M.white, 0, -.015, 0); const led = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 8), glowMat(0xffd23f)); led.position.y = -.035; g.add(led);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = -cfg.pos[2] * S + .05; g.add(ring);
      let on = false; it.tick = (dt, t) => { const k = on ? (t * .7 % 1) : 0; ring.scale.setScalar(.2 + k * 1.8); ring.material.opacity = on ? (1 - k) * .55 : 0; };
      it.upd = (s) => { on = !!s && s.state === 'on'; led.material.emissiveIntensity = on ? 5 : .4; };
    } else if (T === 'smoke') {
      Cy(.07, .035, M.white, 0, -.02, 0); const led = new THREE.Mesh(new THREE.SphereGeometry(.01, 8, 8), glowMat(0x22ff66)); led.position.y = -.04; g.add(led);
      let al = false; it.tick = (dt, t) => { led.material.emissiveIntensity = al ? (Math.sin(t * 14) > 0 ? 8 : 0) : 1.2; };
      it.upd = (s) => { al = !!s && s.state === 'on'; led.material.emissive.set(al ? 0xff2020 : 0x22ff66); };
    } else if (T === 'leak') {
      const fy = -cfg.pos[2] * S; Cy(.03, .012, M.black, 0, .006 + fy, 0);
      const pud = new THREE.Mesh(new THREE.CircleGeometry(.45, 28), new THREE.MeshStandardMaterial({ color: 0x4db8ff, transparent: true, opacity: .55, roughness: .05 })); pud.rotation.x = -Math.PI / 2; pud.position.y = fy + .008; g.add(pud);
      let on = false, k = 0; it.tick = (dt) => { k += ((on ? 1 : 0) - k) * Math.min(1, dt * 2); pud.scale.setScalar(Math.max(.001, k)); pud.visible = k > .02; };
      it.upd = (s) => { on = !!s && s.state === 'on'; };
    } else if (T === 'temp') { B(.05, .07, .015, M.white, 0, 0, .008); }
    else if (T === 'camera') {
      B(.07, .06, .1, M.white, 0, 0, .05); const lens = Cy(.022, .03, M.black, 0, 0, .11); lens.rotation.x = Math.PI / 2;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fa0ff, transparent: true, opacity: .05, side: THREE.DoubleSide, depthWrite: false })); cone.rotation.x = -Math.PI / 2; cone.position.z = 1.6; g.add(cone);
      const led = new THREE.Mesh(new THREE.SphereGeometry(.008, 8, 8), glowMat(0xff3030)); led.position.set(.025, .02, .1); g.add(led);
      it.tick = (dt, t) => { led.material.emissiveIntensity = Math.sin(t * 3) > 0 ? 4 : .4; };
    } else if (T === 'vacuum') {
      g.rotation.y = 0; const body = new THREE.Group(); g.add(body);
      const d = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .08, 24), M.black); d.position.y = .04; d.castShadow = true; body.add(d);
      const led = new THREE.Mesh(new THREE.TorusGeometry(.12, .006, 6, 28), glowMat(0x33ff88)); led.rotation.x = Math.PI / 2; led.position.y = .082; body.add(led);
      const room = cfg.room; const path = (cfg.path || [[30, 520], [160, 520], [160, 560], [30, 560], [30, 600], [160, 600], [160, 640], [60, 640]]).map(([x, y]) => toW(x, y, 0));
      const home = toW(...cfg.pos); let u = 0, state = 'docked';
      it.tick = (dt, t) => {
        if (state === 'cleaning') { u = (u + dt * .03) % 1; const f = u * path.length, i = Math.floor(f), k = f - i, a = path[i], b = path[(i + 1) % path.length]; g.position.lerpVectors(a, b, k); body.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); led.material.emissiveIntensity = 3 + Math.sin(t * 5); }
        else if (state === 'returning' || state === 'docked') { g.position.lerp(home, Math.min(1, dt * .8)); led.material.emissiveIntensity = state === 'docked' ? .3 : 3; }
        it.world.copy(g.position);
      };
      it.upd = (s) => { state = s ? s.state : 'docked'; };
    } else if (T === 'alarm') {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      B(.1, .14, .02, M.black, 0, 0, .01); const sc = new THREE.Mesh(new THREE.PlaneGeometry(.07, .07), new THREE.MeshBasicMaterial({ map: tx })); sc.position.set(0, .025, .0215); g.add(sc);
      it.upd = (s) => { const c = cv.getContext('2d'), st = s ? s.state : '', col = st === 'disarmed' ? '#33e08a' : st === 'armed_away' ? '#ff5252' : '#ffb347'; c.fillStyle = '#0b0e12'; c.fillRect(0, 0, 128, 128); c.strokeStyle = col; c.lineWidth = 8; c.beginPath(); c.moveTo(64, 20); c.lineTo(100, 34); c.lineTo(100, 66); c.quadraticCurveTo(100, 96, 64, 110); c.quadraticCurveTo(28, 96, 28, 66); c.lineTo(28, 34); c.closePath(); c.stroke(); c.fillStyle = col; c.font = '700 18px system-ui'; c.textAlign = 'center'; c.fillText(st.replace('armed_', '').toUpperCase(), 64, 74); tx.needsUpdate = true; };
    }
    return it;
  }
  tick(dt, t, cam) { this.items.forEach(it => it.tick && it.tick(dt, t)); this.pool.update(this.emitters, cam, dt); }
}
