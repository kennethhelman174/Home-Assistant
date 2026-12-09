"""Detailed furniture models for 3177 Gunsmoke, placed from plan.json["furniture"].

Each piece is modelled in local plan inches with its FRONT facing -y and its origin at the floor centre,
then parented to an Empty at (x, y) turned r degrees about Z (plan CCW) — the same convention as
app/src/plan/furniture.js, so the dashboard and Blender agree.
"""
import bpy, bmesh, math
from mathutils import Vector, Matrix

S = 0.0254
_MATS = {}


def mat(name, rgb, rough=.6, metal=0., alpha=1., emit=None, transmission=0.):
    key = name
    if key in _MATS: return _MATS[key]
    m = bpy.data.materials.new('F_' + name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if transmission:
        for k in ('Transmission Weight', 'Transmission'):
            if k in b.inputs: b.inputs[k].default_value = transmission
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except AttributeError: m.blend_method = 'BLEND'
    if emit:
        for k in ('Emission Color', 'Emission'):
            if k in b.inputs: b.inputs[k].default_value = (*emit, 1)
        if 'Emission Strength' in b.inputs: b.inputs['Emission Strength'].default_value = 2
    _MATS[key] = m; return m


def hexrgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92) if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)   # sRGB -> linear


def palette():
    return dict(
        woodD=mat('wood_dark', (.10, .055, .03), .45), woodM=mat('wood_mid', (.28, .16, .08), .5), woodL=mat('wood_light', (.55, .4, .25), .5),
        fabric=mat('fabric_grey', (.2, .21, .22), .95), fabric2=mat('fabric_oat', (.55, .5, .42), .95), linen=mat('linen', (.85, .84, .8), .95),
        accent=mat('fabric_blue', (.09, .16, .27), .9), cabinet=mat('cabinet_white', (.86, .86, .84), .4), cabinetD=mat('cabinet_navy', (.06, .09, .15), .4),
        quartz=mat('quartz', (.9, .89, .87), .15), steel=mat('steel', (.75, .76, .77), .25, 1.), chrome=mat('chrome', (.9, .9, .9), .08, 1.),
        black=mat('black', (.02, .02, .02), .35), blackglass=mat('black_glass', (.01, .01, .012), .05), porcelain=mat('porcelain', (.92, .92, .9), .08),
        mirror=mat('mirror', (.95, .95, .95), .01, 1.), glass=mat('glass', (.8, .88, .9), .02, 0., .25), white=mat('white', (.9, .9, .88), .45),
        leaf=mat('plant_leaf', (.05, .16, .04), .7), pot=mat('terracotta', (.45, .2, .11), .8), soil=mat('soil', (.06, .04, .03), 1.),
        tire=mat('tire', (.02, .02, .02), .9), rubber=mat('rubber', (.03, .03, .03), .7), lamp=mat('lamp_shade', (.9, .86, .76), .9, emit=None),
        stone=mat('fireplace_stone', (.42, .39, .35), .9), headlight=mat('headlight', (.9, .9, .85), .1, emit=(1, .97, .9)), taillight=mat('taillight', (.5, .02, .02), .2),
        tile=mat('shower_tile', (.8, .79, .76), .2), screen=mat('tv_screen', (.01, .012, .018), .05), pegboard=mat('pegboard', (.45, .33, .2), .9),
        wicker=mat('wicker', (.12, .09, .07), .8), cushion=mat('outdoor_cushion', (.7, .66, .58), .95), red=mat('red_box', (.5, .08, .05), .6), blue=mat('blue_box', (.08, .2, .45), .6),
    )


