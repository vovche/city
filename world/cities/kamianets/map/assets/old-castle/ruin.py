"""Broken walls by New East, and the covered descent to the well cellar."""
import math
from random import Random

import plan as P
from castle_kit import (area2, DARK, IRON, PLANKS, SHINGLE_DARK, SLAB, STONE, STONE_DARK, STONE_PALE, TRIM,
                        UP, WOOD, Hole, lerp, unit)
from castle_parts import annulus, circle, ring
from castle_walls import lean_roof, stairs

CHALK = 'stone_rubble__dbd6c2'
GREY = 'wood_raw__75695c'               # posts and braces bleached by the weather
FLAGS = 'floor_paving_slabs__a7a291'


def fragment(m, p, d, length, width, base, top, mat):
    """Chipped corner and a slight tilt to each limestone block."""
    at = lambda u, v: (p[0] + d[0] * u - d[1] * v, p[1] + d[1] * u + d[0] * v)
    points = [at(-length, width), at(length, width * 0.87), at(length, -width * 0.46),
              at(length * 0.54, -width), at(-length * 0.92, -width)]
    high = lambda x, z: top - (x - p[0] + z - p[1]) * 0.064
    m.lid(CHALK, points, high)
    for a, b in zip(points, points[1:] + points[:1]):
        m.face(mat, [(a[0], base, a[1]), (b[0], base, b[1]), (b[0], high(*b), b[1]),
                     (a[0], high(*a), a[1])], (a[1] - b[1], 0, b[0] - a[0]))


def broken(m, a, b, low, high, rng, niche=False):
    """Short runs of surviving courses, capped with two rows of loose stones."""
    length = math.dist(a, b)
    d = unit((b[0] - a[0], b[1] - a[1]))
    at = lambda s, w: (a[0] + s * d[0] - w * d[1], a[1] + s * d[1] + w * d[0])
    cuts = [0]
    while not niche and length - cuts[-1] > 1.55:
        cuts.append(cuts[-1] + rng.uniform(0.65, 1.17))
    cuts.append(length)
    for start, end in zip(cuts, cuts[1:]):
        mid = (start + end) / 2
        y = P.yard(at(mid, 0)[0])
        half = 0.5
        h = low + (high - low) * mid / length + rng.uniform(-0.15, 0.15)
        crest = y + min(2.22, max(1.37, h))
        corners = [at(start, half), at(end, half), at(end, -half), at(start, -half)]
        for i, p in enumerate(corners):
            holes = [Hole(0, y + 0.08, 1.12, 1.69, 0.52, deep=0.42, trim=TRIM)] if niche and i == 0 else ()
            m.panel(STONE, p, corners[(i + 1) % 4], y - 0.3, crest, holes, u0=mid)
        m.lid(STONE_PALE, corners, crest)
        top = crest
        for sign in (-1, 1):
            s = start
            while s < end - 0.12:
                t = min(end, s + rng.uniform(0.32, 0.72))
                height = crest + rng.uniform(0.045, 0.135)
                top = max(top, height)
                if m.full:
                    p = at((s + t) / 2, sign * rng.uniform(0.19, 0.29))
                    turn = rng.uniform(-0.16, 0.16)
                    axis = unit((d[0] - d[1] * turn, d[1] + d[0] * turn))
                    mat = rng.choice((STONE_PALE, TRIM, CHALK))
                    fragment(m, p, axis, (t - s) * 0.47, rng.uniform(0.17, 0.27), crest - 0.05, height, mat)
                s = t
        m.solid(at(start, 0), at(end, 0), half, y - 0.3, top)


