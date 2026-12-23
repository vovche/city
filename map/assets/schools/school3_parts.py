"""Okhtyrka Lyceum №3 (вул. Шевченка, 22): deep-plan 3-storey school in white facing brick.

World frame of the source data: x east, z south (metres), origin at world (1290, 925).
Blender frame: X = x, Y = -z, Z = up. Footprint follows OSM way 362766748.
Facts taken from the reference photo: white facing brick, wide PVC windows with a T-shaped
transom, tulle curtains with valances, dark-green plinth with a white Greek-key meander,
a rounded NW corner, a taller shaft above the roof, entrance niche with a white canopy and
green handrails. From the aerial: 4 x 8 skylight domes over the central recreation atrium.
"""
import math
import random
import sys

from school_geo import Face, add_face, beam, box, cyl, solid, wall  # noqa: E402

FH, PL, T = 3.3, 0.45, 0.4
ZTOP = PL + 3 * FH            # 10.35
PAR = ZTOP + 1.2              # parapet top
BRICK = 'brick_w'
C_ROUND, R_ROUND = (-24.2, -9.2), 8.0


def zf(f):
    return PL + f * FH


# ---------------------------------------------------------------- faces in world (x, z) terms
def face_n(x0, x1, z):
    return Face(x1, -z, 0, 1, x1 - x0)


def face_s(x0, x1, z):
    return Face(x0, -z, 0, -1, x1 - x0)


def face_e(z0, z1, x):
    return Face(x, -z1, 1, 0, z1 - z0)


def face_w(z0, z1, x):
    return Face(x, -z0, -1, 0, z1 - z0)


class OFace(Face):
    """Face with an arbitrary horizontal direction: boxes become oriented prisms."""

    def box(self, mat, u0, u1, d0, d1, z0, z1):
        if abs(u1 - u0) < 1e-4 or abs(d1 - d0) < 1e-4 or abs(z1 - z0) < 1e-4:
            return
        ring = lambda z: [(*self.pt(u, d), z) for u, d in ((u0, d0), (u1, d0), (u1, d1), (u0, d1))]
        solid(mat, [ring(min(z0, z1)), ring(max(z0, z1))])


def arc_faces(c, r, a0, a1, n):
    """Chord faces of an arc in world (x, z); angle 0 = -x (west), 90 = -z (north)."""
    out = []
    for i in range(n):
        ta, tb = math.radians(a0 + (a1 - a0) * i / n), math.radians(a0 + (a1 - a0) * (i + 1) / n)
        pa = (c[0] - r * math.cos(ta), -(c[1] - r * math.sin(ta)))
        pb = (c[0] - r * math.cos(tb), -(c[1] - r * math.sin(tb)))
        tm = (ta + tb) / 2
        nx, ny = -math.cos(tm), math.sin(tm)
        tx, ty = -ny, nx
        ln = math.dist(pa, pb)
        p0 = pa if (pb[0] - pa[0]) * tx + (pb[1] - pa[1]) * ty > 0 else pb
        out.append(OFace(p0[0], p0[1], nx, ny, ln))
    return out


# ---------------------------------------------------------------- facade details
def meander(F, u0, u1, zb=0.0):
    """Dark-green plinth band with a white Greek-key meander (as on the real school)."""
    F.box('green_paint', u0, u1, -0.025, 0, zb, zb + 0.95)
    h, z0 = 0.46, zb + 0.24
    n = max(1, round((u1 - u0) / 0.56))
    w = (u1 - u0) / n
    F.box('meander', u0, u1, -0.035, -0.025, z0, z0 + 0.045)
    F.box('meander', u0, u1, -0.035, -0.025, z0 + h + 0.06, z0 + h + 0.1)
    for i in range(n):
        a = u0 + i * w + 0.08 * w
        s, t = w * 0.84, 0.1
        for du0, du1, dz0, dz1 in ((0, t, 0, 0.9), (0, 0.8, 0.8, 0.9), (0.7, 0.8, 0.3, 0.8),
                                   (0.3, 0.7, 0.3, 0.4), (0.3, 0.4, 0.4, 0.6)):
            F.box('meander', a + du0 * s, a + du1 * s, -0.035, -0.025, z0 + dz0 * h, z0 + dz1 * h)


