"""The red house with the scrolled gable on the north side of the Polish Market (b_072, b_074, b_079, b_091, b_138).

White mouldings as after the repair of 2025; before it they were bare sandstone. A guess: the back of the gable, the
steep roof behind it (only its upper part is seen from the square), the yard side.
"""
import math

from castle_kit import lerp
from pink_parts import Arch, eared, mould, sill, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, WHITE, Frame, ring, triangulate, wall_to
from zarvanska_upper import surround

PINK, STONE, UMBER = 'plaster_worn__d98873', 'stone_rubble__a59c88', 'wood_planks__3e2c22'
ROUGH, SHADE, OXBLOOD = 'plaster_old__e9e6df', 'plaster_worn__b9aca0', 'wood_planks__5f2a24'
DEEP = .35                                    # of the gable wall
BAYS, COLUMNS = (-3.25, 0, 3.25), (-4.88, -1.63, 1.63, 4.88)
# The right half of the gable above its cornice: (metres from the middle, metres up).
GABLE = [(4.1, 1.12), (3.7, 1.08), (3.35, 1.2), (3.05, 1.42), (2.95, 1.62), (2.62, 1.72), (2.4, 1.95), (2.24, 2.3), (2.2, 2.62)]
DOME = [(2.2, 2.92), (1.9, 2.92), (1.86, 3.3), (1.62, 3.72), (1.2, 4.06), (.7, 4.2), (0, 4.22)]
SIDE = [(5.12, 1.16), (4.92, 1.45), (4.8, 1.9), (4.75, 2.4), (4.78, 2.85), (4.95, 2.98)]


def rim(m, f, line, thick, o0, o1, mat=WHITE):
    """A moulded strip along a line of the wall, `thick` to the left of its way, from `o0` to `o1` metres out."""
    ways = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(line, line[1:])]
    ways = [(x / math.hypot(x, y), y / math.hypot(x, y)) for x, y in ways]
    edge = []
    for i, (s, y) in enumerate(line):
        a, b = ways[max(i - 1, 0)], ways[min(i, len(ways) - 1)]
        k = thick / max(.5, 1 + a[0] * b[0] + a[1] * b[1])
        edge.append((s - (a[1] + b[1]) * k, y + (a[0] + b[0]) * k))
    for i, (x, y) in enumerate(ways):
        a, b, c, d = line[i], line[i + 1], edge[i + 1], edge[i]
        m.face(mat, [f.p(*q, o1) for q in (a, b, c, d)], f.out)
        for p, q, turn in ((a, b, -1), (d, c, 1)):
            m.face(mat, [f.p(*p, o1), f.p(*q, o1), f.p(*q, o0), f.p(*p, o0)],
                   (-y * turn * f.d[0], x * turn, -y * turn * f.d[1]))
    for (p, q), turn in (((line[0], edge[0]), -1), ((line[-1], edge[-1]), 1)):
        way = ways[0 if turn < 0 else -1]
        m.face(mat, [f.p(*p, o1), f.p(*q, o1), f.p(*q, o0), f.p(*p, o0)],
               (way[0] * turn * f.d[0], way[1] * turn, way[0] * turn * f.d[1]))


def disc(m, f, mat, s, y, r, o, deep=0.0, n=14, squash=1.0):
    n = n if m.full else 8
    turns = [2 * math.pi * k / n for k in range(n)]
    f.shape(m, mat, [(s + r * math.cos(a), y + r * squash * math.sin(a)) for a in turns], o, deep)


def volute(m, f, s, y, r, side, start=.5, turns=1.8, o=.2):
    """A scroll: a disc and a ribbon wound on it. `side` 1 winds as on the right shoulder."""
    disc(m, f, SHADE if m.full else WHITE, s, y, r * .96, o - .07, DEEP + o - .07)
    if not m.full:
        disc(m, f, SHADE, s, y, r * .4, o)
        return
    line, n = [], round(turns * 14)
    for k in range(n + 1):
        t = k / n
        a, d = math.pi * start - 2 * math.pi * turns * t, r * (1 - .84 * t)
        line.append((s + side * d * math.cos(a), y + d * math.sin(a)))
    rim(m, f, line, -side * r * .2, o - .08, o)


