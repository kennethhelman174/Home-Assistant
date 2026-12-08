// Builds the 3D house purely from src/plan/house.js.
import * as THREE from 'three';
import { WALLS, OPENINGS, ROOMS, FOOTPRINT, BOUNDS, H, VAULT } from '../plan/house.js';
import { wallFrame, wallOpenings, pointOnWall, pointInPoly, sideOfRoom, ceilAt } from '../plan/geom.js';
import { M, S, toW, makeMaterials, floorMat } from './materials.js';
import { buildFurniture } from './furniture.js';

// ---------------------------------------------------------------- geometry helpers
// Box with UVs in metres on every face (textures repeat per metre, so brick/wood keep their scale).
export function box(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
// Plan-space box: centre (x,y) in inches, z0 = bottom (inches), sizes in inches, rot in radians (plan CCW).
export function pbox(w, d, h, x, y, z0, mat, rot = 0) {
  const m = box(w * S, h * S, d * S, mat); m.position.copy(toW(x, y, z0 + h / 2)); m.rotation.y = rot; return m;
}
export function pcyl(r, h, x, y, z0, mat, seg = 20, r2 = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 * S, r * S, h * S, seg), mat); m.position.copy(toW(x, y, z0 + h / 2)); m.castShadow = m.receiveShadow = true; return m;
}
function shapeOf(poly) { const s = new THREE.Shape(); poly.forEach(([x, y], i) => i ? s.lineTo(x * S, y * S) : s.moveTo(x * S, y * S)); s.closePath(); return s; }
// Horizontal polygon at height z (inches). up=true → faces up (floor), else down (ceiling, via BackSide material).
export function flatPoly(poly, z, mat) {
  const g = new THREE.ShapeGeometry(shapeOf(poly)); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.y = z * S; m.receiveShadow = true; return m;
}
export function extrudePoly(poly, h, z0, mat) {
  const g = new THREE.ExtrudeGeometry(shapeOf(poly), { depth: h * S, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.y = z0 * S; m.castShadow = m.receiveShadow = true; return m;
}
const insideHouse = (x, y) => pointInPoly(x, y, FOOTPRINT);

// ---------------------------------------------------------------- build
export function buildHouse() {
  makeMaterials();
  const root = new THREE.Group(); root.name = 'house';
  const G = {}; ['floors', 'walls', 'openings', 'ceilings', 'roof', 'furn'].forEach(k => { G[k] = new THREE.Group(); G[k].name = k; root.add(G[k]); });
  const out = { root, G, floorMeshes: [], wallMeshes: [], doors: {}, windows: {}, garage: null };

  // ---- floors + ceilings
  for (const r of ROOMS) {
    const f = flatPoly(r.poly, r.outdoor ? 0.4 : 0.6, floorMat(r.floor)); f.userData.room = r.id; G.floors.add(f); out.floorMeshes.push(f);
    if (r.id === 'driveway') continue;
    if (VAULT[r.id]) G.ceilings.add(vaultCeiling(r));
    else G.ceilings.add(flatPoly(r.poly, H, M.ceiling));
  }
  // slab edge under the house
  const slab = extrudePoly(FOOTPRINT, 4, -3.4, M.concrete); slab.castShadow = false; G.floors.add(slab);

  // ---- walls (pieces between / above / below openings)
  for (const w of WALLS) buildWall(w, G.walls, out);
  G.walls.add(porchPosts());

  // ---- openings
  for (const o of OPENINGS) {
    const p = wallOpenings(o.wall).find(p => p.o === o), w = WALLS.find(w => w.id === o.wall);
    if (o.kind === 'window') out.windows[o.id] = buildWindow(w, p, G.openings);
    else if (o.kind === 'door') out.doors[o.id] = buildDoor(w, p, G.openings);
    else if (o.kind === 'bifold') buildBifold(w, p, G.openings);
    else if (o.kind === 'garage') out.doors[o.id] = out.garage = buildGarageDoor(w, p, G.openings);
    else buildCasing(w, p, G.openings);
  }

  buildRoof(G.roof);
  buildFurniture(G.furn, out);
  return out;
}

// ---------------------------------------------------------------- walls
function buildWall(w, group, out) {
  const f = wallFrame(w), t = w.t, theta = Math.atan2(f.d[1], f.d[0]);
  // which side is outdoors (exterior walls only)
  const [mx, my] = pointOnWall(w, f.L / 2);
  const outSide = w.ext ? (insideHouse(mx + f.n[0] * 10, my + f.n[1] * 10) ? -1 : 1) : 0;
  const garageSide = (() => { const g = ROOMS.find(r => r.id === 'garage'); if (pointInPoly(mx + f.n[0] * 8, my + f.n[1] * 8, g.poly)) return 1; if (pointInPoly(mx - f.n[0] * 8, my - f.n[1] * 8, g.poly)) return -1; return 0; })();
  const faceMat = (side) => side === outSide ? M.brick : side === garageSide ? M.wallGarage : M.wall;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z.  Plan left normal (+1) = local -z.
  const mats = [M.wall, M.wall, M.trim, M.trim, faceMat(-1), faceMat(1)];
  if (outSide) { mats[0] = mats[1] = M.brick; mats[2] = M.wall; }
  const piece = (s0, s1, z0, z1) => {
    if (s1 - s0 < .05 || z1 - z0 < .05) return;
    const ext0 = s0 <= .01 ? t / 2 : 0, ext1 = s1 >= f.L - .01 ? t / 2 : 0;
    const a = s0 - ext0, b = s1 + ext1, len = b - a;
    const m = box(len * S, (z1 - z0) * S, t * S, mats);
    const [cx, cy] = pointOnWall(w, (a + b) / 2); m.position.copy(toW(cx, cy, (z0 + z1) / 2)); m.rotation.y = theta;
    m.userData.wall = w.id; group.add(m); out.wallMeshes.push(m);
  };
  let s = 0;
  for (const p of wallOpenings(w.id)) {
    piece(s, p.s0, 0, H);
    if (p.z0 > 0) piece(p.s0, p.s1, 0, p.z0);
    if (p.z1 < H) piece(p.s0, p.s1, p.z1, H);
    s = p.s1;
  }
  piece(s, f.L, 0, H);
}

// a group placed at the middle of an opening, local x along the wall, local -z = plan left normal
function openingGroup(w, p, parent) {
  const f = wallFrame(w), g = new THREE.Group(), [cx, cy] = pointOnWall(w, (p.s0 + p.s1) / 2);
  g.position.copy(toW(cx, cy, 0)); g.rotation.y = Math.atan2(f.d[1], f.d[0]); parent.add(g); return g;
}
const lbox = (g, w, h, d, x, y, z, mat) => { const m = box(w * S, h * S, d * S, mat); m.position.set(x * S, y * S, z * S); g.add(m); return m; };

function casingTrim(g, width, z1, t) {
  const tw = 3.5, td = t + 1.2;
  lbox(g, tw, z1, td, -width / 2 - tw / 2 + .5, z1 / 2, 0, M.trim); lbox(g, tw, z1, td, width / 2 + tw / 2 - .5, z1 / 2, 0, M.trim);
  lbox(g, width + tw * 2 - 1, tw, td, 0, z1 + tw / 2 - .5, 0, M.trim);
}
function buildCasing(w, p, parent) {
  const g = openingGroup(w, p, parent); const width = p.s1 - p.s0; casingTrim(g, width, p.z1, w.t);
  lbox(g, width, .8, w.t, 0, p.z1 - .4, 0, M.trim);
}

function buildWindow(w, p, parent) {
  const g = openingGroup(w, p, parent), width = p.s1 - p.s0, hgt = p.z1 - p.z0, t = w.t;
  const fr = 2.2, fd = t * .55;
  lbox(g, width, fr, fd, 0, p.z0 + fr / 2, 0, M.frame); lbox(g, width, fr, fd, 0, p.z1 - fr / 2, 0, M.frame);
  lbox(g, fr, hgt, fd, -width / 2 + fr / 2, p.z0 + hgt / 2, 0, M.frame); lbox(g, fr, hgt, fd, width / 2 - fr / 2, p.z0 + hgt / 2, 0, M.frame);
  lbox(g, width - fr * 2, 1.4, fd * .7, 0, p.z0 + hgt / 2, 0, M.frame);                          // meeting rail
  const glass = new THREE.Mesh(new THREE.PlaneGeometry((width - fr * 2) * S, (hgt - fr * 2) * S), M.glass); glass.position.set(0, (p.z0 + hgt / 2) * S, 0); g.add(glass);
  lbox(g, width + 6, 1.2, t + 3, 0, p.z0 - .6, 0, M.trim);                                          // sill
  // roller shade on the indoor side (cover entities drive it: 1 = fully open)
  const [mx, my] = pointOnWall(w, (p.s0 + p.s1) / 2), f = wallFrame(w);
  const inSign = w.ext ? (insideHouse(mx + f.n[0] * 10, my + f.n[1] * 10) ? -1 : 1) : -1;          // local z of the indoor face
  const shadeH = hgt - 2, shade = new THREE.Mesh(new THREE.PlaneGeometry((width - 1) * S, shadeH * S), M.slat);
  shade.geometry.translate(0, -shadeH * S / 2, 0); shade.position.set(0, (p.z1 - 1) * S, inSign * (t / 2 + .6) * S); g.add(shade);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * S, 1.1 * S, width * S, 12), M.slat); roll.rotation.z = Math.PI / 2; roll.position.set(0, (p.z1 + .2) * S, inSign * (t / 2 + 1) * S); g.add(roll);
  const win = { o: p.o, shade, pos: 1, target: 1 };
  win.setPos = (v) => { win.target = Math.max(0, Math.min(1, v)); };
  win.tick = (dt) => { win.pos += (win.target - win.pos) * Math.min(1, dt * 3); const k = Math.max(.002, 1 - win.pos); shade.scale.y = k; shade.visible = k > .01; };
  win.tick(1); win.pos = 1; shade.visible = false; shade.scale.y = .002;
  return win;
}