def interior(F, u0, u1, z0, z1, rng):
    d = T + 1.0
    F.box(rng.choice(['wall_cream', 'wall_mint', 'wall_cream', 'wall_blue']), u0 - 0.8, u1 + 0.8,
          d, d + 0.03, z0 - 0.6, z1 + 0.4)
    F.box('sill_white', u0 - 0.05, u1 + 0.05, 0.16, T + 0.12, z0 - 0.05, z0)
    if rng.random() < 0.8:        # tulle: gathered lower curtain typical for this school
        top = z0 + (z1 - z0) * rng.uniform(0.45, 0.7)
        F.box('tulle', u0 + 0.05, u1 - 0.05, T + 0.2, T + 0.22, z0 + 0.02, top)
    if rng.random() < 0.55:       # valance along the top
        F.box(rng.choice(['lambrequin', 'tulle', 'curtain_beige']), u0 - 0.1, u1 + 0.1,
              T + 0.16, T + 0.19, z1 - rng.uniform(0.25, 0.45), z1 + 0.1)
    if rng.random() < 0.3:
        F.box('curtain_beige', u0 - 0.1, u0 + 0.35, T + 0.23, T + 0.26, z0 - 0.1, z1 + 0.1)
        F.box('curtain_beige', u1 - 0.35, u1 + 0.1, T + 0.23, T + 0.26, z0 - 0.1, z1 + 0.1)
    if rng.random() < 0.4:
        for _ in range(rng.randint(1, 3)):
            u = rng.uniform(u0 + 0.3, u1 - 0.3)
            hh = rng.uniform(0.2, 0.4)
            F.box('pot', u - 0.08, u + 0.08, T - 0.1, T + 0.06, z0, z0 + 0.14)
            F.box('plant', u - 0.14, u + 0.14, T - 0.15, T + 0.11, z0 + 0.14, z0 + 0.14 + hh)


def window_t(F, u0, u1, z0, z1, rng, mirror=False, frame='pvc'):
    """Wide PVC window: narrow | wide | narrow sashes, transom over two of them (T layout)."""
    w, f0, f1 = 0.07, 0.07, 0.15
    W = u1 - u0
    for a, b, c, d in ((u0, u1, z0, z0 + w), (u0, u1, z1 - w, z1), (u0, u0 + w, z0, z1), (u1 - w, u1, z0, z1)):
        F.box(frame, a, b, f0, f1, c, d)
    for k in (0.24, 0.76):
        x = u0 + W * k
        F.box(frame, x - w / 2, x + w / 2, f0, f1, z0, z1)
    zt = z1 - (z1 - z0) * 0.26
    ta, tb = (u0, u0 + W * 0.76) if not mirror else (u0 + W * 0.24, u1)
    F.box(frame, ta, tb, f0, f1, zt - w / 2, zt + w / 2)
    # Opening sash outline inside the narrow pane (slightly proud).
    sa, sb = (u0 + W * 0.76, u1) if not mirror else (u0, u0 + W * 0.24)
    F.box(frame, sa + 0.04, sb - 0.04, f0 - 0.015, f0, z0 + 0.04, z0 + 0.1)
    F.box('glass', u0, u1, 0.11, 0.12, z0, z1)
    F.box('sill_white', u0 - 0.04, u1 + 0.04, -0.07, 0.08, z0 - 0.04, z0)
    interior(F, u0, u1, z0, z1, rng)


def stair_window(F, u0, u1, z0, z1, rng):
    w, f0, f1 = 0.07, 0.07, 0.15
    for a, b, c, d in ((u0, u1, z0, z0 + w), (u0, u1, z1 - w, z1), (u0, u0 + w, z0, z1), (u1 - w, u1, z0, z1)):
        F.box('pvc', a, b, f0, f1, c, d)
    F.box('pvc', (u0 + u1) / 2 - w / 2, (u0 + u1) / 2 + w / 2, f0, f1, z0, z1)
    F.box('glass', u0, u1, 0.11, 0.12, z0, z1)
    F.box('sill_white', u0 - 0.04, u1 + 0.04, -0.07, 0.08, z0 - 0.04, z0)
    F.box('wall_cream', u0 - 0.6, u1 + 0.6, T + 2.0, T + 2.03, z0 - 0.5, z1 + 0.5)


