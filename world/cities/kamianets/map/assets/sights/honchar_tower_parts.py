"""Roof of the Potters' tower: shingle cone, lantern, cap, vane and chimney. See honchar_tower.py."""
import math

from sight_kit import DOWN, Frame, Hole
from castle_kit import DARK, unit
from castle_parts import annulus, ball, polar, ring
from honchar_tower_wall import STONE_LOW
from sky import pole, sky

CHIMNEY = 'stone_rubble__a9997d'
SHINGLES = 'wood_shingle__6f6b69'
TIMBER = 'wood_raw__9a7049'
IRON = 'metal_painted__26272a'
FACE = -8.0                                               # one of the eight faces of the lantern looks there


def blend(rows, h):
    """Straight between rows of (height, value)."""
    for (h0, v0), (h1, v1) in zip(rows, rows[1:]):
        if h <= h1:
            return v0 + (v1 - v0) * (h - h0) / (h1 - h0)
    return rows[-1][1]


def shingles(m, c, y, rows, facet, count, sides):
    """Courses of shingles, each a finger proud of the one above it. rows: (height, radius); `facet`: (height, share)
    from round 0 to eight-sided 1."""
    top, down = rows[-1][0], 0.0
    cuts = [top * k / count for k in range(count + 1)] if m.full else [h for h, _ in rows]
    turn = lambda k: math.radians(FACE + 22.5 - 360 * k / sides)

    def radius(k, h):
        off = (360 * k / sides + 1e-6) % 45 - 22.5
        return blend(rows, h) * (1 + blend(facet, h) * (math.cos(math.pi / 8) / math.cos(math.radians(off)) - 1))
    for h0, h1 in zip(cuts, cuts[1:]):
        r0, r1 = blend(rows, h0), blend(rows, h1)
        slope, lift = math.hypot(h1 - h0, r0 - r1), .035 if m.full else 0
        tilt = unit((h1 - h0, r0 - r1, 0))
        for k in range(sides):
            face = math.radians(FACE - 45 * math.floor(k * 8 / sides))
            low, high = ([polar(c, radius(j, h) + g, turn(j)) for j in (k, k + 1)] for h, g in ((h0, lift), (h1, 0)))
            pts = [(low[0][0], y + h0, low[0][1]), (low[1][0], y + h0, low[1][1]),
                   (high[1][0], y + h1, high[1][1]), (high[0][0], y + h1, high[0][1])]
            share, wide = blend(facet, h0), 2 * math.pi / sides
            normals = []
            for j in (k, k + 1, k + 1, k):
                d = turn(j) * (1 - share) + face * share
                normals.append((math.cos(d) * tilt[0], tilt[1], math.sin(d) * tilt[0]))
            uvs = [((k + d) * wide * q, -v)
                   for d, q, v in ((0, r0, down), (1, r0, down), (1, r1, down + slope), (0, r1, down + slope))]
            m.face(SHINGLES, pts, normals[0], uvs, normals)
            if m.full and h0:
                inner = [polar(c, radius(j, h0) - .01, turn(j)) for j in (k, k + 1)]
                m.face(SHINGLES, [*pts[:2], *((p[0], y + h0, p[1]) for p in inner[::-1])], DOWN)
        down += slope


def roof(m, c, eave):
    """The lower cone: a short flat flare, then steep and almost straight; eight faces grow out of the round eaves."""
    rows = [(0, 5.55), (.4, 5.15), (.95, 4.64), (1.5, 4.18), (2.05, 3.87), (2.7, 3.56), (4.3, 2.75), (5.45, 2.04), (6.85, 1.38)]
    shingles(m, c, eave + .1, rows if m.full else rows[::2], [(0, 0), (.8, 0), (2.4, 1), (9, 1)], 32, 48 if m.full else 24)
    sides = 48 if m.full else 24
    turn = math.radians(FACE + 22.5)
    annulus(m, TIMBER, c, 5.05, 5.55, eave, sides, DOWN, turn)
    ring(m, SHINGLES, c, [(5.55, eave), (5.57, eave + .1)], sides, turn=turn)
    if not m.full:
        return
    ring(m, TIMBER, c, [(5.42, eave - .13), (5.42, eave + .01)], sides, turn=turn)
    annulus(m, TIMBER, c, 5.1, 5.42, eave - .13, sides, DOWN, turn)
    for k in range(30):
        d = math.radians(12 * k + 5)
        a, b = polar(c, 5.12, d), polar(c, 5.52, d)
        m.beam(TIMBER, (a[0], eave - .1, a[1]), (b[0], eave - .1, b[1]), .17, .18)


