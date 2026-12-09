// Furniture & fixtures from plan/furniture.js. These simple shapes are the fallback; the detailed
// Blender models (assets/furniture.glb, from blender/furniture.py) replace them when they load.
import * as THREE from 'three';
import { BUILTINS } from '../plan/house.js';
import { FURNITURE } from '../plan/furniture.js';
import { M, S, toW } from './materials.js';
import { pbox, pcyl, extrudePoly } from './house3d.js';

const DEG = Math.PI / 180;

export function buildFurniture(g) {
  for (const f of FURNITURE) {
    const q = new THREE.Group(); q.position.copy(toW(f.x, f.y, 0)); q.rotation.y = (f.r || 0) * DEG; g.add(q);
    const b = (w, d, h, x, y, z0, mat) => { const m = pbox(w, d, h, x, y, z0, mat); q.add(m); return m; };
    const c = (r, h, x, y, z0, mat, r2) => { const m = pcyl(r, h, x, y, z0, mat, 20, r2); q.add(m); return m; };
    (PIECES[f.t] || (() => {}))(f, b, c, q);
  }
}

const legs4 = (b, w, d, h, mat, t = 2.5) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, e]) => b(t, t, h, a * (w / 2 - t), e * (d / 2 - t), 0, mat));
const chair = (b, mat = M.woodM) => { b(18, 18, 2, 0, 0, 17, mat); legs4(b, 18, 18, 17, mat, 1.6); b(18, 1.6, 20, 0, 8.2, 19, mat); };
const sofa = (b, w, mat = M.fabric) => { b(w, 36, 17, 0, 0, 0, mat); b(w, 9, 32, 0, 13.5, 0, mat); b(8, 36, 24, -w / 2 + 4, 0, 0, mat); b(8, 36, 24, w / 2 - 4, 0, 0, mat); const n = w > 60 ? 3 : 1; for (let i = 0; i < n; i++) b((w - 16) / n - 1, 24, 5, -w / 2 + 8 + (w - 16) / n * (i + .5), -3, 17, M.fabric2); };
const shelves = (b, w, d) => { for (let z = 12; z < 84; z += 18) b(w, d, 1, 0, 0, z, M.white); b(w, 1, 84, 0, d / 2, 0, M.white); };
const toilet = (b) => { b(16, 26, 16, 0, -2, 0, M.porcelain); b(18, 8, 30, 0, 10, 0, M.porcelain); };
const PIECES = {
  fireplace: (f, b, c, q) => { q.add(extrudePoly(BUILTINS.fireplace, 54, 0, M.brick)); },
  tv_wall: (f, b) => { b(f.w, 2, 29, 0, 0, 58, M.black); },
  rug: (f, b) => { const m = b(f.w, f.d, .4, 0, 0, .6, new THREE.MeshStandardMaterial({ color: f.color, roughness: 1 })); m.castShadow = false; },
  sofa: (f, b) => sofa(b, f.w),
  armchair: (f, b) => sofa(b, 34, M.fabric2),
  coffee_table: (f, b) => { b(f.w, f.d, 1.5, 0, 0, 15.5, M.woodD); legs4(b, f.w, f.d, 15.5, M.woodD); },
  plant: (f, b, c, q) => { c(6, 12, 0, 0, 0, M.woodM, 7); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(13 * S, 1), M.leaf); m.position.copy(toW(0, 0, 26)); m.castShadow = true; q.add(m); },
  round_table: (f, b, c) => { c(f.d / 2, 1.5, 0, 0, 28.5, M.woodM); c(3, 28.5, 0, 0, 0, M.black); },
  chair: (f, b) => chair(b),
  stool: (f, b, c) => { c(7, 2, 0, 0, 26, M.black); c(1.2, 26, 0, 0, 0, M.steel); },
  cabinets: (f, b) => { b(f.w, 24, 34.5, 0, 0, 0, M.cabinet); b(f.w + 1, 25, 1.5, 0, -.5, 34.5, M.counter); },
  uppers: (f, b) => b(f.w, 13, 30, 0, 0, 54, M.cabinet),
  range: (f, b) => { b(30, 25, 36, 0, 0, 0, M.steel); b(28, 22, .6, 0, 0, 36, M.black); },
  hood: (f, b) => b(30, 18, 10, 0, 3, 64, M.steel),
  fridge: (f, b) => b(30, 30, 70, 0, 0, 0, M.steel),
  island: (f, b, c, q) => { q.add(extrudePoly(BUILTINS.island, 34.5, 0, M.cabinetD)); q.add(extrudePoly(BUILTINS.island, 1.5, 34.5, M.counter)); },
  shelves: (f, b) => shelves(b, f.w, f.d),
  dining_table: (f, b) => { b(f.w, f.d, 1.5, 0, 0, 28.5, M.woodD); legs4(b, f.w, f.d, 28.5, M.woodD); },
  buffet: (f, b) => b(f.w, 18, 34, 0, 0, 0, M.woodD),
  console: (f, b) => { b(f.w, 14, 1.5, 0, 0, 30.5, M.woodD); legs4(b, f.w, 14, 30.5, M.woodD, 1.5); },
  washer: (f, b, c) => { b(27, 27, 38, 0, 0, 0, M.white); c(7, .6, 0, 0, 38, M.black); },
  dryer: (f, b, c) => { b(27, 27, 38, 0, 0, 0, M.white); c(7, .6, 0, 0, 38, M.black); },
  wall_shelf: (f, b) => b(f.w, 14, 1, 0, 0, 60, M.white),
  tv_console: (f, b) => { b(f.w, 16, 24, 0, 0, 0, M.woodD); b(f.w * .8, 2, 28, 0, 4, 26, M.black); },
  desk: (f, b) => { b(f.w, 22, 1.5, 0, 0, 28.5, M.woodL); legs4(b, f.w, 22, 28.5, M.woodL, 1.5); },
  office_chair: (f, b) => chair(b, M.black),
  tub: (f, b) => b(f.w, f.d, 18, 0, 0, 0, M.porcelain),
  toilet: (f, b) => toilet(b),
  vanity: (f, b) => { b(f.w, 21, 34, 0, 0, 0, f.double ? M.cabinetD : M.cabinet); b(f.w + 1, 22, 1.5, 0, -.5, 34, M.counter); b(f.w - 8, 1, 32, 0, 10.6, 42, M.mirror); },
  bed: (f, b) => { const { w, l } = f; b(w + 2, l + 2, 12, 0, 0, 0, M.woodD); b(w, l, 10, 0, 0, 12, M.linen); b(w + 2, 3, 44, 0, l / 2 + 1.5, 0, M.woodD); b(w - 2, l * .62, 1.5, 0, -l * .17, 22, M.fabric2); [-1, 1].forEach(s => b(w / 2 - 4, 14, 5, s * w / 4, l / 2 - 10, 22, M.linen)); },
  nightstand: (f, b) => b(20, 16, 24, 0, 0, 0, M.woodD),
  dresser: (f, b) => { b(f.w, 19, 32, 0, 0, 0, M.woodD); for (let i = 0; i < 3; i++) b(f.w - 4, .6, 8, 0, -9.8, 4 + i * 9.5, M.woodM); },
  bench: (f, b) => b(f.w, 16, 18, 0, 0, 0, M.fabric2),
  shower: (f, b) => { b(f.w, f.d, 3, 0, 0, 0, M.tile); b(.6, f.d, 74, f.w / 2, 0, 3, M.glass); b(f.w, .6, 74, 0, f.d / 2, 3, M.glass); },
  car: (f, b, c, q) => {
    const paint = new THREE.MeshStandardMaterial({ color: f.color, roughness: .25, metalness: .6 });
    b(70, 182, 22, 0, 0, 11, paint); b(64, 96, 18, 0, 12, 33, paint); b(60, 96.5, 14, 0, 12, 34, M.glass);
    [[-33, -58], [33, -58], [-33, 58], [33, 58]].forEach(([a, e]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(13 * S, 13 * S, 8 * S, 18), M.tire); w.rotation.z = Math.PI / 2; w.position.copy(toW(a, e, 13)); w.castShadow = true; q.add(w); });
  },
  water_heater: (f, b, c) => c(12, 60, 0, 0, 0, M.white),
  workbench: (f, b) => { b(f.w, 18, 2, 0, 0, 34, M.woodM); legs4(b, f.w, 18, 34, M.woodM); },
  patio_chair: (f, b) => chair(b, M.woodD),
  patio_table: (f, b, c) => { c(f.d / 2, 1.5, 0, 0, 27.5, M.woodD); c(2, 27.5, 0, 0, 0, M.black); },
  grill: (f, b) => b(26, 22, 40, 0, 0, 0, M.black),
};
