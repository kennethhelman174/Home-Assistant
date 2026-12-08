// The one-acre lot as seen from the air: county road (no curb or sidewalk), long side-load drive,
// fenced back yard with a metal shop, open pasture behind, and neighbouring homes and shops.
import * as THREE from 'three';
import { SITE } from '../plan/house.js';
import { M, S, toW } from './materials.js';
import { pbox, flatPoly } from './house3d.js';

export function buildSite() {
  const g = new THREE.Group(); g.name = 'site';
  const L = SITE.lot, R = SITE.roadY, RW = SITE.roadW;
  const X0 = -6000, X1 = 6500, Y0 = -7000, Y1 = 7500;
  // ground: mown lawn on the lot, rougher pasture everywhere else
  const pasture = new THREE.MeshStandardMaterial({ map: M.grass.map, color: 0xc9c08e, roughness: 1 });
  g.add(flatPoly([[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], -0.6, pasture));
  g.add(flatPoly([[L.x0, R], [L.x1, R], [L.x1, 1827], [L.x0, 1827]], -0.3, M.grass));
  // back of the lot beyond the fence: field grass, and a tree line along the far boundary
  for (let x = L.x0 - 3000; x < L.x1 + 3000; x += 260 + (Math.abs(x * 7) % 90)) tree(x, L.y1 + 120 + (Math.abs(x * 13) % 160), 380 + (Math.abs(x) % 120), 140);
  // county road: plain pavement with grassy shoulders, no curb or markings
  g.add(flatPoly([[X0, R - RW], [X1, R - RW], [X1, R], [X0, R]], 0.1, M.road));
  g.add(flatPoly([[X0, R], [X1, R], [X1, R + 30], [X0, R + 30]], 0.05, M.shoulder));
  g.add(flatPoly([[X0, R - RW - 30], [X1, R - RW - 30], [X1, R - RW], [X0, R - RW]], 0.05, M.shoulder));
  // side-load drive with control joints, and the walk from the porch to the drive
  g.add(flatPoly(SITE.drive, 0.35, M.drive));
  for (let y = R + 180; y < -10; y += 180) g.add(pbox(160, .6, .2, 710, y, .4, M.curb));
  for (let x = 540; x < 790; x += 120) g.add(pbox(.6, 256, .2, x, 122, .4, M.curb));
  g.add(flatPoly(SITE.walkToDrive, 0.38, M.porch));
  // wood privacy fence (6 ft) with posts every 8 ft
  const f = SITE.fence;
  for (let i = 0; i < f.length - 1; i++) {
    const [ax, ay] = f[i], [bx, by] = f[i + 1], len = Math.hypot(bx - ax, by - ay), rot = Math.atan2(by - ay, bx - ax);
    g.add(pbox(len, 1.2, 72, (ax + bx) / 2, (ay + by) / 2, 0, M.fence, rot));
    for (let s = 0; s <= len; s += 96) g.add(pbox(4, 4, 74, ax + (bx - ax) * s / len, ay + (by - ay) * s / len, 0, M.woodD));
  }
  // metal shop building with a white roof and a roll-up door facing the house
  shop(SITE.shop.x0, SITE.shop.y0, SITE.shop.x1, SITE.shop.y1, true);
  // round fire pit in the north side yard
  const [fx, fy] = SITE.firepit;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(24 * S, 26 * S, 14 * S, 20, 1, true), M.stone); ring.position.copy(toW(fx, fy, 7)); ring.castShadow = true; g.add(ring);
  g.add(flatPoly(circle(fx, fy, 70), 0.3, M.gravel));
  // front-yard ornamental trees and foundation shrubs
  SITE.trees.forEach(([x, y, h, r]) => tree(x, y, h, r));
  const shrub = (x, y) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(15 * S, 1), M.leaf); m.position.copy(toW(x, y, 11)); m.scale.y = .8; m.castShadow = true; g.add(m); };
  for (let x = 236; x < 450; x += 34) shrub(x, -16);
  for (let y = 120; y < 460; y += 42) shrub(-14, y);
  // rural mailbox on a post at the road beside the drive
  g.add(pbox(4, 4, 42, 600, R + 24, 0, M.woodD), pbox(7, 19, 8, 600, R + 24, 42, M.black));
  // neighbours: brick homes with hip roofs, each with a metal shop behind
  SITE.neighbours.forEach(([x, y, w, d], i) => neighbour(x, y, w, d, [0xb08a72, 0xa58f7a, 0xbb9a80, 0x9f8574, 0xb39a86][i % 5]));
  SITE.shops.forEach(([x, y, w, d]) => shop(x - w / 2, y - d / 2, x + w / 2, y + d / 2, false));
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return g;

  function circle(cx, cy, r, n = 24) { return Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r]); }
  function tree(x, y, h = 260, r = 90) {
    const t = new THREE.Group(); t.position.copy(toW(x, y, 0));
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(4 * S, 7 * S, h * .45 * S, 8), M.bark); trunk.position.y = h * .225 * S; trunk.castShadow = true; t.add(trunk);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (.55 + Math.random() * .3) * S, 1), i % 2 ? M.leaf : M.leaf2); b.position.set((Math.random() - .5) * r * .9 * S, (h * .55 + Math.random() * h * .3) * S, (Math.random() - .5) * r * .9 * S); b.castShadow = true; t.add(b); }
    g.add(t);
  }
  // gable-roofed metal building; ridge runs along its longer side
  function shop(x0, y0, x1, y1, door) {
    const w = x1 - x0, d = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, wallH = 144, rise = 30;
    g.add(pbox(w, d, wallH, cx, cy, 0, M.metalWall));
    const alongX = w >= d, span = alongX ? d : w, len = (alongX ? w : d) + 12;
    const slope = Math.hypot(span / 2 + 6, rise), ang = Math.atan2(rise, span / 2 + 6);
    for (const sgn of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len * S : slope * S, 1.5 * S, alongX ? slope * S : len * S), M.metalRoof);
      const off = (span / 4 + 3) * sgn;
      p.position.copy(toW(alongX ? cx : cx + off, alongX ? cy + off : cy, wallH + rise / 2));
      if (alongX) p.rotation.x = -ang * sgn; else p.rotation.z = -ang * sgn;
      p.castShadow = true; g.add(p);
    }
    // gable ends
    const tri = new THREE.Shape([new THREE.Vector2(-span / 2 * S, 0), new THREE.Vector2(span / 2 * S, 0), new THREE.Vector2(0, rise * S)]);
    for (const sgn of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), M.metalGable);
      if (alongX) { m.position.copy(toW(cx + (w / 2) * sgn, cy, wallH)); m.rotation.y = Math.PI / 2; }
      else { m.position.copy(toW(cx, cy + (d / 2) * sgn, wallH)); }
      g.add(m);
    }
    if (door) g.add(pbox(120, 1, 120, cx, y0 - .6, 0, M.garageDoor), pbox(36, 1, 80, x0 + 50, y0 - .6, 0, M.door));
  }
  function neighbour(x, y, w, d, col) {
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: .9 });
    g.add(pbox(w, d, 100, x, y, 0, m));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * S, 90 * S, 4), M.roof); roof.rotation.y = Math.PI / 4; roof.scale.set(w / Math.hypot(w, d) * 1.45, 1, d / Math.hypot(w, d) * 1.45); roof.position.copy(toW(x, y, 145)); roof.castShadow = true; g.add(roof);
  }
}
