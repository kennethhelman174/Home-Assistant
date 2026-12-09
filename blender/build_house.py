"""Build 3177 Gunsmoke in Blender from plan.json, render previews, and save a .blend.

Run headless:
  blender -b -P blender/build_house.py -- [--views front,aerial,back] [--samples 64] [--res 1600x900] [--glb]

Plan units are inches (x = right facing the house from the road, y = away from the road).
Blender gets the same axes in metres (Z up), so the exported glTF matches the dashboard's toW().
"""
import bpy, bmesh, json, math, os, sys, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
S = 0.0254
P = json.load(open(os.path.join(HERE, 'plan.json')))
H, EXT_T = P['H'], P['EXT_T']
random.seed(3177)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
EXPORT = '--export' in argv            # bake textures + write app/assets/exterior.glb for the dashboard
VIEWS = [v for v in arg('--views', '' if EXPORT else 'front,aerial').split(',') if v]
SAMPLES = int(arg('--samples', '64'))
RES = [int(v) for v in arg('--res', '1600x900').split('x')]
GLB = '--glb' in argv
LEAF_SUB = 2 if EXPORT else 3          # lighter canopies for the real-time dashboard

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ------------------------------------------------------------------ materials
def node_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    return m, nt, bsdf

def set_in(bsdf, key, val):
    if key in bsdf.inputs: bsdf.inputs[key].default_value = val

def plain(name, rgb, rough=.6, metal=0.0, alpha=None):
    m, nt, b = node_mat(name)
    set_in(b, 'Base Color', (*rgb, 1)); set_in(b, 'Roughness', rough); set_in(b, 'Metallic', metal)
    return m

def wall_coords(nt):
    """Object coords remapped so horizontal texture runs along either wall axis: (x + y, z)."""
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0]); nt.links.new(sep.outputs[0], add.inputs[0]); nt.links.new(sep.outputs[1], add.inputs[1])
    nt.links.new(add.outputs[0], comb.inputs[0]); nt.links.new(sep.outputs[2], comb.inputs[1])
    return comb.outputs[0]

