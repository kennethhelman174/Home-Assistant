"""Export the Blender exterior for the dashboard (called from build_house.py with --export).

1. Bakes seamless tiling textures (colour + normal map) from procedural materials.
2. Re-materials the Site and Roof collections with those images and gives every face
   UVs in metres (per-face planar projection), so textures keep real-world scale.
3. Writes app/assets/exterior.glb plus the wall textures the dashboard uses directly.
"""
import bpy, bmesh, math, os
from mathutils import Vector

TAU = math.tau

# name: (tile size in metres, pixels, builder)  â€” builder(nt, u_m, v_m, torus) -> (color_socket, height_socket|None)
def _math(nt, op, a, b=None):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op
    nt.links.new(a, n.inputs[0]) if not isinstance(a, (int, float)) else setattr(n.inputs[0], 'default_value', a)
    if b is not None:
        nt.links.new(b, n.inputs[1]) if not isinstance(b, (int, float)) else setattr(n.inputs[1], 'default_value', b)
    return n.outputs[0]

def _torus_noise(nt, uv, T, scale, detail=8, rough=.55):
    """4D noise sampled on a torus so the result tiles seamlessly over the 0..1 UV square."""
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv, sep.inputs[0])
    R = T / TAU
    au, av = _math(nt, 'MULTIPLY', sep.outputs[0], TAU), _math(nt, 'MULTIPLY', sep.outputs[1], TAU)
    x, y = _math(nt, 'MULTIPLY', _math(nt, 'COSINE', au), R), _math(nt, 'MULTIPLY', _math(nt, 'SINE', au), R)
    z, w = _math(nt, 'MULTIPLY', _math(nt, 'COSINE', av), R), _math(nt, 'MULTIPLY', _math(nt, 'SINE', av), R)
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    for i, s in enumerate((x, y, z)): nt.links.new(s, comb.inputs[i])
    n = nt.nodes.new('ShaderNodeTexNoise'); n.noise_dimensions = '4D'
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    nt.links.new(comb.outputs[0], n.inputs['Vector']); nt.links.new(w, n.inputs['W'])
    return n

def _ramp(nt, fac, c1, c2):
    r = nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color = (*c1, 1); r.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(fac, r.inputs['Fac']); return r.outputs['Color']

def _metres(nt, uv, T):
    m = nt.nodes.new('ShaderNodeVectorMath'); m.operation = 'SCALE'; m.inputs['Scale'].default_value = T
    nt.links.new(uv, m.inputs[0]); return m.outputs[0]

def _brick(nt, uv, T, c1, c2, mortar, bw, rh, ms, noise_scale=40, offset=.5):
    br = nt.nodes.new('ShaderNodeTexBrick'); br.offset = offset
    br.inputs['Scale'].default_value = 1; br.inputs['Mortar Size'].default_value = ms
    br.inputs['Brick Width'].default_value = bw; br.inputs['Row Height'].default_value = rh
    br.inputs['Color1'].default_value = (*c1, 1); br.inputs['Color2'].default_value = (*c2, 1); br.inputs['Mortar'].default_value = (*mortar, 1)
    nt.links.new(_metres(nt, uv, T), br.inputs['Vector'])
    n = _torus_noise(nt, uv, T, noise_scale)
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = .3
    nt.links.new(br.outputs['Color'], mix.inputs['A']); nt.links.new(n.outputs['Color'], mix.inputs['B'])
    height = _math(nt, 'SUBTRACT', 1.0, br.outputs['Fac'])
    return mix.outputs['Result'], height

def _ground(c1, c2, scale, detail=8):
    def b(nt, uv, T):
        n = _torus_noise(nt, uv, T, scale, detail)
        return _ramp(nt, n.outputs['Fac'], c1, c2), n.outputs['Fac']
    return b

