import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ROOMS, ROOM_ORDER, BOUNDS, FACING, WALLS, H, SITE, VIEWS } from './plan/house.js';
import { roomAt, roomById, roomCenter, polyArea, wallFrame, wallOpenings, ceilAt } from './plan/geom.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { M, S, toW, makeMaterials, loadBakedTextures } from './scene/materials.js';
import { buildHouse } from './scene/house3d.js';
import { buildSite } from './scene/site.js';
import { Environment, sunPosition, weatherKind } from './scene/environment.js';
import { DeviceLayer, summary, faceRot } from './scene/devices.js';
import { HA, loadCfg, saveCfg } from './ha/ha.js';
import { SAMPLE_DEVICES } from './ha/demo.js';
import { icon, esc, typeIcon } from './ui/icons.js';
import { cardHTML, bindCard, quickToggle } from './ui/cards.js';

const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const store = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, rad = Math.PI / 180;
const clone = (o) => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------ preferences
const prefs = Object.assign({ facing: 'W', quality: 'auto', shell: 'cut', pins: 'all', furn: true, kiosk: false }, store('g3177.ui', {}));
const q = new URLSearchParams(location.search);
if (q.has('kiosk')) prefs.kiosk = !['0', 'false'].includes(q.get('kiosk'));
const savePrefs = () => put('g3177.ui', prefs);
const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);
const lowGfx = () => prefs.quality === 'low' || (prefs.quality === 'auto' && (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2));

// ------------------------------------------------------------------ renderer + scene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, .1, 5000);
const CENTER = toW((BOUNDS.x0 + BOUNDS.x1) / 2, (BOUNDS.y0 + BOUNDS.y1) / 2, 0);
makeMaterials();
const env = new Environment(scene, renderer, CENTER); env.facing = prefs.facing;
const house = buildHouse(); scene.add(house.root); house.G.furn.visible = prefs.furn;
let site = buildSite(); scene.add(site);
// Exterior modelled in Blender (blender/build_house.py --export): yard, fence, shop, trees, neighbours and
// the roof, plus baked brick/shingle textures. Replaces the built-in shapes once it loads; kept if it can't.
loadBakedTextures();
new GLTFLoader().load('assets/exterior.glb', (gltf) => {
  const ext = gltf.scene; ext.name = 'exterior';
  const roofParts = [];
  ext.traverse(o => {
    if (!o.isMesh) return;
    const mn = o.material?.name || '';
    o.castShadow = !/pasture|lawn|road|concrete|drive/i.test(mn); o.receiveShadow = true;
    if (mn === 'lawn') o.material.color.setRGB(.78, .95, .66);       // real-time lighting is brighter than Cycles'
    if (mn === 'pasture') o.material.color.setRGB(.86, .9, .74);
    if (/^roof/i.test(o.name)) roofParts.push(o);
  });
  if (roofParts.length) { house.G.roof.clear(); roofParts.forEach(o => house.G.roof.add(o)); }
  scene.remove(site); site = ext; scene.add(ext);
}, undefined, () => console.info('Blender exterior not available; using built-in site'));
// cutaway: one clipping plane shared by everything that is "wall height"
const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.35);
[M.wall, M.wallGarage, M.brick, M.trim, M.glass, M.frame, M.door, M.doorInt, M.slat, M.garageDoor, M.cabinet, M.mirror].forEach(m => { m.clippingPlanes = [clip]; m.clipShadows = true; });
// Detailed furniture modelled in Blender (blender/furniture.py), one merged mesh per material.
// Same layout as plan/furniture.js; the simple shapes stay if the file can't load.
new GLTFLoader().load('assets/furniture.glb', (gltf) => {
  const g = house.G.furn; g.clear();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const mn = o.material?.name || '';
    o.castShadow = !/rug/.test(mn); o.receiveShadow = true;
    o.material.clippingPlanes = [clip]; o.material.clipShadows = true;
    if (/glass|mirror/.test(mn)) o.material.depthWrite = false;
  });
  g.add(gltf.scene);
}, undefined, () => console.info('Blender furniture not available; using built-in shapes'));
const ha = new HA(); window.ha = ha;
const layer = new DeviceLayer(scene, house, ha);
let devs = [], usingSample = false;

// ------------------------------------------------------------------ camera / controls
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = .08; controls.maxPolarAngle = Math.PI * .49; controls.minDistance = 2.5; controls.maxDistance = 90; controls.zoomToCursor = true;
controls.target.copy(CENTER);
const portrait = innerWidth < innerHeight;
const HOME = { dist: portrait ? 46 : 34, polar: 52, az: -28 };
const st = { mode: 'orbit', room: null, card: null, edit: false, placing: null, flying: false, lastInteract: performance.now(), timeOverride: null };
const walk = { x: 0, y: 0, yaw: 0, pitch: 0, glide: null };
const keys = new Set(), joy = { x: 0, y: 0 };
const sph = (target, dist, polarDeg, azDeg) => { const p = polarDeg * rad, a = azDeg * rad; return target.clone().add(new THREE.Vector3(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a)).multiplyScalar(dist)); };
camera.position.copy(sph(CENTER, 80, 60, -40)); controls.update();

const tweens = [];
const tween = (ms, fn, tag) => { if (tag) for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].tag === tag) tweens.splice(i, 1); tweens.push({ t0: performance.now(), ms, fn, tag }); };
function fly(toPos, toTarget, ms = 1200, done) {
  const p0 = camera.position.clone(), t0 = controls.target.clone(); st.flying = true;
  tween(ms, k => { const e = ease(k); camera.position.lerpVectors(p0, toPos, e); controls.target.lerpVectors(t0, toTarget, e); camera.lookAt(controls.target); if (k >= 1) { st.flying = false; done && done(); } }, 'cam');
}
function orbitTo(target, dist, polar = 52, keepAz = true) {
  const off = camera.position.clone().sub(controls.target); const az = keepAz ? Math.atan2(off.x, off.z) / rad : HOME.az;
  fly(sph(target, dist, polar, az), target);
}
function goHome() { st.room = null; drawOutline(); setMode('orbit'); orbitTo(CENTER, HOME.dist, HOME.polar, false); updateUI(); }

function setMode(m) {
  const prev = st.mode; st.mode = m;
  document.body.classList.toggle('walking', m === 'walk'); document.body.classList.toggle('plan', m === 'plan');
  controls.enabled = m !== 'walk';
  if (m === 'plan') {
    controls.enableRotate = false; controls.minPolarAngle = controls.maxPolarAngle = 0.0001; controls.minAzimuthAngle = controls.maxAzimuthAngle = 0;
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN; controls.touches.ONE = THREE.TOUCH.PAN; controls.screenSpacePanning = true;
    const t = st.room ? toW(...roomCenter(roomById(st.room)), 0) : CENTER;
    const d = st.room ? 16 : (portrait ? 46 : 30);
    fly(t.clone().add(new THREE.Vector3(0, d, .001)), t, 900);
  } else if (m === 'orbit') {
    Object.assign(controls, { enableRotate: true, minPolarAngle: 0, maxPolarAngle: Math.PI * .49, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, screenSpacePanning: false });
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE; controls.touches.ONE = THREE.TOUCH.ROTATE;
    if (prev === 'plan' || prev === 'walk') orbitTo(st.room ? toW(...roomCenter(roomById(st.room)), 0) : CENTER, st.room ? 14 : HOME.dist, HOME.polar, false);
  }
  applyShell(); drawOutline(); updateUI();
}

