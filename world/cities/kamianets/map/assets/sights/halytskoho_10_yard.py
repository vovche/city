"""Round the corner house: the wall to the yard, gates, paving, tree beds, planters."""
import math

from halytskoho_10_end import CONCRETE, FLOWERS
from halytskoho_10_parts import (BLACK, BROWN, CORNICE, FOOT, GREY, IRON, LOW_BELT, PLASTIC, SALMON, SHEET, SILL_BELT,
                                 WHITE, ZINC, Wall)
from shevchenka_17_kit import arc, rail
from sight_kit import UP, keep_clear, shade, sprout

KERB, GATE = 'stone_plinth__b9b6ae', 'metal_painted__a3a8ab'
PAVING, ASPHALT = 'floor_cobble_setts__8b7f79', 'floor_stone_plinth__7c7b79'


def yard_side(m, f, inner):
    """guess: the long wall of the yard, plain plaster, windows in the rhythm of the streets, a back door. It runs on
    over the roof of the annex, which begins at `inner`."""
    door = 5.4
    rows = [[plain_window(m, f, s, y, h) for s in places] for places, y, h in
            (((2.4, 5.4, 8.4, 11.6), 4.42, 1.9), ((2.4, 8.4, 11.6), .6, 1.5))]
    rows[1].append(f.opening(door, -.3, 1.0, 2.3, back=BROWN, deep=.2))
    f.block(m, CONCRETE, door - .8, door + .8, FOOT, -.32, .02, .9)
    for c, d in ((-.15, .7), (.85, 1.8)) if m.full else ():
        f.block(m, shade(BROWN, .85), door - .36, door + .36, c, d, -.19, -.16)
    f.panel(m, SALMON, 0, f.length, 2.97, 7.58, rows[0], WHITE)
    f.panel(m, GREY, 0, f.length, FOOT, 2.97, rows[1], WHITE)
    for profile, end in ((LOW_BELT, inner), (SILL_BELT, inner), (CORNICE, f.length)):
        f.moulding(m, GREY, profile, 0, end, (1, 0))
    for a, b in ((0, door - .55), (door + .55, inner)):
        f.block(m, BLACK, a, b, FOOT, -.005, 0, .09)


def plain_window(m, f, s, y, h, half=.5):
    if m.full:
        for a, b, c, d in ((s - half, s - half + .07, y, y + h), (s + half - .07, s + half, y, y + h),
                           (s - half, s + half, y, y + .07),
                           (s - half, s + half, y + h - .07, y + h),
                           (s - half, s + half, y + h * .68, y + h * .68 + .08),
                           (s - .045, s + .045, y, y + h * .68)):
            rail(m, f, PLASTIC, a, b, c, d, -.19, -.1)
        f.block(m, GREY, s - half - .1, s + half + .1, y - .08, y + .012, -.18, .1)
        for a, b, c, d in ((s - half - .16, s - half - .01, y, y + h + .15),
                           (s + half + .01, s + half + .16, y, y + h + .15),
                           (s - half - .01, s + half + .01, y + h + .01, y + h + .15)):
            f.block(m, WHITE, a, b, c, d, 0, .04)
    return f.opening(s, y, 2 * half, h, deep=.2)


# --- before the house ---
def sheet(m, f, grade, mat, s0, s1, o0, o1, lift=.04, step=1.6):
    """A thin floor laid on the terrain."""
    across, out = max(1, math.ceil((s1 - s0) / step)), max(1, math.ceil((o1 - o0) / step))
    at = lambda s, o: (f.at(s, o)[0], grade(*f.at(s, o)) + lift, f.at(s, o)[1])
    for k in range(across):
        for j in range(out):
            a, b = (s0 + (s1 - s0) * q / across for q in (k, k + 1))
            c, d = (o0 + (o1 - o0) * q / out for q in (j, j + 1))
            m.face(mat, [at(a, c), at(b, c), at(b, d)], UP)
            m.face(mat, [at(a, c), at(b, d), at(a, d)], UP)


def bed(m, f, grade, s0, s1, o0, o1):
    """A square of grass inside a low kerb, for the tree of the street."""
    y = max(grade(*f.at(s, o)) for s in (s0, s1) for o in (o0, o1)) - f.y
    for a, b, c, d in ((s0, s1, o0, o0 + .12), (s0, s1, o1 - .12, o1), (s0, s0 + .12, o0 + .12, o1 - .12),
                       (s1 - .12, s1, o0 + .12, o1 - .12)):
        f.block(m, KERB, a, b, y - .4, y + .13, c, d)
    corners = [f.at(s, o) for s, o in ((s0 + .1, o0 + .1), (s1 - .1, o0 + .1), (s1 - .1, o1 - .1),
                                       (s0 + .1, o1 - .1))]
    m.lid('green_lawn', corners, f.y + y + .07)
    for k in range(40) if m.full else ():
        c = f.at(s0 + .25 + (s1 - s0 - .5) * (k * .618 % 1), o0 + .25 + (o1 - o0 - .5) * (k * .7549 % 1))
        sprout(m, ('plain__55703a', 'plain__637f42')[k % 2], c, f.y + y + .07, .1, .1 + .03 * (k % 4), 5, k)