TILES = {
    # bricks: 4 bricks x 12 courses per 0.86 m tile
    'brick':   (.86, 1024, lambda nt, uv, T: _brick(nt, uv, T, (.40, .22, .15), (.58, .36, .25), (.7, .67, .61), .215, T / 12, .0055)),
    'shingle': (1.32, 1024, lambda nt, uv, T: _brick(nt, uv, T, (.16, .17, .18), (.21, .22, .23), (.09, .09, .1), .33, T / 8, .0035, noise_scale=60)),
    'fence':   (1.12, 512, lambda nt, uv, T: _brick(nt, uv, T, (.38, .27, .18), (.44, .32, .21), (.2, .14, .09), T / 8, T, .003, noise_scale=12, offset=0)),
    'lawn':    (3.0, 512, _ground((.17, .27, .07), (.3, .38, .12), 1.2)),
    'pasture': (6.0, 512, _ground((.32, .34, .16), (.46, .44, .24), .45)),
    'road':    (4.0, 512, _ground((.6, .58, .55), (.7, .68, .64), 1.5)),
    'concrete': (2.4, 512, _ground((.66, .65, .62), (.78, .77, .74), 2.5)),
    'leaf':    (1.0, 256, _ground((.12, .22, .05), (.24, .34, .1), 6)),
}
# scene material key -> baked tile
USE = {'brick': 'brick', 'shingle': 'shingle', 'fence': 'fence', 'grass': 'lawn', 'pasture': 'pasture', 'road': 'road',
       'drive': 'concrete', 'concrete': 'concrete', 'leaf': 'leaf'}


def bake_tiles(out_dir):
    scene = bpy.context.scene
    old = (scene.cycles.samples, scene.render.engine)
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 4
    os.makedirs(out_dir, exist_ok=True)
    tmp = bpy.data.collections.new('bake'); scene.collection.children.link(tmp)
    for name, (T, px, builder) in TILES.items():
        me = bpy.data.meshes.new('bake_' + name); bm = bmesh.new()
        vs = [bm.verts.new((x, y, 0)) for x, y in ((0, 0), (T, 0), (T, T), (0, T))]; f = bm.faces.new(vs)
        uvl = bm.loops.layers.uv.new('UVMap')
        for loop, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): loop[uvl].uv = uv
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('bake_' + name, me); tmp.objects.link(ob)
        mat = bpy.data.materials.new('bake_' + name); mat.use_nodes = True; nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
        tc = nt.nodes.new('ShaderNodeTexCoord'); col, height = builder(nt, tc.outputs['UV'], T)
        nt.links.new(col, bsdf.inputs['Base Color'])
        if height is not None:
            bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .6; bp.inputs['Distance'].default_value = .004
            nt.links.new(height, bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])
        me.materials.append(mat)
        for o in bpy.context.view_layer.objects: o.select_set(False)
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        for kind in ('color', 'normal'):
            img = bpy.data.images.new(f'{name}_{kind}', px, px, alpha=False)
            if kind == 'normal': img.colorspace_settings.name = 'Non-Color'
            node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; nt.nodes.active = node
            if kind == 'color':
                bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=0, use_clear=True)
            else:
                bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=0, use_clear=True)
            img.filepath_raw = os.path.join(out_dir, f'{name}_{kind}.jpg'); img.file_format = 'JPEG'
            scene.render.image_settings.quality = 88
            img.save()
            nt.nodes.remove(node)
        print('baked', name)
    scene.cycles.samples, scene.render.engine = old
    for o in list(tmp.objects): bpy.data.objects.remove(o)
    bpy.data.collections.remove(tmp)


