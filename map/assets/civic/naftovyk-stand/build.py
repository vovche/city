#!/usr/bin/env python3
"""Naftovyk stadium main stand (way/185421698): deterministic low-poly model -> model.glb + sha256.

Local frame: +x = the long axis of the OSM footprint (the generator's church_axes orientation),
+y up, +z = the left normal of +x, origin at the OSM centroid on the ground. The pitch
(way/849937344) lies on the +z side, so the SEATS FACE +z; the closed back wall is at -z.
Photo left (operator photo, taken from the pitch) = -x.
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

# Palette entries of map/generator/build_glb.py (name -> sRGB-ish base colour, roughness, metallic).
PALETTE = {
    'car_blue': ((0.07, 0.15, 0.35), 0.6, 0.0),
    'car_light': ((0.86, 0.78, 0.42), 0.6, 0.0),
    'landmark_glass': ((0.2, 0.27, 0.34), 0.08, 0.05),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.9, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.9, 0.0),
    'roof_metal': ((0.30, 0.33, 0.34), 0.45, 0.6),
}

HALF_LEN = 66.9  # OSM footprint half length along +x (133.8 m)
HALF_WID = 10.77  # OSM footprint half width along +z (21.5 m)

SEAT_HALF = 60.0  # seating runs 120 m along x
ROWS = 12  # stepped rows
RISE = 0.9  # m per row (operator: 0.8-1 m)
TREAD = 0.85  # m per row
FRONT_Y = 1.2  # top of the first row
FRONT_Z = 9.6  # riser of the first row
SECTORS = 14  # colour sectors, 8.57 m each
SECTOR = 2 * SEAT_HALF / SECTORS
SECTOR_ORDER = ('car_blue', 'landmark_trim', 'car_light', 'landmark_trim')
BACK_Z = -HALF_WID + 0.3  # inner face of the closed back wall
TOP_Y = FRONT_Y + RISE * (ROWS - 1)  # 11.1: top row / rear concourse
LAST_Z = FRONT_Z - TREAD * ROWS  # -0.6: rear edge of the top row
ROOF_Y = 12.6  # top of the roof slab
ROOF_T = 0.25
ROOF_HALF = 64.0
ROOF_ZF, ROOF_ZB = HALF_WID - 0.2, -HALF_WID + 0.2
COL_STEP = 8.0
ADMIN_X0, ADMIN_X1 = 6.0, 20.0  # admin box (14 x 6 m), centre-right on the photo; it replaces
# the seven lowest rows in front of it (they are the box, flush with the stand front)
ADMIN_Z0, ADMIN_Z1 = FRONT_Z - 6.0, FRONT_Z  # flush with the front of the stand
ADMIN_Y = 7.2  # two storeys
ADMIN_CUT_ROWS = 7  # rows 0..6 (treads z 3.65..9.6, top 6.6 m) give way to the box

groups = {}


def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))


def flat_normal(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    return (0.0, 1.0, 0.0) if length < 1e-12 else (nx / length, ny / length, nz / length)


def face_tri(material, a, b, c, outward):
    """Triangle wound so that it faces `outward`."""
    n = flat_normal(a, b, c)
    facing = n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2]
    tri(material, *(a, c, b) if facing < 0.0 else (a, b, c))


def quad(material, a, b, c, d, outward):
    """Planar quad a-b-c-d (in order), facing `outward`."""
    face_tri(material, a, b, c, outward)
    face_tri(material, a, c, d, outward)


def box(material, x0, x1, y0, y1, z0, z1, faces='tblr-+'):
    if 't' in faces:
        quad(material, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1), (0, 1, 0))
    if 'b' in faces:
        quad(material, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (0, -1, 0))
    if '-' in faces:
        quad(material, (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (0, 0, -1))
    if '+' in faces:
        quad(material, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (0, 0, 1))
    if 'l' in faces:
        quad(material, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (-1, 0, 0))
    if 'r' in faces:
        quad(material, (x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0), (1, 0, 0))


def beam(material, x, y0, z0, y1, z1, half=0.12):
    """Slender member in the yz plane at x (truss chord/diagonal): two flat faces + two edges."""
    dy, dz = y1 - y0, z1 - z0
    length = math.hypot(dy, dz)
    if length < 1e-9:
        return
    ny, nz = dz / length, -dy / length  # unit normal of the member in the yz plane
    c = (y0 + ny * half, z0 + nz * half)
    d = (y1 + ny * half, z1 + nz * half)
    e = (y1 - ny * half, z1 - nz * half)
    f = (y0 - ny * half, z0 - nz * half)
    for s in (-1, 1):
        p = [(x + s * half, cy, cz) for cy, cz in (c, d, e, f)]
        quad(material, *p, (s, 0.0, 0.0))
    edge = [(x - half, d[0], d[1]), (x + half, d[0], d[1]), (x + half, e[0], e[1]), (x - half, e[0], e[1])]
    quad(material, *edge, (0.0, ny, nz))


def row_top(k):
    return FRONT_Y + RISE * k


def row_z(k):
    """(front z, back z) of row k's tread."""
    return FRONT_Z - TREAD * k, FRONT_Z - TREAD * (k + 1)


