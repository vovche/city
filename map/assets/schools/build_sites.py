"""Build Okhtyrka schools No.2 and No.5 from their real footprints (site frame u, v).

Blender frame: X = u, Y = -v, Z = up, so the glTF export has x = u, y = up, z = v.
Run: blender --background --python "<abs path>/build_sites.py" -- [--site school2|school5] [--no-render] [--samples N]
Outputs per site: <site>.glb (flat colours), <site>.blend, site.json, renders/*.png.
"""
import json, math, os, random, sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import school_geo as G           # noqa: E402
import site_parts as P           # noqa: E402
import site_wings as W           # noqa: E402
import site_extras as E          # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RENDER = '--no-render' not in ARGS
SAMPLES = int(ARGS[ARGS.index('--samples') + 1]) if '--samples' in ARGS else 32
ONLY = ARGS[ARGS.index('--site') + 1] if '--site' in ARGS else None
OUT_DIR_ARG = os.path.abspath(ARGS[ARGS.index('--out-dir') + 1]) if '--out-dir' in ARGS else None
OUT_NAME = ARGS[ARGS.index('--out-name') + 1] if '--out-name' in ARGS else None
NO_BLEND = '--no-blend' in ARGS

# name: (colour, roughness, shader kind) -- same palette as the generic school
PAL = {
    'brick': ((0.56, 0.54, 0.49), 0.92, 'brick'), 'plaster': ((0.66, 0.47, 0.31), 0.9, 'concrete'), 'plaster_trim': ((0.78, 0.76, 0.70), 0.85, None), 'band': ((0.42, 0.41, 0.38), 0.92, 'concrete'),
    'plinth': ((0.22, 0.21, 0.20), 0.95, 'concrete'), 'roof': ((0.07, 0.07, 0.07), 0.95, None), 'roof_patch': ((0.12, 0.12, 0.115), 0.9, None), 'roof_red': ((0.42, 0.09, 0.05), 0.5, None),
    'galv': ((0.50, 0.52, 0.53), 0.45, None), 'wood_white': ((0.60, 0.60, 0.56), 0.75, None), 'pvc': ((0.80, 0.80, 0.78), 0.4, None), 'alu': ((0.42, 0.43, 0.44), 0.35, None),
    'alu_comp': ((0.20, 0.33, 0.55), 0.4, None), 'glass': ((0.05, 0.065, 0.075), 0.04, 'glass'), 'glass_frost': ((0.42, 0.45, 0.45), 0.3, None), 'glassblock': ((0.45, 0.55, 0.52), 0.25, None),
    'mortar': ((0.40, 0.39, 0.37), 0.95, None), 'wall_mint': ((0.42, 0.55, 0.45), 1.0, None), 'wall_cream': ((0.62, 0.56, 0.42), 1.0, None), 'wall_blue': ((0.38, 0.47, 0.56), 1.0, None),
    'curtain_white': ((0.82, 0.81, 0.78), 0.9, None), 'curtain_beige': ((0.66, 0.56, 0.40), 0.9, None), 'curtain_red': ((0.38, 0.04, 0.05), 0.8, None), 'blind': ((0.72, 0.70, 0.62), 0.8, None),
    'sill_white': ((0.75, 0.75, 0.72), 0.6, None), 'pot': ((0.45, 0.20, 0.10), 0.85, None), 'plant': ((0.10, 0.28, 0.07), 0.8, None), 'lobby_wall': ((0.55, 0.52, 0.45), 1.0, None),
    'lobby_floor': ((0.30, 0.22, 0.18), 0.6, None), 'ceiling': ((0.75, 0.75, 0.72), 1.0, None), 'door_metal': ((0.30, 0.24, 0.18), 0.5, None), 'metal_dark': ((0.08, 0.08, 0.08), 0.6, None),
    'rail': ((0.55, 0.56, 0.57), 0.3, None), 'ac_white': ((0.88, 0.88, 0.86), 0.45, None), 'vent_dark': ((0.03, 0.03, 0.03), 1.0, None), 'granite': ((0.30, 0.24, 0.22), 0.5, None),
    'step': ((0.34, 0.33, 0.31), 0.95, 'concrete'), 'column_white': ((0.78, 0.77, 0.73), 0.7, None), 'letters': ((0.80, 0.62, 0.16), 0.35, None), 'sign_blue': ((0.05, 0.16, 0.42), 0.4, None),
    'sign_green': ((0.05, 0.45, 0.15), 0.4, None), 'bell_red': ((0.60, 0.04, 0.03), 0.3, None), 'cam_white': ((0.85, 0.85, 0.85), 0.4, None), 'm_blue': ((0.04, 0.13, 0.38), 0.3, None),
    'm_blue_l': ((0.10, 0.30, 0.60), 0.3, None), 'm_blue_d': ((0.03, 0.08, 0.24), 0.3, None), 'm_yellow': ((0.86, 0.64, 0.07), 0.3, None), 'm_orange': ((0.78, 0.30, 0.05), 0.3, None),
    'm_red': ((0.55, 0.06, 0.04), 0.3, None), 'm_white': ((0.82, 0.80, 0.73), 0.3, None), 'm_grey': ((0.33, 0.33, 0.34), 0.3, None), 'm_green': ((0.08, 0.33, 0.10), 0.3, None),
}
MATS = {}
BUILDING = set()

