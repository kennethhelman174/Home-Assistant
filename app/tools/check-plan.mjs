// Validates the floor-plan model and writes tools/plan-preview.svg.
//   node tools/check-plan.mjs        (also run automatically by the build)
// Exit code 1 if the plan has errors.
import fs from 'fs';
import { WALLS, OPENINGS, ROOMS, BOUNDS, SITE, VIEWS } from '../src/plan/house.js';
import { wallById, wallFrame, wallOpenings, pointOnWall, sideOfRoom, pointInPoly, roomCenter, polyArea } from '../src/plan/geom.js';

const errors = [], warns = [];
const ids = new Set();
for (const x of [...WALLS, ...OPENINGS, ...ROOMS]) { if (ids.has(x.id)) errors.push(`duplicate id ${x.id}`); ids.add(x.id); }

// ---- openings inside their wall and not overlapping
for (const w of WALLS) {
  const { L } = wallFrame(w); const ops = wallOpenings(w.id);
  ops.forEach((p, i) => {
    if (p.s0 < -0.01 || p.s1 > L + 0.01) errors.push(`${p.o.id}: span ${p.s0.toFixed(1)}–${p.s1.toFixed(1)} is outside wall ${w.id} (0–${L.toFixed(1)})`);
    if (i && p.s0 < ops[i - 1].s1 - 0.01) errors.push(`${p.o.id} overlaps ${ops[i - 1].o.id} on ${w.id}`);
  });
}
for (const o of OPENINGS) {
  if (!wallById[o.wall]) { errors.push(`${o.id}: unknown wall ${o.wall}`); continue; }
  if (o.into) {
    const w = wallById[o.wall], [s0, s1] = wallOpenings(o.wall).find(p => p.o === o) ? [wallOpenings(o.wall).find(p => p.o === o).s0, wallOpenings(o.wall).find(p => p.o === o).s1] : [0, 0];
    const f = wallFrame(w), [px, py] = pointOnWall(w, (s0 + s1) / 2), r = ROOMS.find(r => r.id === o.into);
    if (!r) errors.push(`${o.id}: into unknown room ${o.into}`);
    else if (!pointInPoly(px + f.n[0] * 12, py + f.n[1] * 12, r.poly) && !pointInPoly(px - f.n[0] * 12, py - f.n[1] * 12, r.poly)) errors.push(`${o.id}: room ${o.into} is not next to that door`);
  }
}

// ---- rooms: no overlaps (sampled on a 3" grid)
const G = 3;
for (let x = BOUNDS.x0 + 1; x < BOUNDS.x1; x += G) for (let y = BOUNDS.y0 + 1; y < BOUNDS.y1; y += G) {
  const hits = ROOMS.filter(r => pointInPoly(x, y, r.poly));
  if (hits.length > 1) { const k = hits.map(h => h.id).sort().join('+'); if (!warns.includes('overlap ' + k)) warns.push('overlap ' + k); }
}
warns.filter(w => w.startsWith('overlap')).forEach(w => errors.push('rooms ' + w));

// ---- reachability: flood fill from the street through door/arch/garage openings
const R = 2, X0 = SITE.lot.x0, Y0 = SITE.lot.y0, NX = Math.ceil((SITE.lot.x1 - X0) / R), NY = Math.ceil((SITE.lot.y1 - Y0) / R);
const block = new Uint8Array(NX * NY);
const segDist = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy))); return [Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy), t * Math.hypot(dx, dy)]; };
for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
  const px = X0 + (i + .5) * R, py = Y0 + (j + .5) * R;
  for (const w of WALLS) {
    const [d, s] = segDist(px, py, w.a, w.b); if (d > w.t / 2 + .5) continue;
    const passable = wallOpenings(w.id).some(p => p.z0 === 0 && s > p.s0 + 1 && s < p.s1 - 1);
    if (!passable) { block[j * NX + i] = 1; break; }
  }
}
const seen = new Uint8Array(NX * NY); const q = [[Math.floor((100 - X0) / R), Math.floor((-300 - Y0) / R)]];
seen[q[0][1] * NX + q[0][0]] = 1;
while (q.length) { const [i, j] = q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const k = b * NX + a; if (seen[k] || block[k]) continue; seen[k] = 1; q.push([a, b]); } }
for (const r of ROOMS) {
  const [cx, cy] = roomCenter(r); let ok = false;
  for (let i = 0; i < NX && !ok; i++) for (let j = 0; j < NY; j++) { if (!seen[j * NX + i]) continue; const px = X0 + (i + .5) * R, py = Y0 + (j + .5) * R; if (pointInPoly(px, py, r.poly)) { ok = true; break; } }
  if (!ok) errors.push(`room ${r.id} (${r.name}) cannot be reached through any door or opening`);
}
// ---- every opening should connect two different spaces
for (const o of OPENINGS.filter(o => o.kind !== 'window')) {
  const p = wallOpenings(o.wall).find(p => p.o === o), w = wallById[o.wall], f = wallFrame(w), [px, py] = pointOnWall(w, (p.s0 + p.s1) / 2);
  const a = ROOMS.find(r => pointInPoly(px + f.n[0] * 10, py + f.n[1] * 10, r.poly)), b = ROOMS.find(r => pointInPoly(px - f.n[0] * 10, py - f.n[1] * 10, r.poly));
  if (a && b && a === b) errors.push(`${o.id} has the same room (${a.id}) on both sides`);
}

