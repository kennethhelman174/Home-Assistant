// Lot, street, side-load driveway, walks, fence, trees and simple neighbouring houses.
import * as THREE from 'three';
import { SITE } from '../plan/house.js';
import { M, S, toW } from './materials.js';
import { pbox, flatPoly } from './house3d.js';

export function buildSite() {
  const g = new THREE.Group(); g.name = 'site';
  const L = SITE.lot;
  // big ground + lot lawn
  const far = flatPoly([[-3000, -3000], [3500, -3000], [3500, 4000], [-3000, 4000]], -0.4, M.grass); g.add(far);
  // street (asphalt) + curb + sidewalk
  g.add(flatPoly([[-3000, SITE.streetY - 360], [3500, SITE.streetY - 360], [3500, SITE.streetY - 12], [-3000, SITE.streetY - 12]], 0.1, M.asphalt));
  g.add(pbox(6500, 12, 5, 250, SITE.streetY - 6, -1, M.curb));
  const [sw0, sw1] = SITE.sidewalk;
  g.add(flatPoly([[-3000, sw0], [3500, sw0], [3500, sw1], [-3000, sw1]], 0.3, M.drive));
  // street centre line
  for (let x = -2900; x < 3400; x += 240) g.add(pbox(120, 4, .2, x, SITE.streetY - 186, 0.15, new THREE.MeshBasicMaterial({ color: 0xe8d36a })));
  // side-load driveway, walks
  g.add(flatPoly(SITE.drive, 0.35, M.drive));
  g.add(flatPoly(SITE.walk, 0.38, M.porch));
  g.add(flatPoly(SITE.walkToDrive, 0.38, M.porch));
  // control joints on the apron
  for (let x = 540; x < 790; x += 120) g.add(pbox(.6, 256, .2, x, 122, .4, M.curb));
  // privacy fence
  const f = SITE.fence;
  for (let i = 0; i < f.length - 1; i++) {
    const [ax, ay] = f[i], [bx, by] = f[i + 1], len = Math.hypot(bx - ax, by - ay), rot = Math.atan2(by - ay, bx - ax);
    g.add(pbox(len, 1.2, 72, (ax + bx) / 2, (ay + by) / 2, 0, M.fence, rot));
    for (let s = 0; s <= len; s += 96) g.add(pbox(4, 4, 74, ax + (bx - ax) * s / len, ay + (by - ay) * s / len, 0, M.woodD));
  }
  // trees & shrubs
  const tree = (x, y, h = 260, r = 90) => {
    const t = new THREE.Group(); t.position.copy(toW(x, y, 0));
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(5 * S, 8 * S, h * .45 * S, 8), M.bark); trunk.position.y = h * .225 * S; trunk.castShadow = true; t.add(trunk);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (.55 + Math.random() * .3) * S, 1), i % 2 ? M.leaf : M.leaf2); b.position.set((Math.random() - .5) * r * .9 * S, (h * .55 + Math.random() * h * .3) * S, (Math.random() - .5) * r * .9 * S); b.castShadow = true; b.receiveShadow = true; t.add(b); }
    g.add(t);
  };
  [[-90, -200], [380, -230], [-100, 950], [300, 1100], [700, 1050], [840, 640], [-110, 400]].forEach(([x, y], i) => tree(x, y, 240 + (i % 3) * 50, 80 + (i % 2) * 20));
  const shrub = (x, y) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(16 * S, 1), M.leaf); m.position.copy(toW(x, y, 12)); m.scale.y = .8; m.castShadow = true; g.add(m); };
  for (let x = 8; x < 140; x += 30) shrub(x, -14);
  for (let x = 246; x < 450; x += 34) shrub(x, -16);
  for (let y = 270; y < 690; y += 40) shrub(-14, y);
  // neighbours (simple massing) so the street reads correctly
  const neighbour = (x, y, w, d, col) => {
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: .9 });
    g.add(pbox(w, d, 100, x, y, 0, m));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * S, 90 * S, 4), M.roof); roof.rotation.y = Math.PI / 4; roof.scale.set(w / Math.hypot(w, d) * 1.45, 1, d / Math.hypot(w, d) * 1.45); roof.position.copy(toW(x, y, 145)); roof.castShadow = true; g.add(roof);
  };
  neighbour(-650, 350, 420, 700, 0xb9a48a); neighbour(1350, 380, 440, 720, 0xa99b86);
  neighbour(220, -1150, 460, 600, 0xc0ad93); neighbour(-500, -1150, 420, 600, 0xb3a58f); neighbour(950, -1150, 420, 600, 0xa89c88);
  // mailbox
  g.add(pbox(4, 4, 40, 610, SITE.sidewalk[1] + 10, 0, M.woodD), pbox(8, 20, 10, 610, SITE.sidewalk[1] + 10, 40, M.black));
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return g;
}
