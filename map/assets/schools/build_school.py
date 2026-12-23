"""Typical 1970s Soviet secondary school, Okhtyrka style. Blender build, materials, preview scene.

Run: blender --background --python "$PWD/build_school.py" -- [--no-render] [--samples N]
Outputs next to this file: school.glb (building only, flat colours), school.blend, renders/*.png.
"""
import math
import os
import random
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import school_geo as G           # noqa: E402
import school_parts as P         # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RENDER = '--no-render' not in ARGS
SAMPLES = int(ARGS[ARGS.index('--samples') + 1]) if '--samples' in ARGS else 64

# name: (colour, roughness, shader kind)
PAL = {
    'brick': ((0.56, 0.54, 0.49), 0.92, 'brick'),          # silicate brick, weathered
    'plaster': ((0.66, 0.47, 0.31), 0.9, 'concrete'),     # renovated insulation render, peach
    'plaster_trim': ((0.78, 0.76, 0.70), 0.85, None),
    'band': ((0.42, 0.41, 0.38), 0.92, 'concrete'),
    'plinth': ((0.22, 0.21, 0.20), 0.95, 'concrete'),
    'roof': ((0.07, 0.07, 0.07), 0.95, None),
    'roof_patch': ((0.12, 0.12, 0.115), 0.9, None),
    'galv': ((0.50, 0.52, 0.53), 0.45, None),
    'wood_white': ((0.60, 0.60, 0.56), 0.75, None),       # old paint on wooden sashes
    'pvc': ((0.80, 0.80, 0.78), 0.4, None),
    'alu': ((0.42, 0.43, 0.44), 0.35, None),
    'alu_comp': ((0.20, 0.33, 0.55), 0.4, None),
    'glass': ((0.05, 0.065, 0.075), 0.04, 'glass'),
    'glass_frost': ((0.42, 0.45, 0.45), 0.3, None),
    'glassblock': ((0.45, 0.55, 0.52), 0.25, None),
    'mortar': ((0.40, 0.39, 0.37), 0.95, None),
    'wall_mint': ((0.42, 0.55, 0.45), 1.0, None),
    'wall_cream': ((0.62, 0.56, 0.42), 1.0, None),
    'wall_blue': ((0.38, 0.47, 0.56), 1.0, None),
    'curtain_white': ((0.82, 0.81, 0.78), 0.9, None),
    'curtain_beige': ((0.66, 0.56, 0.40), 0.9, None),
    'curtain_red': ((0.38, 0.04, 0.05), 0.8, None),
    'blind': ((0.72, 0.70, 0.62), 0.8, None),
    'sill_white': ((0.75, 0.75, 0.72), 0.6, None),
    'pot': ((0.45, 0.20, 0.10), 0.85, None),
    'plant': ((0.10, 0.28, 0.07), 0.8, None),
    'lobby_wall': ((0.55, 0.52, 0.45), 1.0, None),
    'lobby_floor': ((0.30, 0.22, 0.18), 0.6, None),
    'ceiling': ((0.75, 0.75, 0.72), 1.0, None),
    'door_metal': ((0.30, 0.24, 0.18), 0.5, None),
    'metal_dark': ((0.08, 0.08, 0.08), 0.6, None),
    'rail': ((0.55, 0.56, 0.57), 0.3, None),
    'ac_white': ((0.88, 0.88, 0.86), 0.45, None),
    'vent_dark': ((0.03, 0.03, 0.03), 1.0, None),
    'granite': ((0.30, 0.24, 0.22), 0.5, None),
    'step': ((0.34, 0.33, 0.31), 0.95, 'concrete'),
    'column_white': ((0.78, 0.77, 0.73), 0.7, None),
    'letters': ((0.80, 0.62, 0.16), 0.35, None),
    'sign_blue': ((0.05, 0.16, 0.42), 0.4, None),
    'sign_green': ((0.05, 0.45, 0.15), 0.4, None),
    'bell_red': ((0.60, 0.04, 0.03), 0.3, None),
    'cam_white': ((0.85, 0.85, 0.85), 0.4, None),
    'm_blue': ((0.04, 0.13, 0.38), 0.3, None),
    'm_blue_l': ((0.10, 0.30, 0.60), 0.3, None),
    'm_blue_d': ((0.03, 0.08, 0.24), 0.3, None),
    'm_yellow': ((0.86, 0.64, 0.07), 0.3, None),
    'm_orange': ((0.78, 0.30, 0.05), 0.3, None),
    'm_red': ((0.55, 0.06, 0.04), 0.3, None),
    'm_white': ((0.82, 0.80, 0.73), 0.3, None),
    'm_grey': ((0.33, 0.33, 0.34), 0.3, None),
    'm_green': ((0.08, 0.33, 0.10), 0.3, None),
    # preview scene only
    'fence': ((0.10, 0.22, 0.12), 0.6, None),
    'flag_blue': ((0.0, 0.25, 0.65), 0.8, None),
    'flag_yellow': ((0.95, 0.75, 0.0), 0.8, None),
}


