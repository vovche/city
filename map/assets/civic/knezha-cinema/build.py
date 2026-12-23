#!/usr/bin/env python3
"""Knezha cinema (way/398592211): deterministic low-poly model -> model.glb + sha256.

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
NODE = 'bell-wt assets/civic/knezha-cinema/build.py'

# Palette entries of map/generator/build_glb.py (name -> base colour, roughness, metallic).
PALETTE = {
    'landmark_glass': ((0.2, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.7, 0.55), 0.92, 0.0),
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
PLACEMENT_X, PLACEMENT_Z = 286.18144714922727, 453.81781079991435        # OSM centroid, world metres
EX, EZ = 0.13425973384875522, 0.9909461760695488   # unit +x of the model in world axes (footprint long axis)
# The generator aimed the facade at the nearest road: an unnamed pedestrian way, 21.274900476997797 m away,
# at world (307.2300645319805, 450.7231223534596). (NX, NZ) is the outward normal of that facade, the foyer is
# `along` wide (TX, TZ = along the facade) and `half_d` deep.
NX, NZ = 0.9909461760695488, -0.13425973384875522
ALONG, HALF_D = 16.86736501610999, 15.534893472660727
LOW = -0.39915584816253435                    # lowest terrain under the corners - 0.4 m (plinth bottom)


def cinema():
    """Soviet-type cinema: tall blind hall behind a glazed foyer, a flat canopy on six pylons."""
    cx = cz = 0.0                 # the OSM centroid (the generator passes it as cx, cz)
    base = 0.0                    # ground `base` = minimum sampled terrain under the footprint
    nx, nz, along, half_d = NX, NZ, ALONG, HALF_D
    tx, tz = -nz, nx                      # along the facade; right-handed with n
    def at(s, d):
        return cx + tx * s + nx * d, cz + tz * s + nz * d
    low = LOW
    foyer_d = 10.5
    hall_front = half_d - foyer_d
    hall_h, foyer_h = base + 10.2, base + 5.9
    # Hall: tall plain volume with shallow pilasters on the sides.
    px, pz = at(0, (hall_front - half_d) / 2)
    _box('landmark_plaster', px, pz, low, hall_h, tx, tz, along,
         (hall_front + half_d) / 2, 'lr-+')
    _box('landmark_trim', px, pz, hall_h - 0.3, hall_h + 0.45, tx, tz, along + 0.12,
         (hall_front + half_d) / 2 + 0.12, 'tblr-+')
    _box('landmark_roof_dark', px, pz, hall_h + 0.1, hall_h + 0.15, tx, tz, along,
         (hall_front + half_d) / 2, 't')
    for s in (-1, 1):
        for k in range(-2, 3):
            d = (hall_front - half_d) / 2 + k * 4.4
            x, z = at(s * along, d)
            _box('landmark_trim', x + tx * s * 0.1, z + tz * s * 0.1, low, hall_h - 0.3,
                 nx, nz, 0.35, 0.18, 'tlr-+')
    # Foyer: full-height glazing between slim piers, flat roof with a fascia.
    fa = along - 0.8
    px, pz = at(0, (half_d + hall_front) / 2)
    _box('landmark_stone', px, pz, low, base + 0.6, tx, tz, fa, foyer_d / 2, 'tlr-+')
    _box('landmark_glass', px, pz, base + 0.6, foyer_h - 0.2, tx, tz, fa - 0.1,
         foyer_d / 2 - 0.1, 'lr-+')
    for s in range(-5, 6):
        x, z = at(s * (fa - 0.1) / 5.0, half_d - 0.1)
        _box('landmark_trim', x, z, base + 0.6, foyer_h - 0.2, tx, tz, 0.09, 0.12, 'tlr-+')
    _box('landmark_trim', px, pz, foyer_h - 0.4, foyer_h + 0.25, tx, tz, fa + 0.15,
         foyer_d / 2 + 0.15, 'tblr-+')
    _box('landmark_roof_dark', px, pz, foyer_h + 0.25, foyer_h + 0.3, tx, tz, fa,
         foyer_d / 2, 't')
    # Canopy on six pylons.
    proj = 4.2
    px, pz = at(0, half_d + proj / 2 - 0.2)
    canopy_y = base + 6.5
    _box('landmark_trim', px, pz, canopy_y, canopy_y + 0.55, tx, tz, fa + 0.6,
         proj / 2 + 0.2, 'tblr-+')
    for k in range(6):
        s = (k - 2.5) * (2 * fa - 1.2) / 5.0
        x, z = at(s, half_d + proj - 0.7)
        _box('landmark_stone', x, z, low, canopy_y, tx, tz, 0.45, 0.35, 'tlr-+')
    px, pz = at(0, half_d + (proj + 1.2) / 2 - 0.2)
    _box('landmark_stone', px, pz, low, base + 0.3, tx, tz, fa + 0.6, (proj + 1.2) / 2,
         'tlr-+')
    # Name board on the canopy edge; the text is the street-atlas cell «КНЕЖА» that the generator
    # draws with add_street_quad (not part of this asset; see notes.md).
    bx, bz = at(0, half_d + proj - 0.45)
    _box('landmark_roof_dark', bx, bz, canopy_y + 0.55, canopy_y + 2.35, tx, tz, 5.0,
         0.12, 'tblr-+')
    return hall_h + 0.45

def to_local(mats):
    """World-axis frame (x, z relative to the OSM centroid, y relative to the ground `base`) ->
    the asset frame: rotate by -yaw so that +x is the footprint's long axis (EX, EZ)."""
    out = {}
    for name, tris in mats.items():
        out[name] = [tuple((EX * x + EZ * z, y, -EZ * x + EX * z) for x, y, z in tri) for tri in tris]
    return out

def model():
    groups.clear()
    top = cinema()
    assert abs(top - 10.65) < 1e-9, top      # the height the procedural builder returned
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
