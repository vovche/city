"""The court between the bell tower and the museum: walls under a tile coping (ways 842102698 and 842102700), the plain wall
to the ruins (842102699), a path of slabs, a cobbled lane from the gateway, and the stone idols of the museum.

Photographs 03, 10, 11 and 18. In life the lane comes through an arched gateway of the house in the north (18), which is a plain
body here: the way in is a gap of the western wall beside it, at the head of the lane. guess: that gap, exact places of the
idols, height of the eastern wall.
"""
import math

from sight_kit import UP, Frame, Hole, lathe
from armenian_church_ground import ruin

STONE, TILE, WOOD = 'stone_rubble__a0947c', 'roof_clay_tile__9a5e48', 'wood_raw__4b3a2e'
IDOL, DARK, PALE = 'stone_rubble__8f8775', 'stone_rubble__6b6557', 'stone_plinth__c9c2b0'
SLAB, SETTS, KERB = 'floor_stone_plinth__8b8980', 'floor_cobble_setts__8a857a', 'stone_plinth__d8d4c8'
WEST = Frame((-57.66, 461.26), (-46.84, 432.2))              # seen from the court: south is on the left
EAST = Frame((-26.4, 440.43), (-34.9, 467.82))
PATH = Frame((-44.1, 463.4), (-35.4, 438.2))
GATEWAY = 2.3                                                  # the way in from the street, beside the house


def coped(m, f, grade, high, gap=0.0):
    """A wall that follows the slope under a pitched roof of tiles. The line of the map is its face to the street.
    `gap`: metres that stay free at its right end."""
    length = f.length - gap
    n = max(1, round(length / (2.7 if m.full else 9)))
    o0, o1 = 0, .75
    row = [-f.length / 2 + length * k / n for k in range(n + 1)]
    top = [grade(*f.at(s)) + high for s in row]
    foot = [min(grade(*f.at(s, o)) for o in (o0, o1)) - 1.0 for s in row]
    ridge = (o0 + o1) / 2
    for (s0, s1), (t0, t1), (b0, b1) in zip(zip(row, row[1:]), zip(top, top[1:]), zip(foot, foot[1:])):
        for o, sign in ((o0, -1), (o1, 1)):
            out = tuple(sign * k for k in f.out)
            m.face(STONE, [f.p(s0, b0, o), f.p(s1, b1, o), f.p(s1, t1, o), f.p(s0, t0, o)], out)
            edge, lift = o + sign * .5, .06
            eave, comb = -.12, .62
            for low, tilt in ((-.08, -1), (0, 1)):
                m.face(TILE if tilt > 0 else WOOD,
                       [f.p(s0, t0 + eave + low, edge), f.p(s1, t1 + eave + low, edge), f.p(s1, t1 + comb + low, ridge),
                        f.p(s0, t0 + comb + low, ridge)], (out[0] * tilt * .8, tilt, out[2] * tilt * .8))
            m.face(TILE, [f.p(s0, t0 + eave - .08, edge), f.p(s1, t1 + eave - .08, edge),
                          f.p(s1, t1 + eave, edge), f.p(s0, t0 + eave, edge)], out)
        if m.full:
            m.beam(TILE, f.p(s0, t0 + .66, ridge), f.p(s1, t1 + .66, ridge), .2, .12)
        m.solid(f.at(s0, ridge), f.at(s1, ridge), .38, min(b0, b1), max(t0, t1))
    for s, t, b, sign in ((row[0], top[0], foot[0], -1), (row[-1], top[-1], foot[-1], 1)):
        out = (f.d[0] * sign, 0, f.d[1] * sign)
        m.face(STONE, [f.p(s, b, o0), f.p(s, b, o1), f.p(s, t, o1), f.p(s, t + .5, ridge), f.p(s, t, o0)], out)


def strip(m, mat, f, s0, s1, o0, o1, grade, step, gap=0.0):
    """A pavement three centimetres over the ground, laid in pieces."""
    n = max(1, round((s1 - s0) / step))
    for k in range(n):
        a, b = s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n - gap
        m.face(mat, [(x, grade(x, z) + .035, z) for x, z in (f.at(a, o0), f.at(b, o0), f.at(b, o1), f.at(a, o1))], UP)


def kerb(m, f, s0, s1, o, grade, mat=KERB):
    n = max(1, round((s1 - s0) / 2.2))
    for k in range(n):
        a, b = f.at(s0 + (s1 - s0) * k / n, o), f.at(s0 + (s1 - s0) * (k + 1) / n, o)
        m.beam(mat, (a[0], grade(*a) - .02, a[1]), (b[0], grade(*b) - .02, b[1]), .13, .26)


