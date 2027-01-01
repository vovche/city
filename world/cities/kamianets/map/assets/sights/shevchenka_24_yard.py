"""Beside the school: the gate of the yard at the northern corner, the low wall beyond it, the railing along the kerb.

From photograph a-shev-24/00 (2014): two square plastered pillars with pyramid caps, 2.4 m high and 3.95 m apart, an
iron gate of two leaves with a bow of spikes; along the kerb a railing of
16 sections, 2.9 m each, green and white by turns. In the photograph the gate is shut; here its leaves stand open into
the yard, for the mapped way goes through, its axis at z -294.4. So the pillar at the house is .6 m wide here, not .72,
and touches the wall, and the leaf beside it is folded behind it.
From photograph s8/04 (19 May 2016): the pillars are whitewashed; a low white wall goes west from the outer one along
the drive for 4.2 m, then 2.9 m of corrugated sheet and the green planks of a hoarding stand across the way to the
neighbours. Left out: a street lamp. s8/03 (2015): asphalt over the whole yard.
"""
import math

from shapely.geometry import Polygon, box
from shapely.ops import unary_union

from sight_kit import keep_clear, lathe, leaves

from shevchenka_24_kit import IRON, Wall

PILLAR, CAPS = 'plaster_worn__e2dfd6', 'plaster_worn__ebe8e0'
WHITE, GREEN = 'metal_painted__dfe1dd', 'metal_painted__2f6b4a'
GATE_X, SIDE = 484.45, .36                                  # the line of the gate, half the depth of its pillars
PILLARS = (-292.62, .3), (-297.48, SIDE)                    # the middle of each and half its width
GREEN_POST, RUST, SHEET = GREEN, 'metal_painted__6b4a3a', 'metal_profiled__a9b6bd'
PLANKS = 'wood_planks__2c5f45'
ASPHALT = 'floor_stone_plinth__7c7b79'
CELL = 2.5                                                  # of the terrain
WALL = 483.0, 478.75, -297.62                               # its two ends and its middle line
KERB, RAIL_Z, SECTION, SECTIONS = 491.7, -286.2, 2.9, 16


def yard(m, y, grade, ring):
    for z, half in PILLARS:
        pillar(m, (GATE_X, z), half, y, grade)
    behind, b = GATE_X - SIDE - .05, PILLARS[1][0] + SIDE
    leaf(m, (behind, -292.7), (behind - 2.05, -292.62), y)
    leaf(m, (GATE_X - .1, b + .06), (GATE_X - 2.15, b - .1), y)
    low_wall(m, y, grade)
    side_gate(m, y, grade)
    asphalt(m, grade, ring)
    kerb_railing(m, grade)
    keep_clear(m, grade, [(485.7, -304), (494, -304), (494, -252), (485.7, -252)])
    keep_clear(m, grade, [(447, -299), (485.7, -299), (485.7, -292.4), (447, -292.4)])
    keep_clear(m, grade, [(490.4, -252), (494, -252), (494, -239), (490.4, -239)])


