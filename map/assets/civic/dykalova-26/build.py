#!/usr/bin/env python3
"""Private house Дикалова 26, Okhtyrka (synthetic way/-100005): deterministic low-poly model
-> model.glb + sha256. WT-107.

Operator photo (2026-12-03, Google Street View 2021, not free: kept out of the repository): a
one-storey beige plaster house with a tall hip roof of grey corrugated sheets, a small gable
dormer and a brick chimney on the street slope. The footprint was read off aerial z18 around the
Google Maps point 50°18'16.5"N 34°54'45.8"E (approximate, ±2 m) - see notes.md.

Local frame: +x = the long axis of the footprint (18 m), +y up, +z = the left normal. The street
(Дикалова) side is local -x. Origin = footprint centroid on the ground.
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
NODE = 'bell-wt assets/civic/dykalova-26/build.py'

# Palette entries of map/generator/build_glb.py (name -> base colour, roughness, metallic).
PALETTE = {
    'door_wood': ((0.28, 0.15, 0.07), 0.85, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.70, 0.55), 0.90, 0.0),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.90, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
    'chimney_brick': ((0.34, 0.16, 0.10), 0.90, 0.0),
    'fence_blue': ((0.10, 0.30, 0.62), 0.45, 0.80),
    'roof_metal': ((0.30, 0.33, 0.34), 0.45, 0.6),
}

WALL, PLINTH, GLASS, DOOR, CANOPY, ROOF = ('landmark_plaster', 'landmark_stone', 'landmark_glass',
                                           'door_wood', 'landmark_roof_dark', 'roof_metal')
HL, HW = 9.0, 8.0             # half length (x) and half width (z) of the footprint, 18 x 16 m
PLINTH_H = 0.4                # grey concrete plinth
EAVE = 3.4                    # top of the wall / eave line
RISE = 3.6                    # ridge rise over the 16 m width
RIDGE = EAVE + RISE           # 7.0
RIDGE_HL = HL - HW            # 1.0: hip roof, ridge 2 m long on the x axis
OVERHANG = 0.5
PITCH = 3.6                   # window rhythm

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

def house():
    _box(WALL, 0, 0, 0, EAVE, 1, 0, HL, HW, faces='tblr-+')
    _box(PLINTH, 0, 0, 0, PLINTH_H + 0.02, 1, 0, HL + 0.06, HW + 0.06, faces='tblr-+')
    # Hip roof: four slopes from the eave rectangle to a short ridge on the x axis.
    ex, ez = HL + OVERHANG, HW + OVERHANG
    y0 = EAVE - 0.05
    a = (-ex, y0, -ez); b = (ex, y0, -ez); c = (ex, y0, ez); d = (-ex, y0, ez)
    r0 = (-RIDGE_HL, RIDGE, 0); r1 = (RIDGE_HL, RIDGE, 0)
    _quad(ROOF, a, b, r1, r0, (0, 1, -1))
    _quad(ROOF, c, d, r0, r1, (0, 1, 1))
    _tri(ROOF, d, a, r0, (-1, 1, 0))
    _tri(ROOF, b, c, r1, (1, 1, 0))
    # Gable dormer on the street slope and a brick chimney beside it.
    _box(WALL, -4.2, -4.4, EAVE + 0.5, EAVE + 1.9, 1, 0, 1.2, 1.1, faces='lr-+t')
    _quad(ROOF, (-5.7, EAVE + 1.9, -4.4), (-2.7, EAVE + 1.9, -4.4), (-4.2, EAVE + 2.9, -4.4), (0, 0, -1))
    _tri(ROOF, (-5.7, EAVE + 1.9, -5.5), (-5.7, EAVE + 1.9, -4.4), (-4.2, EAVE + 2.9, -4.4), (-1, 0, 0))
    _tri(ROOF, (-2.7, EAVE + 1.9, -4.4), (-2.7, EAVE + 1.9, -5.5), (-4.2, EAVE + 2.9, -4.4), (1, 0, 0))
    _box('chimney_brick', 3.4, -3.2, EAVE + 0.6, RIDGE + 0.5, 1, 0, 0.35, 0.35)
    _window(PLINTH, GLASS, -4.2, -4.4, 0, -1, EAVE + 0.9, 1.2, 0.8)


def fence():
    """Street-front fence on the street side (local -x = world -z): blue steel leaves between white
    posts with pyramid caps, a blue gate in front of the door. Extent along the street is an
    assumption read off the aerial (neighbouring plots 10 m either side)."""
    x, h = -HL - 0.5, 2.0           # fence line 0.5 m in front of the facade, 2 m high
    z0, z1 = 17.0, -13.0            # world x 1834 .. 1864
    g0, g1 = 1.8 - 1.9, 1.8 + 1.9   # gate leaves
    _plane('fence_blue', x, (z0 + g1) / 2, -1, 0, 0.0, h, (z0 - g1) / 2)
    _plane('fence_blue', x, (g0 + z1) / 2, -1, 0, 0.0, h, (g0 - z1) / 2)
    _plane('fence_blue', x, (g0 + g1) / 2, -1, 0, 0.25, 1.85, (g1 - g0) / 2)
    posts = [z0] + [g1 - 2.5 * k for k in range(1, int((z0 - g1) / 2.5) + 1)] + [g1, g0] + \
            [g0 - 2.5 * k for k in range(1, int((g0 - z1) / 2.5) + 1)] + [z1]
    for z in posts:
        _box('landmark_trim', x, z, 0.0, 2.25, 1, 0, 0.18, 0.18)
        c = [(x + a, 2.5, z + b) for a, b in ((-0.24, -0.24), (-0.24, 0.24), (0.24, 0.24), (0.24, -0.24))]
        top = (x, 2.5, z)
        for a, b, out in ((c[0], c[1], (-1, 0, 0)), (c[1], c[2], (0, 0, 1)), (c[2], c[3], (1, 0, 0)), (c[3], c[0], (0, 0, -1))):
            _tri('landmark_trim', a, b, (x, 2.72, z), (out[0], 0.5, out[2]))


def windows():
    # Street side (-x): four windows and the door; the other sides: two windows each.
    for z in (-6.0, -1.8, 4.6):
        _window(PLINTH, GLASS, -HL, z, -1, 0, 1.2, 1.4, 1.5)
    _door_and_steps(-HL, 1.8, -1, 0, 0.4)
    for z in (-4.5, 0.0, 4.5):
        _window(PLINTH, GLASS, HL, z, 1, 0, 1.2, 1.4, 1.5)
    for x in (-5.0, 0.0, 5.0):
        _window(PLINTH, GLASS, x, HW, 0, 1, 1.2, 1.4, 1.5)
        _window(PLINTH, GLASS, x, -HW, 0, -1, 1.2, 1.4, 1.5)


def model():
    groups.clear()
    house()
    fence()
    windows()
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
    glb = write_glb(mats, f"static/asset/{meta["id"]}")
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