// ------------------------------------------------------------------ walk mode
const EYE = 64;
const passable = WALLS.map(w => ({ w, f: wallFrame(w), ops: wallOpenings(w.id).filter(p => p.z0 === 0) }));
function blocked(x, y, r = 9) {
  if (x < SITE.lot.x0 || x > SITE.lot.x1 || y < SITE.lot.y0 || y > SITE.lot.y1) return true;
  for (const { w, f, ops } of passable) {
    const dx = x - w.a[0], dy = y - w.a[1], s = dx * f.d[0] + dy * f.d[1];
    if (s < -w.t / 2 - r || s > f.L + w.t / 2 + r) continue;
    const dist = Math.abs(dx * f.n[0] + dy * f.n[1]); if (dist > w.t / 2 + r) continue;
    if (s < 0 || s > f.L) { if (Math.hypot(dist, s < 0 ? s : s - f.L) > w.t / 2 + r) continue; }
    if (!ops.some(p => s > p.s0 + r * .6 && s < p.s1 - r * .6)) return true;
  }
  return false;
}
function placeWalk() { const r = roomAt(walk.x, walk.y); const z = r && !r.outdoor ? 0 : 0; camera.position.copy(toW(walk.x, walk.y, EYE + z)); camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ'); }
function enterRoom(id) {
  const r = roomById(id) || roomById('living'); st.room = r.id; closeCard(); drawOutline();
  const v = VIEWS[r.id];
  let [x, y] = v || roomCenter(r);
  walk.x = x; walk.y = y; walk.pitch = -.08; walk.glide = null;
  if (v) walk.yaw = Math.atan2(-Math.cos(v[2] * rad), Math.sin(v[2] * rad));
  else { const cx = (BOUNDS.x0 + BOUNDS.x1) / 2, cy = (BOUNDS.y0 + BOUNDS.y1) / 2; walk.yaw = Math.atan2(-(cx - x), (cy - y) || 1); }
  const target = toW(x, y, EYE), look = target.clone().add(new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)));
  controls.enabled = false; st.flying = true;
  const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), qe = new THREE.Quaternion().setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ'));
  tween(1300, k => { const e = ease(k); camera.position.lerpVectors(p0, target, e); camera.quaternion.slerpQuaternions(q0, qe, e); if (k >= 1) { st.flying = false; placeWalk(); } }, 'cam');
  setMode('walk');
}
function exitWalk() { if (st.mode !== 'walk') return; const t = st.room ? toW(...roomCenter(roomById(st.room)), 0) : CENTER; camera.position.copy(sph(t, 14, 55, walk.yaw / rad)); controls.target.copy(t); camera.lookAt(t); setMode('orbit'); }
function stepWalk(dt) {
  let fx = 0, fy = 0;
  if (keys.has('w') || keys.has('arrowup')) fy += 1; if (keys.has('s') || keys.has('arrowdown')) fy -= 1;
  if (keys.has('a')) fx -= 1; if (keys.has('d')) fx += 1;
  if (keys.has('arrowleft')) walk.yaw += dt * 1.8; if (keys.has('arrowright')) walk.yaw -= dt * 1.8;
  fx += joy.x; fy -= joy.y;
  const sp = (keys.has('shift') ? 110 : 60) * dt;
  let mx = 0, my = 0;
  if (fx || fy) { walk.glide = null; const fwd = [-Math.sin(walk.yaw), Math.cos(walk.yaw)], right = [Math.cos(walk.yaw), Math.sin(walk.yaw)]; mx = (fwd[0] * fy + right[0] * fx) * sp; my = (fwd[1] * fy + right[1] * fx) * sp; }
  else if (walk.glide) { const dx = walk.glide[0] - walk.x, dy = walk.glide[1] - walk.y, d = Math.hypot(dx, dy); if (d < 3) walk.glide = null; else { const k = Math.min(1, sp * 1.4 / d); mx = dx * k; my = dy * k; } }
  if (mx && !blocked(walk.x + mx, walk.y)) walk.x += mx; else if (mx && walk.glide) walk.glide = null;
  if (my && !blocked(walk.x, walk.y + my)) walk.y += my; else if (my && walk.glide) walk.glide = null;
  const r = roomAt(walk.x, walk.y); if (r && r.id !== st.room) { st.room = r.id; drawOutline(); updateUI(); }
  placeWalk();
}

// ------------------------------------------------------------------ cutaway / shell
let clipTarget = 1.35;
function applyShell() {
  // with the roof on, focusing a room lifts it off (and cuts the walls) so you can see in; it drops back on the overview
  const shell = st.mode === 'walk' ? 'full' : st.mode === 'plan' ? 'cut' : prefs.shell === 'roof' && st.room ? 'cut' : prefs.shell;
  clipTarget = st.mode === 'plan' ? 1.15 : shell === 'cut' ? 1.35 : 50;
  house.G.ceilings.visible = st.mode === 'walk';
  const roof = house.G.roof, want = shell === 'roof' && st.mode === 'orbit';
  if (want && (!roof.visible || roof._leaving)) { roof._leaving = false; roof.visible = true; roof.position.y = 25; tween(900, k => roof.position.y = 25 * (1 - ease(k)), 'roof'); }
  else if (!want && roof.visible && !roof._leaving) { roof._leaving = true; tween(600, k => { roof.position.y = 25 * ease(k); if (k >= 1) { roof.visible = false; roof._leaving = false; } }, 'roof'); }
  $$('[data-shell]').forEach(b => b.classList.toggle('act', b.dataset.shell === prefs.shell && st.mode === 'orbit'));
  $$('[data-mode]').forEach(b => b.classList.toggle('act', b.dataset.mode === st.mode));
}

