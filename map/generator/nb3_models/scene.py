"""Mesh helpers and the export of the three LODs, shared by house.py and station.py (run by Blender).

Blender coordinates: metres, Z up. `parts` collects vertices and faces per material name.
"""
import argparse
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

LODS = 3
ROUGHNESS = .78
# Fixed-size path fields of a .blend file: the folder where it was saved must not be published.
PATH_FIELD = 1024
parts = {}


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--font', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    args.out = args.out.resolve()
    return args


def material(name, colour, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    inputs = m.node_tree.nodes.get('Principled BSDF').inputs
    linear = [((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(colour)]+[1]
    inputs['Base Color'].default_value = linear
    m.diffuse_color = linear
    inputs['Roughness'].default_value = roughness
    return m


def face(name, *points):
    v, f = parts.setdefault(name, ([], []))
    f.append(tuple(range(len(v), len(v)+len(points))))
    v.extend(points)


def box(name, x, y, z, w, h, d):
    """Centre x, y, z; size w along X, h along Z, d along Y."""
    points = [(x+i*w/2, y+j*d/2, z+k*h/2) for k in (-1, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for ids in [(3, 2, 1, 0), (4, 5, 6, 7)]+[(i, (i+1) % 4, 4+(i+1) % 4, i+4) for i in range(4)]:
        face(name, *(points[i] for i in ids))


def rod(name, a, b, r, n=8):
    a, b = Vector(a), Vector(b)
    axis = (b-a).normalized()
    u = axis.orthogonal().normalized()*r
    v = axis.cross(u)
    ring = [u*math.cos(i*math.tau/n)+v*math.sin(i*math.tau/n) for i in range(n)]
    for i, t in enumerate(ring):
        s = ring[i-1]
        face(name, a+s, a+t, b+t, b+s)
    face(name, *(a+t for t in reversed(ring)))
    face(name, *(b+t for t in ring))


def metre_uv(mesh):
    """Planar UVs in metres: one UV unit is one metre of wall. assemble.py divides by the tile size."""
    uv = mesh.uv_layers.new(name='Metres')
    for f in mesh.polygons:
        n = f.normal
        across = Vector((-n.y, n.x, 0)).normalized() if abs(n.z) < .99999 else Vector((1, 0, 0))
        up = n.cross(across)
        for i in f.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = (p.dot(across), p.dot(up))


def remove_faces(mesh, hidden):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    name = mesh.materials[0].name
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if hidden(name, f)], context='FACES')
    bm.to_mesh(mesh)
    bm.free()


def save_scene(path):
    """Save an uncompressed .blend without the local folders that Blender writes into it."""
    for font in list(bpy.data.fonts):
        bpy.data.fonts.remove(font)  # the letters are meshes already
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=False)
    data = path.read_bytes()
    for local in (str(path.parent), str(Path.home())):
        local = local.encode()
        at = data.find(local)
        while at >= 0:
            end = data.index(b'\0', at, at+PATH_FIELD)
            data = data[:at]+bytes(end-at)+data[end:]
            at = data.find(local, end)
    path.write_bytes(data)


def export(model, out, build, palette, glass, hidden=None):
    """Write <model>-lod0..2.glb and the LOD0 scene. `glass` is (material name, roughness);
    `hidden(material, face)` names the faces that the distant LODs drop."""
    out.mkdir(parents=True, exist_ok=True)
    for lod in range(LODS):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        parts.clear()
        build(lod)
        for name, (verts, faces) in parts.items():
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(verts, [], faces)
            mesh.update()
            mesh.materials.append(material(name, palette[name], glass[1] if name == glass[0] else ROUGHNESS))
            bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
            if hidden and lod == LODS-1:
                remove_faces(mesh, hidden)
            metre_uv(mesh)
        if lod == 0:
            save_scene(out/f'{model}.blend')
        bpy.ops.export_scene.gltf(filepath=str(out/f'{model}-lod{lod}.glb'), export_format='GLB',
                                  export_cameras=False, export_yup=True)
