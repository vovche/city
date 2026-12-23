#!/usr/bin/env python3
"""Юр'ївська церква (way/199414336): deterministic low-poly model -> model.glb + sha256.

Recipe: `map/generator/build_data.py::build_yuryivska` (WT-75) moved 1:1 into this asset (WT-84); the
primitive helpers below are copied verbatim from the generator (only `add_triangle` -> `tri`).

Local frame: +x = the long axis of the OSM minimum rotated rectangle made east-pointing
(`church_axes`), +y up, +z = the left normal of +x, origin at the OSM centroid on the ground.
The recipe is evaluated with cx = cz = 0, ux = 1, uz = 0, base = 0 and the MRR half sizes of the
contour: hl = 20.4415, hw = 14.8827. The world integrator (map/generator/assets.py resolve_placement)
supplies the centroid, the ground height and the yaw. No random(), no clocks.

Usage: python3 build.py [--out model.glb] [--no-write-hash]
"""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Base colours of map/generator/build_glb.py; (roughness, metallic) from its SURFACE table
# (train_roof and awning_green have no row there and take the matte roof value 0.90).
PALETTE = {'church_gold': ((0.72, 0.58, 0.16), 0.25, 0.9), 'church_wall': ((0.86, 0.82, 0.72), 0.93, 0.0), 'landmark_glass': ((0.2, 0.27, 0.34), 0.08, 0.05), 'landmark_roof': ((0.16, 0.28, 0.22), 0.9, 0.0), 'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.9, 0.0), 'landmark_trim': ((0.89, 0.86, 0.78), 0.9, 0.0), 'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0), 'landmark_plaster': ((0.78, 0.7, 0.55), 0.92, 0.0), 'landmark_brick': ((0.47, 0.21, 0.13), 0.95, 0.0), 'train_roof': ((0.22, 0.23, 0.24), 0.9, 0.0), 'awning_green': ((0.09, 0.32, 0.16), 0.9, 0.0)}

PHASE = math.radians(12.344)  # radians: world yaw of the contour axis (atan2 of church_axes), negated


class _PhaseMath:
    """math with every angle shifted by PHASE: the generator drew drums, domes and arcatures with
    vertices on world-axis angles; the integrator rotates the asset by the contour yaw, so the local
    angles must be pre-rotated by -yaw to land on the same world vertices."""

    def __init__(self, real):
        self._real = real

    def __getattr__(self, name):
        return getattr(self._real, name)

    def cos(self, a):
        return self._real.cos(a + PHASE)

    def sin(self, a):
        return self._real.sin(a + PHASE)


REAL_MATH = math
math = _PhaseMath(math)

groups = {}


def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))


OBOX_ALL = 'tblr+-'


def add_obox(material, cx, cz, y0, y1, ux, uz, half_len, half_wid, faces=OBOX_ALL):
    """Oriented box. `faces` picks the rendered faces (WT-73: hidden faces are not emitted).

    't' top, 'b' bottom, 'l'/'r' the -u/+u end caps, '-'/'+' the side faces at -w/+w,
    where w = (-uz, ux). The default keeps the full 12-triangle box.
    """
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


def add_box(material, cx, base, cz, sx, sy, sz, bottom=True, top=True):
    """Axis-aligned box; WT-73: trunks and posts skip the faces on the ground / inside a crown."""
    x0, x1 = cx - sx / 2, cx + sx / 2
    z0, z1 = cz - sz / 2, cz + sz / 2
    y0, y1 = base, base + sy
    if bottom:
        tri(material, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1))
        tri(material, (x0, y0, z0), (x1, y0, z1), (x0, y0, z1))
    tri(material, (x0, y0, z0), (x0, y1, z0), (x1, y1, z0))
    tri(material, (x0, y0, z0), (x1, y1, z0), (x1, y0, z0))
    tri(material, (x1, y0, z1), (x0, y0, z1), (x0, y1, z1))
    tri(material, (x1, y0, z1), (x0, y1, z1), (x1, y1, z1))
    if top:
        tri(material, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1))
        tri(material, (x0, y1, z0), (x1, y1, z1), (x0, y1, z1))
    tri(material, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1))
    tri(material, (x0, y0, z0), (x0, y1, z1), (x0, y1, z0))
    tri(material, (x1, y0, z1), (x1, y0, z0), (x1, y1, z0))
    tri(material, (x1, y0, z1), (x1, y1, z0), (x1, y1, z1))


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


def add_spire(material, cx, cz, y, ux, uz, half, height):
    wx, wz = -uz, ux
    b = [
        (cx - ux * half - wx * half, y, cz - uz * half - wz * half),
        (cx + ux * half - wx * half, y, cz + uz * half - wz * half),
        (cx + ux * half + wx * half, y, cz + uz * half + wz * half),
        (cx - ux * half + wx * half, y, cz - uz * half + wz * half),
    ]
    apex = (cx, y + height, cz)
    for i in range(4):
        tri(material, b[i], b[(i + 1) % 4], apex)