def chimney(m, c, eave):
    d = math.radians(146)
    along = (-math.sin(d), math.cos(d))
    m.box(CHIMNEY, polar(c, 4.35, d), along, .53, .45, eave + .45, eave + 2.8, top=STONE_LOW)
    if m.full:
        m.box(DARK, polar(c, 4.35, d), along, .28, .22, eave + 2.75, eave + 2.825)


def lantern_and_cap(m, c, y):
    """Eight timber faces with louvred arches, a cornice, the pointed cap and its vane."""
    turn, r, top = math.radians(FACE + 22.5), 1.3, y + 1.2
    line = [polar(c, r, turn - math.pi / 4 * k) for k in range(8)]
    for a, b in zip(line, line[1:] + line[:1]):
        m.panel(TIMBER, a, b, y - .1, top + .15, [Hole(0, y + .14, .62, .82, .31, deep=.14)])
        f = Frame(a, b)
        for h in (.2, .33, .46, .59, .72, .84) if m.full else ():
            half = .3 if h < .6 else .24 if h < .8 else .12
            m.box(TIMBER, f.at(0, -.08), f.d, half, .035, y + h, y + h + .035, bottom=True)
        if m.full:
            for h0, h1, o in ((y + 1.0, y + 1.08, .03), (y - .02, y + .1, .03)):
                m.box(TIMBER, f.at(0, 0), f.d, f.length / 2, o, h0, h1, bottom=True)
    ring(m, TIMBER, c, [(1.34, top - .14), (1.62, top)], 8, turn=turn, smooth=False)
    ring(m, TIMBER, c, [(1.62, top), (1.66, top + .1)], 8, turn=turn, smooth=False)
    annulus(m, TIMBER, c, 1.25, 1.34, top - .14, 8, DOWN, turn)
    annulus(m, SHINGLES, c, 1.6, 1.74, top + .1, 8, DOWN, turn)
    rows = [(0, 1.74), (.35, 1.36), (.75, 1.02), (1.8, .52), (3.1, .07)]
    shingles(m, c, top + .1, rows if m.full else rows[::2], [(0, 1), (9, 1)], 16, 16 if m.full else 8)
    vane(m, c, top + 3.1)


def vane(m, c, y):
    """A pole with a ball and a plain forked flag."""
    if not m.full:
        m.beam(IRON, (c[0], y - .2, c[1]), (c[0], y + 1.75, c[1]), sky(m, .06))
        return
    ball(m, TIMBER, (c[0], y + .1, c[1]), .13)
    ball(m, IRON, (c[0], y + .42, c[1]), .1)
    d = (math.cos(math.radians(60)), math.sin(math.radians(60)))
    pole(m, IRON, c, y - .2, d, 1.95, .06, (.02, 1.55, 1.85))
    at = lambda s, h: (c[0] + d[0] * s, y + h, c[1] + d[1] * s)
    for sign in (-1, 1):
        out = (-d[1] * sign, 0, d[0] * sign)
        m.face(IRON, [at(.02, 1.35), at(.45, 1.35), at(.45, 1.65), at(.02, 1.65)], out)
        m.face(IRON, [at(.45, 1.35), at(.72, 1.35), at(.58, 1.5), at(.45, 1.5)], out)
        m.face(IRON, [at(.45, 1.5), at(.58, 1.5), at(.72, 1.65), at(.45, 1.65)], out)
