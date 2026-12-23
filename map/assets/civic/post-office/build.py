#!/usr/bin/env python3
"""Ukrposhta central post office (way/189512027): deterministic low-poly model -> model.glb.

Local frame: +x = the long axis of the OSM outline, +y up, +z = the left normal of +x, origin at
the OSM centroid on the ground (y = 0). The world integrator rotates/translates it
(assets.resolve_placement: yaw = atan2 of the outline axis + placement.yaw, y = terrain base).
No random(), no clocks: the same interpreter writes the same bytes.

Usage: python3 build.py [--out model.glb] [--no-write-hash]
"""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
GENERATOR = 'bell-wt assets/civic/post-office/build.py'

# Palette entries of map/generator/build_glb.py (name -> sRGB-ish base colour, roughness, metallic).
PALETTE = {
    'shop_sign': ((0.92, 0.90, 0.82), 0.85, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.70, 0.55), 0.92, 0.0),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.90, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
}

groups = {}


def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))

def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))


OBOX_ALL = 'tblr+-'


def obox(material, cx, cz, y0, y1, ux, uz, half_len, half_wid, faces=OBOX_ALL):
    wx, wz = -uz, ux

    def corner(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)
    b0 = corner(-half_len, -half_wid, y0)
    b1 = corner(-half_len, half_wid, y0)
    b2 = corner(half_len, -half_wid, y0)
    b3 = corner(half_len, half_wid, y0)
    t0 = corner(-half_len, -half_wid, y1)
    t1 = corner(-half_len, half_wid, y1)
    t2 = corner(half_len, -half_wid, y1)
    t3 = corner(half_len, half_wid, y1)
    if 'b' in faces:
        tri(material, b0, b2, b1)
        tri(material, b1, b2, b3)
    if 't' in faces:
        tri(material, t0, t1, t2)
        tri(material, t1, t3, t2)
    for tag, p0, p1, q0, q1 in (('l', b0, b1, t0, t1), ('r', b2, b3, t2, t3),
                                ('-', b0, b2, t0, t2), ('+', b1, b3, t1, t3)):
        if tag in faces:
            # Same quad as the generator, split along the other diagonal (p1-q0) the way the old
            # world GLB tessellated box faces (the old parity check compares centroids).
            tri(material, p0, p1, q0)
            tri(material, p1, q1, q0)


