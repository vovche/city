#!/usr/bin/env python3
"""Naftovyk hotel (way/488774765): deterministic low-poly model -> model.glb + sha256.

Local frame: +x = the long axis of the OSM footprint (the generator's church_axes orientation),
+y up, +z = the left normal of +x, origin at the OSM centroid on the ground. FRONT = (0, ±1) is the
side of the long facade that faced the nearest street in the generator (landmark_front).
The recipe is built on UX = (-1, 0): the generator's footprint axis pointed against +x (image right
on refs/01.jpg); s runs along UX from the far end to the tower end, w towards FRONT.
The world integrator rotates/translates it (assets.merge_into). No random(), no clocks.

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
    'door_wood': ((0.28, 0.15, 0.07), 0.9, 0.0),
    'landmark_glass': ((0.2, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.7, 0.55), 0.92, 0.0),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.9, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.9, 0.0),
    'roof_red': ((0.26, 0.07, 0.045), 0.92, 0.0),
    'shop_sign': ((0.92, 0.9, 0.82), 0.85, 0.0),
}

FRONT = (0.0, -1.0)  # street facade side (the generator's landmark_front)
UX = (-1.0, 0.0)  # the generator's raw footprint axis in the church_axes frame (x reversed)
HALF_LEN = 33.6199  # OSM MRR half length along +x
HALF_WID = 22.4838  # OSM MRR half width along +z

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


def tri_out(material, a, b, c, out):
    """Triangle wound so that its flat normal points along `out` (roofs: up/outwards)."""
    n = flat_normal(a, b, c)
    if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0.0:
        a, c = c, a
    tri(material, a, b, c)


def hip_roof(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    ridge = max(0.2, half_len - half_wid)
    r0 = (cx - ux * ridge, y + rise, cz - uz * ridge)
    r1 = (cx + ux * ridge, y + rise, cz + uz * ridge)
    down = (0.0, 1.0, 0.0)
    tri_out(material, e0, e1, r1, down)
    tri_out(material, e0, r1, r0, down)
    tri_out(material, e2, e3, r0, down)
    tri_out(material, e2, r0, r1, down)
    tri_out(material, e1, e2, r1, (ux, 0.3, uz))
    tri_out(material, e3, e0, r0, (-ux, 0.3, -uz))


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




def facade_row(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height, offset=0.0):
    for bay in bays:
        window(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bay, y0, width, height, offset)


def pilasters(mat, cx, cz, ux, uz, nx, nz, bays, y0, y1, offset=0.0):
    for bay in bays:
        px, pz = cx + ux * bay + nx * (offset + 0.10), cz + uz * bay + nz * (offset + 0.10)
        obox(mat, px, pz, y0, y1, ux, uz, 0.24, 0.10)


SIDES = 12  # tower facets; vertices at 15 deg + i*30 deg, so facets face -90, -150, -30 deg


def ring(material, cx, cz, y0, y1, r0, r1, sides=SIDES):
    """Closed side surface of a truncated cone (same helper idea as crl-hospital add_frustum)."""
    ring0 = [(cx + math.cos(2 * math.pi * i / sides + math.pi / sides) * r0, y0,
              cz + math.sin(2 * math.pi * i / sides + math.pi / sides) * r0) for i in range(sides)]
    ring1 = [(cx + math.cos(2 * math.pi * i / sides + math.pi / sides) * r1, y1,
              cz + math.sin(2 * math.pi * i / sides + math.pi / sides) * r1) for i in range(sides)]
    for i in range(sides):
        p0, p1 = ring0[i], ring0[(i + 1) % sides]
        q0, q1 = ring1[i], ring1[(i + 1) % sides]
        tri(material, p0, q0, q1)
        tri(material, p0, q1, p1)


def cap(material, cx, cz, y, r, sides=SIDES):
    top = (cx, y, cz)
    for i in range(sides):
        a = (cx + math.cos(2 * math.pi * i / sides + math.pi / sides) * r, y,
             cz + math.sin(2 * math.pi * i / sides + math.pi / sides) * r)
        b = (cx + math.cos(2 * math.pi * (i + 1) / sides + math.pi / sides) * r, y,
             cz + math.sin(2 * math.pi * (i + 1) / sides + math.pi / sides) * r)
        n = flat_normal(top, a, b)
        tri(material, *( (top, a, b) if n[1] > 0.0 else (top, b, a)))


def model():
    """Three-storey pale-plaster hotel with a red hipped roof, a two-storey annex and a round
    corner tower with a red skirt cap and a mast (refs/01.jpg, WT-95) instead of the old flat-roof
    recipe. s runs along UX from the far end to the tower end; w = FRONT side is positive."""
    groups.clear()
    ux, uz = UX
    wx, wz = -uz, ux  # +w points to the FRONT facade
    fx, fz = FRONT
    hl, hw = HALF_LEN, HALF_WID
    base = 0.0  # the ground height is the integrator's placement.y

    def at(s, w):
        return ux * s + wx * w, uz * s + wz * w

    wall, annex_wall = base + 10.2, base + 7.2
    s_t = hl - 12.0  # junction of the three-storey block (s < s_t) and the annex (s > s_t)
    ts, tw, tr = s_t, hw - 0.9, 3.3  # tower centre (s, w) and radius: on the corner, projecting 2.4 m
    frame, glass = 'door_wood', 'landmark_glass'
    cx = cz = 0.0
    obox('landmark_stone', cx, cz, base - 0.4, base + 0.8, ux, uz, hl + 0.15, hw + 0.15)
    main_c, main_h = (s_t - hl) / 2, (s_t + hl) / 2
    obox('landmark_plaster', *at(main_c, 0.0), base + 0.8, wall, ux, uz, main_h, hw)
    obox('landmark_plaster', *at((s_t + hl) / 2, 0.0), base + 0.8, annex_wall, ux, uz, (hl - s_t) / 2, hw)
    obox('landmark_trim', *at(main_c, 0.0), wall - 0.3, wall + 0.02, ux, uz, main_h + 0.3, hw + 0.3)
    obox('landmark_trim', *at((s_t + hl) / 2, 0.0), annex_wall - 0.25, annex_wall + 0.02, ux, uz,
         (hl - s_t) / 2 + 0.3, hw + 0.3)
    hip_roof('roof_red', *at(main_c, 0.0), wall, ux, uz, main_h + 0.6, hw + 0.6, 3.2)
    hip_roof('roof_red', *at((s_t + hl) / 2, 0.0), annex_wall, ux, uz, (hl - s_t) / 2 + 0.6, hw + 0.6, 2.4)
    # Windows: three storeys on the main block (pairs on the street), two on the annex.
    floors = ((base + 1.0, 1.1, 2.2), (base + 4.4, 1.1, 1.7), (base + 7.4, 1.1, 1.7))
    door_s = main_c
    for k in range(10):
        c = -hl + 3.6 + 5.2 * k
        for fl, (y0, width, height) in enumerate(floors):
            for bay in (c - 0.8, c + 0.8):
                if fl == 0 and c == door_s:
                    continue
                window(frame, glass, cx, cz, ux, uz, fx, fz, bay, y0, width, height, hw)
    for k in range(7):
        c = -27.0 + 7.8 * k
        for y0, width, height in floors:
            for bay in (c - 0.8, c + 0.8):
                window(frame, glass, cx, cz, ux, uz, -fx, -fz, bay, y0, width, height, hw)
    for y0, width, height in floors:
        for bay in (-10.0, 0.0, 10.0):
            window(frame, glass, cx, cz, wx, wz, -ux, -uz, bay, y0, width, height, hl)
    annex_floors = floors[:2]
    for y0, width, height in annex_floors:
        for bay in (26.6, 29.5, 32.2):
            window(frame, glass, cx, cz, ux, uz, fx, fz, bay, y0, width, height, hw)
        for bay in (25.0, 31.0):
            window(frame, glass, cx, cz, ux, uz, -fx, -fz, bay, y0, width, height, hw)
        for bay in (-14.0, -6.0, 2.0, 10.0):
            window(frame, glass, cx, cz, wx, wz, ux, uz, bay, y0, width, height, hl)
    # Entrance and the hotel nameplate (letters are not modelled) on the street facade.
    window(frame, 'door_wood', cx, cz, ux, uz, fx, fz, door_s, base + 0.1, 1.9, 2.7, hw)
    obox('shop_sign', *at(door_s, hw + 0.08), base + 3.35, base + 4.05, ux, uz, 2.3, 0.07)
    # Round corner tower: plinth, plaster shaft, red band, red skirt cap, drum, mast.
    tcx, tcz = at(ts, tw)
    ring('landmark_stone', tcx, tcz, base - 0.4, base + 0.8, tr + 0.15, tr + 0.15)
    ring('landmark_plaster', tcx, tcz, base + 0.8, wall - 0.5, tr, tr)
    ring('roof_red', tcx, tcz, base + 6.5, base + 7.0, tr + 0.15, tr + 0.15)
    ring('roof_red', tcx, tcz, wall - 0.5, wall - 0.2, tr + 0.2, tr + 0.2)
    ring('roof_red', tcx, tcz, wall - 0.2, wall + 1.1, tr + 0.2, 2.3)
    ring('roof_red', tcx, tcz, wall + 1.1, wall + 1.8, 2.3, 2.3)
    cap('roof_red', tcx, tcz, wall + 1.8, 2.4)
    obox('landmark_roof_dark', tcx, tcz, wall + 1.8, wall + 1.95, ux, uz, 0.5, 0.5)
    ring('landmark_roof_dark', tcx, tcz, wall + 1.95, base + 18.0, 0.14, 0.06, 6)
    for deg in (-150, -90, -30):  # ribbon windows on the street-facing facets
        th = math.radians(deg)
        window(frame, glass, tcx, tcz, math.sin(th), -math.cos(th), math.cos(th), math.sin(th),
               0.0, base + 9.3, 1.3, 1.6, tr - 0.05)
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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/civic/hotel-naftovyk/build.py'},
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
