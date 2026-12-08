// Pure plan-geometry helpers (no three.js) — shared by the 3D builder, the app and tools/check-plan.mjs.
import { WALLS, OPENINGS, ROOMS, VAULT, H, DOOR_H, ARCH_H, WINDOW_SILL, WINDOW_HEAD } from './house.js';

export const wallById = Object.fromEntries(WALLS.map(w => [w.id, w]));

export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const roomAt = (x, y, indoorOnly = false) => ROOMS.find(r => (!indoorOnly || !r.outdoor) && pointInPoly(x, y, r.poly)) || null;
export const roomById = (id) => ROOMS.find(r => r.id === id) || null;

export function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; } return a / 2; }
export function polyCentroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; const f = x0 * y1 - x1 * y0; a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f; }
  a /= 2; return [cx / (6 * a), cy / (6 * a)];
}
export const roomCenter = (r) => r.center || polyCentroid(r.poly);

export function edgeDist(poly, x, y) {
  let best = 1e9;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}
export function ceilAt(roomId, x, y) {
  const v = VAULT[roomId], r = roomById(roomId);
  return H + (v && r ? v.lift * Math.min(1, edgeDist(r.poly, x, y) / v.ramp) : 0);
}

// ---- wall frame: unit direction d, left normal n, length L
export function wallFrame(w) {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy);
  const d = [dx / L, dy / L];
  return { L, d, n: [-d[1], d[0]] };
}
// Convert an opening's plan span to distances along its wall (0..L).
export function openingSpan(o) {
  const w = wallById[o.wall]; const f = wallFrame(w);
  if (o.along) return [o.from, o.to].sort((a, b) => a - b);
  const horiz = Math.abs(f.d[0]) > Math.abs(f.d[1]);
  const base = horiz ? w.a[0] : w.a[1], dir = horiz ? f.d[0] : f.d[1];
  const s = [(o.from - base) / dir, (o.to - base) / dir].sort((a, b) => a - b);
  return s;
}
export const pointOnWall = (w, s) => { const f = wallFrame(w); return [w.a[0] + f.d[0] * s, w.a[1] + f.d[1] * s]; };

// Vertical extents of an opening.
export function openingZ(o) {
  if (o.kind === 'window') return [o.sill ?? WINDOW_SILL, o.head ?? WINDOW_HEAD];
  if (o.kind === 'arch') return [0, o.h ?? ARCH_H];
  if (o.kind === 'garage') return [0, o.h ?? 84];
  return [0, o.h ?? DOOR_H];
}

// All openings on a wall, as {o, s0, s1, z0, z1}, sorted along the wall.
export function wallOpenings(wallId) {
  return OPENINGS.filter(o => o.wall === wallId).map(o => { const [s0, s1] = openingSpan(o); const [z0, z1] = openingZ(o); return { o, s0, s1, z0, z1 }; }).sort((a, b) => a.s0 - b.s0);
}

// Which side (+1 = left normal, -1 = right) a room lies on, probing from the middle of a span.
export function sideOfRoom(w, s, roomId, probe = 12) {
  const f = wallFrame(w); const [px, py] = pointOnWall(w, s);
  const r = roomById(roomId); if (!r) return 1;
  if (pointInPoly(px + f.n[0] * probe, py + f.n[1] * probe, r.poly)) return 1;
  if (pointInPoly(px - f.n[0] * probe, py - f.n[1] * probe, r.poly)) return -1;
  return 1;
}