def planter(m, c, y):
    """A tub of staves with flowers (00)."""
    sides = 12 if m.full else 6
    turns = [2 * math.pi * k / sides for k in range(sides)]
    ring = [(c[0] + .31 * math.cos(a), c[1] + .31 * math.sin(a)) for a in turns]
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        m.panel(('wood_planks__6d6157', 'wood_planks__5f544b')[k % 2], b, a, y - .15, y + .42)
    m.lid('plain__3b3026', ring, y + .37 if m.full else y + .42)
    m.solid((c[0] - .28, c[1]), (c[0] + .28, c[1]), .28, y - .1, y + .5)
    for k in range(14) if m.full else ():
        r, a = .27 * math.sqrt((k + .5) / 14), 2.4 * k
        p = (c[0] + r * math.cos(a), c[1] + r * math.sin(a))
        sprout(m, ('plain__4e6a33', 'plain__5c7a3c')[k % 2], p, y + .36, .2, .24 + .05 * (k % 3), 6, k)
        if k % 2:
            sprout(m, FLOWERS[k % 4 == 1 and 2], p, y + .58, .07, .06, 5, k)


def sun_gate(m, a, b, grade, y):
    """The silver gate of the gap between the houses: two leaves with the rays of a rising sun (00)."""
    f = Wall(a, b, y)
    low = max(grade(*f.at(s)) for s in (0, f.length)) - y + .06
    top, start = low + 1.5, 1.4
    c, bar = (start + f.length - .1) / 2, .02
    for s, h in ((start - .06, .2), (f.length - .1, .05)):
        f.block(m, GATE, s - .05, s + .05, low - .5, top + h, -.05, .05)
    # plain sheets where the photograph has a board
    f.block(m, shade(GATE, .8), .1, start - .12, low, top - .1, -.02, .02)
    m.solid(f.at(.1), f.at(f.length - .1), .08, y + low - .3, y + top)
    for s0, s1 in ((start, c - .02), (c + .02, f.length - .16)):
        for u, v in ((s0, s0 + .05), (s1 - .05, s1)):
            f.block(m, GATE, u, v, low, top, -.025, .025)
        for h in (low, top - .25, top - .05):
            f.block(m, GATE, s0, s1, h, h + .05, -.02, .02)
    if not m.full:
        return
    for k in range(1, 19):
        t = math.pi * k / 19
        long = min((c - start - .06) / max(.01, abs(math.cos(t))), (top - .25 - low) / max(.01, math.sin(t)))
        u, v = math.cos(t), math.sin(t)
        f.tube(m, GATE, [(c + .3 * u, low + .05 + .3 * v, 0), (c + long * u, low + long * v, 0)], bar)
    sun = arc(c, low + .04, .32, .32)
    f.shape(m, GATE, sun, .015, .03)
    for s0, s1 in ((start, c), (c, f.length - .16)):
        middle = (s0 + s1) / 2
        for k in (-1, 1):
            f.tube(m, GATE, [(s0, top - .13, 0), (middle, top - .13 + k * .08, 0), (s1, top - .13, 0)], .02)


def iron_gate(m, f, grade):
    """The leaf of dark iron bars beside the concrete box, before the yard (01)."""
    a, b = f.at(f.length - .3, 1.5), f.at(f.length - .3, 4.0)
    w = Wall(a, b, f.y)
    low = max(grade(*a), grade(*b)) - f.y
    for s in (0, w.length):
        w.block(m, 'metal_painted__4a2a26', s - .05, s + .05, low - .5, low + 1.75, -.05, .05)
    for y in (.2, .5, 1.5):
        w.block(m, IRON, .05, w.length - .05, low + y, low + y + .04, -.02, .02)
    for k in range(1, 18) if m.full else ():
        s = w.length * k / 18
        w.tube(m, IRON, [(s, low + .1, 0), (s, low + 1.6, 0)], .02)
    m.solid(a, b, .06, f.y + low - .3, f.y + low + 1.6)


def hatch(m, f, grade):
    """The box over the cellar stairs at the foot of the northern wall, under a sheet of old tin (01)."""
    low = min(grade(*f.at(s, .9)) for s in (7.7, 10.0)) - f.y
    f.block(m, shade(CONCRETE, .75), 7.85, 9.95, low - .5, low + .34, .02, .8)
    top = [f.p(7.75, .06, .1), f.p(10.05, .06, .1), f.p(10.05, low + .37, .92), f.p(7.75, low + .37, .92)]
    f.block(m, shade(CONCRETE, .75), 7.85, 9.95, low + .3, .02, .02, .12)
    m.face('roof_tin__6d7470', top, UP)
    m.face(SHEET, [(x, y - .025, z) for x, y, z in top], (0, -1, 0))
    m.face(ZINC, [top[3], top[2], *((x, y - .025, z) for x, y, z in (top[2], top[3]))], f.f.out)


def yard(m, west, north, east, neighbour, grade):
    sheet(m, west, grade, PAVING, 0, 3, .1, 2.6)              # the mapped footway cuts the corner
    sheet(m, west, grade, PAVING, 3, west.length + .2, .1, 4.2)
    sheet(m, north, grade, ASPHALT, -.6, north.length + .2, .1, 4.4)
    if m.full:
        keep_clear(m, grade, [west.at(-6, 5.5), west.at(-6, .2), west.at(west.length + 3, .2),
                              west.at(west.length + 3, 5.5)])
        keep_clear(m, grade, [north.at(-3, 6), north.at(-3, .2), north.at(north.length + 5, .2),
                              north.at(north.length + 5, 6)])
    bed(m, west, grade, 12.0, 13.7, 2.8, 4.1)
    bed(m, north, grade, 3.4, 5.4, 4.6, 6.0)
    bed(m, north, grade, 7.8, 9.8, 4.6, 6.0)
    for s in (6.1, 9.2, 15.0):
        c = west.at(s, 3.85)
        planter(m, c, grade(*c))
    sun_gate(m, west.at(west.length), neighbour, grade, west.y)
    iron_gate(m, east, grade)
    hatch(m, north, grade)