// ---- walk-mode entry points sit inside their room
for (const [id, [x, y]] of Object.entries(VIEWS)) {
  const r = ROOMS.find(r => r.id === id); if (!r) { errors.push(`VIEWS.${id}: no such room`); continue; }
  if (!r.outdoor && !pointInPoly(x, y, r.poly)) errors.push(`VIEWS.${id} (${x},${y}) is outside ${r.name}`);
}

// ---- SVG preview
const S = 1.2, pad = 60, W = (BOUNDS.x1 + 360) * S + pad * 2, Hh = (BOUNDS.y1 + 40) * S + pad * 2;
const X = (x) => pad + x * S, Y = (y) => pad + (BOUNDS.y1 - y) * S;
const fills = { wood: '#e9d6b8', tile: '#dfe4e8', carpet: '#e6dfd3', concrete: '#cfcfcf', porch: '#d9e7cf', drive: '#d4d4d0' };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" font-family="Segoe UI,Arial" font-size="9"><rect width="100%" height="100%" fill="#fff"/>`;
for (const r of ROOMS) {
  svg += `<polygon points="${r.poly.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}" fill="${fills[r.floor]}" stroke="#bbb" stroke-width=".5"/>`;
  const [cx, cy] = roomCenter(r); const a = Math.abs(polyArea(r.poly)) / 144;
  svg += `<text x="${X(cx)}" y="${Y(cy)}" text-anchor="middle" font-weight="600">${r.name}</text><text x="${X(cx)}" y="${Y(cy) + 11}" text-anchor="middle" fill="#777">${a.toFixed(0)} sq ft</text>`;
}
for (const w of WALLS) {
  const f = wallFrame(w); const ops = wallOpenings(w.id); let s = 0;
  const seg = (s0, s1, col, wd) => { const [ax, ay] = pointOnWall(w, s0), [bx, by] = pointOnWall(w, s1); svg += `<line x1="${X(ax)}" y1="${Y(ay)}" x2="${X(bx)}" y2="${Y(by)}" stroke="${col}" stroke-width="${wd}" stroke-linecap="square"/>`; };
  for (const p of ops) {
    if (p.s0 > s) seg(s, p.s0, '#222', w.t * S);
    if (p.o.kind === 'window') seg(p.s0, p.s1, p.o.assumed ? '#7fb8ff' : '#2b7bd8', w.t * S * .6);
    else if (p.o.kind === 'garage') seg(p.s0, p.s1, '#d24', 2);
    else if (p.o.kind === 'arch' || p.o.kind === 'open') seg(p.s0, p.s1, '#e8a33c', 1);
    else {
      const side = sideOfRoom(w, (p.s0 + p.s1) / 2, p.o.into); const hs = p.o.hinge === 'to' ? p.s1 : p.s0, len = p.s1 - p.s0;
      const [hx, hy] = pointOnWall(w, hs), dir = p.o.hinge === 'to' ? -1 : 1;
      const tip = [hx + f.n[0] * side * len, hy + f.n[1] * side * len], end = pointOnWall(w, hs + dir * len);
      const col = p.o.assumed ? '#c0f' : '#090';
      svg += `<line x1="${X(hx)}" y1="${Y(hy)}" x2="${X(tip[0])}" y2="${Y(tip[1])}" stroke="${col}" stroke-width="1.5"/><path d="M${X(tip[0])},${Y(tip[1])} A${len * S},${len * S} 0 0 ${(side * dir > 0) ? 0 : 1} ${X(end[0])},${Y(end[1])}" fill="none" stroke="${col}" stroke-width=".6" stroke-dasharray="2 2"/>`;
    }
    s = p.s1;
  }
  if (s < f.L) seg(s, f.L, '#222', w.t * S);
}
const lg = (y, col, t) => `<rect x="${X(BOUNDS.x1 + 60)}" y="${y - 8}" width="14" height="8" fill="${col}"/><text x="${X(BOUNDS.x1 + 60) + 20}" y="${y}">${t}</text>`;
svg += `<text x="${X(BOUNDS.x1 + 60)}" y="${pad + 10}" font-size="16" font-weight="700">3177 Gunsmoke Dr — plan check</text>`;
svg += lg(pad + 40, '#090', 'door (arc = swing)') + lg(pad + 56, '#c0f', 'door added (not on DXF)') + lg(pad + 72, '#e8a33c', 'arch / cased opening') + lg(pad + 88, '#2b7bd8', 'window') + lg(pad + 104, '#7fb8ff', 'window added (not on DXF)') + lg(pad + 120, '#d24', 'garage door → side yard');
svg += `<text x="${X(BOUNDS.x1 + 60)}" y="${pad + 150}" fill="${errors.length ? '#c00' : '#080'}" font-size="12">${errors.length ? errors.length + ' problem(s) — see console' : 'All checks passed: every room is reachable'}</text>`;
svg += `<text x="${X(BOUNDS.x1 / 2)}" y="${Y(-20)}" text-anchor="middle" fill="#888">STREET ↓</text><text x="${X(BOUNDS.x1 + 30)}" y="${Y(120)}" fill="#d24" font-weight="600">← drive</text></svg>`;
fs.writeFileSync(new URL('./plan-preview.svg', import.meta.url), svg);

if (errors.length) { console.error('Plan check FAILED:\n  ' + errors.join('\n  ')); process.exitCode = 1; }
else console.log(`Plan check OK — ${WALLS.length} walls, ${OPENINGS.length} openings, ${ROOMS.length} rooms; tools/plan-preview.svg written`);
