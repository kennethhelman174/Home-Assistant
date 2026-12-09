// Writes the floor plan (house.js) as JSON for the Blender scripts in /blender.
// Openings are resolved to distances along their wall (s0..s1) and heights (z0..z1).
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import * as P from '../src/plan/house.js';
import { wallOpenings, wallFrame } from '../src/plan/geom.js';
import { FURNITURE } from '../src/plan/furniture.js';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../../blender/plan.json');
const walls = P.WALLS.map(w => ({ ...w, L: wallFrame(w).L, openings: wallOpenings(w.id).map(({ o, s0, s1, z0, z1 }) => ({ id: o.id, kind: o.kind, s0, s1, z0, z1, into: o.into, hinge: o.hinge, ext: !!o.ext })) }));
const data = { units: 'inch', H: P.H, EXT_T: P.EXT_T, INT_T: P.INT_T, BOUNDS: P.BOUNDS, FOOTPRINT: P.FOOTPRINT, walls, rooms: P.ROOMS, vault: P.VAULT, builtins: P.BUILTINS, site: P.SITE, furniture: FURNITURE };
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data, null, 1));
console.log(`plan.json: ${walls.length} walls, ${P.ROOMS.length} rooms → ${out}`);