def _grime(nt, tc, sock, bsdf, bump_height=None, bump_strength=0.12):
    """Multiply colour by large blotches and darkening near the ground; add bump."""
    def node(t, **inputs):
        n = nt.nodes.new(t)
        for k, v in inputs.items():
            n.inputs[k].default_value = v
        return n
    mp = node('ShaderNodeMapping', Scale=(0.25, 0.25, 0.25))
    n1 = node('ShaderNodeTexNoise', Scale=3.0, Detail=6.0)
    r1 = node('ShaderNodeMapRange', **{'From Min': 0.35, 'From Max': 0.65, 'To Min': 0.84, 'To Max': 1.1})
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    hz = node('ShaderNodeMapRange', **{'From Min': 0.0, 'From Max': 2.5, 'To Min': 0.7, 'To Max': 1.0})
    m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'
    m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'
    sc = nt.nodes.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'
    L = nt.links.new
    L(tc.outputs['Object'], mp.inputs['Vector']); L(mp.outputs['Vector'], n1.inputs['Vector'])
    L(tc.outputs['Object'], sep.inputs[0]); L(sep.outputs['Z'], hz.inputs['Value'])
    L(n1.outputs['Fac'], r1.inputs['Value']); L(r1.outputs['Result'], m1.inputs[0])
    L(hz.outputs['Result'], m1.inputs[1]); L(m2.outputs[0], sc.inputs['Scale'])
    L(sock, sc.inputs[0]); L(sc.outputs[0], bsdf.inputs['Base Color'])
    if bump_height is None:
        n3 = node('ShaderNodeTexNoise', Scale=60.0)
        L(tc.outputs['Object'], n3.inputs['Vector'])
        bump_height = n3.outputs['Fac']
    bump = node('ShaderNodeBump', Strength=bump_strength)
    L(bump_height, bump.inputs['Height']); L(bump.outputs['Normal'], bsdf.inputs['Normal'])