// ------------------------------------------------------------------ picking
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
function ray(e) { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); raycaster.setFromCamera(ndc, camera); return raycaster; }
const visibleHit = (hits) => hits.find(h => { const p = h.point; return p.y <= clip.constant + .01 || st.mode === 'walk'; });
function pickRoom(e) { const h = ray(e).intersectObjects(house.floorMeshes, false)[0]; return h ? h.object.userData.room : null; }
function pickDevice(e) { const h = ray(e).intersectObjects(layer.pick, false)[0]; return h ? layer.items[h.object.userData.device] : null; }
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY, id: e.pointerId }; st.lastInteract = performance.now(); if (st.mode === 'walk') canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (st.placing != null) placeGhost(e);
  if (down && st.mode === 'walk' && e.pointerId === down.id) { walk.yaw -= (e.clientX - down.lx) * .0045; walk.pitch = clamp(walk.pitch - (e.clientY - down.ly) * .0035, -1.2, 1.2); down.lx = e.clientX; down.ly = e.clientY; if (!st.flying) placeWalk(); }
});
canvas.addEventListener('pointerup', (e) => { if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); const quick = performance.now() - down.t < 450; down = null; if (moved < 6 && quick) click(e); });
canvas.addEventListener('dblclick', (e) => { if (st.mode !== 'walk' && !st.edit) { const r = pickRoom(e); if (r) enterRoom(r); } });
canvas.addEventListener('wheel', () => { st.lastInteract = performance.now(); }, { passive: true });
function click(e) {
  if (st.placing != null) { placeGhost(e); confirmPlace(); return; }
  if (st.mode === 'walk') {
    const it = pickDevice(e); if (it) { openCard(it, { x: e.clientX, y: e.clientY }); return; }
    const h = ray(e).intersectObjects(house.floorMeshes, false)[0]; if (h) { const p = h.point; walk.glide = [p.x / S, -p.z / S]; }
    return;
  }
  if (dismissedThisTap) return;                       // the tap only closed a panel
  const it = pickDevice(e); if (it && prefs.pins === 'off') { openCard(it, { x: e.clientX, y: e.clientY }); return; }
  if (st.card) { closeCard(); return; }               // tapping off a device card closes just the card
  const r = pickRoom(e);
  if (r && r !== st.room) selectRoom(r);
  else if (st.room) {                                  // tapped off the room (or on it again): close its panel
    if (prefs.shell === 'roof' && st.mode === 'orbit') goHome();     // the roof comes back, so pull out to see the house
    else { st.room = null; drawOutline(); updateUI(); }
  }
}
// ---- tap outside an open panel closes it
let dismissedThisTap = false;
const leftIsOverlay = () => touch || innerWidth <= 1100;
document.addEventListener('pointerdown', (e) => {
  const t = e.target, inside = (sel) => t.closest(sel);
  dismissedThisTap = false;
  if ($('#timebox').classList.contains('open') && !inside('#timebox,#btn-time')) { $('#timebox').classList.remove('open'); dismissedThisTap = true; }
  if (st.card && !inside('#card,#pins,#room,#left,#edit') && t !== canvas) { closeCard(); dismissedThisTap = true; }
  if (leftIsOverlay() && !document.body.classList.contains('left-closed') && !inside('#left,.brand,#modal')) { document.body.classList.add('left-closed'); dismissedThisTap = true; }
}, true);
function selectRoom(id, flyTo = true) {
  st.room = id; drawOutline(); updateUI(); if (!flyTo) return;
  const r = roomById(id), [cx, cy] = roomCenter(r), xs = r.poly.map(p => p[0]), ys = r.poly.map(p => p[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * S;
  const t = toW(cx, cy, 0);
  if (st.mode === 'plan') fly(t.clone().add(new THREE.Vector3(0, Math.max(9, size * 2.6), .001)), t, 900);
  else orbitTo(t, Math.max(7, size * 2.4), 50);
}
let outline = null;
function drawOutline() {
  if (outline) { scene.remove(outline); outline.geometry.dispose(); outline = null; }
  const r = st.room && roomById(st.room); if (!r || st.mode === 'walk') return;
  const pts = r.poly.map(([x, y]) => toW(x, y, 1.2)); pts.push(pts[0]);
  outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffb454, transparent: true, opacity: .95, depthTest: false })); outline.renderOrder = 10; scene.add(outline);
}

