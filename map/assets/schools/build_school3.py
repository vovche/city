"""Okhtyrka Lyceum №3 hero model. Blender build, preview scene, glb export.

Run: blender --background --python "$PWD/build_school3.py" -- [--no-render] [--samples N] [v1_photo ...]
Outputs here: school3.glb (building only, flat colours), school3.blend, renders/*.png, site.json.
glTF frame: x = world east offset, z = world south offset from world (1290, 925), y up.
"""
import json
import math
import os
import random
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_school as B         # noqa: E402
import school_geo as G           # noqa: E402
import school3_blocks as S       # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RENDER = '--no-render' not in ARGS
SAMPLES = int(ARGS[ARGS.index('--samples') + 1]) if '--samples' in ARGS else 64
OUT_DIR = os.path.abspath(ARGS[ARGS.index('--out-dir') + 1]) if '--out-dir' in ARGS else HERE
OUT_NAME = ARGS[ARGS.index('--out-name') + 1] if '--out-name' in ARGS else 'school3.glb'
NO_BLEND = '--no-blend' in ARGS
B.SAMPLES = SAMPLES

B.PAL.update({
    'brick_w': ((0.80, 0.78, 0.71), 0.85, 'brick'),        # white facing brick
    'band_w': ((0.70, 0.69, 0.65), 0.9, 'concrete'),
    'flashing_w': ((0.72, 0.73, 0.72), 0.45, None),
    'green_paint': ((0.02, 0.11, 0.065), 0.6, None),
    'meander': ((0.86, 0.87, 0.83), 0.5, None),
    'dome': ((0.82, 0.84, 0.82), 0.25, None),
    'tulle': ((0.88, 0.88, 0.86), 0.9, None),
    'lambrequin': ((0.72, 0.60, 0.42), 0.9, None),
    'louvre': ((0.18, 0.18, 0.18), 0.6, None),
    'canopy_white': ((0.86, 0.86, 0.84), 0.5, None),
    'rail_green': ((0.04, 0.24, 0.13), 0.45, None),
    'door_brown': ((0.28, 0.17, 0.10), 0.5, None),
    'pvc': ((0.86, 0.86, 0.84), 0.35, None),
    'pine': ((0.05, 0.12, 0.06), 0.9, None),
    'juniper': ((0.10, 0.20, 0.08), 0.9, None),
})


def W(x, z, h):
    """World-offset (x east, z south, h up) -> Blender."""
    return (x, -z, h)


def conifer(x, z, h, r, seed, mat_trunk, mat_crown):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.18, depth=h * 0.4, location=W(x, z, h * 0.2))
    bpy.context.object.data.materials.append(mat_trunk)
    rng = random.Random(seed)
    for k in range(4):
        zz = h * (0.3 + 0.17 * k)
        rr = r * (1 - 0.2 * k) * rng.uniform(0.85, 1.1)
        bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=rr, depth=h * 0.32, location=W(x, z, zz))
        bpy.context.object.data.materials.append(mat_crown)


