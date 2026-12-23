#!/usr/bin/env python3
"""Pokrovsky cathedral (way/185421592): deterministic low-poly model -> model.glb + sha256.

Local frame: +x = the altar (east) axis of the nave, +y up, +z = the left normal of +x, origin at
the OSM centroid on the ground. The world integrator rotates/translates it (assets.merge_into).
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

# Palette entries of map/generator/build_glb.py (name -> sRGB-ish base colour, roughness).
PALETTE = {
    'church_gold': ((0.72, 0.58, 0.16), 0.25, 0.90),
    'church_roof': ((0.22, 0.32, 0.28), 0.90, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.0),
    'landmark_roof': ((0.16, 0.28, 0.22), 0.90, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
}

groups = {}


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
            tri(material, p0, p1, q1)
            tri(material, p0, q1, q0)


def box(material, cx, base, cz, sx, sy, sz):
    x0, x1 = cx - sx / 2, cx + sx / 2
    z0, z1 = cz - sz / 2, cz + sz / 2
    y0, y1 = base, base + sy
    tri(material, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1))
    tri(material, (x0, y0, z0), (x1, y0, z1), (x0, y0, z1))
    tri(material, (x0, y0, z0), (x0, y1, z0), (x1, y1, z0))
    tri(material, (x0, y0, z0), (x1, y1, z0), (x1, y0, z0))
    tri(material, (x1, y0, z1), (x0, y0, z1), (x0, y1, z1))
    tri(material, (x1, y0, z1), (x0, y1, z1), (x1, y1, z1))
    tri(material, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1))
    tri(material, (x0, y1, z0), (x1, y1, z1), (x0, y1, z1))
    tri(material, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1))
    tri(material, (x0, y0, z0), (x0, y1, z1), (x0, y1, z0))
    tri(material, (x1, y0, z1), (x1, y0, z0), (x1, y1, z0))
    tri(material, (x1, y0, z1), (x1, y1, z0), (x1, y1, z1))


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


def frustum(material, cx, cz, y0, y1, r0, r1, sides=10):
    ring0 = [(cx + math.cos(2 * math.pi * i / sides) * r0, y0,
              cz + math.sin(2 * math.pi * i / sides) * r0) for i in range(sides)]
    ring1 = [(cx + math.cos(2 * math.pi * i / sides) * r1, y1,
              cz + math.sin(2 * math.pi * i / sides) * r1) for i in range(sides)]
    for i in range(sides):
        p0, p1 = ring0[i], ring0[(i + 1) % sides]
        q0, q1 = ring1[i], ring1[(i + 1) % sides]
        tri(material, p0, q0, q1)
        tri(material, p0, q1, p1)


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


def arched_row(trim, glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height, offset, cap=0.5):
    for bay in bays:
        window(trim, glass, cx, cz, ux, uz, nx, nz, bay, y0, width, height, offset)
    for bay in bays:
        pediment(trim, cx + ux * bay, cz + uz * bay, y0 + height, ux, uz, nx, nz,
                 width / 2 + 0.12, cap, offset + 0.07)


ONION = ((0.0, 0.60), (0.14, 0.98), (0.34, 1.0), (0.55, 0.72), (0.74, 0.38), (0.90, 0.14), (1.0, 0.03))


def profile_dome(material, x, z, y0, radius, height, profile, sides=8):
    for (t0, r0), (t1, r1) in zip(profile, profile[1:]):
        frustum(material, x, z, y0 + height * t0, y0 + height * t1, radius * r0, radius * r1, sides)


def drum(wall, glass, trim, x, z, y0, y1, radius, sides=8, win_w=0.55, win_h=None):
    frustum(wall, x, z, y0, y1, radius, radius, sides)
    frustum(trim, x, z, y1 - 0.12, y1 + 0.14, radius + 0.22, radius + 0.22, sides)
    win_h = win_h or max(0.8, (y1 - y0) * 0.55)
    face = radius * math.cos(math.pi / sides) + 0.03
    for i in range(sides):
        a = (i + 0.5) * 2.0 * math.pi / sides
        obox(glass, x + math.cos(a) * face, z + math.sin(a) * face,
             y0 + (y1 - y0) * 0.22, y0 + (y1 - y0) * 0.22 + win_h,
             -math.sin(a), math.cos(a), win_w, 0.05, 'lr+-')


def cross(material, x, z, y):
    box(material, x, y, z, 0.14, 1.45, 0.14)
    box(material, x, y + 0.95, z, 0.72, 0.14, 0.14)


def apse(wall, roof, x, z, y0, y1, radius, rise=1.8):
    frustum(wall, x, z, y0, y1, radius, radius, 10)
    frustum(roof, x, z, y1, y1 + rise, radius + 0.1, 0.1, 10)


def at(ex, ez, nx, nz, a, b=0.0):
    return ex * a + nx * b, ez * a + nz * b


def model():
    """White walls with mint belts, green roofs, three gilded domes (перелік пам’яток)."""
    groups.clear()
    cx = cz = 0.0
    base = 0.0
    ex, ez, nx, nz = 1.0, 0.0, 0.0, 1.0
    wall = base + 12.5
    # Nave (a -20..20), transept across it and a west narthex.
    obox('landmark_trim', cx, cz, base - 0.6, wall, ex, ez, 20.0, 9.5)
    obox('landmark_trim', cx, cz, base - 0.6, wall, nx, nz, 14.0, 7.6)
    nxn, nzn = at(ex, ez, nx, nz, -22.5)
    obox('landmark_trim', nxn, nzn, base - 0.6, base + 9.0, ex, ez, 4.3, 8.0)
    hip_roof('landmark_roof', nxn, nzn, base + 9.0, ex, ez, 4.6, 8.3, 2.4)
    hip_roof('landmark_roof', cx, cz, wall, ex, ez, 20.3, 9.8, 3.6)
    hip_roof('landmark_roof', cx, cz, wall, nx, nz, 14.3, 7.9, 3.2)
    # Mint belts around the nave, transept and narthex.
    for y in (3.0, 8.7):
        obox('church_roof', cx, cz, base + y, base + y + 0.6, ex, ez, 20.06, 9.56, 'lr+-')
        obox('church_roof', cx, cz, base + y, base + y + 0.6, nx, nz, 14.06, 7.66, 'lr+-')
    obox('church_roof', nxn, nzn, base + 3.0, base + 3.6, ex, ez, 4.36, 8.06, 'lr+-')
    # Eastern apse.
    ax, az = at(ex, ez, nx, nz, 20.8)
    apse('landmark_trim', 'landmark_roof', ax, az, base - 0.4, base + 9.5, 5.6, 2.6)
    # Two tiers of arched windows on the nave and on the transept ends.
    for side in (1, -1):
        for y0, h, w in ((2.0, 3.2, 1.3), (7.3, 2.6, 1.1)):
            arched_row('landmark_trim', 'landmark_glass', cx, cz, ex, ez, nx * side, nz * side,
                       (-17.5, -13.0, -8.6, 8.6, 13.0, 17.5), base + y0, w, h, 9.5, 0.45)
            arched_row('landmark_trim', 'landmark_glass', cx, cz, ex, ez, nx * side, nz * side,
                       (-4.5, 0.0, 4.5), base + y0, w, h, 14.0, 0.45)
    # West entrance with a pediment.
    window('landmark_trim', 'landmark_glass', nxn, nzn, nx, nz, -ex, -ez, 0.0, base + 0.1,
           2.6, 3.8, 4.3)
    pediment('landmark_trim', nxn, nzn, base + 9.0, nx, nz, -ex, -ez, 6.5, 3.0, 4.35)
    # Central dome: light octagonal drum, gilded onion, lantern and a second small onion.
    drum('landmark_trim', 'landmark_glass', 'church_roof', cx, cz, wall + 3.0, wall + 9.5,
         5.3, 8, 0.8, 3.6)
    profile_dome('church_gold', cx, cz, wall + 9.7, 5.6, 8.5, ONION, 10)
    frustum('landmark_trim', cx, cz, wall + 18.2, wall + 21.0, 1.25, 1.25, 8)
    profile_dome('church_gold', cx, cz, wall + 21.0, 1.5, 2.8, ONION, 8)
    cross('church_gold', cx, cz, wall + 23.8)
    # Two smaller domes over the western corners.
    for side in (1, -1):
        sx, sz = at(ex, ez, nx, nz, -22.5, 5.6 * side)
        drum('landmark_trim', 'landmark_glass', 'church_roof', sx, sz, base + 9.0, base + 13.2,
             2.3, 8, 0.4, 2.0)
        profile_dome('church_gold', sx, sz, base + 13.4, 2.6, 3.8, ONION, 8)
        cross('church_gold', sx, sz, base + 17.2)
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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/churches/pokrovsky-sobor/build.py'},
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