function buildDoor(w, p, parent) {
  const o = p.o, f = wallFrame(w), width = p.s1 - p.s0, hgt = p.z1, t = w.t;
  const g = openingGroup(w, p, parent); casingTrim(g, width, hgt, t);
  const side = sideOfRoom(w, (p.s0 + p.s1) / 2, o.into);
  const hingeS = o.hinge === 'to' ? p.s1 : p.s0, dirAlong = o.hinge === 'to' ? -1 : 1;
  const v = [f.d[0] * dirAlong, f.d[1] * dirAlong];                       // closed leaf direction (plan)
  const want = [f.n[0] * side, f.n[1] * side], ccw = [-v[1], v[0]];
  const sgn = ccw[0] * want[0] + ccw[1] * want[1] > 0 ? 1 : -1;
  const [hx, hy] = pointOnWall(w, hingeS);
  const hinge = new THREE.Group(); hinge.position.copy(toW(hx, hy, 0)); parent.add(hinge);
  const theta = Math.atan2(v[1], v[0]);
  const leafW = width - 1.2, leaf = box(leafW * S, (hgt - 1) * S, 1.6 * S, o.ext ? M.door : M.doorInt);
  leaf.position.set((leafW / 2 + .6) * S, (hgt / 2) * S, 0); hinge.add(leaf); leaf.userData.door = o.id;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(1.1 * S, 10, 8), M.steel); knob.position.set((leafW - 2.5) * S, 36 * S, 0); knob.scale.z = 3.2; hinge.add(knob);
  const rest = o.ext ? 0 : o.open ?? 80;
  const d = { o, group: hinge, theta, sgn, angle: rest, target: rest, rest };
  d.set = (deg) => { d.target = deg; };
  d.tick = (dt) => { d.angle += (d.target - d.angle) * Math.min(1, dt * 4); hinge.rotation.y = theta + sgn * d.angle * Math.PI / 180; };
  d.tick(1);
  return d;
}