def scene():
    B.scene_setup.__globals__['SAMPLES'] = SAMPLES
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    ev = sc.eevee
    ev.taa_render_samples = SAMPLES
    for attr in ('use_raytracing', 'use_shadows', 'use_gtao'):
        if hasattr(ev, attr):
            setattr(ev, attr, True)
    w = bpy.data.worlds.new('sky')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.66, 0.85, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    sc.world = w
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.4
    sun.angle = math.radians(6)
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (math.radians(48), 0, math.radians(200))   # spring sun from the south-east
    sc.collection.objects.link(so)
    grass = B.simple_mat('grass', (0.17, 0.21, 0.07), 0.95, 0.35)
    asphalt = B.simple_mat('asphalt', (0.11, 0.11, 0.11), 0.9, 0.25)
    yard = B.simple_mat('yard', (0.24, 0.23, 0.21), 0.9, 0.3)
    heather = B.simple_mat('heather', (0.30, 0.16, 0.20), 0.95, 0.3)
    B.ground_plane('grass', -300, 300, -300, 300, -0.02, grass)
    B.ground_plane('road', -300, 300, 54, 62, -0.01, asphalt)       # Shevchenka st. north (Blender +Y)
    B.ground_plane('yard', -12, 22, 17.2, 54, -0.008, yard)
    B.ground_plane('bed', -30, -3, 19.5, 28, -0.006, heather)
    B.ground_plane('yard2', -45, 30, -100, -38, -0.008, yard)
    trunk = B.simple_mat('trunk', (0.25, 0.18, 0.12))
    pine = B.make_material('pine', *B.PAL['pine'])
    juniper = B.make_material('juniper', *B.PAL['juniper'])
    rng = random.Random(5)
    for i, (x, z) in enumerate(((-26, -24), (-14, -22), (-4, -25), (15, -26), (-36, -20), (2, -40), (28, -12))):
        conifer(x, z, rng.uniform(7, 11), rng.uniform(2.0, 2.8), i, trunk, pine)
    for i, (x, z) in enumerate(((-20, -21), (-9, -20.5), (-1, -22), (19, -21))):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1.6, location=W(x, z, 0.3))
        ob = bpy.context.object
        ob.scale = (1.4, 1.0, 0.45)
        ob.data.materials.append(juniper)
    crown = B.simple_mat('crown', (0.07, 0.12, 0.03), 0.85, 0.5)
    for i, (x, z) in enumerate(((40, 5), (-48, 20), (35, 45), (-50, 60), (5, 90))):
        B.tree(x, -z, rng.uniform(10, 14), rng.uniform(2.8, 3.6), trunk, crown, i)
    sc.view_settings.view_transform = 'AgX'


VIEWS = {     # world-offset positions (x east, z south, h)
    'v1_photo': ((-6, -46, 1.6), (-3, -17, 6.5), 22),
    'v2_entrance': ((10, -31, 1.6), (8.5, -14, 3.0), 26),
    'v3_corner': ((-50, -40, 1.7), (-26, -12, 6.5), 26),
    'v4_aerial': ((60, -70, 55), (-6, 15, 0), 26),
    'v5_yard': ((25, 95, 2.0), (-12, 45, 5), 24),
}


def render_top(path):
    cam = bpy.data.cameras.new('top')
    cam.type = 'ORTHO'
    cam.ortho_scale = 140
    ob = bpy.data.objects.new('top', cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = W(-8, 30, 200)
    sc = bpy.context.scene
    sc.camera = ob
    rx, ry = sc.render.resolution_x, sc.render.resolution_y
    sc.render.resolution_x = sc.render.resolution_y = 1120
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    sc.render.resolution_x, sc.render.resolution_y = rx, ry


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S.build()
    col = bpy.data.collections.new('school3')
    bpy.context.scene.collection.children.link(col)
    tris = B.create_objects(G.STORES['building'], 'school3_', col, B.BUILDING)
    os.makedirs(OUT_DIR, exist_ok=True)
    glb = os.path.join(OUT_DIR, OUT_NAME)
    B.export_glb(glb)
    zmax = max(v[2] for vs, _ in G.STORES['building'].values() for v in vs)
    site = {'osmWay': 362766748, 'address': 'вулиця Шевченка, 22', 'originWorld': [1290, 925], 'angleDeg': 0,
            'frame': 'glTF x = world x - 1290, glTF z = world z - 925, y up, ground 0',
            'triangles': tris, 'materials': len(G.STORES['building']), 'bytes': os.path.getsize(glb),
            'heightMax': round(zmax, 2)}
    json.dump(site, open(os.path.join(OUT_DIR, 'site.json'), 'w'), ensure_ascii=False, indent=1)
    print('SCHOOL3', json.dumps(site, ensure_ascii=False))
    if NO_BLEND and not RENDER:
        return
    scene()
    if not NO_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, 'school3.blend'))
    if not RENDER:
        return
    os.makedirs(os.path.join(OUT_DIR, 'renders'), exist_ok=True)
    sc = bpy.context.scene
    only = [a for a in ARGS if a.startswith('v')]
    for name, (loc, tgt, lens) in VIEWS.items():
        if only and name not in only:
            continue
        sc.camera = B.camera(name, W(*loc), W(*tgt), lens)
        sc.render.filepath = os.path.join(OUT_DIR, 'renders', name + '.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', name)
    if not only or 'top' in ARGS:
        render_top(os.path.join(OUT_DIR, 'renders', 'top.png'))


if __name__ == '__main__':
    main()
