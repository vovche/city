#!/usr/bin/env python3
"""District administration (way/398592609): deterministic low-poly model -> model.glb + sha256.

Local frame: +x = the long axis of the OSM footprint (the generator's church_axes orientation),
+y up, +z = the left normal of +x, origin at the OSM centroid on the ground. FRONT = (0, ±1) is the
side of the long facade that faced the nearest street in the generator (landmark_front).
The recipe is built on UX = (-1, 0): the generator's shapely footprint axis pointed against +x, and
the triangle split of every obox follows it (parity.py matches the old world 100 %).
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
    'landmark_glass': ((0.2, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.7, 0.55), 0.92, 0.0),
    'landmark_roof': ((0.16, 0.28, 0.22), 0.9, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.9, 0.0),
    'landmark_clock': ((0.93, 0.91, 0.83), 0.9, 0.0),
    'roof_brown': ((0.17, 0.09, 0.05), 0.93, 0.0),
}

FRONT = (0.0, -1.0)  # street facade; the recipe's own axis is UX below
UX = (-1.0, 0.0)  # the generator's raw footprint axis, expressed in the church_axes frame (x reversed)
HALF_LEN = 38.869  # OSM MRR half length along +x
HALF_WID = 14.3684  # OSM MRR half width along +z
# Stone socle below y = 0. The footprint climbs ~3.5 m from the -x end to the +x end, so the
# integrator lifts the model onto the highest ground under it and this socle meets the low end.
PLINTH_DEPTH = 4.0
# Steps from the portico landing (+0.35 m) down to the square in front (~0.8 m below y = 0).
PORTICO_STEPS = (0.05, -0.25, -0.55)
STEP_TREAD = 0.35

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
    centre = (cx, (y0 + y1) / 2.0, cz)
    if 'b' in faces:
        tri_out(material, b0, b2, b1, centre)
        tri_out(material, b1, b2, b3, centre)
    if 't' in faces:
        tri_out(material, t0, t1, t2, centre)
        tri_out(material, t1, t3, t2, centre)
    for tag, p0, p1, q0, q1 in (('l', b0, b1, t0, t1), ('r', b2, b3, t2, t3),
                                ('-', b0, b2, t0, t2), ('+', b1, b3, t1, t3)):
        if tag in faces:
            tri_out(material, p0, p1, q1, centre)
            tri_out(material, p0, q1, q0, centre)


def hip_roof(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    ridge = max(0.2, half_len - half_wid)
    r0 = (cx - ux * ridge, y + rise, cz - uz * ridge)
    r1 = (cx + ux * ridge, y + rise, cz + uz * ridge)
    centre = (cx, y, cz)
    for a, b, c in ((e0, e1, r1), (e0, r1, r0), (e2, e3, r0), (e2, r0, r1), (e1, e2, r1), (e3, e0, r0)):
        tri_out(material, a, b, c, centre)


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


def tri_out(material, a, b, c, out):
    """Triangle wound so its normal points away from the reference point `out`."""
    n = flat_normal(a, b, c)
    gx, gy, gz = (a[0] + b[0] + c[0]) / 3 - out[0], (a[1] + b[1] + c[1]) / 3 - out[1], (a[2] + b[2] + c[2]) / 3 - out[2]
    if n[0] * gx + n[1] * gy + n[2] * gz < 0:
        b, c = c, b
    tri(material, a, b, c)


def prism(material, cx, cz, y, ux, uz, half_w, half_d, rise, out):
    """Triangular prism (pediment): base width 2*half_w along (ux, uz), depth 2*half_d, apex at y+rise."""
    wx, wz = -uz, ux
    pts = {}
    for su in (-1, 1):
        for sw in (-1, 1):
            pts[su, sw] = (cx + ux * su * half_w + wx * sw * half_d, y, cz + uz * su * half_w + wz * sw * half_d)
    apex = {}
    for sw in (-1, 1):
        apex[sw] = (cx + wx * sw * half_d, y + rise, cz + wz * sw * half_d)
    tri_out(material, pts[-1, -1], pts[1, -1], apex[-1], out)
    tri_out(material, pts[1, 1], pts[-1, 1], apex[1], out)
    tri_out(material, pts[-1, -1], apex[-1], apex[1], out)
    tri_out(material, pts[-1, -1], apex[1], pts[-1, 1], out)
    tri_out(material, pts[1, -1], apex[1], apex[-1], out)
    tri_out(material, pts[1, -1], pts[1, 1], apex[1], out)
    tri_out(material, pts[-1, -1], pts[-1, 1], pts[1, 1], out)
    tri_out(material, pts[-1, -1], pts[1, 1], pts[1, -1], out)


def model():
    """One-storey cream building (refs/01.jpg, refs/02.jpg): tall windows in one row, low dark plinth, thin
    cornice, brown hip roof; a four-column portico with a triangular pediment on the street facade (02.jpg)
    and a pedimented attic wall with a clock on the opposite facade (01.jpg)."""
    groups.clear()
    cx = cz = 0.0
    ux, uz = UX
    hl, hw = HALF_LEN, HALF_WID
    base = 0.0  # the ground height is the integrator's placement.y
    fx, fz = FRONT  # the street facade this asset had in the generator
    plinth = base + 0.7
    wall = base + 5.6
    roof_rise = 2.0
    obox('landmark_stone', cx, cz, base - PLINTH_DEPTH, plinth, ux, uz, hl + 0.2, hw + 0.2)
    obox('landmark_plaster', cx, cz, plinth, wall, ux, uz, hl, hw)
    obox('landmark_trim', cx, cz, wall - 0.3, wall + 0.02, ux, uz, hl + 0.28, hw + 0.28)
    hip_roof('roof_brown', cx, cz, wall + 0.02, ux, uz, hl + 0.12, hw + 0.12, roof_rise)
    # One row of tall windows (01.jpg): 14 bays on the long facades, 5 on the end facades.
    bays = [-34, -30, -26, -22, -18, -14, -10, 10, 14, 18, 22, 26, 30, 34]
    wy, wh, ww = base + 1.15, 3.3, 1.3
    for side in (1, -1):
        if (fx, fz) == (fx * side, fz * side):
            continue  # the street facade is done below, with the entrance
        nx, nz = fx * side, fz * side
        facade_row('landmark_trim', 'landmark_glass', cx, cz, ux, uz, nx, nz, bays, wy, ww, wh, hw)
    facade_row('landmark_trim', 'landmark_glass', cx, cz, ux, uz, fx, fz, bays, wy, ww, wh, hw)
    wx, wz = -uz, ux
    for end in (-1, 1):
        facade_row('landmark_trim', 'landmark_glass', cx, cz, wx, wz, ux * end, uz * end,
                   (-10, -5, 0, 5, 10), wy, ww, wh, hl)
    # Entrance door on the street facade, behind the portico (02.jpg).
    window('landmark_trim', 'landmark_glass', cx, cz, ux, uz, fx, fz, 0.0, base + 0.1, 2.0, 3.3, hw)
    # Portico (02.jpg): four columns, entablature, triangular pediment, one step.
    p_hw, ent0, ent1, ped_rise = 4.6, base + 5.0, base + 5.7, 1.9
    step_half = hw + 1.9
    obox('landmark_stone', cx, cz + fz * (hw + 1.1), base - PLINTH_DEPTH, base + 0.35, ux, uz, p_hw + 0.5, 1.3,
         't+-lr')
    for k, top in enumerate(PORTICO_STEPS):
        obox('landmark_stone', cx, cz + fz * (hw + 2.4 + STEP_TREAD * (k + 0.5)), base - PLINTH_DEPTH,
             base + top, ux, uz, p_hw + 0.5, STEP_TREAD / 2, 't+-lr')
    for s in (-3.5, -1.2, 1.2, 3.5):
        obox('landmark_trim', cx + ux * s, cz + fz * (step_half - 0.4), base + 0.35, ent0, ux, uz, 0.3, 0.3, 'tlr+-')
    obox('landmark_trim', cx, cz + fz * (hw + (step_half - hw - 0.4) / 2), ent0, ent1, ux, uz,
         p_hw + 0.4, (step_half - hw - 0.4) / 2 + 0.4)
    prism('landmark_trim', cx, cz + fz * (hw + (step_half - hw - 0.4) / 2), ent1, ux, uz,
          p_hw + 0.4, (step_half - hw - 0.4) / 2 + 0.4, ped_rise, (cx, ent1 - 1.0, cz))
    # Pedimented attic with a clock on the opposite facade (01.jpg).
    obox('landmark_trim', cx, cz - fz * (hw + 0.15), wall - 0.3, wall + 0.5, ux, uz, p_hw, 0.3, 'tlr+-')
    prism('landmark_trim', cx, cz - fz * (hw + 0.15), wall + 0.5, ux, uz, p_hw, 0.3, 1.7, (cx, wall, cz))
    obox('landmark_clock', cx, cz - fz * (hw + 0.45), wall + 0.85, wall + 1.65, ux, uz, 0.4, 0.05, 't+-lr')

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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/civic/administration/build.py'},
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
