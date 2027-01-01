"""The entrance of the mansion on Lesi Ukrainky street 60: door, vases on pillars, triple window; the long balcony."""
import math

from lesi_60_kit import GLASS, GROOVE, IRON, PINK, WHITE, WINE, Hole, Side, Z, bud, console, curl, ribbon, sash
from sight_kit import ball, lathe

DOOR, SILL = 9.7, -.42                                      # middle of the door along the front, its threshold
PILLARS = (7.8, 11.6)
ARCH, ROUND = 3.45, .96                                     # centre and radius of the window over the door


def door(m, f):
    """Double door under a round window; returns the openings of the wall."""
    wide = 2.15
    if m.full:
        for k in (-1, 1):
            f.block(m, WINE, DOOR + min(0, k * wide / 2) + .01, DOOR + max(0, k * wide / 2) - .01, SILL, 2.7, -.36, -.3)
            for y0, y1 in ((.0, .75), (.95, 1.75), (1.9, 2.5)):
                f.block(m, 'metal_painted__6f2a2c', DOOR + k * .54 - .36, DOOR + k * .54 + .36, y0, y1, -.3, -.275)
        f.block(m, WINE, DOOR - 1.12, DOOR + 1.12, 2.68, 2.86, -.3, .06)
        f.block(m, 'stone_plinth__8d897d', DOOR - 1.35, DOOR + 1.35, SILL - .8, SILL, -.3, .75)
    holes = [Hole(DOOR, SILL - .04, wide, 3.19, back=WINE, deep=.35)]
    horseshoe(m, f)
    return holes + ([Hole(DOOR, 2.76, 2.0, 1.69, back='open', deep=0)] if m.full else [])


def horseshoe(m, f):
    """The round window that stands on the cornice of the door: three quarters of a circle, drawn in at its foot."""
    low = math.asin((2.76 - ARCH) / ROUND)
    count = 28 if m.full else 7
    turns = [low + (math.pi - 2 * low) * k / count for k in range(count + 1)]
    ring = lambda r: [(DOOR + r * math.cos(a), ARCH + r * math.sin(a)) for a in turns]
    edge = ring(ROUND)
    if not m.full:
        m.face(GLASS, [f.p(s, y, .04) for s, y in edge], f.out)
        return
    f.shape(m, PINK, [(DOOR + 1, 2.76), (DOOR + 1, 4.45), (DOOR - 1, 4.45), (DOOR - 1, 2.76), *reversed(edge)], 0)
    m.face(GLASS, [f.p(s, y, -.23) for s, y in edge], f.out)
    inner = [(-f.d[0] * math.cos(a), -math.sin(a), -f.d[1] * math.cos(a)) for a in turns]
    frame = ring(ROUND - .11)
    for k in range(count):
        (s0, y0), (s1, y1), a, b = edge[k], edge[k + 1], frame[k], frame[k + 1]
        middle = tuple(p + q for p, q in zip(inner[k], inner[k + 1]))
        m.face(WHITE, [f.p(s0, y0, 0), f.p(s1, y1, 0), f.p(s1, y1, -.24), f.p(s0, y0, -.24)], middle,
               normals=[inner[k], inner[k + 1], inner[k + 1], inner[k]])
        m.face(WINE, [f.p(s0, y0, -.15), f.p(s1, y1, -.15), f.p(*b, -.15), f.p(*a, -.15)], f.out)
        m.face(WINE, [f.p(*a, -.15), f.p(*b, -.15), f.p(*b, -.23), f.p(*a, -.23)], middle)
    f.block(m, WINE, DOOR - .72, DOOR + .72, 2.8, 2.98, -.22, -.14, back=False)
    for x, w in ((-.56, .018), (-.28, .035), (0, .018), (.28, .035), (.56, .018)):
        f.block(m, WINE, DOOR + x - w, DOOR + x + w, 2.98, ARCH + math.sqrt(.88 ** 2 - x * x), -.22, -.17, back=False)
    for s0, s1, y in ((-.28, .28, 4.02), (-.86, -.28, 3.62), (.28, .86, 3.62)):
        f.block(m, WINE, DOOR + s0, DOOR + s1, y - .025, y + .025, -.22, -.175, back=False)