def behind(m, f, eave, back):
    """Cut what the generator built of the roof and its gable back from the street, behind the gable wall."""
    def away(v):
        x, _, z = v[0]
        return (x - f.c[0]) * f.n[0] + (z - f.c[1]) * f.n[1] + back

    def along(v):
        return abs((v[0][0] - f.c[0]) * f.d[0] + (v[0][2] - f.c[1]) * f.d[1]) < f.length / 2 + .15

    for tris in m.groups.values():
        out = []
        for t in tris:
            if max(map(away, t)) <= 1e-6 or max(v[0][1] for v in t) <= eave + 1e-3 or not all(map(along, t)):
                out.append(t)
                continue
            piece = []
            for p, q in zip(t, t[1:] + t[:1]):
                u, w = away(p), away(q)
                if u <= 0:
                    piece.append(p)
                if u * w < 0:
                    piece.append(tuple(lerp(a, b, u / (u - w)) for a, b in zip(p, q)))
            out += [(piece[0], piece[i], piece[i + 1]) for i in range(1, len(piece) - 1)]
        tris[:] = out


def capped(m, f, h, wide=.2, low_ears=True):
    """A flat surround with shoulders and a raised rounded head, a sill on two ears."""
    a, b, top = h.s - h.w / 2, h.s + h.w / 2, h.y + h.h
    e = wide + .08
    f.shape(m, WHITE, [(a, h.y), (a, top), (b, top), (b, h.y), (b + wide, h.y), (b + wide, top - .3), (b + e, top - .3),
                       (b + e, top + .2), (b - .05, top + .2), (h.s + .2, top + .34), (h.s - .2, top + .34), (a + .05, top + .2),
                       (a - e, top + .2), (a - e, top - .3), (a - wide, top - .3), (a - wide, h.y)], .07, .07 if m.full else 0)
    sill(m, f, h, low_ears, .28)


def column(m, f, s, low, high):
    """An Ionic half-column: a flat shaft that narrows upwards, base, two scrolls and a slab."""
    f.block(m, WHITE, s - .36, s + .36, low, low + .42, -.03, .2)
    for a, b, half in ((low + .42, (low + high) / 2, .275), ((low + high) / 2, high - .3, .25)):
        f.block(m, WHITE, s - half, s + half, a, b, -.03, half * .6)
    f.block(m, WHITE, s - .32, s + .32, high - .3, high - .1, -.03, .2)
    f.block(m, WHITE, s - .38, s + .38, high - .1, high + .02, -.03, .27)
    for u in (-1, 1) if m.full else ():
        disc(m, f, WHITE, s + u * .29, high - .25, .16, .26, .28, 10)
        disc(m, f, SHADE, s + u * .29, high - .25, .06, .29, 0, 6)


def round_window(m, f, y):
    """An oval light with a carved frame: four curls, a key above and a drop below."""
    disc(m, f, WHITE, 0, y, .98, .12, .12, 18, .82)
    disc(m, f, GLASS, 0, y, .68, .24, 0, 18, .78)
    if not m.full:
        return
    oval = [(.68 * math.cos(k * math.pi / 9), y + .53 * math.sin(k * math.pi / 9)) for k in range(19)]
    rim(m, f, oval, -.13, .1, .3)
    for u in (-1, 1):
        for v in (-1, 1):
            volute(m, f, u * .84, y + v * .62, .19, u, 1.0, 1.1, .22)
        f.block(m, WHITE, *sorted((u * .8, u * 1.07)), y - .16, y + .16, 0, .24)
    for low, high in ((y + .5, y + .84), (y - .8, y - .54)):
        f.block(m, WHITE, -.17, .17, low, high, 0, .34)
    f.block(m, UMBER, -.03, .03, y - .5, y + .5, .2, .27)
    f.block(m, UMBER, -.66, .66, y - .03, y + .03, .2, .27)


def crest(m, f, base):
    """The gable proper: pink field, white coping in two sweeps a side, scrolls, a fluted key on top."""
    half = [(4.55, 0), (4.55, .9), *GABLE, *DOME]
    line = [(s, base + y) for s, y in half] + [(-s, base + y) for s, y in half[-2::-1]]
    f.shape(m, PINK, line, 0)
    back = Frame(f.b, f.a)
    back.shape(m, PINK, [(-s, y) for s, y in line], DEEP - .02)
    for u in (-1, 1):
        at = lambda part: [(u * s, base + y) for s, y in part]
        for part in (GABLE[:5], GABLE[4:], DOME):
            rim(m, f, at(part), -u * .2, -DEEP, .22)
        volute(m, f, u * 4.12, base + .62, .52, u, .5)
        volute(m, f, u * 2.12, base + 2.62, .22, -u, 1.0, 1.3, .25)
        f.block(m, WHITE, *sorted((u * 1.75, u * 2.42)), base + 2.84, base + 3.0, -DEEP, .3)
        if m.full:
            volute(m, f, u * .55, base + 3.72, .19, u, .0, 1.3, .2)
    f.shape(m, WHITE, [(-.2, base + 3.15), (.2, base + 3.15), (.36, base + 4.5), (-.36, base + 4.5)], .32, .32 + DEEP)
    f.block(m, WHITE, -.45, .45, base + 4.5, base + 4.66, -DEEP - .03, .4)
    for s in (-.16, 0, .16) if m.full else ():
        f.block(m, SHADE, s - .025, s + .025, base + 3.4, base + 4.4, .3, .35)
    round_window(m, f, base + 1.42)