def hip_roof(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    ridge = max(0.2, half_len - half_wid)
    r0 = (cx - ux * ridge, y + rise, cz - uz * ridge)
    r1 = (cx + ux * ridge, y + rise, cz + uz * ridge)
    tri(material, e0, e1, r1)
    tri(material, e0, r1, r0)
    tri(material, e2, e3, r0)
    tri(material, e2, r0, r1)
    tri(material, e1, e2, r1)
    tri(material, e3, e0, r0)


def pediment(material, cx, cz, y, ux, uz, nx, nz, half_w, rise, depth=0.18):
    a = (cx - ux * half_w + nx * depth, y, cz - uz * half_w + nz * depth)
    b = (cx + ux * half_w + nx * depth, y, cz + uz * half_w + nz * depth)
    apex = (cx + nx * depth, y + rise, cz + nz * depth)
    tri(material, a, b, apex)
    tri(material, b, a, apex)


def window(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, s, y0, width, height, offset=0.0):
    px, pz = cx + ux * s + nx * (offset + 0.05), cz + uz * s + nz * (offset + 0.05)
    obox(mat_frame, px, pz, y0, y0 + height, ux, uz, width / 2 + 0.10, 0.045)
    gx, gz = cx + ux * s + nx * (offset + 0.09), cz + uz * s + nz * (offset + 0.09)
    obox(mat_glass, gx, gz, y0 + 0.12, y0 + height - 0.12, ux, uz,
         max(0.15, width / 2 - 0.08), 0.035)


def facade_row(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height,
               offset=0.0):
    for bay in bays:
        window(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bay, y0, width, height, offset)


# OSM way/189512027: MRR half length / half width.
HL, HW = 28.451, 6.834


def model():
    """Central post office: rusticated stone plinth, three storeys and a flat roof.

    1:1 port of build_post_office (map/generator/build_data.py) with cx = cz = 0, ux = 1, uz = 0,
    base = 0. Model +x is the east-pointing outline axis (church_axes), opposite to the recipe's MRR axis;
    the street (Ivana Shapovala) then lies on the -z side, so the facade normal is (0, -1).
    """
    groups.clear()
    cx = cz = 0.0
    ux, uz = 1.0, 0.0
    hl, hw = HL, HW
    base = 0.0
    fx, fz = 0.0, -1.0
    wx, wz = -uz, ux
    plinth = base + 1.1
    wall = base + 13.0
    top = base + 13.5
    obox('landmark_stone', cx, cz, base - 0.4, plinth, ux, uz, hl + 0.10, hw + 0.10)
    obox('landmark_plaster', cx, cz, plinth, wall, ux, uz, hl, hw)
    obox('landmark_trim', cx, cz, wall - 0.40, wall + 0.02, ux, uz,
         hl + 0.28, hw + 0.28)
    obox('landmark_roof_dark', cx, cz, wall, wall + 0.14, ux, uz,
         hl - 0.15, hw - 0.15)
    # Parapet as four strips so the flat roof stays visible from above.
    for side in (1, -1):
        obox('landmark_trim', cx + fx * side * (hw + 0.04),
             cz + fz * side * (hw + 0.04), wall, top, ux, uz, hl + 0.08, 0.22)
    for end in (1, -1):
        obox('landmark_trim', cx + ux * end * (hl + 0.04),
             cz + uz * end * (hl + 0.04), wall, top, wx, wz, hw + 0.08, 0.22)
    # Rusticated plinth: three stone grooves under the ground-floor sills.
    for y in (base + 0.30, base + 0.62, base + 0.92):
        for side in (1, -1):
            obox('landmark_trim', cx + fx * side * (hw + 0.10),
                 cz + fz * side * (hw + 0.10), y, y + 0.06, ux, uz,
                 hl + 0.10, 0.06)
        for end in (1, -1):
            obox('landmark_trim', cx + ux * end * (hl + 0.10),
                 cz + uz * end * (hl + 0.10), y, y + 0.06, wx, wz,
                 hw + 0.10, 0.06)
    # Ground floor: post hall windows; upper floors: two regular window rows.
    ground_bays = (-19.2, -14.4, -9.6, 9.6, 14.4, 19.2)
    upper_bays = (-24.0, -19.2, -14.4, -9.6, -4.8, 4.8, 9.6, 14.4, 19.2, 24.0)
    end_bays = (-4.0, 0.0, 4.0)
    for side in (1, -1):
        nx, nz = fx * side, fz * side
        facade_row('landmark_trim', 'landmark_glass', cx, cz, ux, uz, nx, nz,
                   ground_bays, base + 1.25, 2.3, 2.2, hw + 0.06)
        facade_row('landmark_trim', 'landmark_glass', cx, cz, ux, uz, nx, nz,
                   upper_bays, base + 4.60, 1.20, 2.2, hw)
        facade_row('landmark_trim', 'landmark_glass', cx, cz, ux, uz, nx, nz,
                   upper_bays, base + 8.50, 1.20, 2.2, hw)
    for end in (1, -1):
        nx, nz = ux * end, uz * end
        facade_row('landmark_trim', 'landmark_glass', cx, cz, wx, wz, nx, nz,
                   (0.0,), base + 1.25, 2.0, 2.2, hl + 0.06)
        facade_row('landmark_trim', 'landmark_glass', cx, cz, wx, wz, nx, nz,
                   end_bays, base + 4.60, 1.20, 2.2, hl)
        facade_row('landmark_trim', 'landmark_glass', cx, cz, wx, wz, nx, nz,
                   end_bays, base + 8.50, 1.20, 2.2, hl)
    # Central entrance and the street sign over it.
    window('landmark_trim', 'landmark_glass', cx, cz, ux, uz, fx, fz,
           0.0, base + 0.15, 2.8, 3.0, hw + 0.06)
    sign_x, sign_z = cx + fx * (hw + 0.22), cz + fz * (hw + 0.22)
    obox('shop_sign', sign_x, sign_z, base + 3.55, base + 4.25, ux, uz, 2.6, 0.10)
    return {name: list(tris) for name, tris in sorted(groups.items())}

def flat_normal(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    return (0.0, 1.0, 0.0) if length < 1e-12 else (nx / length, ny / length, nz / length)


def pad4(data, fill=b'\0'):
    return data + fill * ((-len(data)) % 4)


def write_glb(mats, node_name):
    """Minimal glTF 2.0: one node/mesh, one primitive per material, flat normals, no textures."""
    binary = bytearray()
    views, accessors, primitives, materials = [], [], [], []
    for name, tris in mats.items():
        pos = bytearray()
        nrm = bytearray()
        idx = bytearray()
        lo = [1e30] * 3
        hi = [-1e30] * 3
        for t, (a, b, c) in enumerate(tris):
            n = flat_normal(a, b, c)
            for v in (a, b, c):
                pos += struct.pack('<3f', *v)
                nrm += struct.pack('<3f', *n)
                for k in range(3):
                    lo[k] = min(lo[k], v[k])
                    hi[k] = max(hi[k], v[k])
            idx += struct.pack('<3I', 3 * t, 3 * t + 1, 3 * t + 2)
        first = len(accessors)
        for data, target in ((pos, 34962), (nrm, 34962), (idx, 34963)):
            binary += b'\0' * ((-len(binary)) % 4)
            views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data), 'target': target})
            binary += data
        count = 3 * len(tris)
        accessors.append({'bufferView': len(views) - 3, 'componentType': 5126, 'count': count,
                          'type': 'VEC3', 'min': [round(v, 6) for v in lo], 'max': [round(v, 6) for v in hi]})
        accessors.append({'bufferView': len(views) - 2, 'componentType': 5126, 'count': count, 'type': 'VEC3'})
        accessors.append({'bufferView': len(views) - 1, 'componentType': 5125, 'count': count, 'type': 'SCALAR'})
        color, rough, metal = PALETTE[name]
        materials.append({'name': name, 'pbrMetallicRoughness': {
            'baseColorFactor': [*color, 1.0], 'metallicFactor': metal, 'roughnessFactor': rough}})
        primitives.append({'attributes': {'POSITION': first, 'NORMAL': first + 1}, 'indices': first + 2,
                           'material': len(materials) - 1, 'mode': 4})
    doc = {
        'asset': {'version': '2.0', 'generator': GENERATOR},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'name': node_name, 'mesh': 0}],
        'meshes': [{'name': node_name, 'primitives': primitives}],
        'materials': materials, 'accessors': accessors, 'bufferViews': views,
        'buffers': [{'byteLength': len(binary)}],
    }
    js = pad4(json.dumps(doc, separators=(',', ':'), sort_keys=True).encode(), b' ')
    bn = pad4(bytes(binary))
    total = 12 + 8 + len(js) + 8 + len(bn)
    return (struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js
            + struct.pack('<II', len(bn), 0x004E4942) + bn)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=HERE / 'model.glb')
    parser.add_argument('--no-write-hash', action='store_true', help='do not update asset.json model.sha256')
    args = parser.parse_args()
    meta_path = HERE / 'asset.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    mats = model()
    glb = write_glb(mats, f"static/asset/{meta['id']}")
    args.out.write_bytes(glb)
    digest = hashlib.sha256(glb).hexdigest()
    triangles = sum(len(t) for t in mats.values())
    if args.out.resolve() == (HERE / 'model.glb').resolve() and not args.no_write_hash:
        meta['model']['sha256'] = digest
        meta['model']['triangles'] = triangles
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'out': str(args.out), 'sha256': digest, 'triangles': triangles, 'bytes': len(glb),
                      'materials': {k: len(v) for k, v in mats.items()}}))


if __name__ == '__main__':
    main()