def pillar(m, f, s):
    """Cut blocks below, a fluted shaft above, a stepped cap with a vase."""
    f.block(m, WHITE, s - .5, s + .5, -1.4, 5.5, -.1, .5)
    if m.full:
        y = -.3
        while y < 2.7:
            f.block(m, WHITE, s - .54, s + .54, y, y + .37, -.05, .54)
            y += .41
        for k in range(5):
            f.block(m, WHITE, s - .4 + k * .17, s - .28 + k * .17, 3.15, 5.2, .5, .53)
        for k in range(6):
            f.block(m, WHITE, s - .45 + k * .155, s - .36 + k * .155, 2.9, 3.02, .5, .55)
    for y0, y1, w in ((5.42, 5.58, .56), (5.58, 5.74, .63), (5.74, 6.02, .74)):
        f.block(m, WHITE, s - w, s + w, y0, y1, -.05, w - .02)
    f.block(m, WHITE, s - .33, s + .33, 6.02, 6.22, -.05, .6)
    c = f.at(s, .27)
    lathe(m, WHITE, c, Z + 6.2, [(.26, 0), (.17, .1), (.2, .18), (.42, .42), (.46, .62), (.36, .82), (.22, .9), (.34, 1.05),
                                 (.46, 1.2), (.3, 1.24), (.02, 1.25)], 16)
    if m.full:
        for k in range(9):
            a = k * math.pi / 4.5
            ball(m, WHITE, (c[0] + .43 * math.cos(a), Z + 7.42, c[1] + .43 * math.sin(a)), .105, 5)


def surround(m, f):
    """The white field over the round window, the ledge between the pillars and the head of the triple window."""
    arch = [(DOOR + .97 * math.cos(math.radians(a)), ARCH + .97 * math.sin(math.radians(a)))
            for a in range(38, 143, 8 if m.full else 26)]
    f.plate(m, WHITE, [(DOOR + 1.05, 4.75), (DOOR + 1.16, 4.4), *arch, (DOOR - 1.16, 4.4), (DOOR - 1.05, 4.75)], .08, .12)
    f.plate(m, WHITE, [(DOOR - .2, 4.4), (DOOR + .2, 4.4), (DOOR + .3, 4.8), (DOOR - .3, 4.8)], .16, .12)
    f.block(m, WHITE, 8.3, 11.1, 4.7, 5.62, -.05, .16)
    f.block(m, WHITE, 8.2, 11.2, 5.62, 5.9, -.05, .42)
    crest = [(1.42, 8.25), (1.78, 8.25), (1.78, 8.5), (1.62, 8.55), (1.66, 8.95), (1.8, 9.0), (1.7, 9.3), (1.2, 9.42), (.6, 9.52)]
    if not m.full:
        crest = [(1.42, 8.25), (1.75, 8.25), (1.75, 9.2), (.6, 9.52)]
    low = [(-1.34, 8.5), (-.77, 8.76), (-.475, 8.86), (.475, 8.86), (.77, 8.76), (1.34, 8.5)]
    f.plate(m, WHITE, [(DOOR + a, y) for a, y in crest] + [(DOOR - a, y) for a, y in reversed(crest)]
            + [(DOOR + a, y) for a, y in low], .08, .1)
    if not m.full:
        return
    f.block(m, WHITE, 8.2, 11.2, 5.5, 5.62, -.05, .3)
    for k in (-1, 1):
        f.block(m, WHITE, DOOR + k * .625 - .1475, DOOR + k * .625 + .1475, 5.9, 7.3, -.05, .03, back=False)
        bud(m, f, DOOR + k * 1.6, 8.38, .13, .11, .08)
        for a in (.25, .75, 1.3):
            bud(m, f, DOOR + k * a, 9.3 - .06 * a, .17, .1, .08)
        stem = ((.1, 9.17), (.5, 9.4), (1.0, 9.15), (1.5, 9.25), (1.55, 8.8), (1.7, 8.4))
        ribbon(m, GROOVE, f, [(DOOR + k * a, y) for a, y in stem], .1, .03, back=False)