def mass(m, rng):
    """The thick block between the cellar door and the lane; one can stand on its rubble."""
    line = [(-758, 352.3), (-758, 356.6), (-755.9, 357.4), (-754.9, 355.4), (-754.2, 354), (-754.2, 352.3)]
    crest = P.yard(-756) + 1.78
    for a, b in zip(line, line[1:] + line[:1]):
        m.panel(STONE, a, b, crest - 2.2, crest) if area2(line) < 0 else m.panel(STONE, b, a, crest - 2.2, crest)
    m.lid(CHALK, line, crest)
    m.solid((-756.6, 352.4), (-756.6, 356.9), 1.3, crest - 2.2, crest)
    m.solid((-755.3, 352.4), (-754.4, 352.4 + 1.6), 0.4, crest - 2.2, crest)
    for _ in range(26 if m.full else 5):
        p = (rng.uniform(-757.5, -754.6), rng.uniform(352.8, 356.2))
        turn = rng.uniform(0, math.pi)
        fragment(m, p, (math.cos(turn), math.sin(turn)), rng.uniform(0.2, 0.45), rng.uniform(0.16, 0.34),
                 crest - 0.06, crest + rng.uniform(0.04, 0.16), rng.choice((STONE_PALE, TRIM, CHALK)))


def ruin(m):
    a, b, c, d, e = P.GATE_HOUSE
    rng = Random(1544)
    for p, q, low, high in (
            (a, b, 2.0, 2.2), (b, c, 2.18, 1.56),
            # The way in is at the west end of the lane side.
            (lerp(c, d, 0.36), d, 1.3, 1.75),
            (d, lerp(d, e, 0.1), 1.8, 1.5), (lerp(d, e, 0.88), e, 1.45, 1.83), (e, a, 1.77, 2.15),
            # The grass of the high north terrace comes as far as the diagonal c-a.
            (c, lerp(c, a, 0.7), 1.61, 2.1), (lerp(c, a, 0.86), a, 2.1, 2.21),
            ((-758, 348.6), (-758, 350), 1.9, 1.6), ((-754, 347.2), (-754, 354.1), 2.1, 1.37)):
        broken(m, p, q, low, high, rng)
    broken(m, lerp(c, a, 0.7), lerp(c, a, 0.86), 2.2, 2.2, rng, niche=True)
    broken(m, (-758, 352.25), (-758, 354.55), 2.2, 2.2, rng, niche=True)
    mass(m, rng)


def landing(m):
    """Four steps up to a raised floor behind the wall of the lane."""
    top = P.yard(-756) + 0.6
    stairs(m, TRIM, (-759.7, 351.1, P.yard(-759.7)), (-758, 351.1, top), 1.1, rise=0.092)
    for z in (349.82, 352.38):
        m.box(STONE, (-759, z), (1, 0), 0.72, 0.18, 39, top + 0.16, top=TRIM)
        m.solid((-759.72, z), (-758.28, z), 0.18, 39, top + 0.16)
    m.lid(FLAGS, [(-758, 348.75), (-754, 347.25), (-754, 352.2), (-758, 352.2)], top)
    m.deck(1.9, (-756, 348, top), (-756, 352.2, top))


def well_head(m):
    c = (-752.76, 351.9)
    y = P.yard(*c)
    ring(m, STONE, c, [(0.64, y - 0.12), (0.6, y + 0.84), (0.67, y + 0.86),
                       (0.67, y + 1)], 8, smooth=False)
    annulus(m, STONE_PALE, c, 0.25, 0.67, y + 1, 8)
    m.lid(DARK, circle(c, 0.26, 8), y + 0.99)
    if m.full:
        for p, q in zip(circle(c, 0.25, 8), circle(c, 0.67, 8)):
            m.beam(SLAB, (p[0], y + 1, p[1]), (q[0], y + 1, q[1]), 0.022)
    m.round_solid(c, 0.64, y - 0.1, y + 1)