function buildBifold(w, p, parent) {
  const g = openingGroup(w, p, parent), width = p.s1 - p.s0; casingTrim(g, width, p.z1, w.t);
  const pw = width / 4 - .3;
  for (let i = 0; i < 4; i++) { const m = lbox(g, pw, p.z1 - 1, 1.1, -width / 2 + pw / 2 + i * (pw + .4) + .2, (p.z1 - 1) / 2, (i % 2 ? .6 : -.6), M.doorInt); m.rotation.y = (i % 2 ? .12 : -.12); }
}

// Sectional overhead door: 4 panels ride up the wall and back along ceiling tracks.
function buildGarageDoor(w, p, parent) {
  const g = openingGroup(w, p, parent), width = p.s1 - p.s0, Hd = p.z1, n = 4, ph = Hd / n, f = wallFrame(w);
  casingTrim(g, width, Hd, w.t);
  const [mx, my] = pointOnWall(w, (p.s0 + p.s1) / 2);
  const inward = insideHouse(mx + f.n[0] * 10, my + f.n[1] * 10) ? -1 : 1;     // local z toward the garage
  const panels = [];
  for (let i = 0; i < n; i++) {
    const pg = new THREE.Group(); g.add(pg);
    const m = box((width - 1) * S, (ph - .4) * S, 1.6 * S, M.garageDoor); pg.add(m);
    for (let k = -2; k <= 2; k++) { const r = box(((width - 1) / 5 - 3) * S, (ph - 6) * S, .5 * S, M.garageDoor); r.position.set(k * (width - 1) / 5 * S, 0, -inward * 1 * S); pg.add(r); }
    panels.push(pg);
  }
  if (true) { // window row in the top panel
    for (let k = -2; k <= 2; k++) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(((width - 1) / 5 - 6) * S, 8 * S), M.glass); gl.position.set(k * (width - 1) / 5 * S, 0, -inward * 1.4 * S); gl.rotation.y = inward > 0 ? Math.PI : 0; panels[n - 1].add(gl); }
  }
  // tracks
  const trackMat = M.steel, tz = (Hd + 4);
  [-1, 1].forEach(sd => { lbox(g, 1, Hd, 1.5, sd * (width / 2 + .5), Hd / 2, inward * 3, trackMat); const tr = lbox(g, 1, 1.5, Hd + 12, sd * (width / 2 + .5), tz, inward * (Hd / 2 + 8), trackMat); });
  const track = (u) => u <= Hd ? [0, u] : [u - Hd, Hd + 2];                     // (inward depth, height)
  const d = { o: p.o, angle: 0, target: 0, kind: 'garage' };
  d.set = (pos) => { d.target = Math.max(0, Math.min(1, pos > 1 ? pos / 100 : pos)); };
  d.tick = (dt) => {
    d.angle += (d.target - d.angle) * Math.min(1, dt * 1.6);
    const travel = d.angle * Hd;
    panels.forEach((pg, i) => {
      const a = track(i * ph + travel), b = track(i * ph + ph + travel);
      pg.position.set(0, (a[1] + b[1]) / 2 * S, inward * ((a[0] + b[0]) / 2 + 1.5) * S);
      pg.rotation.x = inward * Math.atan2(b[0] - a[0], b[1] - a[1]);
    });
  };
  d.tick(1);
  return d;
}