// ------------------------------------------------------------------ keyboard
addEventListener('keydown', (e) => {
  if (/input|select|textarea/i.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase(); keys.add(k); st.lastInteract = performance.now();
  if (k === 'escape') { if (st.placing != null) cancelPlace(); else if (st.card) closeCard(); else if (st.mode === 'walk') exitWalk(); else if (st.room) goHome(); }
  if (st.mode === 'walk' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// ------------------------------------------------------------------ room labels + device pins (DOM overlays)
const labelsEl = $('#labels'), pinsEl = $('#pins');
const SMALL = new Set(['linen', 'closet2', 'closet3', 'prim_entry', 'pantry', 'walkin']);
const labels = ROOMS.map(r => { const el = document.createElement('div'); el.className = 'rlabel'; el.onclick = () => selectRoom(r.id); labelsEl.appendChild(el); return { r, el, w: toW(...roomCenter(r), 2) }; });
const roomActive = {};
function refreshLabels() { labels.forEach(l => { const a = Math.abs(polyArea(l.r.poly)) / 144, n = roomActive[l.r.id] || 0, cnt = n ? `<span class="cnt" title="${n} active">${n}</span>` : ''; l.el.innerHTML = st.mode === 'plan' ? `${esc(l.r.name)}${cnt}<br><small style="opacity:.75;font-weight:500">${a.toFixed(0)} sq ft</small>` : esc(l.r.name) + cnt; }); }
const v3 = new THREE.Vector3();
function project(w, el, extra = '') {
  v3.copy(w).project(camera); const on = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
  if (on) el.style.transform = `translate(${(v3.x + 1) / 2 * innerWidth}px,${(1 - v3.y) / 2 * innerHeight}px)${extra}`;
  return on;
}
function layoutOverlays() {
  const dist = camera.position.distanceTo(controls.target);
  labels.forEach(l => {
    const show = st.mode === 'plan' ? (!st.room || l.r.id === st.room || dist > 14)
      : st.mode === 'orbit' && (st.room ? l.r.id === st.room : dist > 14 && !SMALL.has(l.r.id));
    if (!show) { l.el.style.display = 'none'; return; }
    l.el.style.display = ''; const on = project(l.w, l.el, ' translate(-50%,-50%)'); l.el.style.visibility = on ? '' : 'hidden';
  });
  pins.forEach(p => {
    const it = p.it; if (!it.world) return;
    let show = prefs.pins !== 'off' && !(prefs.pins === 'active' && !p.active && !p.alarm);
    if (st.mode === 'walk') show = show && camera.position.distanceTo(it.world) < 7.5;
    // Zoomed out: rooms show a count badge instead of every pin; pick a room (or zoom in) to see its devices.
    else if (!st.edit && !p.alarm) show = show && (st.room ? it.cfg.room === st.room : st.mode === 'orbit' && dist <= 14);
    if (st.mode !== 'walk' && prefs.shell === 'cut' && it.world.y > clip.constant + .3 && !p.alarm && st.mode !== 'plan') show = show && (!st.room || it.cfg.room === st.room);
    if (!show) { p.el.style.display = 'none'; return; }
    p.el.style.display = ''; const w = it.world.clone(); if (st.mode !== 'walk') w.y = Math.min(w.y, clip.constant);
    const on = project(w, p.el); p.el.style.visibility = on ? '' : 'hidden';
  });
}
let pins = [];
function buildPins() {
  pinsEl.innerHTML = ''; pins = layer.items.map(it => {
    const el = document.createElement('button'); el.className = 'pin';
    el.onclick = (e) => { e.stopPropagation(); if (st.edit) editSelect(it.idx); else openCard(it, { x: e.clientX, y: e.clientY }); };
    pinsEl.appendChild(el); return { it, el, active: false };
  });
  refreshPins();
}
function refreshPins() {
  pins.forEach(p => {
    const s = ha.get(p.it.cfg.entity), sm = summary(p.it.cfg, s, ha); p.active = sm.active; p.alarm = !!sm.alarm;
    p.el.className = `pin ${sm.active ? 'on' : ''} ${s ? '' : 'miss'} ${sm.alarm ? 'alarm' : ''}`; p.el.style.setProperty('--tint', sm.tint);
    p.el.innerHTML = icon(typeIcon(p.it.cfg, s), 12) + `<span class="tip">${esc(p.it.cfg.name)} · ${esc(sm.text)}</span>`;
  });
  for (const k in roomActive) delete roomActive[k];
  pins.forEach(p => { if (p.active) roomActive[p.it.cfg.room] = (roomActive[p.it.cfg.room] || 0) + 1; });
  refreshLabels();
}

// ------------------------------------------------------------------ card
const cardEl = $('#card');
function openCard(it, at) { st.card = it; renderCard(at); }
function renderCard(at) {
  const it = st.card; if (!it) return; if (cardEl.contains(document.activeElement) && document.activeElement.type === 'range') return;
  cardEl.innerHTML = cardHTML(it, ha); bindCard(cardEl, it, ha); $('[data-close]', cardEl).onclick = closeCard; cardEl.classList.add('open');
  if (at) { const w = 300, h = cardEl.offsetHeight; cardEl.style.left = clamp(at.x + 18, 12, innerWidth - w - 12) + 'px'; cardEl.style.top = clamp(at.y - h / 2, 70, innerHeight - h - 60) + 'px'; }
  clearInterval(cardEl._cam); const img = $('#camimg', cardEl); if (img) cardEl._cam = setInterval(() => { const p = ha.entityPicture(it.cfg.entity); if (p) img.src = p + (p.includes('?') ? '&' : '?') + 't=' + Date.now(); }, 2000);
}
function closeCard() { st.card = null; cardEl.classList.remove('open'); clearInterval(cardEl._cam); }

// ------------------------------------------------------------------ panels
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
function stats() {
  const by = (t, f = () => true) => layer.items.filter(i => i.cfg.type === t && f(i)), g = (i) => ha.get(i.cfg.entity);
  const lights = by('light'), locks = by('lock');
  return { lights, lon: lights.filter(i => g(i)?.state === 'on').length, locks, lk: locks.filter(i => g(i)?.state === 'locked').length,
    garage: by('cover', i => i.cfg.sub === 'garage')[0], clim: by('climate')[0], alarm: by('alarm')[0], people: ha.all('person') };
}
function renderLeft() {
  const s = stats(), w = ha.all('weather')[0], wk = weatherKind(w ? w.state : 'sunny');
  const gs = s.garage && ha.get(s.garage.cfg.entity), cs = s.clim && ha.get(s.clim.cfg.entity), as = s.alarm && ha.get(s.alarm.cfg.entity);
  const scenes = ha.all('scene').slice(0, 8);
  const wxIcon = { rain: 'rain', snow: 'snow', fog: 'fog', cloud: 'cloud', part: 'cloud' }[wk] || (env.elev > 0 ? 'sun' : 'moon');
  $('#left-body').innerHTML = `
    <div class="hello"><h2>${greet()}</h2><p>${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <div class="wx">${icon(wxIcon, 22)}<b>${w && w.attributes.temperature != null ? Math.round(w.attributes.temperature) + '°' : '--'}</b><span>${esc(w ? w.state.replace(/[-_]/g, ' ') : '')}</span></div></div>
    ${scenes.length ? `<h3>Scenes</h3><div class="scenes">${scenes.map(sc => `<button class="scene" data-scene="${esc(sc.entity_id)}">${icon('scene', 18)}<span>${esc(sc.attributes.friendly_name || sc.entity_id.split('.')[1])}</span></button>`).join('')}</div>` : ''}
    <h3>At a glance</h3>
    <div class="tiles">
      <button class="tile ${s.lon ? 'warm' : ''}" data-tile="lights">${icon('bulb', 22)}<b>${s.lon}<small>/${s.lights.length}</small></b><span>Lights on</span></button>
      <button class="tile ${s.locks.length && s.lk === s.locks.length ? 'good' : s.locks.length ? 'bad' : ''}" data-tile="locks">${icon(s.lk === s.locks.length ? 'lock' : 'unlock', 22)}<b>${s.lk}<small>/${s.locks.length}</small></b><span>Doors locked</span></button>
      <button class="tile ${gs ? (gs.state === 'closed' ? 'good' : 'bad') : ''}" data-tile="garage">${icon('garage', 22)}<b>${gs ? esc(gs.state[0].toUpperCase() + gs.state.slice(1)) : '--'}</b><span>Garage</span></button>
      <button class="tile ${as ? (as.state === 'disarmed' ? '' : 'good') : ''}" data-tile="alarm">${icon('shield', 22)}<b>${as ? esc(as.state.replace('armed_', '').replace(/^./, c => c.toUpperCase())) : '--'}</b><span>Security</span></button>
    </div>
    ${cs ? `<div class="climate"><div><span>${icon('thermo', 16)} Thermostat</span><b>${cs.attributes.current_temperature != null ? Math.round(cs.attributes.current_temperature) + '°' : '--'}</b><small>${esc((cs.attributes.hvac_action && cs.attributes.hvac_action !== 'idle' ? cs.attributes.hvac_action : cs.state).replace('_', '/'))} · target ${cs.attributes.temperature ?? '--'}°</small></div><div class="stepper"><button data-th="1">${icon('plus', 18)}</button><button data-th="-1">${icon('minus', 18)}</button></div></div>` : ''}
    <h3>People</h3><div class="people">${s.people.length ? s.people.map(p => { const n = p.attributes.friendly_name || p.entity_id.split('.')[1]; return `<span class="person ${p.state === 'home' ? 'home' : ''}"><i>${esc(n[0])}</i>${esc(n)}<em>${p.state === 'home' ? 'Home' : 'Away'}</em></span>`; }).join('') : '<small class="muted">No person entities</small>'}</div>
    ${devs.length ? '' : `<div class="hint-box"><b>No devices yet</b>Open <b>Edit</b> (pencil), press Add, pick the entity and click where it is in the house.</div>`}
    ${usingSample ? `<div class="hint-box"><b>Demo devices</b>You're looking at sample devices. Connect Home Assistant in Settings to see your own.</div>` : ''}
    <div class="hint-box"><b>Tips</b>Click a room to focus it, double-click to step inside. Walk with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, drag to look, click the floor to move.</div>`;
  $$('[data-scene]').forEach(b => b.onclick = () => { ha.call('scene', 'turn_on', { entity_id: b.dataset.scene }); b.classList.add('pulse'); setTimeout(() => b.classList.remove('pulse'), 700); });
  $$('[data-th]').forEach(b => b.onclick = () => ha.call('climate', 'set_temperature', { entity_id: s.clim.cfg.entity, temperature: (cs.attributes.temperature ?? 72) + +b.dataset.th }));
  const tile = (n) => $(`[data-tile=${n}]`);
  tile('lights').onclick = () => { const on = s.lon > 0; s.lights.forEach(i => ha.call('light', on ? 'turn_off' : 'turn_on', { entity_id: i.cfg.entity })); };
  tile('locks').onclick = () => { const all = s.lk === s.locks.length; s.locks.forEach(i => ha.call('lock', all ? 'unlock' : 'lock', { entity_id: i.cfg.entity })); };
  tile('garage').onclick = () => { if (s.garage) { selectRoom('garage'); openCard(s.garage, { x: 340, y: 320 }); } };
  tile('alarm').onclick = () => s.alarm && openCard(s.alarm, { x: 340, y: 320 });
}
function renderRoom() {
  const el = $('#room'), r = st.room && roomById(st.room);
  if (!r || st.edit) { el.classList.remove('open'); return; }
  el.classList.add('open');
  const its = layer.items.filter(i => i.cfg.room === r.id), lights = its.filter(i => i.cfg.type === 'light');
  const tIt = its.find(i => i.cfg.type === 'temp'), ts = tIt && ha.get(tIt.cfg.entity);
  const a = Math.abs(polyArea(r.poly)) / 144;
  el.innerHTML = `<div class="rh"><div><small>${r.outdoor ? 'Outdoor' : 'Room'} · ${a.toFixed(0)} sq ft</small><h2>${esc(r.name)}</h2></div><button class="x" data-close>${icon('close', 18)}</button></div>
    <div class="rstats">${ts ? `<div>${icon('thermo', 16)}<b>${esc(summary(tIt.cfg, ts, ha).text)}</b></div>` : ''}<div>${icon('bulb', 16)}<b>${lights.filter(i => ha.get(i.cfg.entity)?.state === 'on').length}/${lights.length}</b></div><div>${icon('pin', 16)}<b>${its.length}</b></div></div>
    <div class="ractions">${st.mode === 'walk' ? `<button data-overview>${icon('home', 16)} Overview</button>` : `<button data-enter>${icon('walk', 16)} Step inside</button>`}${lights.length ? `<button data-lights="off">${icon('bulb', 16)} All off</button><button data-lights="on">All on</button>` : ''}</div>
    <div class="drows">${its.map(i => { const s = ha.get(i.cfg.entity), sm = summary(i.cfg, s, ha), qt = quickToggle(i, ha); return `<div class="drow" data-i="${i.idx}" style="--tint:${sm.tint}"><div class="dico ${sm.active ? 'on' : ''}">${icon(typeIcon(i.cfg, s), 18)}</div><div class="dtx"><b>${esc(i.cfg.name)}</b><span>${esc(sm.text)}</span></div>${qt ? `<button class="toggle ${qt.on ? 'on' : ''}" data-q="${i.idx}"><i></i></button>` : icon('next', 14)}</div>`; }).join('') || '<p class="empty">No devices in this room yet.<br>Use <b>Edit</b> to add some.</p>'}</div>`;
  $('[data-close]', el).onclick = () => { st.room = null; drawOutline(); updateUI(); };
  $('[data-enter]', el)?.addEventListener('click', () => enterRoom(r.id)); $('[data-overview]', el)?.addEventListener('click', exitWalk);
  $$('[data-lights]', el).forEach(b => b.onclick = () => lights.forEach(i => ha.call('light', b.dataset.lights === 'on' ? 'turn_on' : 'turn_off', { entity_id: i.cfg.entity })));
  $$('.drow', el).forEach(row => row.onclick = (e) => { const i = layer.items[+row.dataset.i]; if (e.target.closest('[data-q]')) { quickToggle(i, ha)?.fn(); return; } const rc = row.getBoundingClientRect(); openCard(i, { x: rc.left - 330, y: rc.top + 20 }); });
}
function renderChips() {
  const el = $('#chips');
  if (!el.dataset.built) { el.dataset.built = 1; el.innerHTML = ROOM_ORDER.map(id => `<button class="chip" data-r="${id}">${esc(roomById(id).name)}</button>`).join(''); $$('.chip', el).forEach(c => c.onclick = () => st.mode === 'walk' ? enterRoom(c.dataset.r) : selectRoom(c.dataset.r)); }
  $$('.chip', el).forEach(c => c.classList.toggle('act', c.dataset.r === st.room));
}
function renderTop() {
  const c = $('#conn'); c.className = 'conn ' + (ha.live ? 'ok' : ha.mode === 'demo' ? 'demo' : 'bad'); c.querySelector('span').textContent = ha.status;
  const al = layer.items.filter(i => summary(i.cfg, ha.get(i.cfg.entity), ha).alarm), b = $('#alert');
  if (al.length) { b.classList.add('show'); b.innerHTML = `${icon('alert', 18)} <b>${al.map(i => esc(i.cfg.name)).join(' · ')}</b> <button>Show me</button>`; $('button', b).onclick = () => enterRoom(al[0].cfg.room); } else b.classList.remove('show');
}
let uiQueued = false;
function updateUI() {
  if (uiQueued) return; uiQueued = true;
  requestAnimationFrame(() => { uiQueued = false; applyShell(); renderLeft(); renderRoom(); renderChips(); renderTop(); refreshPins(); refreshLabels(); if (st.card) renderCard(); if (st.edit) renderEdit(false); });
}

// ------------------------------------------------------------------ toolbar, settings, time
const fmtH = (h) => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60) % 60; return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2200); }
function wireToolbar() {
  const set = (sel, ic, txt = '') => { const b = $(sel); b.innerHTML = icon(ic, 18) + (txt ? `<span>${txt}</span>` : ''); };
  set('#btn-home', 'home'); set('[data-mode=orbit]', 'cut', 'Orbit'); set('[data-mode=walk]', 'walk', 'Walk'); set('[data-mode=plan]', 'plan', 'Plan');
  set('[data-shell=cut]', 'cut'); set('[data-shell=full]', 'walls'); set('[data-shell=roof]', 'roof');
  set('#btn-furn', 'sofa'); set('#btn-pins', 'pin'); set('#btn-time', 'clock'); set('#btn-edit', 'edit'); set('#btn-settings', 'gear'); set('#btn-full', 'full');
  $('.logo').innerHTML = icon('home', 20); $('#left-toggle').innerHTML = icon('back', 14); $('#edit-close').innerHTML = icon('close', 16);
  $('#exit-walk').innerHTML = icon('home', 16) + ' Back to overview <kbd>Esc</kbd>';
  $('#edit-automap').innerHTML = icon('wand', 14) + 'Auto-match'; $('#edit-export').innerHTML = icon('download', 14) + 'Export'; $('#edit-import').innerHTML = icon('upload', 14) + 'Import';
  $$('[data-mode]').forEach(b => b.onclick = () => { const m = b.dataset.mode; if (m === 'walk') enterRoom(st.room || 'living'); else { if (st.mode === 'walk') exitWalk(); setMode(m); } });
  $$('[data-shell]').forEach(b => b.onclick = () => { prefs.shell = b.dataset.shell; savePrefs(); if (st.mode !== 'orbit') { if (st.mode === 'walk') exitWalk(); else setMode('orbit'); } applyShell(); });
  $('#btn-furn').onclick = (e) => { prefs.furn = !prefs.furn; house.G.furn.visible = prefs.furn; e.currentTarget.classList.toggle('act', prefs.furn); savePrefs(); };
  $('#btn-furn').classList.toggle('act', prefs.furn);
  const pinBtn = $('#btn-pins'); pinBtn.dataset.val = prefs.pins;
  pinBtn.onclick = () => { prefs.pins = { all: 'active', active: 'off', off: 'all' }[prefs.pins]; pinBtn.dataset.val = prefs.pins; savePrefs(); toast('Device pins: ' + { all: 'all devices', active: 'only active devices', off: 'hidden' }[prefs.pins]); };
  $('#btn-time').onclick = () => $('#timebox').classList.toggle('open');
  const ts = $('#time-slider'); const now = new Date(); ts.value = now.getHours() + now.getMinutes() / 60;
  ts.oninput = () => { st.timeOverride = +ts.value; $('#time-live').classList.remove('act'); updateSun(); };
  $('#time-live').onclick = () => { st.timeOverride = null; $('#time-live').classList.add('act'); updateSun(); }; $('#time-live').classList.add('act');
  $('#btn-home').onclick = () => { if (st.mode === 'walk') exitWalk(); goHome(); };
  $('#btn-full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  $('#btn-edit').onclick = () => toggleEdit();
  $('#btn-settings').onclick = openSettings;
  $('#left-toggle').onclick = () => document.body.classList.toggle('left-closed');
  $('#exit-walk').onclick = exitWalk;
}
function openSettings() {
  const cfg = loadCfg(), m = $('#modal'); m.classList.add('open');
  const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
  m.innerHTML = `<div class="mbox"><div class="mh"><h2>Settings</h2><button class="x" data-x>${icon('close', 18)}</button></div>
    <section><h3>Home Assistant</h3><p class="muted">Status: <b>${esc(ha.status)}</b>. Inside Home Assistant (the <b>Gunsmoke 3D</b> sidebar item) this connects by itself. For a separate browser or tablet, paste your Home Assistant address and a long-lived access token (your profile → Security).</p>
      <label>Home Assistant URL<input id="s-url" placeholder="http://homeassistant.local:8123" value="${esc(cfg.url || '')}"></label>
      <label>Long-lived access token<input id="s-token" type="password" placeholder="eyJ0eXAiOiJKV1Qi…" value="${esc(cfg.token || '')}"></label>
      <div class="mrow"><button class="primary" id="s-save">Save &amp; reconnect</button><button id="s-demo">${cfg.forceDemo ? 'Connect again' : 'Use offline demo'}</button></div></section>
    <section><h3>House</h3><label>The front door faces<select id="s-face">${Object.keys(FACING).map(k => opt(k, { S: 'South', SW: 'Southwest', W: 'West', NW: 'Northwest', N: 'North', NE: 'Northeast', E: 'East', SE: 'Southeast' }[k], prefs.facing)).join('')}</select></label>
      <p class="muted">Sets where the sun rises and sets, so shadows and window light match your house.</p>
      <label>Graphics<select id="s-q">${opt('auto', 'Auto', prefs.quality)}${opt('high', 'High (sharp shadows)', prefs.quality)}${opt('low', 'Performance (tablets)', prefs.quality)}</select></label></section>
    <section><h3>Wall tablet</h3><label style="display:flex;gap:10px;align-items:center;color:var(--tx)"><input id="s-kiosk" type="checkbox" style="width:auto" ${prefs.kiosk ? 'checked' : ''}> Kiosk mode</label>
      <p class="muted">Hides editing, slowly rotates the house when idle, returns to the overview after 90 seconds, goes full screen on first tap and keeps the screen awake. Hold the house logo for 1.5 s to get back here. Add <code>?kiosk=1</code> to the address to switch it on from a link.</p></section></div>`;
  const close = () => m.classList.remove('open');
  $('[data-x]', m).onclick = close; m.onclick = (e) => { if (e.target === m) close(); };
  $('#s-save').onclick = () => { saveCfg({ url: $('#s-url').value.trim(), token: $('#s-token').value.trim() }); location.reload(); };
  $('#s-demo').onclick = () => { const c = loadCfg(); c.forceDemo = !c.forceDemo; saveCfg(c); location.reload(); };
  $('#s-face').onchange = (e) => { prefs.facing = env.facing = e.target.value; savePrefs(); updateSun(); };
  $('#s-q').onchange = (e) => { prefs.quality = e.target.value; savePrefs(); applyQuality(); };
  $('#s-kiosk').onchange = (e) => { prefs.kiosk = e.target.checked; savePrefs(); applyKiosk(); };
}
function updateSun() {
  let elev, az;
  if (st.timeOverride != null) { const d = new Date(); d.setHours(Math.floor(st.timeOverride), Math.round((st.timeOverride % 1) * 60), 0, 0); ({ elev, az } = sunPosition(d)); }
  else { const s = ha.get('sun.sun'); if (s && s.attributes.elevation != null) { elev = +s.attributes.elevation; az = +s.attributes.azimuth; } else ({ elev, az } = sunPosition(new Date())); }
  env.setSun(elev, az);
  const h = st.timeOverride ?? (new Date().getHours() + new Date().getMinutes() / 60);
  $('#sky-label').textContent = `${elev > 0 ? 'Sun' : 'Sun below horizon'} ${Math.round(elev)}°`; $('#time-val').textContent = fmtH(h);
}
function updateWeather() { const w = ha.all('weather')[0]; env.setWeather(w ? w.state : 'sunny'); updateSun(); }

// ------------------------------------------------------------------ device layout: load / save
const TYPES = [['light', 'Light'], ['fan', 'Ceiling fan'], ['cover', 'Blinds / shades'], ['garage', 'Garage door'], ['lock', 'Lock'], ['climate', 'Thermostat'], ['media', 'TV'], ['speaker', 'Speaker'], ['switch', 'Switch / plug'], ['motion', 'Motion sensor'], ['contact', 'Door sensor'], ['smoke', 'Smoke alarm'], ['leak', 'Leak sensor'], ['temp', 'Temperature sensor'], ['camera', 'Camera'], ['vacuum', 'Robot vacuum'], ['alarm', 'Alarm panel']];
const DOMAIN = { light: 'light', fan: 'fan', cover: 'cover', lock: 'lock', climate: 'climate', media: 'media_player', switch: 'switch', motion: 'binary_sensor', contact: 'binary_sensor', smoke: 'binary_sensor', leak: 'binary_sensor', temp: 'sensor', camera: 'camera', vacuum: 'vacuum', alarm: 'alarm_control_panel' };
function normalise(list) {
  return (Array.isArray(list) ? list : []).filter(d => d && d.type && Array.isArray(d.pos)).map(d => {
    d = { ...d, pos: d.pos.map(Number) };
    if (!roomById(d.room)) d.room = (roomAt(d.pos[0], d.pos[1]) || roomById('living')).id;   // e.g. rooms removed in the rebuild
    return d;
  });
}
let syncState = '';
async function loadLayout() {
  const local = store('g3177.devices', null);
  if (ha.mode === 'demo') { usingSample = !local; devs = normalise(local || clone(SAMPLE_DEVICES)); syncState = 'Offline: saved in this browser only'; return; }
  const remote = await ha.loadLayout();
  if (remote && remote.devices.length) { devs = normalise(remote.devices); put('g3177.devices', devs); syncState = 'Shared: saved in Home Assistant'; }
  else if (local && local.length) { devs = normalise(local); const ok = await ha.saveLayout(devs); syncState = ok ? 'Shared: saved in Home Assistant' : 'Saved in this browser (the Gunsmoke 3D integration is needed to share it)'; }
  else { devs = []; syncState = remote ? 'Shared: saved in Home Assistant' : 'Saved in this browser'; }
  usingSample = false;
}
let saveTimer = 0;
function saveDevs() {
  usingSample = false; put('g3177.devices', devs);
  if (ha.mode === 'demo') return;
  clearTimeout(saveTimer); saveTimer = setTimeout(async () => { const ok = await ha.saveLayout(devs); syncState = ok ? 'Shared: saved in Home Assistant' : 'Saved in this browser only (could not save to Home Assistant — admin users can)'; const el = $('#edit-sync'); if (el) el.textContent = syncState; }, 800);
}
function rebuildDevices() { layer.build(devs); buildPins(); updateUI(); }

// ------------------------------------------------------------------ edit mode
let editSel = null;
function toggleEdit(on = !st.edit) {
  st.edit = on; document.body.classList.toggle('editing', on); $('#btn-edit').classList.toggle('act', on); $('#edit').classList.toggle('open', on);
  if (on) { closeCard(); renderEdit(true); } else { cancelPlace(); editSel = null; } updateUI();
}
function renderEdit(full) {
  const el = $('#edit-body'); if (!full && el.contains(document.activeElement) && /input|select/i.test(document.activeElement.tagName)) return;
  $('#edit-sync').textContent = syncState;
  const sc = el.scrollTop, ents = Object.keys(ha.states).sort();
  const lists = Object.fromEntries([...new Set(Object.values(DOMAIN))].map(d => [d, ents.filter(e => e.startsWith(d + '.'))]));
  const byRoom = {}; devs.forEach((d, i) => (byRoom[d.room] = byRoom[d.room] || []).push(i));
  el.innerHTML = Object.entries(lists).map(([d, l]) => `<datalist id="dl-${d}">${l.map(e => `<option value="${esc(e)}">${esc(ha.name(e))}</option>`).join('')}</datalist>`).join('') +
    (devs.length ? '' : '<p class="empty">No devices yet. Choose a type above and press <b>Add</b>, then click where it is in the house.</p>') +
    ROOMS.filter(r => byRoom[r.id]).map(r => `<div class="egroup"><h4>${esc(r.name)}</h4>${byRoom[r.id].map(i => {
      const d = devs[i], s = ha.get(d.entity), dom = DOMAIN[d.type];
      return `<div class="erow ${editSel === i ? 'sel' : ''} ${s ? '' : 'miss'}" data-i="${i}">
        <div class="e1"><span class="eico">${icon(typeIcon(d, s), 16)}</span><input data-f="name" value="${esc(d.name)}"><button title="Place in 3D" data-place>${icon('move', 15)}</button><button title="Remove" data-del>${icon('trash', 15)}</button></div>
        <input class="ee" data-f="entity" list="dl-${dom}" value="${esc(d.entity)}" placeholder="${dom}.your_entity" spellcheck="false">
        ${editSel === i ? `<div class="e3">${['x', 'y', 'height'].map((a, k) => `<label>${a} (in)<input type="number" step="1" data-pos="${k}" value="${Math.round(d.pos[k])}"></label>`).join('')}<label>facing°<input type="number" step="15" data-f="face" value="${d.face || 0}"></label>
          ${extraFields(d)}<label class="wide">room<select data-f="room">${ROOMS.map(r => `<option value="${r.id}" ${r.id === d.room ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label></div>` : ''}
      </div>`; }).join('')}</div>`).join('');
  el.scrollTop = sc;
  $$('.erow', el).forEach(row => {
    const i = +row.dataset.i;
    row.addEventListener('click', (e) => { if (!e.target.closest('button,input,select')) editSelect(i); });
    $$('[data-f]', row).forEach(inp => inp.onchange = () => {
      const f = inp.dataset.f; let v = inp.value;
      if (f === 'face') v = +v; if (f === 'windows') v = v.split(',').map(s => s.trim()).filter(Boolean);
      devs[i][f] = v;
      if (f === 'entity' && ha.get(v) && /^New /.test(devs[i].name)) devs[i].name = ha.name(v);
      saveDevs(); rebuildDevices(); renderEdit(true);
    });
    $$('[data-pos]', row).forEach(inp => inp.onchange = () => { devs[i].pos[+inp.dataset.pos] = +inp.value; saveDevs(); rebuildDevices(); });
    $('[data-place]', row).onclick = () => startPlace(i);
    $('[data-del]', row).onclick = () => { if (confirm(`Remove “${devs[i].name}”?`)) { devs.splice(i, 1); editSel = null; saveDevs(); rebuildDevices(); renderEdit(true); } };
  });
}
function extraFields(d) {
  const win = Object.keys(house.windows).join(', ');
  if (d.type === 'light') return `<label class="wide">style<select data-f="kind">${['flush', 'pendant', 'chandelier', 'lamp', 'sconce', 'strip'].map(k => `<option ${d.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`;
  if (d.type === 'cover' && d.sub !== 'garage') return `<label class="wide">windows it covers<input data-f="windows" value="${esc((d.windows || []).join(', '))}" title="${esc(win)}" placeholder="e.g. living_w, living_back"></label>`;
  if (d.type === 'contact') return `<label class="wide">door<select data-f="door"><option value="">—</option>${Object.keys(house.doors).map(k => `<option ${d.door === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`;
  if (d.type === 'temp') return `<label class="wide">humidity entity<input data-f="humidity" list="dl-sensor" value="${esc(d.humidity || '')}"></label>`;
  if (d.type === 'switch') return `<label class="wide">show as<select data-f="sub">${['plug', 'fireplace', 'coffee', 'sprinkler', 'xmas'].map(k => `<option ${d.sub === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>`;
  return '';
}
function editSelect(i) { editSel = i; renderEdit(true); $(`.erow[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }); const d = devs[i]; if (d && roomById(d.room)) selectRoom(d.room, false); }
function startPlace(i) { if (st.mode === 'walk') exitWalk(); st.placing = i; editSel = i; st.placeBackup = clone(devs[i]); canvas.style.cursor = 'crosshair'; toast('Click a floor, ceiling spot or wall to place it · Esc cancels'); }
function placeGhost(e) {
  const it = layer.items[st.placing], d = devs[st.placing]; if (!it) return;
  const hits = ray(e).intersectObjects([...house.floorMeshes, ...house.wallMeshes], false).filter(h => h.point.y <= clip.constant + .02);
  const h = hits[0]; if (!h) return;
  let x = h.point.x / S, y = -h.point.z / S, z = h.point.y / S;
  if (h.object.userData.wall && h.face) {
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (Math.abs(n.y) < .5) { x += n.x * 1.5; y += -n.z * 1.5; d.face = Math.round(Math.atan2(-n.z, n.x) / rad / 15) * 15; }
    z = Math.max(z, ['lock', 'contact'].includes(d.type) ? 38 : z);
  } else {
    const ceilingTypes = ['fan', 'smoke', 'motion'].includes(d.type) || (d.type === 'light' && !['lamp', 'sconce'].includes(d.kind)) || d.sub === 'garage';
    const r = roomAt(x, y);
    if (ceilingTypes && r && !r.outdoor) z = ceilAt(r.id, x, y) - (d.kind === 'pendant' || d.kind === 'chandelier' ? 30 : d.type === 'fan' ? 12 : 1);
    else if (['vacuum', 'leak'].includes(d.type) || d.sub === 'sprinkler') z = 0;
    else if (d.kind === 'lamp') z = 58;
    else z = d.pos[2] > 0 && d.pos[2] < 90 ? d.pos[2] : 36;
  }
  d.pos = [+x.toFixed(1), +y.toFixed(1), +z.toFixed(1)];
  const r = roomAt(x, y); if (r) d.room = r.id;
  it.group.position.copy(toW(...d.pos)); it.group.rotation.y = faceRot(d.face || 0); it.world.copy(it.group.position);
}
function confirmPlace() { st.placing = null; canvas.style.cursor = ''; saveDevs(); rebuildDevices(); renderEdit(true); toast('Placed'); }
function cancelPlace() { if (st.placing == null) return; devs[st.placing] = st.placeBackup; st.placing = null; canvas.style.cursor = ''; rebuildDevices(); renderEdit(true); }
function wireEdit() {
  $('#edit-type').innerHTML = TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $('#edit-add').onclick = () => {
    let t = $('#edit-type').value; const label = TYPES.find(x => x[0] === t)[1];
    const base = { type: t, name: 'New ' + label.toLowerCase(), entity: '', room: st.room || 'living', pos: [Math.round(controls.target.x / S), Math.round(-controls.target.z / S), 60], face: 0 };
    if (t === 'garage') Object.assign(base, { type: 'cover', sub: 'garage', target: 'garage_door', room: 'garage', pos: [380, 120, H - 10] });
    if (t === 'cover') base.sub = 'blind'; if (t === 'speaker') base.type = 'media'; if (t === 'media') base.sub = 'tv'; if (t === 'switch') base.sub = 'plug';
    if (t === 'light') base.kind = 'flush';
    base.entity = DOMAIN[base.type] + '.';
    devs.push(base); saveDevs(); rebuildDevices(); editSel = devs.length - 1; renderEdit(true);
    if (t !== 'garage') startPlace(devs.length - 1);
  };
  $('#edit-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(devs, null, 2)], { type: 'application/json' })); a.download = 'gunsmoke-devices.json'; a.click(); };
  $('#edit-import').onclick = () => $('#edit-file').click();
  $('#edit-file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); const list = normalise(Array.isArray(j) ? j : j.devices); devs = list; saveDevs(); rebuildDevices(); renderEdit(true); toast(`Imported ${list.length} devices`); } catch { toast('Could not read that file'); } e.target.value = ''; };
  $('#edit-reset').onclick = () => { if (confirm('Remove every device from the house? (Export first if you want a backup.)')) { devs = []; saveDevs(); rebuildDevices(); renderEdit(true); } };
  $('#edit-automap').onclick = () => {
    if (!ha.live) { toast('Connect to Home Assistant first'); return; }
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); let n = 0;
    devs.forEach(d => {
      if (ha.get(d.entity)) return; const dom = DOMAIN[d.type], words = norm(d.name).split(' ').filter(x => x.length > 2 && x !== 'new'); if (!words.length) return;
      let best = null, bs = 0; ha.all(dom).forEach(c => { const hay = norm((c.attributes.friendly_name || '') + ' ' + c.entity_id); const sc = words.filter(w => hay.includes(w)).length / words.length; if (sc > bs) { bs = sc; best = c; } });
      if (best && bs >= .6) { d.entity = best.entity_id; n++; }
    });
    saveDevs(); rebuildDevices(); renderEdit(true); toast(`Matched ${n} device${n === 1 ? '' : 's'}`);
  };
  $('#edit-close').onclick = () => toggleEdit(false);
}

// ------------------------------------------------------------------ kiosk, touch, quality
let wake = null;
async function keepAwake() { try { if (prefs.kiosk && 'wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch {} }
function applyKiosk() { document.body.classList.toggle('kiosk', !!prefs.kiosk); if (prefs.kiosk && st.edit) toggleEdit(false); keepAwake(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
document.addEventListener('pointerdown', () => { st.lastInteract = performance.now(); if (prefs.kiosk && !document.fullscreenElement && !st._fs) { st._fs = true; document.documentElement.requestFullscreen?.().catch(() => {}); } keepAwake(); }, true);
function wireTouch() {
  const j = $('#joy'), knob = $('#joy i'), R = 46; let pid = null;
  const set = (e) => { const r = j.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; joy.x = dx / R; joy.y = dy / R; };
  j.addEventListener('pointerdown', (e) => { pid = e.pointerId; j.setPointerCapture(pid); e.stopPropagation(); set(e); });
  j.addEventListener('pointermove', (e) => { if (e.pointerId === pid) set(e); });
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
  const logo = $('.logo'); let lt = 0;
  logo.addEventListener('pointerdown', () => { lt = setTimeout(openSettings, 1400); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => logo.addEventListener(ev, () => clearTimeout(lt)));
  logo.addEventListener('click', () => { if (!prefs.kiosk) document.body.classList.toggle('left-closed'); });
}
function applyQuality() {
  const low = lowGfx(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 2));
  env.sun.shadow.mapSize.set(low ? 1024 : 4096, low ? 1024 : 4096); if (env.sun.shadow.map) { env.sun.shadow.map.dispose(); env.sun.shadow.map = null; }
  layer.pool.setSize(low ? 6 : 12); resize();
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ------------------------------------------------------------------ main loop
const clock = new THREE.Clock(); let T = 0, sunAcc = 0, uiAcc = 0;
function frame() {
  const dt = Math.min(.05, clock.getDelta()); T += dt; const now = performance.now();
  for (let i = tweens.length - 1; i >= 0; i--) { const t = tweens[i], k = Math.min(1, (now - t.t0) / t.ms); t.fn(k); if (k >= 1) tweens.splice(i, 1); }
  clip.constant += (clipTarget - clip.constant) * Math.min(1, dt * 5);
  if (st.mode !== 'walk' && !st.flying) {
    controls.autoRotate = st.mode === 'orbit' && !st.room && !st.card && !st.edit && now - st.lastInteract > (prefs.kiosk ? 20000 : 90000); controls.autoRotateSpeed = .4;
    controls.update();
  } else if (st.mode === 'walk' && !st.flying) stepWalk(dt);
  for (const d of Object.values(house.doors)) d.tick(dt);
  for (const w of Object.values(house.windows)) w.tick(dt);
  layer.tick(dt, T, camera.position); env.tick(dt, T, camera.position);
  if (prefs.kiosk && !st.edit && now - st.lastInteract > 90000 && (st.mode !== 'orbit' || st.room || st.card)) { st.lastInteract = now; closeCard(); if (st.mode === 'walk') exitWalk(); goHome(); }
  if ((sunAcc += dt) > 20) { sunAcc = 0; updateSun(); }
  if ((uiAcc += dt) > 10) { uiAcc = 0; updateUI(); }
  layoutOverlays();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ start
(async function start() {
  wireToolbar(); wireEdit(); wireTouch(); applyQuality(); applyKiosk(); applyShell();
  ha.onChange((ids) => {
    layer.onStates(ids);
    if (ids.some(i => i.startsWith('weather.') || i === 'sun.sun')) updateWeather();
    updateUI();
  });
  await ha.connect();
  await loadLayout();
  rebuildDevices(); updateWeather();
  if (!leftIsOverlay()) document.body.classList.remove('left-closed');
  // panels sit just under the toolbar, which wraps to two rows on narrow screens
  const syncTop = () => document.documentElement.style.setProperty('--top', Math.round($('#top').getBoundingClientRect().bottom + 10) + 'px');
  syncTop(); addEventListener('resize', syncTop);
  requestAnimationFrame(frame);
  const v = q.get('view'), qr = roomById(q.get('room')) ? q.get('room') : null;
  if (v === 'plan') { st.room = qr; setMode('plan'); } else if (v === 'walk') enterRoom(qr || 'living'); else if (qr) selectRoom(qr);
  else fly(sph(CENTER, HOME.dist, HOME.polar, HOME.az), CENTER, 2200);
  setTimeout(() => $('#loading').classList.add('gone'), 300);
  window.__gs = { st, camera, controls, house, layer, devs: () => devs, setMode, enterRoom, selectRoom, ha, blocked };
})();