def _grime(nt, tc, color_socket, bsdf, bump_height=None, bump_strength=0.12):
    """Multiply a colour by large blotches, vertical rain streaks and darkening near the ground."""
    def node(t, **inputs):
        n = nt.nodes.new(t)
        for k, v in inputs.items():
            n.inputs[k].default_value = v
        return n
    mp = node('ShaderNodeMapping', Scale=(0.25, 0.25, 0.25))
    n1 = node('ShaderNodeTexNoise', Scale=3.0, Detail=6.0)
    ms = node('ShaderNodeMapping', Scale=(1.3, 1.3, 0.09))
    n2 = node('ShaderNodeTexNoise', Scale=4.0, Detail=3.0)
    r1 = node('ShaderNodeMapRange', **{'From Min': 0.35, 'From Max': 0.65, 'To Min': 0.84, 'To Max': 1.1})
    r2 = node('ShaderNodeMapRange', **{'From Min': 0.45, 'From Max': 0.7, 'To Min': 1.0, 'To Max': 0.84})
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    hz = node('ShaderNodeMapRange', **{'From Min': 0.0, 'From Max': 2.5, 'To Min': 0.7, 'To Max': 1.0})
    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    sc = nt.nodes.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    L = nt.links.new
    L(tc.outputs['Object'], mp.inputs['Vector'])
    L(mp.outputs['Vector'], n1.inputs['Vector'])
    L(tc.outputs['Object'], ms.inputs['Vector'])
    L(ms.outputs['Vector'], n2.inputs['Vector'])
    L(n1.outputs['Fac'], r1.inputs['Value'])
    L(n2.outputs['Fac'], r2.inputs['Value'])
    L(tc.outputs['Object'], sep.inputs[0])
    L(sep.outputs['Z'], hz.inputs['Value'])
    L(r1.outputs['Result'], m1.inputs[0])
    L(r2.outputs['Result'], m1.inputs[1])
    L(m1.outputs[0], m2.inputs[0])
    L(hz.outputs['Result'], m2.inputs[1])
    L(color_socket, sc.inputs[0])
    L(m2.outputs[0], sc.inputs['Scale'])
    L(sc.outputs[0], bsdf.inputs['Base Color'])
    if bump_height is None:
        n3 = node('ShaderNodeTexNoise', Scale=60.0)
        L(tc.outputs['Object'], n3.inputs['Vector'])
        bump_height = n3.outputs['Fac']
    bump = node('ShaderNodeBump', Strength=bump_strength)
    L(bump_height, bump.inputs['Height'])
    L(bump.outputs['Normal'], bsdf.inputs['Normal'])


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
        rgb = nt.nodes.new('ShaderNodeRGB')
        rgb.outputs[0].default_value = (*color, 1)
        _grime(nt, tc, rgb.outputs[0], bsdf)
    elif kind == 'brick':
        tc = nt.nodes.new('ShaderNodeTexCoord')
        br = nt.nodes.new('ShaderNodeTexBrick')
        br.offset = 0.5
        br.offset_frequency = 2
        br.inputs['Color1'].default_value = (*[c * 1.06 for c in color], 1)
        br.inputs['Color2'].default_value = (*[c * 0.86 for c in color], 1)
        br.inputs['Mortar'].default_value = (*[c * 0.72 for c in color], 1)
        br.inputs['Scale'].default_value = 1.0
        br.inputs['Mortar Size'].default_value = 0.009
        br.inputs['Brick Width'].default_value = 0.25
        br.inputs['Row Height'].default_value = 0.075
        nt.links.new(tc.outputs['UV'], br.inputs['Vector'])
        inv = nt.nodes.new('ShaderNodeMath')
        inv.operation = 'SUBTRACT'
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
        me.materials.append(MATS.setdefault(name, make_material('lyceum_' + name, *PAL[name])))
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