def add_cross(material, x, z, y):
    add_box(material, x, y, z, 0.14, 1.45, 0.14)
    add_box(material, x, y + 0.95, z, 0.72, 0.14, 0.14)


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


def add_pediment(material, cx, cz, y, ux, uz, nx, nz, half_w, rise, depth=0.18):
    a = (cx - ux * half_w + nx * depth, y, cz - uz * half_w + nz * depth)
    b = (cx + ux * half_w + nx * depth, y, cz + uz * half_w + nz * depth)
    apex = (cx + nx * depth, y + rise, cz + nz * depth)
    tri(material, a, b, apex)
    tri(material, b, a, apex)


def add_window(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, s, y0, width, height,
               offset=0.0):
    px, pz = cx + ux * s + nx * (offset + 0.05), cz + uz * s + nz * (offset + 0.05)
    add_obox(mat_frame, px, pz, y0, y0 + height, ux, uz, width / 2 + 0.10, 0.045)
    gx, gz = cx + ux * s + nx * (offset + 0.09), cz + uz * s + nz * (offset + 0.09)
    add_obox(mat_glass, gx, gz, y0 + 0.12, y0 + height - 0.12, ux, uz,
             max(0.15, width / 2 - 0.08), 0.035)


def add_facade_row(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height,
                   offset=0.0):
    for bay in bays:
        add_window(mat_frame, mat_glass, cx, cz, ux, uz, nx, nz, bay, y0, width, height,
                   offset)


def add_arched_row(trim, glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height, offset, cap=0.5):
    add_facade_row(trim, glass, cx, cz, ux, uz, nx, nz, bays, y0, width, height, offset)
    for bay in bays:
        add_pediment(trim, cx + ux * bay, cz + uz * bay, y0 + height, ux, uz, nx, nz,
                     width / 2 + 0.12, cap, offset + 0.07)


def add_dentils(material, cx, cz, ux, uz, half_len, half_wid, y, step=1.1, size=0.28):
    wx, wz = -uz, ux
    for side in (1, -1):
        s = -half_len
        while s <= half_len + 1e-6:
            add_obox(material, cx + ux * s + wx * side * (half_wid + 0.05),
                     cz + uz * s + wz * side * (half_wid + 0.05), y, y + size, ux, uz,
                     size / 2, size / 2, 'tlr+-')
            s += step
        s = -half_wid
        while s <= half_wid + 1e-6:
            add_obox(material, cx + wx * s + ux * side * (half_len + 0.05),
                     cz + wz * s + uz * side * (half_len + 0.05), y, y + size, wx, wz,
                     size / 2, size / 2, 'tlr+-')
            s += step


def add_profile_dome(material, x, z, y0, radius, height, profile, sides=8):
    for (t0, r0), (t1, r1) in zip(profile, profile[1:]):
        add_frustum(material, x, z, y0 + height * t0, y0 + height * t1,
                    radius * r0, radius * r1, sides)


def add_drum(wall, glass, trim, x, z, y0, y1, radius, sides=8, win_w=0.55, win_h=None):
    """Polygonal drum with one tall window per face and a cornice ring."""
    add_frustum(wall, x, z, y0, y1, radius, radius, sides)
    add_frustum(trim, x, z, y1 - 0.12, y1 + 0.14, radius + 0.22, radius + 0.22, sides)
    win_h = win_h or max(0.8, (y1 - y0) * 0.55)
    face = radius * REAL_MATH.cos(math.pi / sides) + 0.03
    for i in range(sides):
        a = (i + 0.5) * 2.0 * math.pi / sides
        add_obox(glass, x + math.cos(a) * face, z + math.sin(a) * face,
                 y0 + (y1 - y0) * 0.22, y0 + (y1 - y0) * 0.22 + win_h,
                 -math.sin(a), math.cos(a), win_w, 0.05, 'lr+-')


def church_axes(ux, uz):
    """East-pointing long axis (e) and its left normal (n); altar side is +e."""
    if ux < -1e-6 or (abs(ux) <= 1e-6 and uz < 0):
        ux, uz = -ux, -uz
    return ux, uz, -uz, ux


def at(cx, cz, ex, ez, nx, nz, a, b=0.0):
    return cx + ex * a + nx * b, cz + ez * a + nz * b


def add_apse(wall, roof, x, z, y0, y1, radius, rise=1.8):
    add_frustum(wall, x, z, y0, y1, radius, radius, 10)
    add_frustum(roof, x, z, y1, y1 + rise, radius + 0.1, 0.1, 10)



ONION = ((0.0, 0.60), (0.14, 0.98), (0.34, 1.0), (0.55, 0.72), (0.74, 0.38), (0.90, 0.14), (1.0, 0.03))
HELM = ((0.0, 1.0), (0.28, 0.95), (0.55, 0.78), (0.80, 0.46), (1.0, 0.04))

HL, HW = 20.4415, 14.8827  # half length / half width of the OSM minimum rotated rectangle


