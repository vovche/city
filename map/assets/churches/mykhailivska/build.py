#!/usr/bin/env python3
"""Церква Архангела Михаїла (way/809597847): deterministic low-poly model -> model.glb + sha256.

Recipe: `map/generator/build_data.py::build_mykhailivska` (WT-75) moved 1:1 into this asset (WT-84); the
primitive helpers below are copied verbatim from the generator (only `add_triangle` -> `tri`).

Local frame: +x = the long axis of the OSM minimum rotated rectangle made east-pointing
(`church_axes`), +y up, +z = the left normal of +x, origin at the OSM centroid on the ground.
The recipe is evaluated with cx = cz = 0, ux = 1, uz = 0, base = 0 and the MRR half sizes of the
contour: hl = 24.0768, hw = 9.2699. The world integrator (map/generator/assets.py resolve_placement)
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

PHASE = math.radians(4.8735)  # radians: world yaw of the contour axis (atan2 of church_axes), negated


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

HL, HW = 24.0768, 9.2699  # half length / half width of the OSM minimum rotated rectangle


def model():
    """Mykhailivska: red brick three-nave basilica, gilded onions, kokoshnyk eaves, 40 m four-tier belfry."""
    groups.clear()
    cx = cz = 0.0
    ux, uz, base = 1.0, 0.0, 0.0
    hl, hw = HL, HW
    ex, ez, nx, nz = church_axes(ux, uz)
    nave_w, aisle_w = base + 10.5, base + 6.2
    ca, half = 2.5, 18.0
    add_obox('landmark_stone', cx, cz, base - 0.6, base + 0.8, ex, ez, half + 0.15, 4.35)
    add_obox('landmark_brick', cx, cz, base + 0.8, nave_w, ex, ez, half, 4.2)
    add_gable('landmark_roof', cx, cz, nave_w, ex, ez, half + 0.2, 4.4, 3.2)
    for side in (1, -1):
        sx, sz = at(cx, cz, ex, ez, nx, nz, 0.0, 6.9 * side)
        add_obox('landmark_stone', sx, sz, base - 0.6, base + 0.8, ex, ez, half + 0.15, 2.85)
        add_obox('landmark_brick', sx, sz, base + 0.8, aisle_w, ex, ez, half, 2.7)
        add_gable('landmark_roof', sx, sz, aisle_w, ex, ez, half + 0.2, 2.9, 1.6)
        # Kokoshnyk gables along aisle and clerestory eaves.
        for k in range(-8, 9):
            kx, kz = at(cx, cz, ex, ez, nx, nz, k * 2.1, 9.6 * side)
            add_pediment('landmark_trim', kx, kz, aisle_w - 0.9, ex, ez, nx * side, nz * side, 0.65, 0.95, 0.05)
        for k in range(-8, 9):
            kx, kz = at(cx, cz, ex, ez, nx, nz, k * 2.1, 4.2 * side)
            add_pediment('landmark_trim', kx, kz, nave_w - 0.9, ex, ez, nx * side, nz * side, 0.65, 0.95, 0.05)
        add_arched_row('landmark_trim', 'landmark_glass', sx, sz, ex, ez, nx * side, nz * side,
                       tuple(-14.0 + 3.5 * i for i in range(9)), base + 1.9, 1.0, 3.2, 2.7, 0.45)
        add_arched_row('landmark_trim', 'landmark_glass', cx, cz, ex, ez, nx * side, nz * side,
                       tuple(-14.0 + 3.5 * i for i in range(9)), base + 7.1, 1.0, 2.2, 4.2, 0.4)
    # East apse.
    ax, az = at(cx, cz, ex, ez, nx, nz, half + 0.3)
    add_apse('landmark_brick', 'landmark_roof', ax, az, base - 0.2, base + 8.0, 3.8, 2.0)
    # Gilded onions: a big one over the crossing and two small ones on the ridge.
    dx_, dz_ = at(cx, cz, ex, ez, nx, nz, 7.0)
    add_drum('landmark_brick', 'landmark_glass', 'landmark_trim', dx_, dz_, nave_w + 0.6, nave_w + 5.0,
             2.7, 8, 0.4, 2.2)
    add_profile_dome('church_gold', dx_, dz_, nave_w + 5.2, 3.3, 6.0, ONION, 8)
    add_cross('church_gold', dx_, dz_, nave_w + 11.3)
    for a in (-6.0, 17.0):
        qx, qz = at(cx, cz, ex, ez, nx, nz, a)
        add_frustum('landmark_brick', qx, qz, nave_w + 1.5, nave_w + 3.8, 1.1, 1.1, 8)
        add_profile_dome('church_gold', qx, qz, nave_w + 3.9, 1.6, 3.0, ONION, 8)
        add_cross('church_gold', qx, qz, nave_w + 6.9)
    # White plastered porch and the four-tier belfry at the west end.
    tx, tz = at(cx, cz, ex, ez, nx, nz, -(hl - 6.5))
    px, pz = at(cx, cz, ex, ez, nx, nz, -(hl - 1.6))
    add_obox('landmark_trim', px, pz, base - 0.5, base + 4.6, ex, ez, 1.6, 2.4)
    add_gable('landmark_roof', px, pz, base + 4.6, ex, ez, 1.8, 2.6, 1.6)
    add_window('landmark_stone', 'landmark_glass', px, pz, nx, nz, -ex, -ez, 0.0, base + 0.1, 1.6, 2.8, 1.6)
    tiers = ((3.4, 0.0, 12.0), (3.0, 12.0, 21.0), (2.6, 21.0, 30.0))
    add_obox('landmark_stone', tx, tz, base - 0.6, base + 0.8, ex, ez, 3.55, 3.55)
    for half_t, y0, y1 in tiers:
        add_obox('landmark_brick', tx, tz, base + max(y0, 0.8), base + y1, ex, ez, half_t, half_t)
        add_obox('landmark_trim', tx, tz, base + y1 - 0.4, base + y1 + 0.1, ex, ez, half_t + 0.28, half_t + 0.28)
    for side in (1, -1):
        for axis in ((ex, ez, nx * side, nz * side), (nx, nz, ex * side, ez * side)):
            add_arched_row('landmark_trim', 'landmark_glass', tx, tz, axis[0], axis[1], axis[2], axis[3],
                           (0.0,), base + 5.5, 1.0, 3.4, 3.4, 0.45)
            add_arched_row('landmark_trim', 'landmark_glass', tx, tz, axis[0], axis[1], axis[2], axis[3],
                           (-0.9, 0.9), base + 14.5, 0.9, 3.8, 3.0, 0.45)
            add_arched_row('landmark_trim', 'landmark_glass', tx, tz, axis[0], axis[1], axis[2], axis[3],
                           (-0.8, 0.8), base + 23.0, 0.9, 4.8, 2.6, 0.45)
    # Fourth tier: octagonal lantern and a gilded onion at 40 m.
    add_drum('landmark_trim', 'landmark_glass', 'landmark_trim', tx, tz, base + 30.1, base + 33.6,
             2.1, 8, 0.35, 2.0)
    add_profile_dome('church_gold', tx, tz, base + 33.8, 2.6, 4.7, ONION, 8)
    add_cross('church_gold', tx, tz, base + 38.5)
    top = base + 40.0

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
        'asset': {'version': '2.0', 'generator': 'bell-wt assets/churches/mykhailivska/build.py'},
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