MATS = {}
BUILDING = set()


# ---------------------------------------------------------------- preview scene
def scene_props():
    G.CUR[0] = 'scene'
    # School fence (welded bars painted green) with a gate gap, flagpole with the national flag.
    for x0, x1 in ((-46.0, -3.0), (3.0, 46.0)):
        G.box('fence', x0, x1, -24.05, -23.95, 1.55, 1.6)
        G.box('fence', x0, x1, -24.05, -23.95, 0.15, 0.2)
        x = x0
        while x <= x1:
            G.box('fence', x - 0.012, x + 0.012, -24.012, -23.988, 0.0, 1.7)
            x += 0.16
        x = x0
        while x <= x1:
            G.box('fence', x - 0.04, x + 0.04, -24.04, -23.96, 0.0, 1.8)
            x += 2.5
    G.beam('rail', (-14.0, -21.0, 0), (-14.0, -21.0, 9.5), 0.08)
    G.box('flag_blue', -13.96, -12.0, -21.01, -20.99, 8.75, 9.4)
    G.box('flag_yellow', -13.96, -12.0, -21.01, -20.99, 8.1, 8.75)
    G.CUR[0] = 'building'


def simple_mat(name, color, rough=0.9, noise=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    if noise:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 0.4
        n.inputs['Detail'].default_value = 8
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].color = (*[c * (1 - noise) for c in color], 1)
        ramp.color_ramp.elements[1].color = (*[min(1, c * (1 + noise)) for c in color], 1)
        nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m


def ground_plane(name, x0, x1, y0, y1, z, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))


def tree(x, y, h, r, mat_trunk, mat_crown, seed):
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.2, depth=h * 0.55, location=(x, y, h * 0.275))
    bpy.context.object.data.materials.append(mat_trunk)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x, y, h * 0.62))
    cr = bpy.context.object
    cr.scale = (1, 1, 1.3)
    tex = bpy.data.textures.new(f'crown{seed}', 'VORONOI')
    tex.noise_scale = 0.9
    d = cr.modifiers.new('d', 'DISPLACE')
    d.texture = tex
    d.strength = r * 0.35
    cr.data.materials.append(mat_crown)
    bpy.ops.object.shade_smooth()


