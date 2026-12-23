#!/usr/bin/env python3
"""Blender bake stage for Okhtyrka school hero LODs.

Builds the vendored full school model (building geometry only, no preview scene),
swaps every material for a flat emission shader at the model PAL colour and renders
five orthographic views (north, south, east, west, top) with Standard view
transform and exposure 0 EV into an atlas region layout. Writes lod_bake.json with
the world frames, atlas regions, swatch names and linear palette colours; the
pure-Python composer (build_school_lod.py) pastes the PNGs into the 1024 atlas.

Run:
    blender --background --python assets/schools/lod_bake.py -- \
        --asset school-2 --out-dir DIR --swatches step,plinth,roof,brick
"""
import json
import math
import os
import sys

import bpy
import mathutils

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


ASSET = arg('--asset')
OUT_DIR = arg('--out-dir')
SWATCHES = (arg('--swatches') or 'step,plinth,roof,metal_dark').split(',')
if not ASSET or not OUT_DIR:
    raise SystemExit('lod_bake.py needs --asset and --out-dir')
MODELS = {'school-2': 'school2', 'school-3': 'school3', 'school-5': 'school5'}


def emission_material(name, color):
    m = bpy.data.materials.new(name + '_bake')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = 1.0
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def build_model():
    """Populate a fresh scene with the full building model and return its bounds."""
    model = MODELS[ASSET]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if model == 'school3':
        import build_school3 as _B3  # applies the lyceum PAL overrides
        import build_school as B
        import school3_blocks as S
        import school_geo as G
        G.STORES['building'].clear()
        G.CUR[0] = 'building'
        S.build()
        col = bpy.data.collections.new('school3')
        bpy.context.scene.collection.children.link(col)
        objects = set()
        B.create_objects(G.STORES['building'], 'school3_', col, objects)
        prefix = 'school3_'
    else:
        import build_sites as BS
        bpy.ops.wm.read_factory_settings(use_empty=True)
        G = BS.G
        G.STORES['building'].clear()
        G.STORES['scene'].clear()
        G.CUR[0] = 'building'
        BS.MATS.clear()
        BS.BUILDING.clear()
        BS.SITES[model]['build']()
        col = bpy.data.collections.new(model)
        bpy.context.scene.collection.children.link(col)
        BS.create_objects(G.STORES['building'], model + '_', col, BS.BUILDING)
        objects = set(BS.BUILDING)
        prefix = model + '_'
    palette = {}
    bake_mats = {}
    for name in objects:
        ob = bpy.data.objects[name]
        mat = ob.data.materials[0]
        mat_name = mat.name
        color = list(mat.get('flat_color') or (0.5, 0.5, 0.5))
        palette[mat_name] = color
        source_name = mat.get('source_name')
        if source_name and source_name not in palette:
            palette[source_name] = color
        if mat_name not in bake_mats:
            bake_mats[mat_name] = emission_material(mat_name, color)
        ob.data.materials.clear()
        ob.data.materials.append(bake_mats[mat_name])
    # World bounds in site/glTF frame: u = X east, v = -Y south, y = Z up.
    lo = [1e9, 1e9, 1e9]
    hi = [-1e9, -1e9, -1e9]
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        for vs in ob.data.vertices:
            p = ob.matrix_world @ vs.co
            u, v, y = p.x, -p.y, p.z
            lo[0] = min(lo[0], u); hi[0] = max(hi[0], u)
            lo[1] = min(lo[1], v); hi[1] = max(hi[1], v)
            lo[2] = min(lo[2], y); hi[2] = max(hi[2], y)
    return palette, lo, hi


CENTER = [0.0, 0.0, 0.0]


