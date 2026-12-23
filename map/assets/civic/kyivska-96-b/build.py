#!/usr/bin/env python3
"""Kyivska 96 medical block (way/185421629): deterministic low-poly model -> model.glb + sha256.

Local frame: +x = the long axis of the OSM footprint (the generator's `church_axes` sign rule, so
+x points east), +y up, +z = the left normal of +x, origin at the OSM centroid on the ground
(`base` = the minimum sampled terrain under the footprint). The recipe is the procedural one of
the old landmarks_civic.py evaluated in world axes relative to that origin, with every
`ctx` query baked as constants; to_local() rotates it into the local frame.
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
NODE = 'bell-wt assets/civic/kyivska-96-b/build.py'

# Palette entries of map/generator/build_glb.py (name -> base colour, roughness, metallic).
PALETTE = {
    'door_wood': ((0.28, 0.15, 0.07), 0.85, 0.0),
    'landmark_clock': ((0.93, 0.91, 0.83), 0.85, 0.0),
    'landmark_glass': ((0.2, 0.27, 0.34), 0.08, 0.05),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.9, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.9, 0.0),
}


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


def _arched(frame, glass, px, pz, nx, nz, y0, w, h, off=0.0, steps=6):
    """Arched window: rectangle up to the springline plus a half-disc fan."""
    rx, rz = nz, -nx
    radius = w / 2
    spring = y0 + h - radius
    for mat, rr, o, pad in ((frame, radius + 0.2, off + 0.04, 0.2), (glass, radius, off + 0.09, 0.0)):
        x, z = px + nx * o, pz + nz * o
        base_y = y0 - pad
        _plane(mat, px, pz, nx, nz, base_y, spring, rr, o)
        centre = (x, spring, z)
        prev = (x + rx * rr, spring, z + rz * rr)
        for i in range(1, steps + 1):
            ang = math.pi * i / steps
            cur = (x + rx * rr * math.cos(ang), spring + rr * math.sin(ang),
                   z + rz * rr * math.cos(ang))
            _tri(mat, centre, prev, cur, (nx, 0, nz))
            prev = cur


def _bays(half_len, pitch, margin):
    count = max(1, int((2 * half_len - 2 * margin) / pitch) + 1)
    return [(i - (count - 1) / 2.0) * pitch for i in range(count)]


def _row(frame, glass, cx, cz, ux, uz, nx, nz, depth, bays, y0, w, h):
    for s in bays:
        _window(frame, glass, cx + ux * s + nx * depth, cz + uz * s + nz * depth,
                nx, nz, y0, w, h)


def add_hip_roof(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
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


def add_gable(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    r0 = (cx - ux * half_len, y + rise, cz - uz * half_len)
    r1 = (cx + ux * half_len, y + rise, cz + uz * half_len)
    tri(material, e0, e1, r1)
    tri(material, e0, r1, r0)
    tri(material, e2, e3, r0)
    tri(material, e2, r0, r1)
    tri(material, e0, r0, e3)
    tri(material, e1, e2, r1)


def add_frustum(material, cx, cz, y0, y1, r0, r1, sides=10):
    ring0 = [(cx + math.cos(2 * math.pi * i / sides) * r0, y0,
              cz + math.sin(2 * math.pi * i / sides) * r0) for i in range(sides)]
    ring1 = [(cx + math.cos(2 * math.pi * i / sides) * r1, y1,
              cz + math.sin(2 * math.pi * i / sides) * r1) for i in range(sides)]
    for i in range(sides):
        p0, p1 = ring0[i], ring0[(i + 1) % sides]
        q0, q1 = ring1[i], ring1[(i + 1) % sides]
        tri(material, p0, q0, q1)
        tri(material, p0, q1, p1)


# --- baked frame (OSM osm-okhtyrka-2adf5b0560; world axes relative to the centroid, y relative to the ground `base`) ---
PLACEMENT_X, PLACEMENT_Z = -826.415347181382, 145.27866150753795        # OSM centroid, world metres
EX, EZ = 0.9269412082114441, 0.37520660511178133   # unit +x of the model in world axes (footprint long axis)
UX, UZ = -0.9269412082114441, -0.37520660511178133     # landmark_frame: long axis of the minimum rotated rectangle
HL, HW = 41.650230119535564, 6.638146954703429         # its half length / half width
FX, FZ = -0.37520660511178133, 0.9269412082114441    # landmark_front: the long facade that faces Київська вулиця
LOW = -0.3864486389128281                    # lowest terrain under the corners - 0.4 m (plinth bottom)
LEVELS = 5                       # OSM `building:levels` = 5 on way/185421629


def medical(levels=LEVELS):
    """Modest medical block (OSM `building:levels`): pale walls, even windows, a street entrance. No ornament."""
    cx = cz = 0.0                 # the OSM centroid (the generator passes it as cx, cz)
    base = 0.0                    # ground `base` = minimum sampled terrain under the footprint
    ux, uz, hl, hw = UX, UZ, HL, HW
    wx, wz = -uz, ux
    fx, fz = FX, FZ
    wall = base + 0.6 + 3.2 * levels
    low = LOW
    _box('landmark_stone', cx, cz, low, base + 0.8, ux, uz, hl + 0.08, hw + 0.08, 'tlr-+')
    _box('landmark_trim', cx, cz, base + 0.8, wall, ux, uz, hl, hw, 'lr-+')
    for k in range(1, levels):
        _box('landmark_clock', cx, cz, base + 0.7 + 3.2 * k, base + 0.8 + 3.2 * k, ux, uz,
             hl + 0.05, hw + 0.05, 'tlr-+')     # string course between the floors
    _box('landmark_clock', cx, cz, wall - 0.1, wall + 0.3, ux, uz,
         hl + 0.1, hw + 0.1, 'blr-+')        # parapet band
    _box('landmark_roof_dark', cx, cz, wall + 0.3, wall + 0.32, ux, uz,
         hl + 0.1, hw + 0.1, 't')
    bays = _bays(hl, 3.2, 2.5)
    for side in (1, -1):
        nx, nz = wx * side, wz * side
        for y0 in [base + 1.35 + 3.2 * k for k in range(levels)]:
            _row('landmark_clock', 'landmark_glass', cx, cz, ux, uz, nx, nz, hw,
                 bays, y0, 1.4, 1.7)
    for end in (1, -1):
        for y0 in [base + 1.35 + 3.2 * k for k in range(levels)]:
            _row('landmark_clock', 'landmark_glass', cx, cz, wx, wz, ux * end, uz * end,
                 hl, _bays(hw, 3.2, 2.5), y0, 1.4, 1.7)
    # Street entrance: door, small flat canopy, one step.
    ex, ez = cx + fx * hw, cz + fz * hw
    _plane('landmark_clock', ex, ez, fx, fz, base + 0.8, base + 3.2, 1.0, 0.04)
    _plane('door_wood', ex, ez, fx, fz, base + 0.8, base + 3.0, 0.82, 0.09)
    tx, tz = -fz, fx
    _box('landmark_roof_dark', ex + fx * 0.9, ez + fz * 0.9, base + 3.3, base + 3.55,
         tx, tz, 1.5, 0.9, 'tblr-+')
    _box('landmark_stone', ex + fx * 0.5, ez + fz * 0.5, low, base + 0.4, tx, tz,
         1.5, 0.5, 'tlr-+')
    return wall + 0.32

def to_local(mats):
    """World-axis frame (x, z relative to the OSM centroid, y relative to the ground `base`) ->
    the asset frame: rotate by -yaw so that +x is the footprint's long axis (EX, EZ)."""
    out = {}
    for name, tris in mats.items():
        out[name] = [tuple((EX * x + EZ * z, y, -EZ * x + EX * z) for x, y, z in tri) for tri in tris]
    return out

def model():
    groups.clear()
    top = medical()
    assert abs(top - 16.92) < 1e-9, top      # the height the procedural builder returned
    return {name: list(tris) for name, tris in sorted(to_local(groups).items())}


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