def scene_setup():
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    ev = sc.eevee
    if hasattr(ev, 'taa_render_samples'):
        ev.taa_render_samples = SAMPLES
    for attr in ('use_raytracing', 'use_shadows', 'use_gtao'):
        if hasattr(ev, attr):
            setattr(ev, attr, True)
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    wn = w.node_tree
    bg = wn.nodes['Background']
    gtc = wn.nodes.new('ShaderNodeTexCoord')
    gsep = wn.nodes.new('ShaderNodeSeparateXYZ')
    gmr = wn.nodes.new('ShaderNodeMapRange')
    gmr.inputs['From Min'].default_value = -1.0
    gramp = wn.nodes.new('ShaderNodeValToRGB')
    gramp.color_ramp.elements[0].position = 0.45
    gramp.color_ramp.elements[0].color = (0.16, 0.16, 0.15, 1)
    gramp.color_ramp.elements[1].position = 0.56
    gramp.color_ramp.elements[1].color = (0.74, 0.78, 0.84, 1)
    gramp.color_ramp.elements.new(1.0).color = (0.30, 0.45, 0.70, 1)
    wn.links.new(gtc.outputs['Generated'], gsep.inputs[0])
    wn.links.new(gsep.outputs['Z'], gmr.inputs['Value'])
    wn.links.new(gmr.outputs['Result'], gramp.inputs['Fac'])
    wn.links.new(gramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.85
    sc.world = w
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.6
    sun.angle = math.radians(8)
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (math.radians(50), 0, math.radians(-30))   # autumn sun from the south-west
    sc.collection.objects.link(so)
    grass = simple_mat('grass', (0.15, 0.20, 0.07), 0.95, 0.35)
    asphalt = simple_mat('asphalt', (0.11, 0.11, 0.11), 0.9, 0.25)
    yard = simple_mat('yard', (0.20, 0.20, 0.19), 0.9, 0.3)
    walk = simple_mat('walk', (0.36, 0.35, 0.33), 0.92, 0.2)
    ground_plane('grass', -300, 300, -300, 300, -0.02, grass)
    ground_plane('road', -300, 300, -36, -28, -0.01, asphalt)
    ground_plane('walk', -300, 300, -27, -24.5, -0.005, walk)
    ground_plane('yard', -40, 40, -24, -8, -0.008, yard)
    ground_plane('court', -15, 15, 7.5, 40, -0.008, yard)
    trunk = simple_mat('trunk', (0.2, 0.17, 0.14))
    crown = simple_mat('crown', (0.07, 0.11, 0.03), 0.85, 0.5)
    crown2 = simple_mat('crown_autumn', (0.32, 0.19, 0.04), 0.85, 0.45)
    rng = random.Random(3)
    spots = [(x, -25.6) for x in (-42, -33, -24, 16, 25, 34, 43)] + \
            [(-40, 3), (40, 12), (-40, 22), (0, 30), (-6, 38), (44, -12)]
    for i, (x, y) in enumerate(spots):
        tree(x, y, rng.uniform(10, 15), rng.uniform(2.8, 3.8), trunk, crown2 if i % 3 == 0 else crown, i)
    sc.view_settings.view_transform = 'AgX'


def camera(name, loc, target, lens):
    cam = bpy.data.cameras.new(name)
    cam.lens = lens
    cam.clip_end = 2000
    ob = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = [target[i] - loc[i] for i in range(3)]
    ob.rotation_euler = (math.pi / 2 + math.atan2(d[2], math.hypot(d[0], d[1])), 0,
                         math.atan2(d[1], d[0]) - math.pi / 2)
    return ob


VIEWS = {
    'v1_street': ((-30, -58, 1.7), (2, -8, 6.5), 22),
    'v2_entrance': ((5, -31, 1.6), (0, -15.5, 4.6), 24),
    'v3_mosaic': ((-58, -26, 1.7), (-33, 0, 6.5), 30),
    'v4_aerial': ((62, -60, 48), (0, 8, 3), 26),
    'v5_court': ((-3, 52, 1.7), (2, 12, 6), 20),
}


def export_glb(path):
    # glTF cannot carry the procedural node trees: export flat base colours.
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


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P.build()
    scene_props()
    col = bpy.data.collections.new('school')
    bpy.context.scene.collection.children.link(col)
    tris = create_objects(G.STORES['building'], 'school_', col, BUILDING)
    print(f'SCHOOL materials={len(G.STORES["building"])} triangles={tris}')
    export_glb(os.path.join(HERE, 'school.glb'))
    create_objects(G.STORES['scene'], 'scene_', bpy.context.scene.collection)
    scene_setup()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'school.blend'))
    if not RENDER:
        return
    sc = bpy.context.scene
    only = [a for a in ARGS if a.startswith('v')]
    for name, (loc, tgt, lens) in VIEWS.items():
        if only and name not in only:
            continue
        sc.camera = camera(name, loc, tgt, lens)
        sc.render.filepath = os.path.join(HERE, 'renders', name + '.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', name)


if __name__ == '__main__':
    main()