def image_material(name, out_dir):
    T = TILES[name][0]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    ci = nt.nodes.new('ShaderNodeTexImage'); ci.image = bpy.data.images.load(os.path.join(out_dir, f'{name}_color.jpg'))
    ni = nt.nodes.new('ShaderNodeTexImage'); ni.image = bpy.data.images.load(os.path.join(out_dir, f'{name}_normal.jpg')); ni.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(ci.outputs['Color'], b.inputs['Base Color']); nt.links.new(ni.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = .9
    m['tile'] = T
    return m, T


def planar_uvs(ob, T):
    """Per-face planar UVs in units of the tile: u along the face's horizontal, v up the face."""
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    uvl = bm.loops.layers.uv.verify(); mw = ob.matrix_world
    for f in bm.faces:
        n = (mw.to_3x3() @ f.normal).normalized()
        if abs(n.z) > .9: ua, va = Vector((1, 0, 0)), Vector((0, 1, 0))
        else:
            ua = Vector((0, 0, 1)).cross(n).normalized(); va = n.cross(ua).normalized()
            if va.z < 0: va = -va
        for loop in f.loops:
            p = mw @ loop.vert.co
            loop[uvl].uv = (p.dot(ua) / T, p.dot(va) / T)
    bm.to_mesh(me); bm.free()


def run(g):
    here = g['HERE']; root = os.path.dirname(here)
    tex_dir = os.path.join(here, 'textures'); assets = os.path.join(root, 'app', 'assets')
    bake_tiles(tex_dir)
    # apply modifiers first (displaced canopies, roof thickness) so UVs land on final geometry
    export = [o for c in ('Site', 'Roof') for o in bpy.data.collections[c].objects if o.type == 'MESH']
    for o in export:
        for o2 in bpy.context.view_layer.objects: o2.select_set(False)
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        for mod in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
    mats = {}
    for o in export:
        key = o.data.materials[0].name if o.data.materials else None
        tile = None
        for scene_key, mat in g['MAT'].items():
            if o.data.materials and o.data.materials[0] == mat and scene_key in USE: tile = USE[scene_key]
        if tile:
            if tile not in mats: mats[tile] = image_material(tile, tex_dir)
            m, T = mats[tile]; o.data.materials[0] = m; planar_uvs(o, T)
    os.makedirs(assets, exist_ok=True)
    # wall/roof textures the dashboard applies to its own geometry
    import shutil
    for name in ('brick', 'shingle'):
        for kind in ('color', 'normal'): shutil.copy(os.path.join(tex_dir, f'{name}_{kind}.jpg'), os.path.join(assets, f'{name}_{kind}.jpg'))
    for o2 in bpy.context.view_layer.objects: o2.select_set(False)
    for o in export: o.select_set(True)
    path = os.path.join(assets, 'exterior.glb')
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG')
    try: bpy.ops.export_scene.gltf(**kw, export_jpeg_quality=85)
    except TypeError: bpy.ops.export_scene.gltf(**kw)
    print('exported', path, round(os.path.getsize(path) / 1024), 'KB')
    export_furniture(assets)


def _select(obs, active=None):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or (obs[0] if obs else None)


def export_furniture(assets):
    """Furniture collection -> app/assets/furniture.glb, merged into one world-space mesh per material."""
    coll = bpy.data.collections['Furniture']
    for o in [o for o in coll.objects if o.get('cutter')]:
        pass  # removed after the booleans are applied
    meshes = [o for o in coll.objects if o.type == 'MESH' and not o.get('cutter')]
    for o in meshes:
        if o.modifiers:
            _select([o]); [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
    for o in [o for o in coll.objects if o.get('cutter')]: bpy.data.objects.remove(o)
    _select(meshes); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in [o for o in coll.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o)
    by_mat = {}
    for o in meshes: by_mat.setdefault(o.data.materials[0].name, []).append(o)
    merged = []
    for name, obs in by_mat.items():
        _select(obs, obs[0])
        if len(obs) > 1: bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active; ob.name = name.replace('F_', 'furn_')
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        merged.append(ob)
    _select(merged)
    path = os.path.join(assets, 'furniture.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_draco_mesh_compression_enable=False)
    tris = sum(len(p.vertices) - 2 for o in merged for p in o.data.polygons)
    print('exported', path, round(os.path.getsize(path) / 1024), 'KB', len(merged), 'meshes', tris, 'tris')