def seat_rows():
    for k in range(ROWS):
        top = row_top(k)
        zf, zb = row_z(k)
        for s in range(SECTORS):
            x0 = -SEAT_HALF + SECTOR * s
            x1 = x0 + SECTOR
            mat = SECTOR_ORDER[s % len(SECTOR_ORDER)]
            spans = [(x0, x1)]
            if k < ADMIN_CUT_ROWS:
                # The admin box replaces these rows only over its own width (its side walls close the cut).
                spans = [(x0, min(x1, ADMIN_X0)), (max(x0, ADMIN_X1), x1)]
            for xa, xb in spans:
                if xb - xa < 1e-6:
                    continue
                quad(mat, (xa, top, zb), (xb, top, zb), (xb, top, zf), (xa, top, zf), (0, 1, 0))
                quad(mat, (xa, top - RISE, zf), (xb, top - RISE, zf), (xb, top, zf), (xa, top, zf), (0, 0, 1))


def structure():
    """Closed concrete wedge under the seats: front wall, end walls, back wall, rear concourse."""
    stone = 'landmark_stone'
    for xa, xb in ((-SEAT_HALF, ADMIN_X0), (ADMIN_X1, SEAT_HALF)):  # the admin box fills the gap
        quad(stone, (xa, 0.0, FRONT_Z), (xb, 0.0, FRONT_Z), (xb, FRONT_Y, FRONT_Z), (xa, FRONT_Y, FRONT_Z),
             (0, 0, 1))
    for s in (-1, 1):
        x = s * SEAT_HALF
        pts = ((FRONT_Z, 0.0), (BACK_Z, 0.0), (BACK_Z, TOP_Y), (LAST_Z, TOP_Y), (FRONT_Z, FRONT_Y))
        p = [(x, y, z) for z, y in pts]
        face_tri(stone, p[0], p[1], p[3], (s, 0, 0))
        face_tri(stone, p[0], p[3], p[4], (s, 0, 0))
        face_tri(stone, p[1], p[2], p[3], (s, 0, 0))
    quad(stone, (-SEAT_HALF, 0.0, BACK_Z), (SEAT_HALF, 0.0, BACK_Z),
         (SEAT_HALF, TOP_Y, BACK_Z), (-SEAT_HALF, TOP_Y, BACK_Z), (0, 0, -1))
    quad(stone, (-SEAT_HALF, TOP_Y, BACK_Z), (SEAT_HALF, TOP_Y, BACK_Z),
         (SEAT_HALF, TOP_Y, LAST_Z), (-SEAT_HALF, TOP_Y, LAST_Z), (0, 1, 0))
    # The admin box fills the notch left by the removed rows; its walls close the cut, so no
    # extra side faces are needed (row ADMIN_CUT_ROWS rises right behind the box).


def window_x(glass, x, y0, z, w, h):
    """Window on a +z face: a dark pane in a white surround."""
    z += 0.01  # off the wall plane (no coincident faces)
    box(glass, x - w / 2 + 0.12, x + w / 2 - 0.12, y0 + 0.12, y0 + h - 0.12, z, z + 0.04, '+')
    box('landmark_trim', x - w / 2 - 0.12, x + w / 2 + 0.12, y0 + h, y0 + h + 0.22, z, z + 0.08, 't+')
    box('landmark_trim', x - w / 2 - 0.12, x + w / 2 + 0.12, y0 - 0.22, y0, z, z + 0.08, 'b+')
    box('landmark_trim', x - w / 2 - 0.12, x - w / 2 + 0.12, y0, y0 + h, z, z + 0.08, 'l+')
    box('landmark_trim', x + w / 2 - 0.12, x + w / 2 + 0.12, y0, y0 + h, z, z + 0.08, 'r+')