def paths(m, grade):
    h = PATH.length / 2
    if not m.full:
        strip(m, SLAB, PATH, -h, h, -.85, .85, grade, 4)
        return
    for k in range(3):
        strip(m, SLAB, PATH, -h, h, -.84 + .57 * k, -.3 + .57 * k, grade, .95, .04)
    for o in (-.95, .95):
        for s0, s1 in ((-h, -h + 5.2), (-h + 7.0, h)):
            kerb(m, PATH, s0, s1, o, grade, 'stone_plinth__9d9a90')
    for o0, o1 in ((-6.5, -1.0), (1.0, 4.5)):
        cross = Frame(PATH.at(-h + 6.1, o0), PATH.at(-h + 6.1, o1))
        strip(m, SLAB, cross, -cross.length / 2, cross.length / 2, -.7, .7, grade, .95, .04)
    w = WEST.length / 2
    strip(m, SETTS, WEST, -w + 2.5, w - .8, 1.5, 5.1, grade, 2.0)
    for o, end in ((1.4, w - GATEWAY - .1), (5.2, w - .8)):
        kerb(m, WEST, -w + 2.5, end, o, grade)


def block(m, mat, c, y0, y1, half, turn, taper=.0):
    """A rough upright stone: a square with worn edges, closed above and below."""
    r, high = half * 1.25, y1 - y0
    lathe(m, mat, c, y0, [(.01, 0), (r, .005), (r * 1.03, high * .5), (r * (1 - taper), high - .06), (r * .8, high - .01),
                          (.01, high)], 8, turn)


def idols(m, grade):
    """Pillars, stelae and carved figures in the grass; photograph 03 looks south. Offsets are to the east."""
    h = PATH.length / 2
    for k, (s, o, high, half, mat) in enumerate((
            (4.2, -1.9, 1.5, .2, IDOL), (6.8, -1.7, 2.6, .26, IDOL), (8.6, -1.9, 1.5, .3, PALE), (10.6, -3.0, 1.1, .32, IDOL),
            (15.5, -3.4, 1.3, .3, PALE))):
        c = PATH.at(-h + s, o)
        y = grade(*c)
        block(m, mat, c, y - .4, y + high * .55, half, k, .06)
        block(m, mat, c, y + high * .55, y + high, half * .92, k + .3, .15)
        upright(m, c, half + .05, y, high)
    c = PATH.at(-h + 11.0, 2.4)
    y = grade(*c) - .4
    for k in range(6):
        block(m, DARK, (c[0] + .05 * math.sin(k * 2.2), c[1] + .05 * math.cos(k * 3.1)),
              y + .72 * k, y + .72 * k + .71, .33 - .02 * k, k * .13)
    upright(m, c, .38, y + .4, 3.9)
    for s, o in ((13.5, 5.0), (18.5, -3.6)):
        totem(m, PATH.at(-h + s, o), grade)


def upright(m, c, half, y, high):
    m.solid((c[0] - half, c[1]), (c[0] + half, c[1]), half, y - .5, y + high)


def totem(m, c, grade):
    """Three carved cubes and a bearded head in a round hat."""
    y = grade(*c)
    d = (math.cos(.4), math.sin(.4))
    m.box(IDOL, c, d, .4, .4, y - .5, y + .6)
    m.box(IDOL, c, d, .36, .36, y + .6, y + 1.35)
    m.box(IDOL, c, d, .32, .32, y + 1.35, y + 2.1)
    lathe(m, IDOL, c, y + 2.1, [(.02, 0), (.42, .01), (.36, .35), (.2, .45), (.24, .55), (.25, .8),
                                (.36, .82), (.36, .88), (.24, .92), (.2, 1.1), (.02, 1.18)], 8)
    upright(m, c, .42, y, 3.28)


def court(m, grade):
    coped(m, WEST, grade, 2.6, GATEWAY)
    coped(m, EAST, grade, 2.7)
    # the old wall between the tower and the corner of the court; its niche looks into the yard of the ruins
    a, b = (-46.3, 464.0), (-34.9, 467.82)
    mid = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (.34, .66)]
    base = grade(*mid[0])
    hole = {1: [Hole(0, base + .1, 1.9, 2.5, .8, back='stone_rubble__7f7564', deep=.45, trim=STONE)]}
    ruin(m, [a, *mid, b], 1.0, [base + 3.9, base + 3.8, base + 4.1, base + 4.4], grade, STONE, hole, 0, level=True, north=True)
    paths(m, grade)
    if m.full:
        idols(m, grade)