def make_material(name, color, rough, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    m['flat_color'] = color
    m['source_name'] = name
    if kind == 'glass':
        bsdf.inputs['Metallic'].default_value = 0.3
        bsdf.inputs['Specular IOR Level'].default_value = 0.8
        bsdf.inputs['Alpha'].default_value = 0.6
        if hasattr(m, 'surface_render_method'):
            m.surface_render_method = 'BLENDED'
        elif hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
    elif kind == 'concrete':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        rgb = nt.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*color, 1)
        _grime(nt, tc, rgb.outputs[0], bsdf)
    elif kind == 'brick':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        br = nt.nodes.new('ShaderNodeTexBrick')
        br.offset = 0.5; br.offset_frequency = 2
        br.inputs['Color1'].default_value = (*[c * 1.06 for c in color], 1)
        br.inputs['Color2'].default_value = (*[c * 0.86 for c in color], 1)
        br.inputs['Mortar'].default_value = (*[c * 0.72 for c in color], 1)
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Mortar Size'].default_value = 0.009
        br.inputs['Brick Width'].default_value = 0.25
        br.inputs['Row Height'].default_value = 0.075
        nt.links.new(tc.outputs['UV'], br.inputs['Vector'])
        inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1.0
        nt.links.new(br.outputs['Fac'], inv.inputs[1])
        _grime(nt, tc, br.outputs['Color'], bsdf, inv.outputs[0], 0.25)
    return m

def create_objects(store, prefix, collection, tag=None):
    tris = 0
    for name in sorted(store):
        verts, faces = store[name]
        me = bpy.data.meshes.new(prefix + name)
        me.from_pydata(verts, [], faces)
        me.validate()
        me.materials.append(MATS.setdefault(name, make_material('school_' + name, *PAL[name])))
        uv = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:      # box projection in metres (brick shader relies on it)
            n = poly.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
        ob = bpy.data.objects.new(prefix + name, me)
        collection.objects.link(ob)
        if tag is not None:
            tag.add(ob.name)
        tris += sum(len(p.vertices) - 2 for p in me.polygons)
    return tris

def simple_mat(name, color, rough=0.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    return m

def scene_setup():
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    if hasattr(sc.eevee, 'taa_render_samples'):
        sc.eevee.taa_render_samples = SAMPLES
    for attr in ('use_raytracing', 'use_shadows', 'use_gtao'):
        if hasattr(sc.eevee, attr):
            setattr(sc.eevee, attr, True)
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.62, 0.67, 0.72, 1); bg.inputs['Strength'].default_value = 1.35
    sc.world = w
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.6; sun.angle = math.radians(8)
    so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(50), 0, math.radians(-30))
    sc.collection.objects.link(so)
    grass = simple_mat('grass', (0.15, 0.20, 0.07), 0.95)
    me = bpy.data.meshes.new('grass')
    me.from_pydata([(-170, -170, -0.02), (170, -170, -0.02), (170, 170, -0.02), (-170, 170, -0.02)], [], [(0, 1, 2, 3)])
    me.materials.append(grass)
    sc.collection.objects.link(bpy.data.objects.new('grass', me))
    sc.view_settings.view_transform = 'AgX'

def camera(name, loc, target, lens):
    cam = bpy.data.cameras.new(name); cam.lens = lens; cam.clip_end = 2000
    ob = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(ob); ob.location = loc
    d = [target[i] - loc[i] for i in range(3)]
    ob.rotation_euler = (math.pi / 2 + math.atan2(d[2], math.hypot(d[0], d[1])), 0,
                         math.atan2(d[1], d[0]) - math.pi / 2)
    return ob

def export_glb(path):
    saved = []
    for m in {bpy.data.objects[n].data.materials[0] for n in BUILDING}:
        b = m.node_tree.nodes['Principled BSDF']
        for inp in ('Base Color', 'Normal'):
            for link in list(b.inputs[inp].links):
                saved.append((m, link.from_socket, inp))
                m.node_tree.links.remove(link)
    bpy.ops.object.select_all(action='DESELECT')
    for n in BUILDING:
        bpy.data.objects[n].select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True)
    for m, sock, inp in saved:
        m.node_tree.links.new(sock, m.node_tree.nodes['Principled BSDF'].inputs[inp])

def blind(rects):
    for (u0, u1, v0, v1) in rects:
        G.box('step', u0, u1, -v1, -v0, -0.05, 0.02)