// ---------------------------------------------------------------- ceilings
function vaultCeiling(r) {
  const xs = r.poly.map(p => p[0]), ys = r.poly.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), st = 6;
  const pos = [], idx = []; const nx = Math.ceil((x1 - x0) / st), ny = Math.ceil((y1 - y0) / st);
  const id = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = Math.min(x1, x0 + i * st), y = Math.min(y1, y0 + j * st); const v = toW(x, y, ceilAt(r.id, x, y)); pos.push(v.x, v.y, v.z); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + .5) * st, cy = y0 + (j + .5) * st; if (!pointInPoly(cx, cy, r.poly)) continue;
    idx.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, M.ceiling);
}

// ---------------------------------------------------------------- roof: one hip roof over the whole rectangle
//  (every part of the bounding rectangle is house, garage or covered porch)
function buildRoof(g) {
  const oh = 18, x0 = BOUNDS.x0 - oh, x1 = BOUNDS.x1 + oh, y0 = BOUNDS.y0 - oh, y1 = BOUNDS.y1 + oh;
  const pitch = 6 / 12, half = (x1 - x0) / 2, rise = half * pitch, z0 = H + 2, zr = z0 + rise;
  const cx = (x0 + x1) / 2, ry0 = y0 + half, ry1 = y1 - half;
  const P = { a: [x0, y0, z0], b: [x1, y0, z0], c: [x1, y1, z0], d: [x0, y1, z0], r0: [cx, ry0, zr], r1: [cx, ry1, zr] };
  const faces = [['a', 'b', 'r0'], ['b', 'c', 'r1', 'r0'], ['c', 'd', 'r1'], ['d', 'a', 'r0', 'r1']];
  const pos = [], uv = [];
  const push = (k) => { const v = toW(...P[k]); pos.push(v.x, v.y, v.z); };
  faces.forEach(f => {
    const tri = f.length === 3 ? [f] : [[f[0], f[1], f[2]], [f[0], f[2], f[3]]];
    // planar UVs along the eave and up the slope (metres)
    const A = P[f[0]], B = P[f[1]], e = [B[0] - A[0], B[1] - A[1]], el = Math.hypot(...e), eu = [e[0] / el, e[1] / el], up = [-eu[1], eu[0]];
    tri.forEach(t => t.forEach(k => { push(k); const q = P[k]; const dx = q[0] - A[0], dy = q[1] - A[1]; uv.push((dx * eu[0] + dy * eu[1]) * S, Math.hypot(dx * up[0] + dy * up[1], q[2] - A[2]) * S); }));
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const roof = new THREE.Mesh(geo, M.roof); roof.castShadow = roof.receiveShadow = true; g.add(roof);
  // fascia + soffit
  const fh = 7, ft = 1.5;
  g.add(pbox(x1 - x0, ft, fh, cx, y0, z0 - fh + 1, M.fascia), pbox(x1 - x0, ft, fh, cx, y1, z0 - fh + 1, M.fascia), pbox(ft, y1 - y0, fh, x0, (y0 + y1) / 2, z0 - fh + 1, M.fascia), pbox(ft, y1 - y0, fh, x1, (y0 + y1) / 2, z0 - fh + 1, M.fascia));
  const soffit = flatPoly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], H, M.ceiling); g.add(soffit);
  g.visible = false;
}

// Porch posts belong with the walls (always visible, clipped in cutaway like walls).
export function porchPosts() {
  const g = new THREE.Group();
  [[7, 7], [131, 7], [7, 800], [95, 800]].forEach(([x, y]) => { g.add(pbox(8, 8, H, x, y, 0, M.trim)); g.add(pbox(12, 12, 10, x, y, 0, M.brick)); });
  g.add(pbox(231.7, 8, 10, 115.8, 4, H - 10, M.trim));        // front porch beam
  g.add(pbox(186.9, 8, 10, 93.4, 803, H - 10, M.trim));       // back porch beam
  return g;
}
