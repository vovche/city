#!/usr/bin/env python3
"""Railway station (way/1458716005): deterministic low-poly model -> model.glb + sha256.

Local frame: +x = the long axis of the OSM footprint (the generator's church_axes orientation),
+y up, +z = the left normal of +x, origin at the OSM centroid on the ground. FRONT = (0, ±1) is the
side of the long facade that faced the nearest street in the generator (landmark_front); it is the
camera side of refs/01.jpg, image right = +x.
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
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.9, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.9, 0.0),
    'plate_blue': ((0.10, 0.24, 0.44), 0.6, 0.0),
    'roof_brown': ((0.17, 0.09, 0.05), 0.92, 0.0),
    'school_turquoise': ((0.24, 0.62, 0.58), 0.92, 0.0),
}

FRONT = (0.0, 1.0)
HALF_LEN = 13.7804  # OSM MRR half length along +x
HALF_WID = 5.6466  # OSM MRR half width along +z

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




def facade_row(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height, offset=0.0):
    for bay in bays:
        window(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bay, y0, width, height, offset)


def pilasters(mat, cx, cz, ux, uz, nx, nz, bays, y0, y1, offset=0.0):
    for bay in bays:
        px, pz = cx + ux * bay + nx * (offset + 0.10), cz + uz * bay + nz * (offset + 0.10)
        obox(mat, px, pz, y0, y1, ux, uz, 0.24, 0.10)


def quad_up(material, a, b, c, d):
    """Planar roof quad a-b-c-d (counter-clockwise seen from above), flipped so its normal points up."""
    for t in ((a, b, c), (a, c, d)):
        n = flat_normal(*t)
        tri(material, *(t if n[1] >= 0.0 else (t[0], t[2], t[1])))


def face_tri(material, a, b, c, outward):
    """Triangle on a vertical plane, wound so that it faces `outward` (+1/-1 along the plane normal)."""
    n = flat_normal(a, b, c)
    facing = n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2]
    tri(material, *(a, c, b) if facing < 0.0 else (a, b, c))


def gable(material_wall, material_trim, x0, x1, y, z, rise, out, border=0.26, depth=0.05):
    """Gable end on a facade at z: white raking border (outer triangle) over a wall-coloured tympanum."""
    xm = (x0 + x1) / 2
    outer = ((x0 - 0.1, y - 0.1, z + out * depth), (x1 + 0.1, y - 0.1, z + out * depth), (xm, y + rise + 0.1, z + out * depth))
    inner = ((x0 + border, y + border * 0.4, z + out * (depth + 0.03)), (x1 - border, y + border * 0.4, z + out * (depth + 0.03)),
             (xm, y + rise - border, z + out * (depth + 0.03)))
    face_tri(material_trim, *outer, (0.0, 0.0, out))
    face_tri(material_wall, *inner, (0.0, 0.0, out))


def ears(mat, cx, cz, ux, uz, nx, nz, y0, width, height, offset):
    """Cross-shaped window surround: the frame plus tabs at the top and the bottom (refs/01.jpg)."""
    obox(mat, cx + nx * (offset + 0.05), cz + nz * (offset + 0.05), y0 + height - 0.26, y0 + height,
         ux, uz, width / 2 + 0.28, 0.045, 'lr+-')
    obox(mat, cx + nx * (offset + 0.05), cz + nz * (offset + 0.05), y0, y0 + 0.26,
         ux, uz, width / 2 + 0.28, 0.045, 'lr+-')


def model():
    """One-storey turquoise station with white rustication bands, a cross-gabled end wing, a brown
    hipped roof, an entrance pavilion with a pediment and arched openings, a door canopy and the
    station plate. Built from refs/01.jpg (WT-95) instead of the old plaster recipe."""
    groups.clear()
    cx = cz = 0.0
    ux, uz = 1.0, 0.0
    hl, hw = HALF_LEN, HALF_WID
    base = 0.0  # the ground height is the integrator's placement.y
    fx, fz = FRONT  # the town facade (the camera side in refs/01.jpg); image right = +x
    wall = base + 5.2
    wing_x1 = -hl + 6.0  # the gabled wing (x -hl..wing_x1), ridge at its middle
    wing_rise = 2.6
    ris_x, ris_half = 6.0, 2.1  # entrance pavilion on the town facade
    obox('landmark_stone', cx, cz, base - 0.4, base + 0.7, ux, uz, hl + 0.12, hw + 0.12)
    obox('school_turquoise', cx, cz, base + 0.7, wall, ux, uz, hl, hw)
    # White rustication bands around the whole body (six bands on refs/01.jpg).
    for k in range(6):
        y = base + 1.0 + 0.68 * k
        obox('landmark_trim', cx, cz, y, y + 0.14, ux, uz, hl + 0.05, hw + 0.05, 'lr+-')
    obox('landmark_trim', cx, cz, wall - 0.30, wall + 0.03, ux, uz, hl + 0.30, hw + 0.30)
    # Main roof: slopes to +-z, hipped at the far (+x) end; it starts under the wing.
    xa, xe, xr = wing_x1 - 3.0, hl + 0.35, hl - hw
    ye, yr, ze = wall - 0.05, wall + 2.0, hw + 0.35
    quad_up('roof_brown', (xa, ye, -ze), (xe, ye, -ze), (xr, yr, 0.0), (xa, yr, 0.0))
    quad_up('roof_brown', (xe, ye, ze), (xa, ye, ze), (xa, yr, 0.0), (xr, yr, 0.0))
    quad_up('roof_brown', (xr, ye, -ze), (xe, ye, -ze), (xe, ye, ze), (xr, yr, 0.0))
    # Gabled wing: ridge along z, slopes to +-x, gable ends on both long facades.
    xw, ov = -hl + 3.0, 0.35
    quad_up('roof_brown', (-hl - ov, ye, hw + ov), (xw, wall + wing_rise, hw + ov),
            (xw, wall + wing_rise, -hw - ov), (-hl - ov, ye, -hw - ov))
    quad_up('roof_brown', (xw, wall + wing_rise, -hw - ov), (xw, wall + wing_rise, hw + ov),
            (wing_x1 + ov, ye, hw + ov), (wing_x1 + ov, ye, -hw - ov))
    quad_up('roof_brown', (-hl - ov, ye, -hw - ov), (xw, wall + wing_rise, -hw - ov),
            (xw, wall + wing_rise, hw + ov), (-hl - ov, ye, hw + ov))
    for side in (1, -1):
        gable('school_turquoise', 'landmark_trim', -hl, wing_x1, wall, side * hw, wing_rise, side)
    window('landmark_trim', 'landmark_glass', cx, cz, ux, uz, fx, fz, xw, wall + 0.9, 0.7, 0.9, hw)
    # Windows: one tall row (the station is single-storey on refs/01.jpg).
    front = (-11.2, -7.6, -3.8, 2.6, 10.4)
    for bay in front:
        window('landmark_trim', 'landmark_glass', cx, cz, ux, uz, fx, fz, bay, base + 1.0, 1.1, 2.1, hw)
        ears('landmark_trim', cx, cz, ux, uz, fx, fz, base + 1.0, 1.1, 2.1, hw)
    for bay in (-11.0, -6.6, -2.2, 2.2, 6.6, 11.0):
        window('landmark_trim', 'landmark_glass', cx, cz, ux, uz, -fx, -fz, bay, base + 1.0, 1.1, 2.1, hw)
    for end in (-1, 1):
        for bay in (-2.6, 2.6):
            window('landmark_trim', 'landmark_glass', cx, cz, 0.0, 1.0, float(end), 0.0, bay, base + 1.0, 1.1, 2.1, hl)
    # Door with a brown canopy on two struts, station plate above the window to its left.
    obox('door_wood', cx + fx * (hw + 0.05), cz + fz * (hw + 0.05), base + 0.1, base + 2.6, ux, uz, 0.55, 0.05)
    for a, b, c, d in (((-0.9, 3.75, hw), (1.3, 3.75, hw), (1.3, 3.2, hw + 1.4), (-0.9, 3.2, hw + 1.4)),):
        quad_up('door_wood', a, b, c, d)
        quad_up('door_wood', d, c, b, a)
    for s in (-0.8, 1.2):
        obox('landmark_roof_dark', s, hw + 1.3, base + 2.5, base + 3.2, ux, uz, 0.04, 0.04)
    obox('plate_blue', -3.8, fz * (hw + 0.05), base + 4.0, base + 4.65, ux, uz, 1.5, 0.05)
    # Entrance pavilion: projecting box, cornice, pediment with a red gable roof, arched openings.
    obox('school_turquoise', ris_x, cz + fz * 0.35, base + 0.7, wall + 1.0, ux, uz, ris_half, hw + 0.35)
    obox('landmark_stone', ris_x, cz + fz * 0.35, base - 0.4, base + 0.7, ux, uz, ris_half + 0.1, hw + 0.45)
    obox('landmark_trim', ris_x, cz + fz * 0.35, wall + 0.75, wall + 1.05, ux, uz, ris_half + 0.2, hw + 0.5)
    gable('school_turquoise', 'landmark_trim', ris_x - 2.3, ris_x + 2.3, wall + 1.05, hw + 0.35, 1.65, 1)
    zr0, zr1 = hw + 0.7, hw - 2.4
    quad_up('roof_brown', (ris_x - 2.5, wall + 1.0, zr1), (ris_x - 2.5, wall + 1.0, zr0),
            (ris_x, wall + 2.7, zr0), (ris_x, wall + 2.7, zr1))
    quad_up('roof_brown', (ris_x + 2.5, wall + 1.0, zr0), (ris_x + 2.5, wall + 1.0, zr1),
            (ris_x, wall + 2.7, zr1), (ris_x, wall + 2.7, zr0))
    quad_up('roof_brown', (ris_x, wall + 2.7, zr1), (ris_x, wall + 2.7, zr0),
            (ris_x - 2.5, wall + 1.0, zr0), (ris_x - 2.5, wall + 1.0, zr1))
    for k in range(6):
        y = base + 1.0 + 0.68 * k
        obox('landmark_trim', ris_x, cz + fz * 0.35, y, y + 0.14, ux, uz, ris_half + 0.05, hw + 0.40, 'lr+-')
    for bay in (ris_x - 1.25, ris_x + 1.25):
        window('landmark_trim', 'landmark_glass', cx, cz, ux, uz, fx, fz, bay, base + 1.0, 0.9, 2.5, hw + 0.70)
        ears('landmark_trim', cx, cz, ux, uz, fx, fz, base + 1.0, 0.9, 2.5, hw + 0.70)
    obox('door_wood', ris_x, fz * (hw + 0.72), base + 0.1, base + 2.5, ux, uz, 0.5, 0.06)
    obox('landmark_trim', ris_x, fz * (hw + 0.72), base + 2.5, base + 2.8, ux, uz, 0.65, 0.06)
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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/civic/railway-station/build.py'},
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