def triple(m, f):
    """Three windows under one head: the outer ones are lower."""
    out = []
    for s, w, h in ((DOOR, .95, 2.9), (DOOR - 1.05, .56, 2.72), (DOOR + 1.05, .56, 2.72)):
        out.append(Hole(s, 6.0, w, h, back=GLASS, deep=.28))
        if m.full:
            sash(m, f, s, 6.0, w, h, .28, panes=3 if w > .8 else 2)
    return out


def long_balcony(m, f):
    """The balcony of the south side: a slab on consoles, iron leaves and rings before the upper doors."""
    s0, s1, reach = .02, f.length - .18, 1.35
    f.block(m, WHITE, s0, s1, 5.0, 5.12, -.1, reach - .1)
    f.block(m, 'plaster_worn__9a968c', s0, s1, 5.12, 5.32, -.1, reach)
    for s in (.3, 1.9, 2.25, s1 - .75):
        console(m, f.at(s, .0), f.n, 5.0, 1.1, .28, 1.0)
    leaf_rail(m, Side(f.at(s0, reach - .08), f.at(s1 - .06, reach - .08)), 5.32, 8)
    leaf_rail(m, Side(f.at(s1 - .06, reach - .08), f.at(s1 - .06, 0)), 5.32, 1)


def leaf_rail(m, f, y, count, high=.98):
    """Rings of thin iron, broad leaves on bent stems."""
    m.beam(IRON, f.p(0, y + high), f.p(f.length, y + high), .045)
    m.beam(IRON, f.p(0, y + .07), f.p(f.length, y + .07), .03)
    if not m.full:
        ribbon(m, IRON, f, [(0, y + high / 2), (f.length, y + high / 2)], 0, .22)
        return
    w = f.length / count
    for k in range(count + 1):
        m.beam(IRON, f.p(k * w, y), f.p(k * w, y + high), .035)
    for k in range(count):
        c, t = (k + .5) * w, 1 if k % 2 else -1
        for r in (.2, .32, .44):
            ribbon(m, IRON, f, curl(c - t * .12, y + .42, r, 90 - t * 160, 90 + t * 100, 8), 0, .018)
        ribbon(m, IRON, f, [(c - t * .5, y + .1), (c, y + .2), (c + t * .3, y + .55), (c + t * .52, y + high - .05)], 0, .022)
        ribbon(m, IRON, f, [(c + t * .22, y + .3), (c + t * .3, y + .42), (c + t * .27, y + .56)], .003, .11)
        ribbon(m, IRON, f, [(c + t * .27, y + .56), (c + t * .36, y + .7)], .003, .05)


def small_balcony(m, f, s):
    """The iron basket before the garden door: a rail on two broad leaves."""
    front = Side(f.at(s - 1.0, .62), f.at(s + 1.0, .62), -1.0)
    m.beam('metal_painted__8b959c', front.p(-1.05, .92), front.p(1.05, .92), .07)
    m.beam(IRON, front.p(-1, -.02), front.p(1, -.02), .05)
    for k in (-1, 1):
        m.beam('metal_painted__8b959c', front.p(k, .92), f.p(s + k, .92, 0), .05)
        m.beam(IRON, front.p(k, -.02), f.p(s + k, -.02, 0), .05)
        ribbon(m, 'metal_painted__8b959c', front, [(k * .72, .0), (k * .8, .35), (k * .84, .7), (k * .95, .88)], 0, .24)
        for q in (.15, .32, .5):
            ribbon(m, IRON, front, [(0, 0), (k * q * .6, .3), (k * q, .6), (k * (q + .12), .88)], 0, .02)
        for o in (.15, .3, .45):
            m.beam(IRON, f.p(s + k, 0, o), f.p(s + k, .9, o), .018)
    f.block(m, 'stone_plinth__8d897d', s - 1.05, s + 1.05, -.14, -.04, -.1, .66)


__all__ = ['door', 'long_balcony', 'pillar', 'small_balcony', 'surround', 'triple', 'DOOR', 'PILLARS']