def B(name, rect, **kw):
    d = {'name': name, 'rect': list(rect)}
    d.update(kw)
    return d

def build2():
    MAIN = (-41.1, 42.3, 9.4, 24.5); TOW = (-45.0, -41.1, 13.7, 22.5); ENT = (42.3, 49.6, 13.7, 22.6)
    LINK = (-4.0, 6.4, -5.6, 9.4); CAN = (-29.3, 5.0, -19.6, -5.2); GYM = (5.0, 32.1, -19.6, -5.2)
    infos, tops = [], []
    tops.append(E.stair_tower(TOW, 'umin'))
    infos.append(B('stair_tower', TOW, floors=3))
    tops.append(W.entrance_block(ENT, 'umax'))
    infos.append(B('entrance_block', ENT, floors=2, street_side='umax',
                   note='porch/ramp project ~3.7 m beyond the +u face'))
    tops.append(P.classroom_block(MAIN, 3, [(TOW, 13.4), (ENT, 8.5), (LINK, 8.6)],
                                  {'vmin': 'corr', 'vmax': 'class', 'umin': 'frost', 'umax': 'frost'}, 11))
    infos.append(B('classroom_block', MAIN, floors=3))
    tops.append(P.classroom_block(LINK, 2, [(MAIN, 12.2), (CAN, 8.9)],
                                  {'umin': 'corr', 'umax': 'corr', 'vmin': 'blank', 'vmax': 'blank'}, 21))
    infos.append(B('link_block', LINK, floors=2))
    tops.append(W.canteen_block(CAN, 2, [(LINK, 8.6), (GYM, 7.0)], 77, duct_side='vmax'))
    infos.append(B('canteen_block', CAN, floors=2, roof='flat'))
    tops.append(W.gym_block(GYM, 'pitched_red', [(CAN, 8.9)], 88, eaves=7.0))
    infos.append(B('gym_block', GYM, roof='pitched_red', eaves=7.0))
    blind([(-46, 50.6, 8.4, 25.5), (-5, 7.4, -6.6, 8.4), (-30.3, 33.1, -20.6, -6.6)])
    return infos, tops, (ENT, 'umax')

def build5():
    OUTER = (-20, 34, -16.5, 33); COURT = (-3.5, 20, -6.5, 16.5); ENT = (2, 18, -24.5, -16.5)
    GYM = (-43, -20, -22, 5); CAN = (34, 48, -25, -4.5)
    infos, tops = [], []
    tops.append(W.entrance_block(ENT, 'vmin'))
    infos.append(B('entrance_block', ENT, floors=2, street_side='vmin',
                   note='porch/ramp project ~3.7 m beyond the -v face'))
    tops.append(W.gym_block(GYM, 'flat', [(OUTER, 12.2)], 88))
    infos.append(B('gym_block', GYM, roof='flat'))
    tops.append(W.canteen_block(CAN, 2, [(OUTER, 12.2)], 77, duct_side='umax'))
    infos.append(B('canteen_block', CAN, floors=2, roof='flat'))
    tops.append(P.ring_block(OUTER, COURT, 3, [(GYM, 8.8), (CAN, 8.9), (ENT, 8.5)], 3, mosaic_on='vmax'))
    infos.append(B('ring_block', OUTER, floors=3, courtyard=list(COURT), mosaic_on='vmax'))
    blind([(-21, 35, -17.5, 34), (1, 19, -25.5, -17.5), (-44, -21, -23, 6), (35, 49, -26, -3.5)])
    return infos, tops, (ENT, 'vmin')

SITES = {
    'school2': dict(cx=1432, cz=-350, angle=-43.2, build=build2),
    'school5': dict(cx=-1092, cz=459, angle=28, build=build5),
}
DIRS = {'umax': (1, 0), 'umin': (-1, 0), 'vmin': (0, -1), 'vmax': (0, 1)}