def cellar(m):
    """Along the east curtain. The little roof at the high end faces the gate."""
    a, b = P.EAST[:2]
    dx, dz = unit((b[0] - a[0], b[1] - a[1]))
    at = lambda s, w: (a[0] + dx * s - dz * (2.92 + w), a[1] + dz * s + dx * (2.92 + w))
    y = P.yard(*at(3, 0))
    point = lambda s, w, h: (at(s, w)[0], y + h, at(s, w)[1])
    m.solid(at(-0.32, 0), at(5.85, 0), 1.11, y - 0.2, y + 2.85)
    for side in (-1, 1):
        m.box(STONE, at(2.77, side * 0.96), (dx, dz), 3.09, 0.16, y - 0.2, y + 0.46, top=TRIM)
        m.beam(GREY, point(5.42, side * 0.96, 0.44), point(5.42, side * 0.96, 2.62), 0.18)
        m.beam(GREY, point(-0.32, side * 0.96, 0.95), point(5.45, side * 0.96, 2.66), 0.15)
        # A broad slope that climbs along the wall, hipped over the entrance below a small gable.
        slab = [point(-0.55, side * 1.42, 0.42), point(6.15, side * 1.42, 2.42), point(5.3, side * 0.62, 3.07),
                point(5.3, 0, 3.6), point(-0.55, 0, 1.5)]
        out = (-dz * side, 1.4, dx * side)
        lay = [(0, 0), (7, 0), (6.1, -1.05), (6.1, -1.85), (0, -1.8)]
        m.face(SHINGLE_DARK, slab, out, lay)
        if m.full:
            m.face(PLANKS, [(p[0], p[1] - 0.09, p[2]) for p in slab], (0, -1, 0))
            for p, q in ((0, 1), (1, 2)):
                rim = [slab[p], slab[q]]
                m.face(GREY, [*rim, *((x, h - 0.09, z) for x, h, z in rim[::-1])], (-dz * side, 0, dx * side))
            m.beam(GREY, point(5.42, side * 0.96, 1.75), point(4.5, side * 0.96, 2.36), 0.12)
            m.beam(GREY, point(5.42, side * 0.96, 1.9), point(5.42, side * 0.31, 2.6), 0.12)
    hip = [point(6.15, -1.42, 2.42), point(6.15, 1.42, 2.42), point(5.3, 0.62, 3.07), point(5.3, -0.62, 3.07)]
    m.face(SHINGLE_DARK, hip, (dx, 1, dz), [(0, 0), (2.84, 0), (2.04, -1.07), (0.8, -1.07)])
    m.face(GREY, [point(5.29, -0.62, 3.05), point(5.29, 0.62, 3.05), point(5.29, 0, 3.58)], (dx, 0, dz))
    if m.full:
        m.face(PLANKS, [(p[0], p[1] - 0.09, p[2]) for p in hip], (0, -1, 0))
    m.beam(GREY, point(5.42, -1.09, 2.62), point(5.42, 1.09, 2.62), 0.19)
    m.box('wood_planks__8f5a30', at(5.56, 0), (-dz, dx), 0.62, 0.04, y + 2.02, y + 2.4, bottom=True)
    m.panel(STONE_DARK, at(2.4, 1), at(2.4, -1), y - 0.1, y + 1.8,
            [Hole(0, y + 0.04, 1.21, 1.6, 0.49, deep=0.2, trim=SLAB)])
    m.box(STONE_DARK, at(0.91, 0), (dx, dz), 1.29, 0.95, y - 0.14, y + 1.08)
    m.box(STONE, at(1.81, -1.48), (dx, dz), 2.17, 0.39, y - 0.12, y + 0.44, top=SLAB)
    m.solid(at(-0.36, -1.48), at(3.98, -1.48), 0.39, y - 0.12, y + 0.44)
    if m.full:
        for side in (-1, 1):
            m.face(STONE_DARK, [point(s, side * 0.94, h) for s, h in
                                ((-0.32, 0.46), (2.4, 0.46), (2.4, 1.6), (-0.32, 0.9))],
                   (-dz * side, 0, dx * side))
        for i in range(6):
            m.box('stone_plinth__6b675f', at(2.69 + i * 0.57, 0), (dx, dz), 0.285, 0.81,
                  y - 0.1, y + 0.065 + i * 0.066)
        for side in (-1, 1):
            m.beam(IRON, point(5.54, side * 0.5, 2.38), point(5.54, side * 0.5, 2.6), 0.05)