def model():
    """St George's: dark brick cross plan under tall grey roofs, one grey dome, three-tier belfry."""
    groups.clear()
    cx = cz = 0.0
    ux, uz, base = 1.0, 0.0, 0.0
    hl, hw = HL, HW
    ex, ez, nx, nz = church_axes(ux, uz)
    wall = base + 9.0
    arms = ((ex, ez, -9.5, 0.0), (ex, ez, 9.5, 0.0), (nx, nz, 0.0, 9.5), (nx, nz, 0.0, -9.5))
    add_obox('landmark_stone', cx, cz, base - 0.6, base + 0.8, ex, ez, 5.4, 5.4)
    add_obox('landmark_brick', cx, cz, base + 0.8, wall, ex, ez, 5.2, 5.2)
    add_obox('train_roof', cx, cz, wall, wall + 0.3, ex, ez, 5.3, 5.3)
    for ax_x, ax_z, a, b in arms:
        arm_x, arm_z = at(cx, cz, ex, ez, nx, nz, a, b)
        add_obox('landmark_stone', arm_x, arm_z, base - 0.6, base + 0.8, ax_x, ax_z, 4.7, 5.4)
        add_obox('landmark_brick', arm_x, arm_z, base + 0.8, wall, ax_x, ax_z, 4.5, 5.2)
        add_gable('train_roof', arm_x, arm_z, wall, ax_x, ax_z, 4.8, 5.4, 5.6)
        add_obox('landmark_trim', arm_x, arm_z, base + 4.4, base + 4.7, ax_x, ax_z, 4.56, 5.26, 'lr+-')
        # windows on the arm end face
        out_x, out_z = (ax_x, ax_z) if (a + b) > 0 else (-ax_x, -ax_z)
        perp = (-ax_z, ax_x)
        add_arched_row('landmark_trim', 'landmark_glass', arm_x, arm_z, perp[0], perp[1], out_x, out_z,
                       (-1.8, 1.8), base + 2.2, 1.2, 3.6, 4.5, 0.6)
    # East apse.
    ax, az = at(cx, cz, ex, ez, nx, nz, 14.8)
    add_apse('landmark_brick', 'train_roof', ax, az, base - 0.2, base + 7.2, 3.6, 2.2)
    # Octagonal drum and the single light-grey dome.
    add_drum('landmark_brick', 'landmark_glass', 'landmark_trim', cx, cz, wall + 3.2, wall + 9.8,
             3.9, 8, 0.55, 3.4)
    add_profile_dome('landmark_stone', cx, cz, wall + 10.1, 4.2, 4.2, HELM, 8)
    add_frustum('landmark_trim', cx, cz, wall + 14.2, wall + 15.2, 0.7, 0.7, 6)
    add_cross('church_gold', cx, cz, wall + 15.2)
    # Three-tier belfry at the west end with a hemispherical dome.
    bx, bz = at(cx, cz, ex, ez, nx, nz, -(hl - 3.2))
    add_obox('landmark_stone', bx, bz, base - 0.6, base + 0.8, ex, ez, 3.4, 3.4)
    add_obox('landmark_brick', bx, bz, base + 0.8, base + 10.5, ex, ez, 3.2, 3.2)
    add_obox('landmark_trim', bx, bz, base + 10.2, base + 10.7, ex, ez, 3.5, 3.5)
    add_obox('landmark_brick', bx, bz, base + 10.7, base + 18.5, ex, ez, 2.8, 2.8)
    add_obox('landmark_trim', bx, bz, base + 18.2, base + 18.7, ex, ez, 3.1, 3.1)
    add_obox('landmark_brick', bx, bz, base + 18.7, base + 23.0, ex, ez, 2.3, 2.3)
    add_obox('landmark_trim', bx, bz, base + 22.8, base + 23.2, ex, ez, 2.6, 2.6)
    for side in (1, -1):
        add_arched_row('landmark_trim', 'landmark_glass', bx, bz, ex, ez, nx * side, nz * side,
                       (-1.0, 1.0), base + 13.0, 0.9, 3.8, 2.8, 0.45)
        add_arched_row('landmark_trim', 'landmark_glass', bx, bz, nx, nz, ex * side, ez * side,
                       (-1.0, 1.0), base + 13.0, 0.9, 3.8, 2.8, 0.45)
        add_arched_row('landmark_trim', 'landmark_glass', bx, bz, ex, ez, nx * side, nz * side,
                       (0.0,), base + 20.0, 0.9, 2.2, 2.3, 0.4)
        add_arched_row('landmark_trim', 'landmark_glass', bx, bz, nx, nz, ex * side, ez * side,
                       (0.0,), base + 20.0, 0.9, 2.2, 2.3, 0.4)
    add_window('landmark_trim', 'landmark_glass', bx, bz, nx, nz, -ex, -ez, 0.0, base + 0.8, 1.8, 3.0, 3.2)
    add_profile_dome('landmark_stone', bx, bz, base + 23.2, 2.5, 2.4, HELM, 8)
    add_cross('church_gold', bx, bz, base + 25.5)
    top = base + 27.5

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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/churches/yuryivska/build.py'},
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
