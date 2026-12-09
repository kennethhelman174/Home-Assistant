// Procedural textures + shared materials (no image files: the dashboard stays one offline HTML file).
import * as THREE from 'three';

export const S = 0.0254;                                   // inches → metres
export const toW = (x, y, z = 0) => new THREE.Vector3(x * S, z * S, -y * S);
export const toPlan = (v) => [v.x / S, -v.z / S, v.y / S];

const rnd = (a, b) => a + Math.random() * (b - a);
function tex(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const speckle = (g, w, h, a, n = 3000) => { for (let i = 0; i < n; i++) { const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rnd(0, a)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3)); } };

const T = {
  wood: () => tex(512, 512, (g, w, h) => {
    const cols = ['#a77b4f', '#9c7045', '#b08457', '#94683f', '#a5784b'];
    for (let y = 0, r = 0; y < h; y += 64, r++) for (let x = -(r % 3) * 170; x < w; x += 512) {
      g.fillStyle = cols[(r * 3 + x) % cols.length | 0] || cols[r % 5]; g.fillStyle = cols[(r * 7) % 5]; g.fillRect(x, y, 512, 62);
      for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(60,35,15,${rnd(.04, .12)})`; g.lineWidth = rnd(.5, 2); g.beginPath(); const yy = y + rnd(2, 60); g.moveTo(x, yy); g.bezierCurveTo(x + 150, yy + rnd(-4, 4), x + 350, yy + rnd(-4, 4), x + 512, yy); g.stroke(); }
      g.fillStyle = 'rgba(40,25,10,.5)'; g.fillRect(x, y + 62, 512, 2); g.fillRect(x + ((r * 211) % 400) + 60, y, 2, 62);
    }
  }),
  tile: () => tex(512, 512, (g, w, h) => { g.fillStyle = '#d9d3c8'; g.fillRect(0, 0, w, h); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = `hsl(36,14%,${rnd(78, 84)}%)`; g.fillRect(x * 256 + 3, y * 256 + 3, 250, 250); } speckle(g, w, h, .05, 5000); }),
  carpet: () => tex(256, 256, (g, w, h) => { g.fillStyle = '#cbbfae'; g.fillRect(0, 0, w, h); speckle(g, w, h, .08, 9000); }),
  concrete: () => tex(512, 512, (g, w, h) => { g.fillStyle = '#b9b6b0'; g.fillRect(0, 0, w, h); speckle(g, w, h, .07, 12000); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); }),
  brick: () => tex(512, 512, (g, w, h) => {
    g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, w, h); const bh = 32, bw = 96;
    for (let r = 0; r < h / bh; r++) for (let x = (r % 2) * -bw / 2; x < w; x += bw) { g.fillStyle = `hsl(${rnd(14, 24)},${rnd(30, 45)}%,${rnd(34, 46)}%)`; g.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6); }
    speckle(g, w, h, .08, 6000);
  }),
  shingle: () => tex(512, 512, (g, w, h) => { g.fillStyle = '#3d4044'; g.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let x = (r % 2) * -16; x < w; x += 32) { g.fillStyle = `hsl(212,${rnd(3, 7)}%,${rnd(20, 30)}%)`; g.fillRect(x + 1, r * 32 + 1, 30, 30); } speckle(g, w, h, .1, 8000); }),
  grass: () => tex(512, 512, (g, w, h) => { g.fillStyle = '#5f8a3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { g.fillStyle = `hsl(${rnd(75, 100)},${rnd(35, 55)}%,${rnd(25, 45)}%)`; g.fillRect(rnd(0, w), rnd(0, h), 1.5, rnd(2, 5)); } }),
  asphalt: () => tex(512, 512, (g, w, h) => { g.fillStyle = '#3c3e41'; g.fillRect(0, 0, w, h); speckle(g, w, h, .2, 20000); }),
  fence: () => tex(256, 256, (g, w, h) => { for (let x = 0; x < w; x += 16) { g.fillStyle = `hsl(28,${rnd(25, 35)}%,${rnd(36, 46)}%)`; g.fillRect(x, 0, 15, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 15, 0, 1, h); } }),
};

export const M = {};
const std = (o) => new THREE.MeshStandardMaterial(o);
export function makeMaterials() {
  if (M.ready) return M;
  const rep = (t, k) => { t.repeat.set(k, k); return t; };
  Object.assign(M, {
    ready: true,
    wood: std({ map: T.wood(), roughness: .55 }),
    tile: std({ map: T.tile(), roughness: .35 }),
    carpet: std({ map: T.carpet(), roughness: .95 }),
    concrete: std({ map: T.concrete(), roughness: .85 }),
    porch: std({ map: T.concrete(), color: 0xe8e1d4, roughness: .8 }),
    drive: std({ map: T.concrete(), color: 0xf0eee8, roughness: .85 }),
    wall: std({ color: 0xeee9df, roughness: .92 }),
    wallGarage: std({ color: 0xd9d6cf, roughness: .95 }),
    brick: std({ map: T.brick(), roughness: .9 }),
    trim: std({ color: 0xffffff, roughness: .5 }),
    ceiling: std({ color: 0xf6f3ee, roughness: 1, side: THREE.BackSide }),
    door: std({ color: 0x4b3424, roughness: .5 }),
    doorInt: std({ color: 0xf4f1ea, roughness: .55 }),
    garageDoor: std({ color: 0xf0eee9, roughness: .6, metalness: .1 }),
    frame: std({ color: 0xf7f7f5, roughness: .4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbcd6e8, roughness: .05, transmission: .9, transparent: true, opacity: .32, depthWrite: false }),
    slat: std({ color: 0xf2efe8, roughness: .7, side: THREE.DoubleSide }),
    roof: std({ map: rep(T.shingle(), 1), roughness: .95, side: THREE.DoubleSide }),
    fascia: std({ color: 0xf3f1ec, roughness: .6 }),
    grass: std({ map: T.grass(), roughness: 1 }),
    asphalt: std({ map: T.asphalt(), roughness: .95 }),
    curb: std({ color: 0xc9c6c0, roughness: .9 }),
    fence: std({ map: T.fence(), roughness: .95 }),
    road: std({ map: T.concrete(), color: 0xd8d2c6, roughness: .95 }), shoulder: std({ color: 0x8c8a6c, roughness: 1 }),
    gravel: std({ map: T.concrete(), color: 0xa89f90, roughness: 1 }), stone: std({ color: 0x8a8580, roughness: .95, side: THREE.DoubleSide }),
    metalWall: std({ color: 0xe9e8e2, roughness: .55, metalness: .25 }), metalGable: std({ color: 0xe9e8e2, roughness: .55, metalness: .25, side: THREE.DoubleSide }),
    metalRoof: std({ color: 0xf4f4f0, roughness: .4, metalness: .35 }),
    // furniture palette
    fabric: std({ color: 0x5d6670, roughness: .95 }), fabric2: std({ color: 0xb8ad9c, roughness: .95 }), linen: std({ color: 0xf1ede6, roughness: 1 }),
    woodD: std({ color: 0x4a3322, roughness: .6 }), woodM: std({ color: 0x8a6440, roughness: .6 }), woodL: std({ color: 0xc8a57a, roughness: .6 }),
    counter: std({ color: 0xe9e6e0, roughness: .25 }), cabinet: std({ color: 0xf4f2ee, roughness: .6 }), cabinetD: std({ color: 0x3d4651, roughness: .6 }),
    steel: std({ color: 0xc5c9cd, roughness: .3, metalness: .8 }), black: std({ color: 0x1b1d20, roughness: .5 }), white: std({ color: 0xf5f5f3, roughness: .4 }),
    porcelain: std({ color: 0xffffff, roughness: .15 }), mirror: std({ color: 0xdde6ee, roughness: .02, metalness: 1 }),
    leaf: std({ color: 0x4f7a34, roughness: .9 }), leaf2: std({ color: 0x6a8f3c, roughness: .9 }), bark: std({ color: 0x5a4330, roughness: 1 }),
    car1: std({ color: 0x2a3d5c, roughness: .25, metalness: .6 }), car2: std({ color: 0x8b1e1e, roughness: .25, metalness: .6 }), tire: std({ color: 0x141414, roughness: .9 }),
  });
  // UVs are in metres: repeat = 1 / (texture size in metres)
  const size = { wood: 1.6, tile: 1.2, carpet: .8, concrete: 2.4, porch: 2.4, drive: 3, brick: 1.4, roof: 1.5, grass: 3, asphalt: 4, fence: 1.2, road: 4, gravel: 1.5 };
  for (const [k, s] of Object.entries(size)) { const t = M[k].map; if (t) { if (['porch', 'drive', 'road', 'gravel'].includes(k)) { M[k].map = t.clone(); M[k].map.needsUpdate = true; } M[k].map.repeat.set(1 / s, 1 / s); } }
  return M;
}
// Swap in the tiling textures baked in Blender (blender/dashboard_export.py). Tile sizes in metres
// must match TILES there. If the files are missing (page opened from disk) the canvas textures stay.
const BAKED = { brick: ['brick', .86], roof: ['shingle', 1.32] };
export function loadBakedTextures(base = 'assets/') {
  const loader = new THREE.TextureLoader();
  const load = (file, srgb) => new Promise((res, rej) => loader.load(base + file, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, rej));
  return Promise.all(Object.entries(BAKED).map(async ([key, [name, size]]) => {
    const [map, nrm] = await Promise.all([load(`${name}_color.jpg`, true), load(`${name}_normal.jpg`, false)]);
    for (const t of [map, nrm]) t.repeat.set(1 / size, 1 / size);
    const m = M[key]; m.map = map; m.normalMap = nrm; m.normalScale.set(1, 1); m.color.set(0xffffff); m.needsUpdate = true;
  })).then(() => true, () => false);
}
export const floorMat = (kind) => ({ wood: M.wood, tile: M.tile, carpet: M.carpet, concrete: M.concrete, porch: M.porch, drive: M.drive })[kind] || M.wood;