def brick_mat(name, c1, c2, mortar, bw=.215, rh=.075, mortar_size=.01, rough=.85, bump=.4):
    m, nt, b = node_mat(name)
    vec = wall_coords(nt)
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = mortar_size
    br.inputs['Brick Width'].default_value = bw; br.inputs['Row Height'].default_value = rh
    br.inputs['Color1'].default_value = (*c1, 1); br.inputs['Color2'].default_value = (*c2, 1); br.inputs['Mortar'].default_value = (*mortar, 1)
    br.offset = .5
    nt.links.new(vec, br.inputs['Vector'])
    noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 40
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = .25
    nt.links.new(br.outputs['Color'], mix.inputs['A']); nt.links.new(noise.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1
    nt.links.new(br.outputs['Fac'], inv.inputs[1]); nt.links.new(inv.outputs[0], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    set_in(b, 'Roughness', rough)
    return m

def noisy(name, rgb, rgb2, scale=8, rough=.9, bump=.15, coord='Object'):
    m, nt, b = node_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 8
    nt.links.new(tc.outputs[coord], n.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*rgb, 1); ramp.color_ramp.elements[1].color = (*rgb2, 1)
    nt.links.new(n.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
    nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    set_in(b, 'Roughness', rough)
    return m

def glass_mat():
    m, nt, b = node_mat('Glass')
    set_in(b, 'Base Color', (.75, .82, .88, 1)); set_in(b, 'Roughness', .02); set_in(b, 'IOR', 1.45)
    set_in(b, 'Transmission Weight', 1.0); set_in(b, 'Transmission', 1.0)
    return m

MAT = {
    'brick': brick_mat('Brick', (.47, .27, .19), (.56, .35, .24), (.72, .69, .63)),
    'stone': brick_mat('Stone base', (.62, .57, .5), (.55, .5, .44), (.7, .67, .62), bw=.4, rh=.2, mortar_size=.015),
    'shingle': brick_mat('Shingles', (.16, .17, .18), (.21, .22, .23), (.09, .09, .1), bw=.33, rh=.14, mortar_size=.006, rough=.95, bump=.6),
    'trim': plain('Trim', (.93, .92, .89), .45),
    'drywall': plain('Drywall', (.88, .86, .82), .9),
    'glass': glass_mat(),
    'door': plain('Front door', (.22, .13, .08), .45),
    'garage_door': brick_mat('Garage door', (.9, .89, .86), (.9, .89, .86), (.78, .77, .74), bw=4.9, rh=.53, mortar_size=.004, rough=.5, bump=.6),
    'wood': noisy('Wood floor', (.42, .28, .17), (.55, .38, .24), scale=3),
    'tile': noisy('Tile', (.78, .75, .7), (.85, .82, .77), scale=2),
    'carpet': noisy('Carpet', (.66, .62, .56), (.72, .68, .62), scale=60),
    'concrete': noisy('Concrete', (.62, .61, .58), (.72, .71, .68), scale=3, rough=.8),
    'drive': noisy('Drive', (.72, .71, .68), (.8, .79, .76), scale=2.5, rough=.85),
    'road': noisy('Road', (.6, .58, .55), (.7, .68, .64), scale=1.5, rough=.95),
    'grass': noisy('Lawn', (.17, .27, .07), (.3, .38, .12), scale=1.2, rough=1, bump=.3),
    'pasture': noisy('Pasture', (.32, .34, .16), (.46, .44, .24), scale=.4, rough=1, bump=.3),
    'fence': brick_mat('Fence boards', (.38, .27, .18), (.44, .32, .21), (.2, .14, .09), bw=.003, rh=10, mortar_size=.004),
    'post': plain('Fence post', (.3, .22, .15), .8),
    'metal_wall': plain('Metal wall', (.86, .86, .83), .4, .3),
    'metal_roof': plain('Metal roof', (.9, .9, .88), .3, .5),
    'leaf': noisy('Leaves', (.12, .22, .05), (.24, .34, .1), scale=6, rough=.8, bump=.5),
    'bark': plain('Bark', (.23, .17, .12), .95),
    'black': plain('Black', (.03, .03, .03), .4),
}
FLOOR = {'wood': 'wood', 'tile': 'tile', 'carpet': 'carpet', 'concrete': 'concrete', 'porch': 'concrete', 'drive': 'drive'}

# ------------------------------------------------------------------ geometry builder (one mesh per material per group)
class Builder:
    def __init__(self): self.bm = {}
    def get(self, key):
        if key not in self.bm: self.bm[key] = bmesh.new()
        return self.bm[key]
    def box_pts(self, key, pts):  # 8 points: bottom 4 (ccw) then top 4
        bm = self.get(key); v = [bm.verts.new(p) for p in pts]
        for f in [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]:
            try: bm.faces.new([v[i] for i in f])
            except ValueError: pass
    def box(self, key, cx, cy, z0, w, d, h, rot=0.0):
        c, s = math.cos(rot), math.sin(rot)
        corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
        pts = [((cx + x * c - y * s) * S, (cy + x * s + y * c) * S, z * S) for z in (z0, z0 + h) for (x, y) in corners]
        self.box_pts(key, pts)
    def poly(self, key, pts, z):
        bm = self.get(key); v = [bm.verts.new((x * S, y * S, z * S)) for x, y in pts]
        try: bm.faces.new(v)
        except ValueError: pass
    def finish(self, name, collection):
        for key, bm in self.bm.items():
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            me = bpy.data.meshes.new(f'{name}_{key}'); bm.to_mesh(me); bm.free()
            me.materials.append(MAT[key])
            ob = bpy.data.objects.new(f'{name}_{key}', me); collection.objects.link(ob)
        self.bm = {}

def coll(name):
    c = bpy.data.collections.new(name); scene.collection.children.link(c); return c

def point_in_poly(x, y, poly):
    inside = False; j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: inside = not inside
        j = i
    return inside

# ------------------------------------------------------------------ walls with openings
B = Builder()
C_HOUSE = coll('House')

def wall_piece(w, s0, s1, z0, z1, off0, off1, key):
    ax, ay = w['a']; bx, by = w['b']; L = w['L']; dx, dy = (bx - ax) / L, (by - ay) / L; nx, ny = -dy, dx
    def p(s, o, z): return ((ax + dx * s + nx * o) * S, (ay + dy * s + ny * o) * S, z * S)
    B.box_pts(key, [p(s0, off0, z0), p(s1, off0, z0), p(s1, off1, z0), p(s0, off1, z0),
                    p(s0, off0, z1), p(s1, off0, z1), p(s1, off1, z1), p(s0, off1, z1)])

def layers_for(w):
    """[(off0, off1, material)] across the wall thickness. Exterior walls: brick outside, drywall inside."""
    t = w['t']
    if not w['ext']: return [(-t / 2, t / 2, 'drywall')]
    ax, ay = w['a']; bx, by = w['b']; L = w['L']; nx, ny = -(by - ay) / L, (bx - ax) / L
    mx, my = (ax + bx) / 2, (ay + by) / 2
    out = 1 if not point_in_poly(mx + nx * 12, my + ny * 12, P['FOOTPRINT']) else -1
    edge = t / 2 * out
    return [(min(0, edge), max(0, edge), 'brick'), (min(0, -edge), max(0, -edge), 'drywall')]

for w in P['walls']:
    L = w['L']; ops = w['openings']
    for (o0, o1, key) in layers_for(w):
        ext = EXT_T if key == 'brick' else 0   # brick skin runs past the centre-line so outside corners close
        cuts = [(-ext, -ext)] + [(o['s0'], o['s1']) for o in ops] + [(L + ext, L + ext)]
        for (a0, a1), (b0, b1) in zip(cuts, cuts[1:]):
            if b0 - a1 > .1: wall_piece(w, a1, b0, 0, H, o0, o1, key)
        for o in ops:
            if o['z0'] > 0: wall_piece(w, o['s0'], o['s1'], 0, o['z0'], o0, o1, key)
            if o['z1'] < H: wall_piece(w, o['s0'], o['s1'], o['z1'], H, o0, o1, key)
    # window glass, frames and sills; doors
    ax, ay = w['a']; bx, by = w['b']; dx, dy = (bx - ax) / L, (by - ay) / L
    rot = math.atan2(dy, dx)
    for o in ops:
        sm = (o['s0'] + o['s1']) / 2; cx, cy = ax + dx * sm, ay + dy * sm; wd = o['s1'] - o['s0']
        if o['kind'] == 'window':
            B.box('glass', cx, cy, o['z0'], wd, .5, o['z1'] - o['z0'], rot)
            for zz in (o['z0'] - 1, o['z1']):
                B.box('trim', cx, cy, zz, wd + 4, w['t'] + 2, 2, rot)
            for ss in (o['s0'], o['s1']):
                B.box('trim', ax + dx * ss, ay + dy * ss, o['z0'], 2, w['t'] + 1, o['z1'] - o['z0'], rot)
            B.box('trim', cx, cy, (o['z0'] + o['z1']) / 2 - .75, wd, 1.2, 1.5, rot)   # meeting rail
            if w['ext']: B.box('stone', cx, cy, o['z0'] - 3, wd + 6, w['t'] + 3, 2.5, rot)  # brick rowlock sill
        elif o['kind'] == 'garage':
            B.box('garage_door', cx, cy, 0, wd, 2, o['z1'], rot)
            B.box('trim', cx, cy, o['z1'], wd + 6, w['t'] + 1.5, 4, rot)
        elif o['kind'] == 'door' and o.get('ext'):
            B.box('door', cx, cy, 0, wd, 1.75, o['z1'], rot)
            B.box('trim', cx, cy, o['z1'], wd + 6, w['t'] + 1.5, 4, rot)
            # sidelight glass beside the front door
        elif o['kind'] in ('door', 'bifold'):
            B.box('trim', cx, cy, o['z1'], wd + 4, w['t'] + 1, 3, rot)

# floors
for r in P['rooms']:
    key = FLOOR.get(r['floor'], 'wood')
    if r['id'] == 'driveway': continue
    B.poly(key, r['poly'], .3 if r.get('outdoor') else .5)
# slab edge / foundation showing below the brick
B.box('concrete', 228.85, 403.65, -6, 457.7 + 8, 807.3 + 8, 6)

# porch posts on brick plinths + beams (matches the dashboard)
for x, y in [(7, 7), (131, 7), (7, 800), (95, 800)]:
    B.box('trim', x, y, 0, 8, 8, H); B.box('brick', x, y, 0, 14, 14, 30)
B.box('trim', 115.8, 4, H - 10, 231.7, 8, 10); B.box('trim', 93.4, 803, H - 10, 186.9, 8, 10)
B.finish('house', C_HOUSE)

# ------------------------------------------------------------------ hip roof
def roof():
    oh = 18; b = P['BOUNDS']; x0, x1, y0, y1 = b['x0'] - oh, b['x1'] + oh, b['y0'] - oh, b['y1'] + oh
    pitch = 6 / 12; half = (x1 - x0) / 2; rise = half * pitch; z0 = H + 2; zr = z0 + rise; cx = (x0 + x1) / 2
    V = {'a': (x0, y0, z0), 'b': (x1, y0, z0), 'c': (x1, y1, z0), 'd': (x0, y1, z0), 'r0': (cx, y0 + half, zr), 'r1': (cx, y1 - half, zr)}
    bm = bmesh.new(); vv = {k: bm.verts.new(Vector(p) * S) for k, p in V.items()}
    for f in [('a', 'b', 'r0'), ('b', 'c', 'r1', 'r0'), ('c', 'd', 'r1'), ('d', 'a', 'r0', 'r1')]: bm.faces.new([vv[k] for k in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('roof'); bm.to_mesh(me); bm.free(); me.materials.append(MAT['shingle'])
    ob = bpy.data.objects.new('Roof', me); C_ROOF.objects.link(ob)
    sol = ob.modifiers.new('thickness', 'SOLIDIFY'); sol.thickness = .05
    # fascia + soffit
    fh = 7
    for (cxx, cyy, w_, d_) in [((x0 + x1) / 2, y0, x1 - x0, 1.5), ((x0 + x1) / 2, y1, x1 - x0, 1.5), (x0, (y0 + y1) / 2, 1.5, y1 - y0), (x1, (y0 + y1) / 2, 1.5, y1 - y0)]:
        B.box('trim', cxx, cyy, z0 - fh + 1, w_, d_, fh)
    B.poly('trim', [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], H)
    B.finish('roof_trim', C_ROOF)
C_ROOF = coll('Roof')
roof()

# ------------------------------------------------------------------ site
C_SITE = coll('Site')
site = P['site']; R = site['roadY']; RW = site['roadW']; L = site['lot']
B.poly('pasture', [(-6000, -7000), (6500, -7000), (6500, 7500), (-6000, 7500)], -1)
B.poly('grass', [(L['x0'], R), (L['x1'], R), (L['x1'], 1827), (L['x0'], 1827)], -.4)
B.poly('road', [(-6000, R - RW), (6500, R - RW), (6500, R), (-6000, R)], 0)
B.poly('drive', site['drive'], .2)
B.poly('concrete', site['walkToDrive'], .25)
f = site['fence']
for (ax, ay), (bx, by) in zip(f, f[1:]):
    ln = math.hypot(bx - ax, by - ay); rot = math.atan2(by - ay, bx - ax)
    B.box('fence', (ax + bx) / 2, (ay + by) / 2, 2, ln, 1, 70, rot)
    n = max(1, int(ln // 96))
    for i in range(n + 1):
        t = i / n; B.box('post', ax + (bx - ax) * t, ay + (by - ay) * t, 0, 4, 4, 74, rot)
    for zz in (12, 60): B.box('post', (ax + bx) / 2, (ay + by) / 2, zz, ln, 3.5, 3.5, rot)
def shop(x0, y0, x1, y1, door):
    w, d = x1 - x0, y1 - y0; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; wall_h, rise = 144, 30
    B.box('metal_wall', cx, cy, 0, w, d, wall_h)
    along_x = w >= d; span = d if along_x else w; ln = (w if along_x else d) + 12
    bm = B.get('metal_roof')
    if along_x:
        pts = [(x0 - 6, y0 - 6, wall_h), (x1 + 6, y0 - 6, wall_h), (x1 + 6, cy, wall_h + rise), (x0 - 6, cy, wall_h + rise), (x1 + 6, y1 + 6, wall_h), (x0 - 6, y1 + 6, wall_h)]
        faces = [(0, 1, 2, 3), (3, 2, 4, 5)]; gab = [((x0, y0, wall_h), (x0, y1, wall_h), (x0, cy, wall_h + rise)), ((x1, y0, wall_h), (x1, y1, wall_h), (x1, cy, wall_h + rise))]
    else:
        pts = [(x0 - 6, y0 - 6, wall_h), (cx, y0 - 6, wall_h + rise), (cx, y1 + 6, wall_h + rise), (x0 - 6, y1 + 6, wall_h), (x1 + 6, y0 - 6, wall_h), (x1 + 6, y1 + 6, wall_h)]
        faces = [(0, 1, 2, 3), (1, 4, 5, 2)]; gab = [((x0, y0, wall_h), (x1, y0, wall_h), (cx, y0, wall_h + rise)), ((x0, y1, wall_h), (x1, y1, wall_h), (cx, y1, wall_h + rise))]
    v = [bm.verts.new(Vector(p) * S) for p in pts]
    for fc in faces: bm.faces.new([v[i] for i in fc])
    gb = B.get('metal_wall')
    for tri in gab: gb.faces.new([gb.verts.new(Vector(p) * S) for p in tri])
    if door:
        B.box('garage_door', cx, y0 - .5, 0, 120, 1, 120); B.box('door', x0 + 50, y0 - .5, 0, 36, 1, 80)
s = site['shop']; shop(s['x0'], s['y0'], s['x1'], s['y1'], True)
for (x, y, w, d) in site['shops']: shop(x - w / 2, y - d / 2, x + w / 2, y + d / 2, False)
# neighbours: brick boxes with hip roofs
for (x, y, w, d) in site['neighbours']:
    B.box('brick', x, y, 0, w, d, 100)
    bm = B.get('shingle'); oh = 16; x0, x1, y0, y1 = x - w / 2 - oh, x + w / 2 + oh, y - d / 2 - oh, y + d / 2 + oh
    half = (x1 - x0) / 2; zr = 100 + half * .5
    V = [Vector(p) * S for p in [(x0, y0, 100), (x1, y0, 100), (x1, y1, 100), (x0, y1, 100), (x, y0 + half, zr), (x, y1 - half, zr)]]
    vv = [bm.verts.new(p) for p in V]
    for fc in [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5)]: bm.faces.new([vv[i] for i in fc])
# fire pit, mailbox
fx, fy = site['firepit']
for i in range(14):
    a = i / 14 * math.tau; B.box('stone', fx + math.cos(a) * 24, fy + math.sin(a) * 24, 0, 11, 7, 12, a + math.pi / 2)
B.box('post', 600, R + 24, 0, 4, 4, 42); B.box('black', 600, R + 24, 42, 7, 19, 8)
B.finish('site', C_SITE)

# trees & shrubs: clustered, displaced icospheres for canopies
def canopy(name, x, y, z, r, coll_):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=LEAF_SUB, radius=r * S, location=(x * S, y * S, z * S))
    ob = bpy.context.active_object; ob.name = name
    for c in ob.users_collection: c.objects.unlink(ob)
    coll_.objects.link(ob)
    tex = bpy.data.textures.new(name + '_tex', 'CLOUDS'); tex.noise_scale = .35
    dm = ob.modifiers.new('lumps', 'DISPLACE'); dm.texture = tex; dm.strength = r * S * .35
    ob.data.materials.append(MAT['leaf']); ob.scale.z = .85
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def tree(x, y, h, r, c, clumps=6):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=5 * S * (h / 250), depth=h * .5 * S, location=(x * S, y * S, h * .25 * S))
    t = bpy.context.active_object; [cc.objects.unlink(t) for cc in t.users_collection]; c.objects.link(t); t.data.materials.append(MAT['bark'])
    for i in range(clumps):
        a = random.uniform(0, math.tau); d = random.uniform(.15, .45) * r
        canopy('canopy', x + math.cos(a) * d, y + math.sin(a) * d, h * random.uniform(.55, .85), r * random.uniform(.38, .55), c)
for (x, y, h, r) in site['trees']: tree(x, y, h, r, C_SITE)
for i, x in enumerate(range(-4000, 6000, 300)): tree(x + random.uniform(-80, 80), L['y1'] + 150 + random.uniform(0, 200), random.uniform(380, 520), random.uniform(130, 190), C_SITE, 4 if EXPORT else 6)
for x in range(240, 452, 30): canopy('shrub', x, -16, 12, 16, C_SITE)
for y in range(120, 460, 40): canopy('shrub', -16, y, 12, 16, C_SITE)
for x in range(12, 130, 30): canopy('shrub', x, -16, 12, 15, C_SITE)

# ------------------------------------------------------------------ furniture (blender/furniture.py, layout from app/src/plan/furniture.js)
sys.path.insert(0, HERE)
import furniture
C_FURN = coll('Furniture')
furniture.build_all(P, C_FURN)

# ------------------------------------------------------------------ lighting: sky + sun (late afternoon, front faces west = plan -y)
world = bpy.data.worlds.new('Sky'); scene.world = world; world.use_nodes = True
wn = world.node_tree; bg = wn.nodes['Background']
sky = wn.nodes.new('ShaderNodeTexSky')
for t in ('NISHITA', 'MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'HOSEK_WILKIE', 'PREETHAM'):
    try: sky.sky_type = t; break
    except TypeError: continue
SUN_EL, SUN_AZ = math.radians(32), math.radians(-115)   # azimuth in plan: from -y, swung toward -x
for attr, val in (('sun_elevation', SUN_EL), ('sun_rotation', SUN_AZ + math.pi / 2), ('sun_disc', False)):
    if hasattr(sky, attr): setattr(sky, attr, val)
wn.links.new(sky.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = .35
sun_dir = Vector((math.cos(SUN_EL) * math.cos(SUN_AZ), math.cos(SUN_EL) * math.sin(SUN_AZ), math.sin(SUN_EL)))
sd = bpy.data.lights.new('Sun', 'SUN'); sd.energy = 4.5; sd.angle = math.radians(1.2); sd.color = (1, .95, .87)
sun = bpy.data.objects.new('Sun', sd); scene.collection.objects.link(sun)
sun.rotation_euler = (-sun_dir).to_track_quat('-Z', 'Y').to_euler()

# ------------------------------------------------------------------ render setup
scene.render.engine = 'CYCLES'
cy = scene.cycles; cy.samples = SAMPLES; cy.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for dt in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
        try:
            prefs.compute_device_type = dt; prefs.get_devices()
            if any(d.type == dt for d in prefs.devices):
                for d in prefs.devices: d.use = True
                cy.device = 'GPU'; break
        except TypeError: continue
except Exception as e: print('GPU setup skipped:', e)
print('Cycles device:', cy.device)
scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.image_settings.file_format = 'PNG'
try: scene.view_settings.view_transform = 'AgX'
except TypeError: pass
for look in ('AgX - Punchy', 'AgX - Medium High Contrast', 'AgX - Base Contrast'):
    try: scene.view_settings.look = look; break
    except TypeError: continue
scene.view_settings.exposure = -1.1

cam_d = bpy.data.cameras.new('Cam'); cam_d.lens = 30; cam_d.clip_end = 2000
cam = bpy.data.objects.new('Camera', cam_d); scene.collection.objects.link(cam); scene.camera = cam
CAMS = {   # (camera position, look-at) in plan inches
    'front': ((-420, -900, 170), (230, 250, 90)),
    'garage': ((1050, -420, 150), (330, 180, 80)),
    'aerial': ((-900, -1500, 1500), (260, 700, 0)),
    'back': ((900, 1700, 260), (230, 500, 80)),
    'top': ((228, 400, 4200), (228, 401, 0)),
    # interior views render with the roof hidden (no ceilings are modelled)
    'in_top': ((228, 380, 1250), (228, 404, 0)),
    'in_living': ((230, 420, 300), (70, 620, 10)),
    'in_kitchen': ((210, 470, 260), (60, 280, 20)),
    'in_primary': ((420, 580, 280), (250, 730, 10)),
    'in_baths': ((300, 640, 300), (410, 760, 10)),
    'in_garage': ((480, 260, 260), (320, 110, 20)),
    'in_retreat': ((250, 420, 260), (400, 290, 20)),
}
out_dir = os.path.join(HERE, 'renders'); os.makedirs(out_dir, exist_ok=True)
for v in VIEWS:
    pos, tgt = CAMS[v]
    for o in C_ROOF.objects: o.hide_render = v.startswith('in_')
    cam_d.lens = 24 if v.startswith('in_') and v != 'in_top' else 30
    cam.location = Vector(pos) * S
    cam.rotation_euler = (Vector(tgt) * S - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out_dir, f'{v}.png')
    bpy.ops.render.render(write_still=True)
    print('Rendered', scene.render.filepath)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'gunsmoke.blend'))
if GLB:
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'gunsmoke.glb'), export_format='GLB', export_apply=True)
if EXPORT:
    sys.path.insert(0, HERE)
    import dashboard_export
    dashboard_export.run(globals())
print('done')