def window_z(glass, z, y0, x, w, h, out):
    """Window on an x face looking `out` (+1/-1)."""
    f = 'l' if out < 0 else 'r'
    x += 0.01 * out
    xa, xb = sorted((x, x + 0.08 * out))
    box(glass, *sorted((x, x + 0.04 * out)), y0 + 0.12, y0 + h - 0.12, z - w / 2 + 0.12, z + w / 2 - 0.12, f)
    box('landmark_trim', xa, xb, y0 + h, y0 + h + 0.22, z - w / 2 - 0.12, z + w / 2 + 0.12, f)
    box('landmark_trim', xa, xb, y0 - 0.22, y0, z - w / 2 - 0.12, z + w / 2 + 0.12, f)
    box('landmark_trim', xa, xb, y0, y0 + h, z - w / 2 - 0.12, z - w / 2 + 0.12, f)
    box('landmark_trim', xa, xb, y0, y0 + h, z + w / 2 - 0.12, z + w / 2 + 0.12, f)


def admin_box():
    box('landmark_trim', ADMIN_X0, ADMIN_X1, 0.0, ADMIN_Y, ADMIN_Z0, ADMIN_Z1, faces='+-lr')
    box('landmark_stone', ADMIN_X0 - 0.15, ADMIN_X1 + 0.15, ADMIN_Y, ADMIN_Y + 0.25, ADMIN_Z0 - 0.15, ADMIN_Z1 + 0.15)
    for y0 in (1.1, 4.5):
        for i in range(6):
            window_x('landmark_glass', ADMIN_X0 + 14.0 * (i + 0.5) / 6, y0, ADMIN_Z1, 1.5, 1.9)
        for x, out in ((ADMIN_X0, -1), (ADMIN_X1, 1)):
            for z in (ADMIN_Z0 + 1.5, ADMIN_Z1 - 1.5):
                window_z('landmark_glass', z, y0, x, 1.5, 1.9, out)
    box('landmark_roof_dark', 12.4, 13.6, 0.1, 2.2, ADMIN_Z1 + 0.01, ADMIN_Z1 + 0.08, 'lr+')  # door


def roof():
    box('roof_metal', -ROOF_HALF, ROOF_HALF, ROOF_Y - ROOF_T, ROOF_Y, ROOF_ZB, ROOF_ZF)
    count = int(round(2 * ROOF_HALF / COL_STEP))
    dark = 'landmark_roof_dark'
    y_slab = ROOF_Y - ROOF_T
    zb0 = ROOF_ZB + 0.4
    for i in range(count + 1):
        x = -ROOF_HALF + COL_STEP * i
        # Round column along the back wall (square section at this scale).
        box('landmark_stone', x - 0.18, x + 0.18, TOP_Y, y_slab, BACK_Z + 0.35, BACK_Z + 0.71, 'lr-+')
        # Cantilever truss: top chord under the slab, bottom chord rising towards the field, diagonals.
        beam(dark, x, y_slab, zb0, y_slab, ROOF_ZF, half=0.10)
        beam(dark, x, TOP_Y - 0.1, zb0, y_slab - 1.5, ROOF_ZF, half=0.12)
        beam(dark, x, TOP_Y - 0.1, zb0, y_slab, zb0, half=0.10)
        for j in range(4):
            za = zb0 + (ROOF_ZF - zb0) * j / 4
            zc = zb0 + (ROOF_ZF - zb0) * (j + 1) / 4
            ya = TOP_Y - 0.1 + 1.4 * j / 4
            yc = TOP_Y - 0.1 + 1.4 * (j + 1) / 4
            if j % 2 == 0:
                beam(dark, x, ya, za, y_slab, zc, half=0.07)
            else:
                beam(dark, x, y_slab, za, yc, zc, half=0.07)
    # Purlins along the length tie the trusses into one lattice.
    for z in (ROOF_ZF - 0.6, (ROOF_ZF + zb0) / 2, zb0 + 2.4):
        box(dark, -ROOF_HALF, ROOF_HALF, y_slab - 0.22, y_slab, z - 0.1, z + 0.1, 'b-r+')


def model():
    """Main stand of the Naftovyk stadium: a 120 m wedge of 12 stepped rows painted in vertical
    blue/white/yellow sectors, a closed concrete back, a steel cantilever roof on 8 m columns and
    trusses, and a white two-storey admin box with two rows of windows."""
    groups.clear()
    seat_rows()
    structure()
    admin_box()
    roof()
    return {name: list(tris) for name, tris in sorted(groups.items())}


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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/civic/naftovyk-stand/build.py'},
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
