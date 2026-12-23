#!/usr/bin/env python3
"""Portal shopping centre (way/180934747): deterministic low-poly model -> model.glb + sha256. WT-104.

Operator descriptions (photo 2026-12-03 from Batyuka street; photo 2019 from the Batyuka side):
a red corner cube (~14x14 m, ~12 m) with corner glazing, a light nameplate and a thin lightning mast
on the flat roof; a low hall (~7.5 m) in light sandwich panels with a red plinth, red pilasters
every ~12 m and a row of banners in the upper half; a taller red block (~12 m) at the north end;
low grey roof slopes with a few vents.

Local frame: +x = the long axis of the OSM footprint (the generator's church_axes orientation),
+y up, +z = the left normal of +x, origin at the OSM centroid on the ground.
World corners of the footprint (x, z): 770.7,783.6 -> local (+x,-z) north end; 745.1,877.4 ->
(-x,-z); 813.8,894.9 -> (-x,+z) = the red cube; 840.9,802.7 -> (+x,+z). Batyuka street with the
parked cars lies along local -z (west, aerial-z18 5_5). See notes.md.
No random(), no clocks, no paths outside this directory.

Usage: python3 build.py [--out model.glb] [--no-write-hash]
"""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Palette entries of map/generator/build_glb.py (name -> base colour, roughness, metallic).
PALETTE = {
    'awning_blue': ((0.08, 0.18, 0.38), 0.9, 0.0),
    'awning_cream': ((0.72, 0.64, 0.48), 0.9, 0.0),
    'awning_green': ((0.09, 0.32, 0.16), 0.9, 0.0),
    'awning_red': ((0.52, 0.09, 0.07), 0.9, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.70, 0.55), 0.92, 0.0),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.90, 0.0),
    'landmark_rose': ((0.82, 0.55, 0.52), 0.92, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
    'roof_gray': ((0.13, 0.13, 0.13), 0.90, 0.0),
    'roof_metal': ((0.30, 0.33, 0.34), 0.45, 0.6),
    'roof_red': ((0.26, 0.07, 0.045), 0.92, 0.0),
    'shop_sign': ((0.92, 0.90, 0.82), 0.85, 0.0),
}

HL, HW = 48.62, 36.41  # OSM MRR half length along +x / half width along +z (landmark_frame)
HALL_H = 7.6  # hall wall height
BLOCK_D, BLOCK_H = 12.0, 11.5  # red end block at +x: depth along x, height
CUBE, CUBE_H = 14.0, 12.0  # corner cube: edge in plan, height
WALL, RED, GLASS, ROOF = 'landmark_trim', 'awning_red', 'landmark_glass', 'roof_gray'
SIGN, GREEN, SEAM, DARK, METAL, STRIP = ('shop_sign', 'awning_green', 'roof_red', 'landmark_roof_dark',
                                         'roof_metal', 'landmark_plaster')
BANNERS = ('awning_blue', 'awning_green', 'landmark_rose', 'awning_cream')  # fixed order, cycled
UP, DOWN = (0.0, 1.0, 0.0), (0.0, -1.0, 0.0)

groups = {}


# 2026-12-04, operator's correction: the glazed red corner cube stands on the NORTH corner by the
# Batyuka bridge, not on the south one. The recipe below is written for the old layout; every
# triangle is mirrored along x here (winding swapped), which also sends the red end block south.
X_MIRROR = True


def tri(material, a, b, c):
    if X_MIRROR:
        a, b, c = (-a[0], a[1], a[2]), (-b[0], b[1], b[2]), (-c[0], c[1], c[2])
        b, c = c, b
    groups.setdefault(material, []).append((a, b, c))