def attic_floor(m, f, eave, top):
    """The storey inside the gable: three windows between walls that sweep down to big scrolls."""
    row = [Arch(s, eave + 1.15, .88, 1.28, 0, GLASS, .16) for s in BAYS]
    wall(m, f, PINK, -4.6, 4.6, eave, top, row, UMBER)
    for x in row:
        capped(m, f, x, .2, False)
    back = Frame(f.b, f.a)
    back.wall(m, PINK, -4.6, 4.6, eave, top, DEEP - .02)
    for u in (-1, 1):
        field = [(u * 4.6, eave), (u * 5.0, eave), *((u * s, eave + y) for s, y in SIDE[:-1]), (u * 4.78, top), (u * 4.6, top)]
        f.shape(m, PINK, field, 0)
        back.shape(m, PINK, [(-s, y) for s, y in field], DEEP - .02)
        rim(m, f, [(u * s, eave + y) for s, y in SIDE], -u * .17, -DEEP, .2)
        volute(m, f, u * 4.86, eave + .66, .54, u, .3)
        f.block(m, WHITE, *sorted((u * 4.5, u * 5.2)), eave + .02, eave + .16, -DEEP, .3)


def ground_floor(m, f, foot, floor, belt):
    """Rubble, two barred windows in wide white frames, a door with a light over it, two rough white pads."""
    h = f.length / 2
    windows = [Arch(s, floor + .72, .92, 1.32, 0, GLASS, .24) for s in (-2.3, .45)]
    door, light = Arch(3.35, floor - .02, 1.0, 2.0, 0, OXBLOOD, .22), Arch(3.35, floor + 2.42, .85, .52, 0, GLASS, .2)
    wall(m, f, STONE, -h, h, foot, floor - .05)
    wall(m, f, STONE, -h, h, floor - .05, belt, [*windows, door, light], UMBER)
    for x in windows:
        surround(m, f, x, .3, WHITE, .08)
        f.block(m, WHITE, x.s - .9, x.s + .9, x.y + x.h + .3, x.y + x.h + .4, -.03, .16)
        f.block(m, WHITE, x.s - .88, x.s + .88, x.y - .38, x.y - .3, -.03, .15)
        for k in range(-4, 5) if m.full else ():      # a lattice of thin bars
            for turn in (-1, 1):
                a, b = max(-.44, k * .2 - .33), min(.44, k * .2 + .33)
                if b - a > .1:
                    q = [x.y + .66 + turn * (s - k * .2) * 1.9 for s in (a, b)]
                    m.beam(IRON, f.p(x.s + a, q[0], -.05), f.p(x.s + b, q[1], -.05), .018)
    for l, r in ((2.6, 2.85), (3.85, 4.1)):
        f.block(m, WHITE, l, r, floor - .05, belt - .12, -.03, .09)
    f.block(m, WHITE, 2.85, 3.85, floor + 1.98, floor + 2.42, -.03, .09)
    f.block(m, WHITE, 2.8, 3.9, floor + 2.1, floor + 2.2, -.03, .15)
    f.block(m, WHITE, 2.85, 3.85, floor + 2.94, belt - .12, -.03, .09)
    for s, low in ((-4.15, 1.65), (4.68, 1.55)):
        f.block(m, ROUGH, s - .42, s + .42, floor + low, belt - .1, -.03, .12)
        f.block(m, STONE, s - .46, s + .46, floor + low - .2, floor + low, -.03, .14)
    mould(m, f, -h, h, belt, [(-.13, -.02, .08), (-.03, .08, .16), (.07, .14, .1)])


def urns(m, a, b, y, height=.82):
    """The terrace parapet: stout single balusters under a flat rail."""
    f = Frame(a, b)
    h, count = f.length / 2, round(f.length / .56)
    f.block(m, WHITE, -h, h, y + height - .11, y + height, -.14, .14)
    f.block(m, WHITE, -h, h, y, y + .07, -.15, .15)
    for k in range(count):
        s = -h + f.length * (k + .5) / count
        if m.full:
            ring(m, WHITE, f.at(s), [(.09, y + .07), (.17, y + .24), (.15, y + .34), (.07, y + .52), (.13, y + height - .11)], 7)
        else:
            f.block(m, WHITE, s - .12, s + .12, y + .07, y + height - .11, -.1, .1)