def pillar(m, c, half, y, grade):
    low = grade(*c) - .8
    m.box(PILLAR, c, (1, 0), SIDE, half, low, y + 2.0)
    m.box(CAPS, c, (1, 0), SIDE + .07, half + .07, y + 2.0, y + 2.14, bottom=m.full)
    ring = [(c[0] + u * (SIDE + .05), y + 2.13, c[1] + v * (half + .05))
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for p, q in zip(ring, ring[1:] + ring[:1]):
        m.face(CAPS, [p, q, (c[0], y + 2.42, c[1])], ((p[0] + q[0]) / 2 - c[0], .5, (p[2] + q[2]) / 2 - c[1]))
    m.solid((c[0] - SIDE, c[1]), (c[0] + SIDE, c[1]), half, low, y + 2.3)


def leaf(m, a, b, y):
    """One leaf from its hinge at a to its free edge at b, highest there."""
    w = Wall(a, b, y - .12)
    long, thick = w.length, .035
    bar = lambda p, q, wide=.018: m.beam(IRON, w.p(*p, 0), w.p(*q, 0), wide)
    top = lambda s: 1.95 + .55 * (1 - (1 - s / long) ** 2)
    for s in (0, long):
        bar((s, .06), (s, top(s) + .1), thick)
    for h in (.08, .55, 1.2, 1.9) if m.full else (.08, 1.9):
        bar((0, h), (long, h), .03)
    count = 14 if m.full else 5
    for k in range(count):
        s0, s1 = long * k / count, long * (k + 1) / count
        bar((s0, top(s0)), (s1, top(s1)), .028)
        if k:
            bar((s0, .08), (s0, top(s0) + (.16 if k % 2 else .06)))
    if m.full:
        for k in range(count // 2):                         # small arches over the lowest rail
            s, r = long * (2 * k + 1) / count, long / count * .8
            bar((s - r, .55), (s, .72)), bar((s, .72), (s + r, .55))
        w.block(m, IRON, long - .22, long - .04, 1.0, 1.18, -.03, .03)
    m.solid(a, b, .05, y - .6, y + 2.2)


def low_wall(m, y, grade):
    """The white wall that goes west from the outer pillar beside the drive, a post at its end, bushes before it."""
    x0, x1, z = WALL
    for a, b, half, top in ((x0, x1 + .4, .14, 1.12), (x1 + .4, x1, .2, 1.3)):
        ground = min(grade(k, z) for k in (a, b))
        c = ((a + b) / 2, z)
        m.box(PILLAR, c, (1, 0), abs(b - a) / 2, half, ground - .8, y + top)
        m.box(CAPS, c, (1, 0), abs(b - a) / 2 + .03, half + .05, y + top, y + top + .06, bottom=m.full)
    m.solid((x0, z), (x1, z), .16, y - 1, y + 1.9)
    if m.full:
        m.box('metal_painted__dfe1dd', (x0 + .3, z), (1, 0), .035, .035, grade(x0 + .3, z) - .4, y + 1.75)
        for k, (s, high) in enumerate(((.3, .55), (1.0, .4), (2.6, .6), (3.2, .5))):
            c = (x0 - s, z - .55 - .1 * (k % 2))
            leaves(m, c, grade(*c) - .05, .45, high)


def side_gate(m, y, grade):
    """Corrugated sheet north of that wall, between a green pipe and a rusty one, then a hoarding of green planks."""
    x, posts = WALL[1] - .45, ((-297.7, .13, GREEN_POST, 2.75), (-300.6, .07, RUST, 2.7), (-302.6, .07, RUST, 2.4))
    for z, r, mat, high in posts:
        foot = grade(x, z) - .6
        tall = y + high - foot
        lathe(m, mat, (x, z), foot, [(r, 0), (r, tall), (.01, tall + .02)], 8 if m.full else 5)
    for (z0, r0, *_), (z1, r1, *_) in zip(posts[:1], posts[1:]):
        a, b = z0 - r0 - .03, z1 + r1 + .03
        low = max(grade(x, a), grade(x, b)) + .06
        m.box(SHEET, (x, (a + b) / 2), (0, 1), (a - b) / 2, .02, low, y + 2.55, bottom=True)
        for h in (low + .25, y + 2.3) if m.full else ():
            m.beam(RUST, (x + .05, h, a), (x + .05, h, b), .045)
    a, b, count = posts[1][0] - .08, posts[2][0] + .08, 12 if m.full else 1
    low = max(grade(x, a), grade(x, b)) + .06
    high = (y + 2.3 - low) / count
    for k in range(count):                                  # each board leans over the one below it
        m.box(PLANKS, (x + .012 * (k % 2), (a + b) / 2), (0, 1), (a - b) / 2, .02, low + high * k,
              low + high * (k + 1), bottom=True)
    m.solid((x, posts[0][0]), (x, posts[-1][0]), .1, y - 1, y + 2.6)


def asphalt(m, grade, ring):
    """The yard and the notch between the wings, a thin sheet on the terrain, a finger under the mapped drive. It is
    cut along the walls of the house, so it ends under the plinths."""
    place = unary_union([box(431.4, -292.4, 448.6, -267), box(447, -277.5, 465, -267)]).difference(Polygon(ring))
    x0, z0, x1, z1 = (math.floor(v / CELL) for v in place.bounds)
    for a, c in ((i * CELL, k * CELL) for i in range(x0, x1 + 1) for k in range(z0, z1 + 1)):
        b, d = a + CELL, c + CELL
        for half in (((a, c), (b, c), (b, d)), ((a, c), (b, d), (a, d))):       # the two halves of a terrain cell
            part = place.intersection(Polygon(half))
            h = [grade(*p) + .03 for p in half]
            i, j, k = half
            size = (j[0] - i[0]) * (k[1] - i[1]) - (k[0] - i[0]) * (j[1] - i[1])

            def high(x, z):
                u = ((x - i[0]) * (k[1] - i[1]) - (k[0] - i[0]) * (z - i[1])) / size
                v = ((j[0] - i[0]) * (z - i[1]) - (x - i[0]) * (j[1] - i[1])) / size
                return h[0] + u * (h[1] - h[0]) + v * (h[2] - h[0])
            for piece in getattr(part, 'geoms', [part]):
                if piece.area > .01:
                    m.lid(ASPHALT, list(piece.exterior.coords)[:-1], high)


def kerb_railing(m, grade):
    """Sections by turns green and white: a frame between posts, a flat rhombus and one upright bar in it."""
    for k in range(SECTIONS):
        mat = GREEN if k % 2 == 0 else WHITE
        z0, z1 = RAIL_Z + SECTION * k, RAIL_Z + SECTION * (k + 1)
        ends = grade(KERB, z0), grade(KERB, z1)
        at = lambda t, h: (KERB, ends[0] * (1 - t) + ends[1] * t + h, z0 + (z1 - z0) * t)
        bar = lambda p, q, wide: m.beam(mat, at(*p), at(*q), wide)
        low, high, a, b = .2, .97, .04, .955
        for h in (low, high):
            bar((a, h), (b, h), .04)
        if m.full:
            middle = (low + high) / 2
            for t in (a, b):
                bar((t, low), (t, high), .035)
            for t in (a, b):
                for h in (low, high):
                    bar((t, middle), (.5, h), .028)
            bar((.5, low), (.5, high), .022)
        for t in (0,) if k < SECTIONS - 1 else (0, 1):
            bar((t, -.35), (t, 1.06), .075)
        m.solid((KERB, z0), (KERB, z1), .1, min(ends) - .3, max(ends) + 1)