def flat_normal(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    return UP if length < 1e-12 else (nx / length, ny / length, nz / length)


def quad(material, p0, p1, p2, p3, out):
    """Flat quad wound so that its normal points along `out`."""
    n = flat_normal(p0, p1, p2)
    p = (p0, p1, p2, p3) if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0.0 else (p0, p3, p2, p1)
    tri(material, p[0], p[1], p[2])
    tri(material, p[0], p[2], p[3])


def box(material, x0, x1, y0, y1, z0, z1, faces='b-+tzl'):
    """Axis-aligned box. Faces: b(ottom) t(op) -(x) +(x) z(-z side) l(+z side)."""
    x0, x1 = min(x0, x1), max(x0, x1)
    y0, y1 = min(y0, y1), max(y0, y1)
    z0, z1 = min(z0, z1), max(z0, z1)
    if 't' in faces:
        quad(material, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1), UP)
    if 'b' in faces:
        quad(material, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), DOWN)
    if '-' in faces:
        quad(material, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (-1.0, 0.0, 0.0))
    if '+' in faces:
        quad(material, (x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0), (1.0, 0.0, 0.0))
    if 'z' in faces:
        quad(material, (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (0.0, 0.0, -1.0))
    if 'l' in faces:
        quad(material, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (0.0, 0.0, 1.0))


def plate(material, axis, sign, plane, a, b, y0, y1, off):
    """Flat rectangle on a vertical wall. axis/sign = outward normal, e.g. ('x', +1) = +x face;
    `plane` = wall coordinate along that axis; a..b = extent along the other horizontal axis;
    `off` = protrusion outward from the wall."""
    w = plane + sign * off
    out = (sign, 0.0, 0.0) if axis == 'x' else (0.0, 0.0, sign)
    if axis == 'x':
        quad(material, (w, y0, a), (w, y0, b), (w, y1, b), (w, y1, a), out)
    else:
        quad(material, (a, y0, w), (b, y0, w), (b, y1, w), (a, y1, w), out)


def beam(material, a, b, r):
    """Triangular prism between two points (mast, stays)."""
    dx, dy, dz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    ex, ey, ez = dx / length, dy / length, dz / length
    px, py, pz = (ez, 0.0, -ex) if abs(ey) > 0.5 else (-ey, ex, 0.0)  # unit, perpendicular
    qx, qy, qz = ey * pz - ez * py, ez * px - ex * pz, ex * py - ey * px
    ring0 = [(a[0] + r * (math.cos(t) * px + math.sin(t) * qx),
              a[1] + r * (math.cos(t) * py + math.sin(t) * qy),
              a[2] + r * (math.cos(t) * pz + math.sin(t) * qz)) for t in (0.0, 2.0943951, 4.1887902)]
    for i in range(3):
        p0, p1 = ring0[i], ring0[(i + 1) % 3]
        q0, q1 = (p0[0] + dx, p0[1] + dy, p0[2] + dz), (p1[0] + dx, p1[1] + dy, p1[2] + dz)
        out = ((p0[0] + p1[0]) / 2 - a[0] - dx / 2, (p0[1] + p1[1]) / 2 - a[1] - dy / 2,
               (p0[2] + p1[2]) / 2 - a[2] - dz / 2)
        quad(material, p0, p1, q1, q0, out)
        cap = (q0, q1, b) if flat_normal(q0, q1, b)[0] * ex + flat_normal(q0, q1, b)[1] * ey \
            + flat_normal(q0, q1, b)[2] * ez >= 0.0 else (q1, q0, b)
        tri(material, *cap)


def ridge(material, x0, x1, zc, half_w, y, rise):
    """Low two-slope ridge (prism with triangular ends) over the hall, running along +x."""
    e0, e1, e2, e3 = (x0, y, zc - half_w), (x0, y, zc + half_w), (x1, y, zc + half_w), (x1, y, zc - half_w)
    r0, r1 = (x0, y + rise, zc), (x1, y + rise, zc)
    quad(material, e0, e3, r1, r0, (0.0, 1.0, -1.0))
    quad(material, e1, e2, r1, r0, (0.0, 1.0, 1.0))
    tri(material, e0, r0, e1)
    tri(material, e1, r0, e0)
    tri(material, e2, r1, e3)
    tri(material, e3, r1, e2)


def banner(axis, sign, plane, centre, colour):
    """Light banner 3x2 m with a coloured spot (upper half of the facade)."""
    plate(SIGN, axis, sign, plane, centre - 1.5, centre + 1.5, 4.3, 6.4, 0.10)
    plate(colour, axis, sign, plane, centre - 1.1, centre + 1.1, 4.6, 6.1, 0.13)


def opening(axis, sign, plane, centre, width, y0, height):
    """Rectangular window/door: light frame plate + glass plate."""
    plate(WALL, axis, sign, plane, centre - width / 2 - 0.2, centre + width / 2 + 0.2,
          y0 - 0.15, y0 + height + 0.15, 0.07)
    plate(GLASS, axis, sign, plane, centre - width / 2, centre + width / 2, y0, y0 + height, 0.11)


def model():
    """Portal mall: hall, red end block, red corner cube with glazing, nameplates, roof ridges."""
    groups.clear()
    bx = HL - BLOCK_D  # hall / red block junction along x
    # --- shell: plinth slab, hall, red end block, corner cube ------------------------
    box('landmark_stone', -HL - 0.15, HL + 0.15, -0.4, 0.1, -HW - 0.15, HW + 0.15, 't')
    box(WALL, -HL, bx, 0.0, HALL_H, -HW, HW, 'b-+zl')
    box(RED, bx, HL, 0.0, BLOCK_H, -HW, HW)
    box(RED, -HL, -HL + CUBE, 0.0, CUBE_H, -HW, -HW + CUBE)
    quad(ROOF, (-HL, HALL_H, -HW), (bx, HALL_H, -HW), (bx, HALL_H, HW), (-HL, HALL_H, HW), UP)
    # Two low light ridges along the long axis (beige strips on the aerial) and vents.
    for zc in (-10.5, 10.5):
        ridge(STRIP, -HL + 1.5, bx - 1.5, zc, 5.5, HALL_H, 1.4)
    for vx in (-30.0, -2.0, 24.0):
        box(METAL, vx - 1.2, vx + 1.2, HALL_H, HALL_H + 1.0, -1.6, -0.2)
    # --- Batyuka facade (local -z, x from -HL to bx): plinth, pilasters, banners, doors ---
    for k in range(8):
        x0 = -HL + 12.0 * k
        x1 = min(x0 + 12.0, bx)
        c = (x0 + x1) / 2
        plate(RED, 'z', -1, -HW, x0, x1, 0.1, 1.25, 0.05)  # red plinth band
        plate(RED, 'z', -1, -HW, x0 - 0.35, x0 + 0.35, 0.0, HALL_H, 0.14)  # pilaster
        if 1 <= k <= 5:  # row of five banners
            banner('z', -1, -HW, c, BANNERS[k % 4])
        opening('z', -1, -HW, c, 2.6, 0.3, 2.6)
    # --- South end facade (local -x, z from -HW to HW - CUBE, right of the cube) --------
    fz = -HW + CUBE  # the end facade runs from the cube to the rear corner
    for k in range(5):
        z0 = fz + 12.0 * k
        z1 = fz + 12.0 * (k + 1)
        if z0 >= HW:
            continue
        z1 = min(z1, HW)
        c = (z0 + z1) / 2
        plate(RED, 'x', -1, -HL, z0, z1, 0.1, 1.25, 0.05)
        plate(RED, 'x', -1, -HL, z0 - 0.35, z0 + 0.35, 0.0, HALL_H, 0.14)
        if k <= 2:
            banner('x', -1, -HL, c, BANNERS[(k + 2) % 4])
        elif k == 3:
            plate(RED, 'x', -1, -HL, c - 4.0, c + 4.0, 5.2, 6.2, 0.12)  # red shop sign plate
            plate(SIGN, 'x', -1, -HL, c - 3.6, c + 3.6, 5.45, 5.95, 0.15)
        else:
            plate(GREEN, 'x', -1, -HL, c - 1.5, c + 1.5, 3.2, 6.2, 0.12)  # square green sign
            plate(SIGN, 'x', -1, -HL, c - 1.1, c + 1.1, 4.4, 5.0, 0.15)
        opening('x', -1, -HL, c, 2.4, 0.3, 2.6)
    # --- Corner cube: glazing on the two outer faces, panel seams, nameplates, mast ----
    for axis, sign, plane, a0 in (('x', -1, -HL, -HW + 1.0), ('z', -1, -HW, -HL + 1.0)):
        a1 = a0 + CUBE - 2.0
        plate(GLASS, axis, sign, plane, a0, a1, 0.6, 6.8, 0.16)  # the red wall stays behind it
        for row in (1, 2, 3):  # horizontal mullions -> 4 rows
            y = 0.6 + 1.55 * row
            plate(RED, axis, sign, plane, a0, a1, y - 0.09, y + 0.09, 0.20)
        for col in (1, 2, 3, 4):  # vertical mullions -> 4-5 panes
            a = a0 + (a1 - a0) * col / 5
            plate(RED, axis, sign, plane, a - 0.09, a + 0.09, 0.6, 6.8, 0.20)
        plate(RED, axis, sign, plane, a0 - 0.3, a1 + 0.3, 6.8, 7.05, 0.10)  # sill line under the sign
        for col in range(1, int(CUBE)):  # panel seams 1 m apart, above the glazing
            a = a0 - 1.0 + col
            plate(SEAM, axis, sign, plane, a - 0.04, a + 0.04, 7.05, CUBE_H, 0.04)
        plate(SEAM, axis, sign, plane, a0 - 1.0, a1 + 1.0, 9.55, 9.63, 0.04)
        plate(SEAM, axis, sign, plane, a0 - 1.0, a1 + 1.0, 7.5, 7.58, 0.04)
        mid = (a0 + a1) / 2
        plate(SIGN, axis, sign, plane, mid - 3.0, mid + 3.0, 8.0, 9.2, 0.16)  # "Portal" nameplate
        plate(GREEN, axis, sign, plane, mid - 3.0, mid + 3.0, 7.8, 7.98, 0.16)  # thin green line
    mx, mz = -HL + CUBE / 2, -HW + CUBE / 2
    beam(DARK, (mx, CUBE_H, mz), (mx, CUBE_H + 4.0, mz), 0.08)  # lightning mast
    for deg in (90, 210, 330):  # three stays
        t = math.radians(deg)
        beam(DARK, (mx, CUBE_H + 3.6, mz),
             (mx + 3.0 * math.cos(t), CUBE_H + 0.05, mz + 3.0 * math.sin(t)), 0.03)
    # --- Rear facades (local +z and +x): plain rhythm of tall windows/doors (assumed) ---
    for k in range(16):
        x = -HL + 3.5 + 6.0 * k
        opening('z', 1, HW, x, 2.4, 0.8, 3.6)
    for k in range(11):
        z = -HW + 3.5 + 6.0 * k
        opening('x', 1, HL, z, 2.4, 0.8, 3.6)
    return {name: list(tris) for name, tris in sorted(groups.items())}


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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/civic/portal-mall/build.py'},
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


def pad4(data, fill=b'\0'):
    return data + fill * ((-len(data)) % 4)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=HERE / 'model.glb')
    parser.add_argument('--no-write-hash', action='store_true',
                        help='do not update asset.json model.sha256/triangles/materials')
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
        meta['materials'] = sorted(mats)
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'out': str(args.out), 'sha256': digest, 'triangles': triangles, 'bytes': len(glb),
                      'materials': {k: len(v) for k, v in mats.items()}}))


if __name__ == '__main__':
    main()