def vent(m, f, s, y, o, half=.26):
    """A cellar light in a white stone frame at the foot of the terrace."""
    f.block(m, WHITE, s - half - .16, s + half + .16, y - .05, y + .46, o - .05, o + .05)
    f.block(m, 'plain__191613', s - half, s + half, y + .08, y + .32, o, o + .08)


def gabled(m, f, s, eave, slope, half=.78, edge=.24):
    """A dormer over the cornice: white cheeks, a window, a tiled gable roof."""
    foot, head, ridge = eave - .02, eave + 1.38, eave + 2.12
    deep = lambda y: -(y - eave) / slope
    tile = 'roof_clay_tile__7d4030'
    pane = Arch(s, foot + .32, .86, .95, 0, GLASS, .12)
    wall(m, f, 'plaster_worn__e4e4e1', s - half, s + half, foot, head, [pane], UMBER)
    f.shape(m, 'plaster_worn__e4e4e1', [(s - half, head), (s + half, head), (s, ridge)], 0)
    for u in (-1, 1):
        m.face('plaster_worn__e4e4e1', [f.p(s + u * half, y, o) for y, o in ((foot, 0), (head, 0), (head, deep(head)))],
               (f.d[0] * u, 0, f.d[1] * u))
        for down in (0, .09):
            low, high = head - .12 - down, ridge + .06 - down
            m.face(tile, [f.p(s + u * (half + .16), low, edge), f.p(s, high, edge), f.p(s, high, deep(ridge)),
                          f.p(s + u * (half + .16), low, deep(head))],
                   (f.d[0] * u * .7, -1 if down else 1, f.d[1] * u * .7))
        m.beam(tile, f.p(s + u * (half + .16), head - .16, edge), f.p(s, ridge + .02, edge), .05, .12)


def lantern_dormer(m, f, s, eave, slope, half=.75, o=-1.6):
    """The metal box with a four-sided hat on the roof of the grey house."""
    foot, head, tin = eave - o * slope - .1, eave - o * slope + 1.35, 'roof_tin__5c6266'
    back = -(head - eave) / slope
    f.block(m, tin, s - half, s + half, foot, head, back, o)
    f.shape(m, GLASS, [(s - .55, foot + .25), (s + .55, foot + .25), (s + .55, head - .12), (s - .55, head - .12)], o + .035)
    if m.full:
        f.block(m, UMBER, s - .03, s + .03, foot + .25, head - .12, o, o + .07)
        f.block(m, UMBER, s - .55, s + .55, foot + .85, foot + .91, o, o + .065)
    l, r, a, b, tip = s - half - .22, s + half + .22, o + .25, o - 1.4, f.p(s, head + .5, o - .6)
    for p, q, out in (((l, a), (r, a), (0, 1)), ((r, a), (r, b), (1, 0)), ((r, b), (l, b), (0, -1)), ((l, b), (l, a), (-1, 0))):
        m.face('roof_tin__4a4e52', [f.p(p[0], head, p[1]), f.p(q[0], head, q[1]), tip],
               (f.d[0] * out[0] + f.n[0] * out[1], 1, f.d[1] * out[0] + f.n[1] * out[1]))
    m.face('roof_tin__4a4e52', [f.p(l, head, a), f.p(r, head, a), f.p(r, head, b), f.p(l, head, b)], (0, -1, 0))


def scrolled(m, ring_, foot, floor, eave, top, grade):
    f = wall_to(ring_, (-.3, 1))
    clear_wall(m, f, floor, eave)
    behind(m, f, eave, DEEP + .05)
    h, foot, belt, cornice = f.length / 2, foot - .08, floor + 3.4, eave + 3.15
    ground_floor(m, f, foot, floor, belt)
    row = [Arch(s, belt + 1.0, 1.12, 1.78, 0, GLASS, .18) for s in BAYS]
    wall(m, f, PINK, -h, h, belt, eave, row, UMBER)
    for x in row:
        eared(m, f, x, .2)
        sill(m, f, x, False, .3)
    for s in COLUMNS:
        column(m, f, s, belt + .14, eave - .62)
    steps = [(-.6, -.42, .14), (-.43, -.22, .2), (-.23, -.06, .32), (-.07, .04, .42)]
    mould(m, f, -h, h, eave, steps)
    for s in COLUMNS:
        for low, high, out in steps if m.full else steps[-1:]:
            f.block(m, WHITE, s - .4 - out * .3, s + .4 + out * .3, eave + low - .003, eave + high + .003, 0, out + .12)
    attic_floor(m, f, eave, cornice)
    mould(m, f, -4.85, 4.85, cornice, [(-.24, -.1, .1), (-.11, .0, .2), (-.01, .09, .32)])
    crest(m, f, cornice)