def build_site(name, outdir=None, out_name=None, save_blend=True, render=True):
    cfg = SITES[name]
    if outdir is None:
        outdir = os.path.join(HERE, name)
    os.makedirs(outdir, exist_ok=True)
    if render:
        os.makedirs(os.path.join(outdir, 'renders'), exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    G.STORES['building'].clear(); G.STORES['scene'].clear(); G.CUR[0] = 'building'; MATS.clear(); BUILDING.clear()
    infos, tops, (ent_rect, ent_side) = cfg['build']()
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    tris = create_objects(G.STORES['building'], name + '_', col, BUILDING)
    height_max = round(max(tops), 2)
    glb_path = os.path.join(outdir, out_name or (name + '.glb'))
    export_glb(glb_path)
    nbytes = os.path.getsize(glb_path)
    site = {'cx': cfg['cx'], 'cz': cfg['cz'], 'angleDeg': cfg['angle'], 'blocks': infos,
            'triangles': tris, 'bytes': nbytes, 'heightMax': height_max}
    with open(os.path.join(outdir, 'site.json'), 'w') as f:
        json.dump(site, f, indent=1)
    print(f'{name}: triangles={tris} bytes={nbytes} heightMax={height_max}')
    if not save_blend and not render:
        return
    scene_setup()
    if save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outdir, name + '.blend'))
    if not render:
        return
    # Site bbox from the block rects (ring contributes its outer rect).
    us = [r['rect'][0] for r in infos] + [r['rect'][1] for r in infos]
    vs = [r['rect'][2] for r in infos] + [r['rect'][3] for r in infos]
    cu, cv = (min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2
    eu, ev = max(us) - min(us) + 14, max(vs) - min(vs) + 14
    du, dv = DIRS[ent_side]
    out_b = (du, -dv)                       # outward in Blender (X, Y)
    perp_b = (-out_b[1], out_b[0])
    eu0, eu1, ev0, ev1 = ent_rect
    fc = {'umax': (eu1, -(ev0 + ev1) / 2), 'umin': (eu0, -(ev0 + ev1) / 2),
          'vmin': ((eu0 + eu1) / 2, -ev0), 'vmax': ((eu0 + eu1) / 2, -ev1)}[ent_side]
    sc = bpy.context.scene
    views = [
        ('street', camera('street', (fc[0] + out_b[0] * 27 + perp_b[0] * 13,
                                     fc[1] + out_b[1] * 27 + perp_b[1] * 13, 1.7),
                          (fc[0], fc[1], 4.2), 24), 1600, 900),
        ('aerial', camera('aerial', (cu + out_b[0] * 0.62 * eu + perp_b[0] * 0.45 * eu,
                                     -cv + out_b[1] * 0.62 * eu + perp_b[1] * 0.45 * eu, 0.62 * eu),
                          (cu, -cv, 2), 20), 1600, 900),
    ]
    top = camera('top', (cu, -cv, 140), (cu, -cv, 0), 35)
    top.data.type = 'ORTHO'
    top.data.ortho_scale = eu
    top.rotation_euler = (0, 0, 0)          # straight down: image right = +u, up = -v
    views.append(('top', top, 1600, max(200, round(1600 * ev / eu))))
    for vname, cam, rx, ry in views:
        sc.camera = cam
        sc.render.resolution_x, sc.render.resolution_y = rx, ry
        sc.render.filepath = os.path.join(outdir, 'renders', vname + '.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', name, vname)

def main():
    for name in SITES:
        if ONLY and name != ONLY:
            continue
        outdir = os.path.join(OUT_DIR_ARG, name) if OUT_DIR_ARG and not OUT_NAME else OUT_DIR_ARG
        build_site(name, outdir=outdir, out_name=OUT_NAME, save_blend=not NO_BLEND, render=RENDER)


if __name__ == '__main__':
    main()