class Piece:
    """Builds the parts of one furniture piece under an Empty."""
    def __init__(self, coll, name, x, y, r):
        self.coll = coll
        self.root = bpy.data.objects.new(name, None); coll.objects.link(self.root)
        self.root.location = (x * S, y * S, 0); self.root.rotation_euler = (0, 0, math.radians(r))
        self.n = 0

    def _ob(self, me, m, loc, rot=(0, 0, 0), bevel=0.):
        self.n += 1
        ob = bpy.data.objects.new(f'{self.root.name}_{self.n}', me); self.coll.objects.link(ob)
        ob.parent = self.root; ob.location = Vector(loc) * S; ob.rotation_euler = [math.radians(a) for a in rot]
        me.materials.append(m)
        if bevel > 0:
            bv = ob.modifiers.new('bevel', 'BEVEL'); bv.width = bevel * S; bv.segments = 1; bv.harden_normals = False; bv.limit_method = 'ANGLE'
        return ob

    def box(self, w, d, h, x, y, z0, m, bevel=0., rot=(0, 0, 0), smooth=False):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w * S, d * S, h * S), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(0, 0, h * S / 2), verts=bm.verts)
        me = bpy.data.meshes.new('box'); bm.to_mesh(me); bm.free()
        if smooth:
            for p in me.polygons: p.use_smooth = True
        return self._ob(me, m, (x, y, z0), rot, bevel)

    def cyl(self, r, h, x, y, z0, m, r2=None, seg=16, rot=(0, 0, 0), bevel=0.):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r * S, radius2=(r if r2 is None else r2) * S, depth=h * S)
        bmesh.ops.translate(bm, vec=(0, 0, h * S / 2), verts=bm.verts)
        me = bpy.data.meshes.new('cyl'); bm.to_mesh(me); bm.free()
        for p in me.polygons:
            if abs(p.normal.z) < .9: p.use_smooth = True
        return self._ob(me, m, (x, y, z0), rot, bevel)

    def ball(self, rx, ry, rz, x, y, z, m, sub=2):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        bmesh.ops.scale(bm, vec=(rx * S, ry * S, rz * S), verts=bm.verts)
        me = bpy.data.meshes.new('ball'); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
        return self._ob(me, m, (x, y, z))

    def prism(self, poly, h, z0, m, bevel=0.):
        """Extrude a polygon given in WORLD plan inches (used for built-ins with origin 0,0)."""
        bm = bmesh.new(); vs = [bm.verts.new((x * S, y * S, 0)) for x, y in poly]; f = bm.faces.new(vs)
        if f.normal.z < 0: f.normal_flip()
        ext = bmesh.ops.extrude_face_region(bm, geom=[f]); top = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, vec=(0, 0, h * S), verts=top); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('prism'); bm.to_mesh(me); bm.free()
        return self._ob(me, m, (0, 0, z0), bevel=bevel)


# ------------------------------------------------------------------ helpers
def legs(p, w, d, h, m, t=1.75, inset=2., z0=0):
    for sx in (-1, 1):
        for sy in (-1, 1): p.box(t, t, h, sx * (w / 2 - inset), sy * (d / 2 - inset), z0, m, .15)

def drawers(p, w, h0, h1, rows, cols, y, P, m, knob='chrome'):
    gw, gh = w / cols, (h1 - h0) / rows
    for i in range(cols):
        for j in range(rows):
            cx = -w / 2 + gw * (i + .5); cz = h0 + gh * j
            p.box(gw - .5, .75, gh - .5, cx, y, cz + .25, m, .2)
            p.box(4 if gw > 14 else .9, .8, .9, cx, y - .7, cz + gh / 2 - .2, P[knob], .1)

def doors(p, w, z0, h, y, P, m, n=None, handle='v'):
    n = n or max(1, round(w / 18)); gw = w / n
    for i in range(n):
        cx = -w / 2 + gw * (i + .5)
        p.box(gw - .4, .75, h, cx, y, z0, m, .25)
        p.box(gw - 4, .3, h - 4, cx, y - .45, z0 + 2, m, .4)              # shaker panel line
        hx = cx + (gw / 2 - 2) * (1 if i % 2 == 0 else -1)
        if handle == 'v': p.box(.5, .8, 5, hx, y - .8, z0 + h - 8, P['chrome'], .1)
        else: p.box(5, .8, .5, cx, y - .8, z0 + h - 3, P['chrome'], .1)

def sofa(p, P, w, fab, n=None):
    n = n or (3 if w > 70 else 2 if w > 40 else 1)
    legs(p, w - 4, 32, 4, P['woodD'], 1.5, 2)
    p.box(w, 34, 9, 0, 0, 4, fab, 1.)                                    # frame
    p.box(w, 7, 22, 0, 14, 4, fab, 1.5)                                  # back frame
    for s in (-1, 1): p.box(7, 34, 20, s * (w / 2 - 3.5), 0, 4, fab, 2.)  # arms
    cw = (w - 14) / n
    for i in range(n):
        cx = -w / 2 + 7 + cw * (i + .5)
        p.box(cw - .5, 27, 6, cx, -3, 13, fab, 2.)                       # seat cushion
        p.box(cw - .5, 7, 16, cx, 8.5, 17, fab, 2.5, rot=(-10, 0, 0))    # back cushion
    for s in (-1, 1): p.box(15, 4.5, 15, s * (w / 2 - 15), 4, 19, P['accent'] if s > 0 else P['fabric2'], 2., rot=(-15, 0, s * 12))