def classroom_facade(F, n, rng, skip=(), pitch=4.6, width=3.2, floors=3, top=PAR, extra=()):
    """Evenly spaced wide windows on every floor; `skip` = [(u0, u1, zmax)] covered zones."""
    start = (F.len - (n - 1) * pitch) / 2
    ops = list(extra)
    for f in range(floors):
        for i in range(n):
            c = start + i * pitch
            o = (c - width / 2, c + width / 2, zf(f) + 0.9, zf(f) + 2.85)
            if any(o[0] < b and o[1] > a and o[3] <= zm for a, b, zm in skip):
                continue
            window_t(F, *o, rng, mirror=bool((i + f) % 2))
            ops.append(o)
    wall(F, 0, F.len, 0, top, ops, mat=BRICK, t=T)
    F.box('flashing_w', -0.05, F.len + 0.05, -0.06, T + 0.02, top, top + 0.06)
    return start


def stair_facade(F, rng, door=True, top=PAR):
    """Entrance/stair wall: double door below, half-landing windows above."""
    c = F.len / 2
    ops = []
    for f in range(3):
        o = (c - 0.9, c + 0.9, zf(f) + 2.05, zf(f) + 3.65)
        if o[3] < top - 0.3:
            stair_window(F, *o, rng)
            ops.append(o)
    if door:
        d = (c - 1.1, c + 1.1, PL, PL + 2.3)
        F.box('metal_dark', d[0] - 0.08, d[1] + 0.08, 0.04, 0.1, d[2], d[3] + 0.08)
        F.box('door_brown', d[0], d[1], 0.1, 0.15, d[2], d[3])
        F.box('glass', d[0] + 0.15, c - 0.1, 0.09, 0.1, d[2] + 1.0, d[3] - 0.15)
        F.box('glass', c + 0.1, d[1] - 0.15, 0.09, 0.1, d[2] + 1.0, d[3] - 0.15)
        for u in (c - 0.25, c + 0.25):
            F.box('rail', u - 0.02, u + 0.02, 0.0, 0.09, PL + 0.95, PL + 1.25)
        ops.append(d)
    wall(F, 0, F.len, 0, top, ops, mat=BRICK, t=T)
    F.box('flashing_w', -0.05, F.len + 0.05, -0.06, T + 0.02, top, top + 0.06)
    return c


def porch(F, c, depth=2.4, width=4.2):
    """Steps up to PL, white canopy on thin posts, green handrails."""
    F.box('step', c - width / 2, c + width / 2, -depth, 0, 0, PL)
    F.box('step', c - width / 2, c + width / 2, -depth - 0.3, -depth, 0, PL / 2)
    F.box('canopy_white', c - width / 2 - 0.3, c + width / 2 + 0.3, -depth - 0.2, 0, PL + 2.75, PL + 2.95)
    F.box('canopy_white', c - width / 2 - 0.3, c + width / 2 + 0.3, -depth - 0.22, -depth - 0.12, PL + 2.6, PL + 2.95)
    for u in (c - width / 2, c + width / 2):
        F.box('rail_green', u - 0.04, u + 0.04, -depth - 0.08, -depth, 0, PL + 2.75)
        for k in range(4):
            F.box('rail_green', u - 0.02, u + 0.02, -depth + 0.6 * k, -depth + 0.6 * k + 0.04, PL, PL + 0.95)
        F.box('rail_green', u - 0.03, u + 0.03, -depth, 0, PL + 0.92, PL + 0.98)
        F.box('rail_green', u - 0.015, u + 0.015, -depth, 0, PL + 0.45, PL + 0.48)
    # Meander panels on the porch balustrade, like the photo's green railing.
    F.box('green_paint', c - width / 2 - 0.02, c - width / 2 + 0.02, -depth, -0.2, PL + 0.1, PL + 0.85)
    F.box('green_paint', c + width / 2 - 0.02, c + width / 2 + 0.02, -depth, -0.2, PL + 0.1, PL + 0.85)
