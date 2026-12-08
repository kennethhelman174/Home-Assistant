// Furniture & fixtures, placed in plan inches. Purely decorative (toggle with the sofa button).
import * as THREE from 'three';
import { BUILTINS } from '../plan/house.js';
import { M, S, toW } from './materials.js';
import { pbox, pcyl, extrudePoly } from './house3d.js';

const DEG = Math.PI / 180;

export function buildFurniture(g) {
  const B = (...a) => { const m = pbox(...a); g.add(m); return m; };
  const C = (...a) => { const m = pcyl(...a); g.add(m); return m; };
  const grp = (x, y, rotDeg = 0) => { const q = new THREE.Group(); q.position.copy(toW(x, y, 0)); q.rotation.y = rotDeg * DEG; g.add(q); return q; };
  // local helpers inside a rotated group (x = along, y = depth toward the group's "front" = plan -y before rotation)
  const lb = (q, w, d, h, x, y, z0, mat) => { const m = pbox(w, d, h, x, y, z0, mat); q.add(m); return m; };

  // ---------- pieces
  const sofa = (x, y, rot, len = 84, mat = M.fabric) => { const q = grp(x, y, rot); lb(q, len, 36, 17, 0, 0, 0, mat); lb(q, len, 9, 32, 0, 13.5, 0, mat); lb(q, 8, 36, 24, -len / 2 + 4, 0, 0, mat); lb(q, 8, 36, 24, len / 2 - 4, 0, 0, mat); for (let i = 0; i < 3; i++) lb(q, len / 3 - 9, 24, 5, -len / 3 + i * len / 3, -3, 17, M.fabric2); return q; };
  const chair = (x, y, rot, mat = M.woodM) => { const q = grp(x, y, rot); lb(q, 18, 18, 2, 0, 0, 17, mat); [[-7, -7], [7, -7], [-7, 7], [7, 7]].forEach(([a, b]) => lb(q, 1.6, 1.6, 17, a, b, 0, mat)); lb(q, 18, 1.6, 20, 0, 8.2, 19, mat); return q; };
  const table = (x, y, w, d, h = 30, mat = M.woodM, rot = 0) => { const q = grp(x, y, rot); lb(q, w, d, 1.5, 0, 0, h - 1.5, mat); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => lb(q, 2.5, 2.5, h - 1.5, a * (w / 2 - 3), b * (d / 2 - 3), 0, mat)); return q; };
  const bed = (x, y, rot, w = 60, l = 80) => { const q = grp(x, y, rot); lb(q, w + 2, l + 2, 12, 0, 0, 0, M.woodD); lb(q, w, l, 10, 0, 0, 12, M.linen); lb(q, w + 2, 3, 44, 0, l / 2 + 1.5, 0, M.woodD); lb(q, w - 2, l * .62, 1.5, 0, -l * .17, 22, M.fabric2); [-1, 1].forEach(s => lb(q, w / 2 - 4, 14, 5, s * w / 4, l / 2 - 10, 22, M.linen)); return q; };
  const nightstand = (x, y) => B(20, 16, 24, x, y, 0, M.woodD);
  const dresser = (x, y, rot, w = 60) => { const q = grp(x, y, rot); lb(q, w, 19, 32, 0, 0, 0, M.woodD); for (let i = 0; i < 3; i++) lb(q, w - 4, .6, 8, 0, -9.8, 4 + i * 9.5, M.woodM); return q; };
  const shelves = (x, y, w, d, rot = 0) => { const q = grp(x, y, rot); for (let z = 12; z < 84; z += 18) lb(q, w, d, 1, 0, 0, z, M.white); lb(q, w, 1, 84, 0, d / 2, 0, M.white); return q; };
  const rug = (x, y, w, d, col) => { const m = pbox(w, d, .4, x, y, .6, new THREE.MeshStandardMaterial({ color: col, roughness: 1 })); m.castShadow = false; g.add(m); };

  // ---------- Living room (corner fireplace NW)
  const fp = extrudePoly(BUILTINS.fireplace, 54, 0, M.brick); g.add(fp);
  { const q = grp(14, 680, -45); lb(q, 30, 2, 22, 0, 6, 6, M.black); lb(q, 46, 10, 3, 0, 4, 54, M.trim); lb(q, 50, 3, 30, 0, 9, 58, M.black); }
  rug(92, 606, 110, 80, 0x8b7d6b);
  sofa(96, 538, 180, 96); sofa(166, 610, -90, 72);
  table(92, 600, 46, 24, 17, M.woodD);
  chair(28, 560, -45, M.fabric2);

  // ---------- Breakfast
  C(22, 28.5, 95, 442, 1.5, M.woodM, 28); C(3, 28.5, 95, 442, 0, M.black, 12);
  [[0, 34], [0, -34], [34, 0], [-34, 0]].forEach(([a, b], i) => chair(95 + a, 442 + b, [0, 180, -90, 90][i]));

  // ---------- Kitchen
  const run = (x, y, w, d, rot = 0) => { const q = grp(x, y, rot); lb(q, w, d, 34.5, 0, 0, 0, M.cabinet); lb(q, w + 1, d + 1, 1.5, 0, -.5, 34.5, M.counter); return q; };
  run(96.9, 228.4, 82, 24);                       // south run
  run(12.5, 320.5, 101, 24, 90);                  // west run
  B(30, 30, 70, 16, 383, 0, M.steel);             // fridge
  B(24, 22, 2, 12.5, 305, 36, M.black);           // range top
  { const q = grp(12.5, 305, 90); lb(q, 30, 2, 18, 0, 11, 54, M.steel); }   // hood (on the wall)
  const isl = extrudePoly(BUILTINS.island, 34.5, 0, M.cabinetD); g.add(isl); g.add(extrudePoly(BUILTINS.island, 1.5, 34.5, M.counter));
  B(24, 14, .8, 70, 342, 35.6, M.steel);          // sink
  [[60, 362], [80, 362]].forEach(([x, y]) => chair(x, y, 0, M.black));
  // upper cabinets on the south wall
  B(82, 13, 30, 96.9, 233, 54, M.cabinet);

  // ---------- Pantry
  shelves(6, 242, 50, 12, 90); shelves(32, 222, 30, 10, 180);

  // ---------- Formal dining
  rug(69, 142, 100, 80, 0x6d4d3a);
  table(69, 142, 72, 40, 30, M.woodD);
  [[-22, 28], [0, 28], [22, 28], [-22, -28], [0, -28], [22, -28]].forEach(([a, b]) => chair(69 + a, 142 + b, b > 0 ? 0 : 180));
  dresser(69, 206, 0, 56);

  // ---------- Foyer
  table(222, 170, 14, 40, 32, M.woodD);

  // ---------- Laundry
  [[204, 272], [204, 300]].forEach(([x, y]) => { B(27, 27, 38, x, y, 0, M.white); C(7, .6, x + 5, y, 38, M.black, 20); });
  B(14, 60, 1, 197, 286, 60, M.white);

  // ---------- Open retreat
  rug(370, 300, 100, 80, 0x7a8a96);
  sofa(330, 300, 90, 84);
  table(372, 300, 40, 22, 17, M.woodD);
  B(16, 60, 24, 447, 300, 0, M.woodD); B(2, 48, 28, 450, 300, 26, M.black);   // TV on console (east wall)
  table(300, 352, 48, 22, 30, M.woodL); chair(300, 338, 180, M.black);

  // ---------- Hall bath (L-shaped: vanity in the alcove)
  B(30, 59, 18, 205, 459, 0, M.porcelain);
  { const q = grp(205, 412, 90); lb(q, 16, 26, 16, 0, -2, 0, M.porcelain); lb(q, 18, 8, 30, 0, 10, 0, M.porcelain); }
  B(46, 21, 34, 287, 387.5, 0, M.cabinet); B(47, 22, 1.5, 287, 387, 34, M.counter); B(36, 1, 30, 287, 397.6, 44, M.mirror);

  // ---------- Bedroom 3
  bed(410, 427, -90, 60, 80); nightstand(446, 391); nightstand(446, 463);
  dresser(345, 372, 180, 50);
  shelves(287, 424, 44, 14);

  // ---------- Bedroom 2
  bed(410, 550, -90, 60, 80); nightstand(446, 514); nightstand(446, 586);
  dresser(365, 600, 0, 50);
  shelves(285, 583, 44, 14, 90);

  // ---------- Primary bedroom
  rug(240, 705, 110, 120, 0x9a8f80);
  bed(228, 705, 90, 76, 80); nightstand(196, 660); nightstand(196, 750);
  dresser(340, 660, -90, 64);
  B(48, 16, 18, 278, 705, 0, M.fabric2);          // bench
  table(330, 790, 40, 22, 30, M.woodD); chair(330, 776, 180, M.black);

  // ---------- Primary bath
  B(30, 60, 20, 442, 762, 0, M.porcelain);                                   // tub under the east window
  { const sh = new THREE.Group(); g.add(sh); sh.add(pbox(42, 42, 3, 374, 712, 0, M.tile)); sh.add(pbox(.6, 42, 74, 395, 712, 3, M.glass)); sh.add(pbox(42, .6, 74, 374, 733, 3, M.glass)); }
  B(70, 22, 34, 393, 796, 0, M.cabinetD); B(71, 23, 1.5, 393, 796, 34, M.counter); B(64, 1, 34, 393, 806.5, 44, M.mirror);
  { const q = grp(440, 705, 180); lb(q, 16, 26, 16, 0, -2, 0, M.porcelain); lb(q, 18, 8, 30, 0, 10, 0, M.porcelain); }

  // ---------- Walk-in closet
  shelves(356, 650, 66, 14, 90); shelves(452, 650, 66, 14, -90); shelves(404, 618, 80, 14, 180);

  // ---------- Garage: two cars parked nose-to-the-door (they drive in from the side yard)
  car(330, 66, M.car1); car(330, 176, M.car2);
  B(30, 30, 60, 250, 20, 0, M.white);                                         // water heater
  B(18, 70, 36, 242, 140, 0, M.woodM);                                        // workbench on the west wall

  // ---------- Porches
  [[40, 30], [90, 30]].forEach(([x, y]) => chair(x, y, 0, M.woodD));
  table(80, 760, 40, 40, 29, M.woodD); [[60, 760, 90], [100, 760, -90]].forEach(([x, y, r]) => chair(x, y, r, M.woodD));
  B(26, 22, 40, 150, 790, 0, M.black);                                        // grill

  function car(x, y, paint) {
    const q = grp(x, y, 0);   // length along x, front toward +x (the garage door)
    lb(q, 182, 70, 22, 0, 0, 11, paint); lb(q, 96, 64, 18, -12, 0, 33, paint);
    lb(q, 96.5, 60, 14, -12, 0, 34, M.glass);
    [[-58, -33], [-58, 33], [58, -33], [58, 33]].forEach(([a, b]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(13 * S, 13 * S, 8 * S, 18), M.tire); w.rotation.x = Math.PI / 2; w.position.copy(toW(a, b, 13)); w.castShadow = true; q.add(w); });
  }
}
