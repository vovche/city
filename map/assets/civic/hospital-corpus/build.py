#!/usr/bin/env python3
"""Outpatient corps of the district hospital (synthetic way/-100001): deterministic low-poly model
-> model.glb + sha256. WT-92.

Customer description (2026-12-02, Google Street View 2019): a long two-storey corps of white
silicate brick, two rows of tall rectangular windows with white surrounds (pitch ~3.2 m), a thin
string course, a low light-grey gable roof with a small decorative gable over the central entrance
and a few vent stacks on the ridge; 3 entrances on the drive facade, one entrance with a porch on
the street end, grey concrete plinth.

Local frame: +x = the long axis of the footprint (19 m; world +z), +y up, +z = the left normal
(world -x = west). The drive facade with its entrances faces world +x (east) = local -z. Origin =
footprint centroid (world 120.5, 49.5) on the ground. See notes.md.
No random(), no clocks, no paths outside this directory: the same interpreter writes the same bytes.

Usage: python3 build.py [--out model.glb] [--no-write-hash]
"""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
NODE = 'bell-wt assets/civic/hospital-corpus/build.py'

# Palette entries of map/generator/build_glb.py (name -> base colour, roughness, metallic).
PALETTE = {
    'door_wood': ((0.28, 0.15, 0.07), 0.85, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.05),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.90, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
    'roof_gray': ((0.13, 0.13, 0.13), 0.90, 0.0),
}

WALL, PLINTH, GLASS, DOOR, CANOPY, ROOF = ('landmark_trim', 'landmark_stone', 'landmark_glass',
                                           'door_wood', 'landmark_roof_dark', 'roof_gray')

HL, HW = 9.5, 7.5             # half length (x) and half width (z) of the footprint, 19 x 15 m
PLINTH_H = 0.6                # grey concrete plinth
FLOOR = 3.4                   # storey pitch, 2 storeys
EAVE = PLINTH_H + 2 * FLOOR   # 7.4: top of the wall / eave line
RISE = 3.0                    # ridge rise over the 15 m width (low gable)
RIDGE = EAVE + RISE           # 10.4
OVERHANG = 0.4
PITCH = 3.2                   # window rhythm

groups = {}


def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))


def _tri(mat, a, b, c, out=None):
    """Triangle whose right-hand normal points along `out` (when given)."""
    if out is not None:
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        if nx * out[0] + ny * out[1] + nz * out[2] < 0:
            b, c = c, b
    tri(mat, a, b, c)


def _quad(mat, a, b, c, d, out=None):
    _tri(mat, a, b, c, out)
    _tri(mat, a, c, d, out)


def _box(mat, cx, cz, y0, y1, ux, uz, hl, hw, faces='tblr-+'):
    """Closed oriented box; `faces` picks 't'op, 'b'ottom, 'l'(-u), 'r'(+u), '-'(-w), '+'(+w)."""
    wx, wz = -uz, ux

    def p(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)
    b0, b1, b2, b3 = p(-hl, -hw, y0), p(-hl, hw, y0), p(hl, -hw, y0), p(hl, hw, y0)
    t0, t1, t2, t3 = p(-hl, -hw, y1), p(-hl, hw, y1), p(hl, -hw, y1), p(hl, hw, y1)
    if 't' in faces:
        _quad(mat, t0, t1, t3, t2, (0, 1, 0))
    if 'b' in faces:
        _quad(mat, b0, b2, b3, b1, (0, -1, 0))
    if 'l' in faces:
        _quad(mat, b0, b1, t1, t0, (-ux, 0, -uz))
    if 'r' in faces:
        _quad(mat, b2, b3, t3, t2, (ux, 0, uz))
    if '-' in faces:
        _quad(mat, b0, b2, t2, t0, (-wx, 0, -wz))
    if '+' in faces:
        _quad(mat, b1, b3, t3, t1, (wx, 0, wz))


def _plane(mat, px, pz, nx, nz, y0, y1, half_w, off=0.0):
    """Vertical quad facing (nx, nz), centred at (px, pz) pushed `off` along the normal."""
    rx, rz = nz, -nx
    x, z = px + nx * off, pz + nz * off
    _quad(mat, (x - rx * half_w, y0, z - rz * half_w), (x + rx * half_w, y0, z + rz * half_w),
          (x + rx * half_w, y1, z + rz * half_w), (x - rx * half_w, y1, z - rz * half_w),
          (nx, 0, nz))


def _window(frame, glass, px, pz, nx, nz, y0, w, h, off=0.0, pad=0.22):
    _plane(frame, px, pz, nx, nz, y0 - pad, y0 + h + pad, w / 2 + pad, off + 0.04)
    _plane(glass, px, pz, nx, nz, y0, y0 + h, w / 2, off + 0.09)


def _bays(half_len, pitch, margin):
    count = max(1, int((2 * half_len - 2 * margin) / pitch) + 1)
    return [(i - (count - 1) / 2.0) * pitch for i in range(count)]