def layout_for(lo, hi):
    """Atlas regions and orthographic frames (1024x1024, pixel y from top)."""
    u0, v0, y0 = lo
    u1, v1, y1 = hi
    umid, vmid = (u0 + u1) / 2, (v0 + v1) / 2
    CENTER[:] = [umid, vmid, (y0 + y1) / 2]
    top_side = max(u1 - u0, v1 - v0) + 8.0
    top_side = (top_side + 1) // 2 * 2
    side_h = (y1 - 1.0) + 2.5
    if side_h < 6.0:
        side_h = 6.0
    margin = 2.5
    # Top view: square region covering the whole footprint, north up (-v up, +u right).
    top = [8, 8, 672, 672]
    frames = {
        'top': {'h': 'u', 't': '-v',
                'h_min': umid - top_side / 2, 'h_max': umid + top_side / 2,
                't_min': -vmid - top_side / 2, 't_max': -vmid + top_side / 2},
    }
    regions = {'top': top}
    col_x, col_w = 8 + 672 + 8, 1024 - 8 - (8 + 672 + 8)
    ycur = 8
    # Side frames: north looks south (image right = -u), south looks north (+u),
    # west looks east (image right = +v), east looks west (-v).
    sides = [
        ('north', 'north', '-u', -(u1 + margin), -(u0 - margin)),
        ('south', 'south', 'u', u0 - margin, u1 + margin),
        ('west', 'west', 'v', v0 - margin, v1 + margin),
        ('east', 'east', '-v', -(v1 + margin), -(v0 - margin)),
    ]
    for view, camside, haxis, hmin, hmax in sides:
        span_h = (hmax - hmin)
        hpx = max(64, int(round(col_w * side_h / span_h)))
        if ycur + hpx > 1008:
            hpx = 1008 - ycur
        regions[view] = [col_x, ycur, col_w, hpx]
        frames[view] = {'h': haxis, 't': 'y',
                        'h_min': hmin, 'h_max': hmax,
                        't_min': -1.0, 't_max': -1.0 + side_h}
        ycur += hpx + 8
    # Swatch strip below the side views (or beside the top if the column is short).
    sw_h = min(180, max(80, 1008 - ycur))
    regions['swatches'] = [col_x, ycur, col_w, sw_h]
    return regions, frames, top_side


def render_views(regions):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    if hasattr(sc, 'eevee') and hasattr(sc.eevee, 'taa_render_samples'):
        sc.eevee.taa_render_samples = 16
    sc.view_settings.view_transform = 'Standard'
    try:
        sc.view_settings.look = 'None'
    except Exception:
        pass
    sc.view_settings.exposure = 0.0
    sc.view_settings.gamma = 1.0
    world = bpy.data.worlds.new('lod_bake_world')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.07, 0.07, 0.07, 1)
    bg.inputs[1].default_value = 1.0
    sc.world = world
    cam_data = bpy.data.cameras.new('lod_cam')
    cam_data.type = 'ORTHO'
    cam_data.clip_start = 0.1
    cam_data.clip_end = 2000
    cam = bpy.data.objects.new('lod_cam', cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    import mathutils
    for view, region in regions.items():
        if view == 'swatches':
            continue
        fr = FRAMES[view]
        h_c = (fr['h_min'] + fr['h_max']) / 2
        t_c = (fr['t_min'] + fr['t_max']) / 2
        uc, vc, yc = CENTER
        if view == 'top':
            pos, tgt = (uc, -vc, 300.0), (uc, -vc, 0.0)
        elif view == 'north':
            # camera north of the model (+Y in Blender = -v)
            pos, tgt = (uc, -vc + 300.0, t_c), (uc, -vc, t_c)
        elif view == 'south':
            pos, tgt = (uc, -vc - 300.0, t_c), (uc, -vc, t_c)
        elif view == 'west':
            pos, tgt = (uc - 300.0, -vc, t_c), (uc, -vc, t_c)
        else:  # east
            pos, tgt = (uc + 300.0, -vc, t_c), (uc, -vc, t_c)
        direction = mathutils.Vector(tgt) - mathutils.Vector(pos)
        cam.location = pos
        cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        frame_w = fr['h_max'] - fr['h_min']
        frame_h = fr['t_max'] - fr['t_min']
        # Region aspect equals frame aspect by construction; ortho_scale is the larger
        # world extent (Blender ortho_scale applies to the sensor fit's longer side).
        cam_data.ortho_scale = max(frame_w, frame_h)
        rw, rh = region[2], region[3]
        sc.render.resolution_x, sc.render.resolution_y = rw, rh
        sc.render.resolution_percentage = 100
        sc.render.film_transparent = False
        sc.render.filepath = os.path.join(OUT_DIR, view + '.png')
        bpy.ops.render.render(write_still=True)
        print('BAKED', view, rw, rh, flush=True)


palette, lo, hi = build_model()
REGIONS, FRAMES, TOP_SIDE = layout_for(lo, hi)
render_views(REGIONS)
doc = {
    'asset': ASSET,
    'model': MODELS[ASSET],
    'bounds': {'u': [lo[0], hi[0]], 'v': [lo[1], hi[1]], 'y': [lo[2], hi[2]]},
    'regions': REGIONS,
    'frames': FRAMES,
    'swatch_names': SWATCHES,
    'palette': palette,
}
with open(os.path.join(OUT_DIR, 'lod_bake.json'), 'w', encoding='utf-8') as fh:
    json.dump(doc, fh, indent=1, sort_keys=True)
print('BAKE_DONE', OUT_DIR, flush=True)