def chair(p, P, seat, frame):
    legs(p, 17, 17, 17, frame, 1.4, 1.2)
    p.box(18, 18, 1.5, 0, 0, 17, frame, .3); p.box(16.5, 16, 2, 0, -.5, 18.5, seat, .8)
    for s in (-1, 1): p.box(1.4, 1.4, 20, s * 8.3, 8.3, 18.5, frame, .2)
    p.box(18, 1.4, 4, 0, 8.3, 34.5, frame, .3); p.box(15, 1.2, 11, 0, 8.6, 22, seat, .6)

def lamp(p, P, x, y, z):
    p.cyl(3, 1, x, y, z, P['chrome']); p.cyl(.4, 11, x, y, z + 1, P['chrome']); p.cyl(6, 8, x, y, z + 10, P['lamp'], r2=4.5)

def shelves(p, P, w, d, clothes):
    for s in (-1, 1): p.box(.75, d, 84, s * (w / 2 - .4), 0, 0, P['white'])
    zs = (72, 84) if clothes else (12, 30, 48, 66, 84)
    for z in zs: p.box(w, d, .75, 0, 0, z - .75, P['white'], .1)
    if clothes:
        p.cyl(.6, w - 2, 0, 0, 0, P['chrome'], rot=(0, 90, 0)).location = Vector((-(w / 2 - 1), 0, 66)) * S
        cols = [P['fabric'], P['linen'], P['accent'], P['fabric2'], P['woodL'], P['black'], P['red']]
        x = -w / 2 + 3; i = 0
        while x < w / 2 - 3:
            p.box(1.6, d - 3, 30 + (i * 7) % 12, x, 0, 64 - 30 - (i * 7) % 12, cols[i % len(cols)], .4); x += 2.4 + (i % 3) * .6; i += 1
        for i in range(int(w // 14)): p.box(11, d - 4, 6, -w / 2 + 8 + i * 14, 0, 72, cols[(i + 2) % len(cols)], .5)
    else:
        for i, z in enumerate((12, 30, 48)):
            for k in range(int(w // 16)): p.box(9, d - 4, 7 + (k % 2) * 3, -w / 2 + 8 + k * 16, 0, z, [P['red'], P['blue'], P['woodL'], P['white']][(i + k) % 4], .3)


# ------------------------------------------------------------------ pieces
def build(P, p, f, data):
    t = f['t']; w = f.get('w'); d = f.get('d')
    if t == 'sofa': sofa(p, P, w, P['fabric'])
    elif t == 'armchair': sofa(p, P, 34, P['fabric2'], 1)
    elif t == 'coffee_table':
        p.box(w, d, 1.5, 0, 0, 15.5, P['woodD'], .3); p.box(w - 6, d - 6, .75, 0, 0, 5, P['woodD'], .2); legs(p, w, d, 15.5, P['woodD'], 1.75, 2)
        p.box(8, 5, 2, -w / 4, 0, 17, P['fabric2'], .3); p.cyl(2.2, 7, w / 4, 0, 17, P['white'], r2=1.2)
    elif t == 'plant':
        p.cyl(6, 12, 0, 0, 0, P['pot'], r2=7.5); p.cyl(7, .5, 0, 0, 11.4, P['soil'])
        for i in range(7):
            a = i / 7 * math.tau; p.ball(6, 6, 9, math.cos(a) * 4, math.sin(a) * 4, 22 + (i % 3) * 5, P['leaf'])
        p.ball(7, 7, 10, 0, 0, 34, P['leaf'])
    elif t == 'round_table':
        p.cyl(d / 2, 1.5, 0, 0, 28.5, P['woodM'], seg=48, bevel=.3); p.cyl(2.5, 26, 0, 0, 1.5, P['black']); p.cyl(10, 1.5, 0, 0, 0, P['black'], r2=8)
        p.cyl(3, 6, 0, 0, 30, P['white'], r2=2); p.ball(4, 4, 3, 0, 0, 37, P['leaf'])
    elif t == 'chair': chair(p, P, P['fabric2'], P['woodD'])
    elif t == 'stool':
        p.cyl(7.5, 2.5, 0, 0, 26, P['fabric'], bevel=.5); p.cyl(1.2, 24, 0, 0, 2, P['steel']); p.cyl(8, 2, 0, 0, 0, P['steel'], r2=7)
        p.cyl(6, .6, 0, 0, 10, P['steel'])
    elif t == 'cabinets':
        gap = f.get('gap')
        segs = [(-w / 2, w / 2)]
        if gap:
            g0, gw = gap[0] - gap[1] / 2, gap[1]
            segs = [(-w / 2, g0), (g0 + gw, w / 2)]
        for a, b in segs:
            ww, cx = b - a, (a + b) / 2
            if ww < 2: continue
            p.box(ww, 22, 30.5, cx, 1, 4, P['cabinet']); p.box(ww, 20, 4, cx, 2, 0, P['black'])
            p.box(ww + .5, 25.5, 1.5, cx, -.5, 34.5, P['quartz'], .2)
            drawers(p, ww, 28, 34, 1, max(1, round(ww / 18)), -10.5, P, P['cabinet'])
            doors(p, ww, 5, 22.5, -10.5, P, P['cabinet'])
        p.box(w, .75, 18, 0, 12, 36, P['tile'])                       # backsplash
    elif t == 'uppers':
        p.box(w, 13, 30, 0, 0, 54, P['cabinet'], .2); doors(p, w, 54.5, 29, -6.8, P, P['cabinet'], handle='h')
        p.box(w + 1, 14, 2, 0, -.5, 84, P['cabinet'], .2)
    elif t == 'range':
        p.box(30, 25, 35.5, 0, 0, 0, P['steel'], .3); p.box(29, 23, .5, 0, -.5, 35.5, P['blackglass'], .2)
        for sx in (-7, 7):
            for sy in (-5, 5): p.cyl(4, .15, sx, sy, 36, P['black'])
        p.box(30, 2, 6, 0, 11.5, 36, P['steel'], .2)
        for k in range(5): p.cyl(.9, 1.2, -10 + k * 5, 10.4, 39, P['black'], rot=(90, 0, 0))
        p.box(24, .5, 13, 0, -12.6, 11, P['blackglass'], .2); p.cyl(.5, 24, -12, -13.8, 30.5, P['chrome'], rot=(0, 90, 0))
    elif t == 'hood':
        p.box(30, 20, 5, 0, 2, 62, P['steel'], .3); p.box(30, 20, 1, 0, 2, 61, P['steel'])
        p.cyl(9, 8, 0, 6, 67, P['steel'], r2=5, seg=4, rot=(0, 0, 45)); p.box(10, 10, 21, 0, 7, 75, P['steel'], .2)
    elif t == 'fridge':
        p.box(35, 30, 70, 0, 0, 0, P['steel'], .5)
        for s in (-1, 1):
            p.box(17.3, 1, 42, s * 8.8, -15.4, 27, P['steel'], .3); p.box(.8, 1.6, 30, -s * 1.5, -16.4, 32, P['chrome'], .2)
        p.box(35, 1, 24, 0, -15.4, 2, P['steel'], .3); p.box(24, 1.6, .8, 0, -16.4, 22, P['chrome'], .2)
    elif t == 'island':
        isl = data['builtins']['island']
        p.prism(isl, 30.5, 4, P['cabinetD']); p.prism(isl, 4, 0, P['black'])
        top = p.prism(isl, 1.5, 34.5, P['quartz'], .2)
        p.box(24, 14, .4, 70, 342, 35.8, P['steel'], .2)                                  # sink (built-ins use world coords)
        p.cyl(.6, 13, 70, 351, 36, P['chrome']); p.cyl(.5, 8, 70, 351, 48.5, P['chrome'], rot=(90, 0, 0)).location = Vector((70, 351, 48.6)) * S
        for k in range(3): p.ball(3.5, 3.5, 3, 95 + k * 6, 305 + k * 3, 37.5, [P['pot'], P['leaf'], P['white']][k])
    elif t == 'shelves': shelves(p, P, w, d, f.get('clothes'))
    elif t == 'dining_table':
        p.box(w, d, 1.75, 0, 0, 28.25, P['woodD'], .4); p.box(w - 6, d - 6, 3, 0, 0, 25.25, P['woodD'], .2); legs(p, w, d, 25.25, P['woodD'], 2.5, 3.5)
        p.box(w * .55, 13, .2, 0, 0, 30, P['linen']); p.cyl(3, 8, -8, 0, 30, P['white'], r2=2); p.cyl(3, 6, 8, 0, 30, P['white'], r2=2)
    elif t == 'buffet':
        legs(p, w, 18, 4, P['woodD'], 1.5, 2); p.box(w, 18, 30, 0, 0, 4, P['woodD'], .3); p.box(w + 1, 19, 1.25, 0, 0, 34, P['woodD'], .3)
        doors(p, w, 5, 28, -9.2, P, P['woodD'], n=4)
        lamp(p, P, -w / 2 + 8, 0, 35.25); p.cyl(3, 10, w / 2 - 8, 0, 35.25, P['white'], r2=1.5)
        p.box(30, 1, 22, 0, 8.5, 45, P['woodM'], .3); p.box(26, .3, 18, 0, 7.9, 47, P['fabric2'])  # framed picture
    elif t == 'console':
        p.box(w, 14, 1.5, 0, 0, 30.5, P['woodD'], .3); p.box(w - 4, 12, .75, 0, 0, 8, P['woodD'], .2); legs(p, w, 14, 30.5, P['woodD'], 1.5, 1.5)
        lamp(p, P, -w / 2 + 7, 0, 32); p.box(8, 6, 4, w / 4, 0, 32, P['fabric2'], .5)
        p.cyl(14, .8, 0, 6.5, 42, P['mirror'], seg=40, rot=(90, 0, 0)).location = Vector((0, 6.5, 52)) * S
    elif t in ('washer', 'dryer'):
        p.box(27, 30, 38, 0, 0, 0, P['white'], 1.); p.box(27, 5, 4, 0, 12.5, 38, P['white'], .5)
        for k in range(3): p.cyl(.9, 1, -8 + k * 8, 10, 40, P['black'], rot=(90, 0, 0))
        p.cyl(7.5, .8, 0, -15.2, 20, P['chrome'], seg=32, rot=(90, 0, 0)).location = Vector((0, -15.1, 20)) * S
        p.cyl(6.3, .8, 0, -15.5, 20, P['blackglass'] if t == 'washer' else P['steel'], seg=32, rot=(90, 0, 0)).location = Vector((0, -15.4, 20)) * S
    elif t == 'wall_shelf':
        p.box(w, 12, 1, 0, 0, 60, P['white'], .1)
        for s in (-1, 1): p.box(1, 10, 6, s * (w / 2 - 6), 1, 54, P['white'])
        for k in range(4): p.box(7, 8, 9, -w / 2 + 9 + k * 14, 0, 61, [P['blue'], P['white'], P['woodL'], P['red']][k], .4)
    elif t == 'tv_console':
        legs(p, w, 16, 4, P['black'], 1.2, 2); p.box(w, 16, 18, 0, 0, 4, P['woodD'], .3); doors(p, w, 5, 16, -8.2, P, P['woodD'], n=3, handle='h')
        tw = min(w * .85, 49); th = tw * .5625
        p.box(10, 8, 1, 0, 2, 22, P['black'], .2); p.box(2, 2, 5, 0, 4, 23, P['black'])
        p.box(tw, 1.5, th, 0, 4, 27, P['black'], .2); p.box(tw - 1.2, .2, th - 1.2, 0, 3.2, 27.6, P['screen'])
    elif t == 'tv_wall':
        tw = w; th = w * .5625
        p.box(tw, 1.5, th, 0, 0, 62, P['black'], .2); p.box(tw - 1.2, .2, th - 1.2, 0, -.8, 62.6, P['screen'])
    elif t == 'desk':
        p.box(w, 22, 1.25, 0, 0, 28.75, P['woodL'], .2); legs(p, w, 22, 28.75, P['black'], 1, 1.5)
        p.box(14, 20, 6, w / 2 - 8.5, 0, 22.5, P['woodL'], .2)
        p.box(22, 1, 13, 0, 7, 34, P['black'], .2); p.box(21, .2, 12, 0, 6.4, 34.5, P['screen']); p.box(6, 5, .5, 0, 7, 30, P['black']); p.box(1.5, 1.5, 4, 0, 7.5, 30, P['black'])
        p.box(16, 5, .6, 0, -5, 30, P['black'], .2); lamp(p, P, -w / 2 + 5, 6, 30)
    elif t == 'office_chair':
        for k in range(5):
            a = k / 5 * math.tau; p.box(1.5, 12, 1, math.sin(a) * 6, -math.cos(a) * 6, 2, P['black'], .2, rot=(0, 0, math.degrees(a))); p.ball(1.2, 1.2, 1.2, math.sin(a) * 11.5, -math.cos(a) * 11.5, 1.2, P['black'], 1)
        p.cyl(1, 13, 0, 0, 3, P['chrome']); p.box(19, 19, 3, 0, 0, 16, P['black'], 1.)
        p.box(18, 2.5, 20, 0, 9.5, 20, P['black'], 1., rot=(-8, 0, 0))
        for s in (-1, 1): p.box(1.5, 10, 1.5, s * 10, 1, 24, P['black'], .3)
    elif t == 'tub':
        tub = p.box(w, d, 18, 0, 0, 0, P['porcelain'], 1.5)
        cut = p.box(w - 6, d - 6, 18, 0, 0, 3, P['porcelain'], 3.)
        cut.hide_render = True; cut.hide_viewport = True; cut['cutter'] = True
        bo = tub.modifiers.new('basin', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = cut
        tub.modifiers.move(1, 0)
        p.cyl(.6, 6, 0, d / 2 - 1.5, 18, P['chrome']); p.cyl(.5, 4, 0, d / 2 - 1.5, 23.5, P['chrome'], rot=(90, 0, 0)).location = Vector((0, d / 2 - 1.5, 23.5)) * S
    elif t == 'toilet':
        p.cyl(4.5, 10, 0, -2, 0, P['porcelain'], r2=5.5); p.ball(7.5, 10, 5.5, 0, -4, 12, P['porcelain'])
        p.cyl(7.5, 1, 0, -4, 15.5, P['porcelain'], seg=32); p.box(14.5, 17, 1, 0, -2.5, 16.5, P['porcelain'], 2.)
        p.box(18, 8, 15, 0, 10, 15, P['porcelain'], 1.); p.box(19, 9, 1, 0, 10, 30, P['porcelain'], .5); p.box(2, .8, .6, -6, 5.6, 27, P['chrome'], .1)
    elif t == 'vanity':
        m = P['cabinetD'] if f.get('double') else P['cabinet']
        p.box(w, 20, 4, 0, 1, 0, P['black']); p.box(w, 21, 30, 0, 0, 4, m, .2)
        doors(p, w, 5, 22, -10.6, P, m); drawers(p, w, 27.5, 33.5, 1, max(1, round(w / 20)), -10.6, P, m)
        p.box(w + 1, 22, 1.5, 0, -.5, 34, P['quartz'], .2)
        sinks = (-w / 4, w / 4) if f.get('double') else (0,)
        for sx in sinks:
            p.cyl(8, .3, sx, -2, 35.45, P['porcelain'], seg=32).scale = (1, .7, 1)
            p.cyl(.6, 8, sx, 7.5, 35.5, P['chrome']); p.cyl(.5, 4, sx, 7.5, 42.6, P['chrome'], rot=(90, 0, 0)).location = Vector((sx, 7.5, 42.8)) * S
        p.box(w - 6, 1, 32, 0, 10.5, 42, P['black'], .2); p.box(w - 7.5, .4, 30.5, 0, 9.9, 42.75, P['mirror'])
        p.box(w - 12, 3, 4, 0, 10, 78, P['chrome'], .4)
    elif t == 'bed':
        l = f['l']
        legs(p, w + 2, l + 2, 4, P['woodD'], 2.5, 2.5)
        p.box(w + 2, l + 2, 8, 0, 0, 4, P['woodD'], .5); p.box(w, l, 9, 0, 0, 12, P['linen'], 2.)
        p.box(w + 4, l * .7, 2.5, 0, -l * .15, 20.5, P['fabric2'], 1.); p.box(w + 4, l * .2, 3, 0, -l * .42, 21, P['accent'], 1.)
        for s in (-1, 1): p.box(2, l * .7, 10, s * (w / 2 + 1.5), -l * .15, 12, P['fabric2'], .8)
        p.box(w + 6, 4, 52, 0, l / 2 + 2, 0, P['fabric'], 1.5)
        for s in (-1, 1):
            p.box(w / 2 - 4, 15, 6, s * w / 4, l / 2 - 10, 21, P['linen'], 2.5)
            p.box(w / 2 - 10, 5, 13, s * w / 4, l / 2 - 16, 22, P['accent'] if s > 0 else P['fabric2'], 2., rot=(-20, 0, 0))
    elif t == 'nightstand':
        legs(p, 20, 16, 3, P['woodD'], 1.2, 1.5); p.box(20, 16, 21, 0, 0, 3, P['woodD'], .3); drawers(p, 18, 5, 22, 2, 1, -8.2, P, P['woodD'])
        lamp(p, P, -3, 2, 24); p.box(5, 4, 1.5, 5, -2, 24, P['fabric2'], .3)
    elif t == 'dresser':
        legs(p, w, 19, 3, P['woodD'], 1.5, 1.5); p.box(w, 19, 29, 0, 0, 3, P['woodD'], .3); p.box(w + 1, 20, 1, 0, 0, 32, P['woodD'], .3)
        drawers(p, w - 1, 4, 31, 3, 2 if w > 40 else 1, -9.8, P, P['woodD'])
        p.cyl(3, 9, w / 2 - 7, 0, 33, P['white'], r2=1.5); p.box(10, 7, 3, -w / 2 + 8, 0, 33, P['accent'], .5)
        p.box(w * .6, 1, w * .45, 0, 8.5, 40, P['black'], .3); p.box(w * .6 - 2, .4, w * .45 - 2, 0, 7.9, 41, P['mirror'])
    elif t == 'bench':
        legs(p, w, 16, 14, P['woodD'], 1.5, 1.5); p.box(w, 16, 4, 0, 0, 14, P['fabric2'], 1.5)
    elif t == 'shower':
        p.box(w, d, 3, 0, 0, 0, P['white'], .3)
        p.box(.5, d, 84, w / 2 - .25, 0, 3, P['glass']); p.box(w, .5, 84, 0, d / 2 - .25, 3, P['glass'])
        p.box(.6, d, 84, w / 2 - .3, 0, 3, P['glass'])
        p.box(.75, d, 84, -w / 2 + .4, 0, 0, P['tile']); p.box(w, .75, 84, 0, -d / 2 + .4, 0, P['tile'])
        p.cyl(.5, 8, -w / 2 + 1, 0, 72, P['chrome'], rot=(0, 90, 0)).location = Vector((-w / 2 + 1, 0, 72)) * S
        p.cyl(3, .8, -w / 2 + 8, 0, 70, P['chrome']); p.box(.8, 1.2, 30, w / 2 - .4, d / 2 - 12, 30, P['chrome'], .1)
    elif t == 'car':
        paint = mat('car_' + f['color'], hexrgb(f['color']), .18, .65)
        p.box(70, 180, 16, 0, 0, 9, paint, 4.); p.box(70, 30, 6, 0, -70, 21, paint, 3., rot=(-8, 0, 0))
        p.box(64, 98, 15, 0, 14, 23, P['glass'], 4.); p.box(62, 80, 2.5, 0, 16, 38, paint, 1.5)
        for s in (-1, 1): p.box(3, 92, 15, s * 31.5, 14, 23, paint, 1.)
        p.box(66, 4, 3, 0, -89, 9, P['black'], 1.); p.box(66, 4, 3, 0, 89, 9, P['black'], 1.)
        for s in (-1, 1):
            p.box(12, 1.5, 4, s * 25, -90.5, 17, P['headlight'], .5); p.box(12, 1.5, 4, s * 25, 90.5, 18, P['taillight'], .5)
            for e in (-1, 1):
                p.cyl(13, 8, s * 32, e * 58, 13, P['tire'], seg=28, rot=(0, 90, 0)).location = Vector((s * 31, e * 58, 13)) * S
                p.cyl(8, 8.4, s * 32, e * 58, 13, P['chrome'], seg=20, rot=(0, 90, 0)).location = Vector((s * 31, e * 58, 13)) * S
            p.box(3, 4, 2.5, s * 36, -30, 29, paint, .5)   # mirrors
    elif t == 'water_heater':
        p.cyl(12, 58, 0, 0, 0, P['white'], seg=32, bevel=1.); p.cyl(12.2, 2, 0, 0, 58, P['steel'], seg=32)
        for s in (-1, 1): p.cyl(.6, 34, s * 4, 0, 60, P['chrome'])
    elif t == 'workbench':
        p.box(w, 24, 2, 0, 0, 34, P['woodM'], .3); p.box(w - 4, 20, 1, 0, 0, 8, P['woodM'], .2); legs(p, w, 24, 34, P['woodM'], 3.5, 2)
        p.box(w, 1, 30, 0, 12, 40, P['pegboard']); p.box(16, 9, 8, -w / 4, 0, 36, P['red'], .4); p.box(10, 7, 6, w / 4, 0, 36, P['blue'], .4)
    elif t == 'patio_chair':
        p.box(24, 24, 12, 0, 0, 2, P['wicker'], 1.5)
        for s in (-1, 1): p.box(4, 24, 12, s * 10, 0, 14, P['wicker'], 1.)
        p.box(24, 5, 16, 0, 10, 14, P['wicker'], 1.5)
        p.box(17, 18, 4, 0, -2, 14, P['cushion'], 1.5); p.box(16, 4, 13, 0, 6.5, 17, P['cushion'], 1.5, rot=(-12, 0, 0))
        for s in (-1, 1):
            for e in (-1, 1): p.box(2, 2, 2, s * 10, e * 10, 0, P['black'])
    elif t == 'patio_table':
        p.cyl(d / 2, .5, 0, 0, 27.5, P['glass'], seg=48); p.cyl(d / 2 + .5, 1, 0, 0, 26.8, P['black'], seg=48)
        for k in range(4):
            a = k / 4 * math.tau + math.pi / 4; p.box(1.5, 1.5, 27, math.cos(a) * (d / 2 - 3), math.sin(a) * (d / 2 - 3), 0, P['black'], .2)
        p.cyl(1, 60, 0, 0, 0, P['steel']); p.cyl(30, 10, 0, 0, 62, P['cushion'], r2=1, seg=8)
    elif t == 'grill':
        legs(p, 26, 18, 30, P['black'], 1.5, 1.5); p.box(28, 20, 12, 0, 0, 30, P['black'], 1.5); p.box(28, 20, 8, 0, 0, 42, P['black'], 4.)
        for s in (-1, 1): p.box(10, 18, 1, s * 19, 0, 36, P['black'], .3)
        p.cyl(.6, 18, -9, -11, 46, P['chrome'], rot=(0, 90, 0)).location = Vector((-9, -11.5, 46)) * S
        p.cyl(6, 18, 0, 0, 4, P['white'], seg=20, bevel=2.)
    elif t == 'rug':
        rm = mat('rug_' + f['color'], hexrgb(f['color']), 1.)
        border = mat('rug_border_' + f['color'], tuple(c * .55 for c in hexrgb(f['color'])), 1.)
        p.box(w, d, .35, 0, 0, .5, border, .1); p.box(w - 8, d - 8, .4, 0, 0, .52, rm, .1)
    elif t == 'fireplace':
        fp = data['builtins']['fireplace']
        p.prism(fp, 54, 0, P['stone'], .3)
        q = Piece(p.coll, p.root.name + '_box', 26.25, 667.25, 45)
        q.box(28, 3, 24, 0, -1, 6, P['black'], .3); q.box(22, 1, 16, 0, -2.6, 9, P['blackglass'])
        q.box(54, 10, 3, 0, 2, 54, P['woodD'], .5); q.box(40, 16, 4, 0, -8, 0, P['stone'], .5)
        q.cyl(1.2, 8, -14, -5, 57, P['white']); q.cyl(1.2, 6, 14, -5, 57, P['white'])
    else:
        print('furniture: unknown type', t)


def build_all(data, coll):
    P = palette()
    counts = {}
    for f in data['furniture']:
        counts[f['t']] = counts.get(f['t'], 0) + 1
        x, y, r = (0, 0, 0) if f['t'] in ('island', 'fireplace') else (f['x'], f['y'], f.get('r', 0))
        p = Piece(coll, f"F_{f['t']}_{counts[f['t']]}", x, y, r)
        build(P, p, f, data)
    return coll