def _row(frame, glass, cx, cz, ux, uz, nx, nz, depth, bays, y0, w, h):
    for s in bays:
        _window(frame, glass, cx + ux * s + nx * depth, cz + uz * s + nz * depth,
                nx, nz, y0, w, h)


def _bar(mat, p0, p1, w, out_hint=(0, 1, 0)):
    """Square-section bar from p0 to p1 (handrails, canopy brackets); caps are not drawn."""
    d = [p1[k] - p0[k] for k in range(3)]
    length = math.sqrt(sum(v * v for v in d))
    d = [v / length for v in d]
    side = [-d[2], 0.0, d[0]]
    sl = math.sqrt(side[0] ** 2 + side[2] ** 2)
    side = [v / sl for v in side] if sl > 1e-9 else [1.0, 0.0, 0.0]
    up = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2],
          d[0] * side[1] - d[1] * side[0]]

    def off(p, a, b):
        return (p[0] + side[0] * a + up[0] * b, p[1] + side[1] * a + up[1] * b,
                p[2] + side[2] * a + up[2] * b)
    h = w / math.sqrt(2.0)
    ring = [tuple(c * h for c in (side[k] + up[k], -side[k] + up[k], -side[k] - up[k], side[k] - up[k]))
            for k in range(3)]
    ring = list(zip(*ring))
    for i in range(4):
        c0, c1 = ring[i], ring[(i + 1) % 4]
        n = (c0[0] + c1[0], c0[1] + c1[1], c0[2] + c1[2])
        _quad(mat, tuple(p0[k] + c0[k] for k in range(3)), tuple(p0[k] + c1[k] for k in range(3)),
              tuple(p1[k] + c1[k] for k in range(3)), tuple(p1[k] + c0[k] for k in range(3)), n)


def add_gable(material, cx, cz, y_eave, y_ridge, half_w, ux, uz, hl, out_hint=(0, 0, 1)):
    """Two roof slopes of a gable with the ridge along (ux, uz); `half_w` is the half width
    measured along the left normal, `hl` the half length along the ridge."""
    wx, wz = -uz, ux

    def p(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)
    for side in (1, -1):
        _quad(material, p(-hl, side * half_w, y_eave), p(hl, side * half_w, y_eave),
              p(hl, 0, y_ridge), p(-hl, 0, y_ridge),
              (wx * side * RISE, half_w, wz * side * RISE))


def _shell():
    """Plinth, walls, string course, gable roof with gable-end walls, vent stacks."""
    _box(PLINTH, 0, 0, 0.0, PLINTH_H, 1, 0, HL + 0.1, HW + 0.1, 'tlr-+')
    # The wall box needs its four side faces: with faces='t' (WT-92) the corps had no walls below the
    # eave at all, only window frames and doors floating in front of the interior (WT-97).
    _box(WALL, 0, 0, PLINTH_H - 0.1, EAVE, 1, 0, HL, HW, 'tlr-+')
    y = PLINTH_H + FLOOR
    _box(PLINTH, 0, 0, y - 0.06, y + 0.06, 1, 0, HL + 0.06, HW + 0.06, 'tlr-+')   # thin string course
    # Gable ends (wall triangles) and the low roof with an overhang all round.
    for end in (1, -1):
        a, b = (end * HL, EAVE, -HW), (end * HL, EAVE, HW)
        apex = (end * HL, RIDGE, 0)
        _tri(WALL, a, b, apex, (end, 0, 0))
    add_gable(ROOF, 0, 0, EAVE, RIDGE, HW + OVERHANG, 1, 0, HL + OVERHANG)
    # Fascia boards under the eaves and the rake boards.
    for side in (1, -1):
        # No face on the wall plane: the inner side of the board would be coplanar with the wall.
        _box(CANOPY, 0, side * (HW + OVERHANG / 2), EAVE - 0.18, EAVE, 1, 0, HL + OVERHANG, OVERHANG / 2,
             'tlr' + ('-' if side < 0 else '+'))
    for x in (-6.4, -2.1, 2.1, 6.4):                       # vent stacks on the ridge
        _box(CANOPY, x, 0, RIDGE - 0.6, RIDGE + 0.9, 1, 0, 0.2, 0.2, 'tlr+-')
        _box(CANOPY, x, 0, RIDGE + 0.9, RIDGE + 1.0, 1, 0, 0.27, 0.27, 't')


def _windows():
    """Two rows of tall rectangular windows with white surrounds; ground floor of the drive
    facade keeps clear of the three doors."""
    long_bays = _bays(HL, PITCH, 1.3)
    assert len(long_bays) == 6 and abs(long_bays[-1] - 8.0) < 1e-9, long_bays
    doors = (-6.4, 0.0, 6.4)
    front_ground = [-3.2, 3.2]
    for y0, h in ((PLINTH_H + 1.0, 2.2), (PLINTH_H + FLOOR + 1.0, 2.1)):
        _row(WALL, GLASS, 0, 0, 1, 0, 0, -1, HW, front_ground, y0, 1.5, h)      # drive facade, -z
        _row(WALL, GLASS, 0, 0, 1, 0, 0, 1, HW, long_bays, y0, 1.5, h)          # rear, +z
        for end in (1, -1):
            bays = (-4.8, 4.8) if (end == STREET_END and y0 < FLOOR) else (-4.8, -1.6, 1.6, 4.8)
            _row(WALL, GLASS, 0, 0, 0, 1, end, 0, HL, bays, y0, 1.5, h)


def _door_and_steps(px, pz, nx, nz, sill, width=1.4, steps=3, porch=None):
    """A door with a white surround, a metal canopy on two brackets and concrete steps with a
    handrail. (px, pz) is on the wall, (nx, nz) the outward normal. `porch` = (half_w, depth,
    adds a raised platform with posts carrying the canopy."""
    rx, rz = nz, -nx

    def at(s, d):
        return px + rx * s + nx * d, pz + rz * s + nz * d
    # Boxes that start in the wall plane keep no face there (it would be coplanar with the wall):
    # the dropped side is the one whose outward normal is the inward normal of the wall.
    faces = 'tblr' + ('-' if rx * nx + rz * nz < 0 else '+')
    hw = width / 2
    _plane(WALL, px, pz, nx, nz, sill, sill + 2.5, hw + 0.2, 0.04)
    _plane(DOOR, px, pz, nx, nz, sill, sill + 2.35, hw, 0.09)
    top = sill + 2.75
    if porch is None:
        depth, half = 1.5, hw + 0.5
        _box(CANOPY, *at(0, depth / 2), top, top + 0.15, rx, rz, half, depth / 2, faces)
        for s in (-hw + 0.1, hw - 0.1):                   # brackets from the wall to the canopy edge
            x, z = at(s, 0.15)
            x1, z1 = at(s, depth - 0.15)
            _bar(CANOPY, (x, top - 0.75, z), (x1, top, z1), 0.08)
    else:
        pw, depth = porch
        _box(CANOPY, *at(0, depth / 2), top, top + 0.18, rx, rz, pw, depth / 2, faces)
        _box(PLINTH, *at(0, depth / 2), 0.0, sill, rx, rz, pw, depth / 2, faces[1:])   # platform
        for s in (-pw + 0.2, pw - 0.2):
            x, z = at(s, depth - 0.2)
            _box(CANOPY, x, z, sill, top, 1, 0, 0.08, 0.08, 'tlr+-')
    # Concrete steps: `steps` rises from the ground to the sill, stacked toward the platform.
    rise, tread = sill / steps, 0.32
    d0 = 0.0 if porch is None else porch[1]
    half = hw + 0.6
    for i in range(steps):
        d = d0 + tread * (steps - i)
        _box(PLINTH, *at(0, d / 2), 0.0, rise * (i + 1), rx, rz, half, d / 2, faces[1:])
    for s in (-half + 0.08, half - 0.08):                 # handrails on both sides
        x, z = at(s, d0 + tread * steps - 0.1)
        x1, z1 = at(s, d0 + 0.1)
        _bar(CANOPY, (x, rise + 0.9, z), (x1, sill + 0.9, z1), 0.05)
        _bar(CANOPY, (x, 0.0, z), (x, rise + 0.9, z), 0.05)

def _pediment():
    """Small decorative gable pushing out of the roof slope above the central entrance (-z)."""
    half, z_front, z_back = 2.8, -(HW + 0.9), -(HW - 1.0)
    y0, y1 = EAVE, EAVE + 1.7
    a, apex = (-half, y0, z_front), (0.0, y1, z_front)
    a2, apex2 = (-half, y0, z_back), (0.0, y1, z_back)
    _tri(WALL, a, (half, y0, z_front), apex, (0, 0, -1))
    _tri(WALL, a2, (half, y0, z_back), apex2, (0, 0, 1))
    _quad(ROOF, a, apex, apex2, a2, (-1.0, half, 0))
    _quad(ROOF, (half, y0, z_front), (half, y0, z_back), apex2, apex, (1.0, half, 0))
    _quad(WALL, a, a2, (half, y0, z_back), (half, y0, z_front), (0, -1, 0))
    _box(WALL, 0, -(HW + 0.12), EAVE - 0.05, EAVE + 0.22, 1, 0, half + 0.25, 0.14, 't-r+')   # cornice


def _entrances():
    """Three doors on the drive facade (-z) and one door with a porch on the street end."""
    for x in (-6.4, 0.0, 6.4):
        _door_and_steps(x, -HW, 0, -1, PLINTH_H)
    end = STREET_END
    _door_and_steps(end * HL, 0, end, 0, PLINTH_H, width=1.4, steps=2, porch=(2.0, 1.6))


STREET_END = -1     # porch end: local -x = world -z (north, the hospital forecourt); see notes.md


def corpus():
    _shell()
    _windows()
    _pediment()
    _entrances()
    return RIDGE


def model():
    groups.clear()
    top = corpus()
    assert abs(top - RIDGE) < 1e-9, top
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
        'asset': {'version': '2.0', 'generator': NODE},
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
