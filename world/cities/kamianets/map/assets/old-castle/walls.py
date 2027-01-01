"""Curtain walls: north with its terrace, south with the timber gallery, east with the gate, the
paved battery over the casemates, and the outworks along the street and above Karvasary."""
import math

import plan as P
from approach import climb
from castle_kit import (DARK, IRON, PLANKS, SHINGLE, SLAB, STONE, STONE_DARK, STONE_PALE, TRIM, WHITE, WOOD, Hole,
                        lerp, unit)
from castle_walls import Wall, crest, door, offset, railing, spaced, stairs


def loopholes(y, pitch, w=0.32, h=0.75, margin=1.5, **more):
    return lambda k, length: [Hole(s, y, w, h, **more) for s in spaced(length, pitch, margin)]


def north(m):
    """The high north wall between the towers and the terrace below it."""
    def outer(k, length):
        return ([Hole(s, 49.6, 0.35, 0.8) for s in spaced(length, 3.4, 1.2)]
                + [Hole(s, 45.6, 0.45, 0.6) for s in spaced(length, 7.5, 2.4)])
    Wall(P.NORTH, 2.0, P.DEEP, P.NORTH_TOP, STONE).build(m, outer)
    Wall(P.TERRACE_WALL, 1.6, P.DEEP, [41.6, 41.6, 41.4, 41.4, 41.4, 41.4, 41.0, 41.0], STONE_DARK, foot=0.5, foot_y=36.0).build(
        m, lambda k, length: [Hole(s, 38.9, 0.3, 0.45, deep=0.3) for s in spaced(length, 4.6, 2)])


def battery(m):
    """Six metres of casemates under a paved platform: guns to the west, doors to the courtyard."""
    out = P.BATTERY_OUT

    def ports(k, length):
        holes = [Hole(0, 46.9, 1.25, 1.15, 0.6, deep=1.2)] if length > 3 else []
        return holes + [Hole(s, 49.1, 0.14, 0.9, deep=0.4) for s in (-0.9, 0.9) if length > 3]
    line = offset(out, -0.8)
    Wall(line, 1.6, P.DEEP, 50.4, STONE, foot=0.7, foot_y=38.0, coping=None).build(m, ports)
    for k in range(len(line) - 1):                          # merlons, each under its own sloping slab
        a, b = line[k], line[k + 1]
        length = math.dist(a, b)
        a, b = lerp(a, b, 0.32 / length), lerp(a, b, 1 - 0.32 / length)
        Wall([a, b], 1.6, 50.35, 51.3, STONE, coping=SLAB).build(m, solid=False)
        m.solid(line[k], line[k + 1], 0.8, 49.0, 51.3)
    # On into the towers at both ends, or a walker slips round the last merlon.
    m.solid(line[0], lerp(line[0], P.ROZHANKA, 0.6), 0.8, 49.0, 51.3)
    m.solid(line[-1], lerp(line[-1], line[-2], -0.5), 0.8, 49.0, 51.3)
    m.solid(line[-1], (-890.3, 308.2), 1.2, 49.0, 54)

    def doors(k, length):
        if k == 1:                                         # the long side by the Day tower
            return [door(-3.6, P.YARD, 1.3, 2.3, 0.6, trim=WHITE), Hole(-0.9, P.YARD + 1.0, 1.0, 1.3, 0.4, trim=WHITE),
                    door(1.9, P.YARD, 1.3, 2.3, 0.6, trim=WHITE), Hole(4.3, P.YARD + 1.0, 1.0, 1.3, 0.4, trim=WHITE)]
        return [Hole(-1.6, P.YARD + 1.0, 1.0, 1.3, 0.4, trim=WHITE), door(1.4, P.YARD, 1.2, 2.2, 0.55, trim=WHITE)]
    back = P.BATTERY_IN
    for k in range(2):
        a, b = back[k], back[k + 1]
        m.panel(STONE_PALE, b, a, P.DEEP, P.BATTERY, doors(k, math.dist(a, b)))
    for a, b in zip(back, back[1:]):
        m.solid(lerp(a, b, 0.0), b, 0.4, P.DEEP, P.BATTERY - 0.1)
    # The forged wheel on the wall.
    a, b = back[1], back[2]
    length = math.dist(a, b)
    d, n = ((b[0] - a[0]) / length, (b[1] - a[1]) / length), unit((-(b[1] - a[1]), 0, b[0] - a[0]))
    if m.full:
        at = lambda s, h: (lerp(a, b, 0.5)[0] + d[0] * s + n[0] * 0.12, 47.3 + h, lerp(a, b, 0.5)[1] + d[1] * s + n[2] * 0.12)
        for r in (1.15, 0.45):
            for k in range(20):
                p, q = (2 * math.pi * i / 20 for i in (k, k + 1))
                m.beam(IRON, at(r * math.cos(p), r * math.sin(p)), at(r * math.cos(q), r * math.sin(q)), 0.09)
        for k in range(6):
            p = math.pi * k / 6
            m.beam(IRON, at(-1.15 * math.cos(p), -1.15 * math.sin(p)), at(1.15 * math.cos(p), 1.15 * math.sin(p)), 0.06)
    top = (-866.6, 305.6)
    stairs(m, STONE_PALE, (-871.6, 320.6, P.YARD), (*top, P.BATTERY), 1.3, rail=(-0.85, 0.85))
    edge = [(-865.3, 304.4), (-868.1, 305.1), (-873.0, 306.2), (-882.5, 313.2)]
    for a, b in (*zip(edge[1:], edge[2:]), ((-865.4, 306.0), (-865.2, 304.7)), ((-865.2, 304.7), (-858.4, 302.3))):
        railing(m, (a[0], P.BATTERY, a[1]), (b[0], P.BATTERY, b[1]), crossed=False)


def west(m):
    """Between the Day tower and the Laska tower; it carries the end of the gallery."""
    Wall(P.WEST[::-1], 2.4, P.DEEP, 50.6, STONE, foot=0.8, foot_y=37.0).build(m, loopholes(48.4, 3.0))


GALLERY = P.SOUTH_A + P.SOUTH_B


def south(m):
    """South wall with the roofed timber gallery along its crest."""
    crest = 49.5
    for part in (P.SOUTH_A, P.SOUTH_B):
        Wall(part[::-1], 2.0, P.DEEP, crest, STONE, foot=1.2, foot_y=38.6, coping=None).build(
            m, loopholes(48.55, 2.3, 0.35, 0.7), solid=True)
    Wall(P.SOUTH_C[::-1], 2.0, P.DEEP, P.SOUTH_TOP, STONE, foot=1.2, foot_y=38.6).build(m, loopholes(48.2, 3.2))
    Wall(P.SOUTH_D[::-1], 2.2, P.DEEP, [49.4, 49.4], STONE, foot=1.6, foot_y=38.0).build(m, loopholes(46.6, 3.2))
    # The parapet runs on before the round towers, and beside them no corner stays open to a walker.
    for end, start in ((P.SOUTH_A[-1], P.SOUTH_B[0]), (P.SOUTH_B[-1], P.SOUTH_C[0])):
        m.solid(end, start, 1.0, P.DEEP, crest)
    for tower, ends in ((P.TENCHYN, (P.SOUTH_A[-1], P.SOUTH_B[0])), (P.KOVPAK, (P.SOUTH_B[-1], P.SOUTH_C[0])),
                        (P.LASKA, (P.SOUTH_A[0], P.WEST[-1]))):
        for end in ends:
            m.solid(end, lerp(end, tower, 0.6), 1.0, P.DEEP, crest)
    gallery(m, GALLERY, crest)
    flights(m)


def gallery(m, path, crest):
    outer, ridge, inner = offset(path, 0 - 1.65), offset(path, 0.2), offset(path, 3.75)
    y_out, y_top, y_in = crest + 0.5, crest + 2.2, crest + 0.55
    for k in range(len(path) - 1):
        for low, y, sign in ((outer, y_out, -1), (inner, y_in, 1)):
            pts = [(low[k][0], y, low[k][1]), (low[k + 1][0], y, low[k + 1][1]),
                   (ridge[k + 1][0], y_top, ridge[k + 1][1]), (ridge[k][0], y_top, ridge[k][1])]
            out = unit((low[k][0] - ridge[k][0], 0, low[k][1] - ridge[k][1]))
            width, slope = math.dist(low[k], low[k + 1]), math.dist(pts[0], pts[3])
            m.face(SHINGLE, pts, (out[0] * 0.3, 1, out[2] * 0.3), [(0, 0), (width, 0), (width, -slope), (0, -slope)])
            if m.full:
                m.face(WOOD, [(p[0], p[1] - 0.12, p[2]) for p in pts], (0, -1, 0))
                m.face(WOOD, [pts[0], pts[1], (pts[1][0], y - 0.12, pts[1][2]), (pts[0][0], y - 0.12, pts[0][2])], out)
    edge, near = offset(path, 3.4), offset(path, 1.0)
    for k in range(len(path) - 1):
        length = math.dist(edge[k], edge[k + 1])
        count = max(1, round(length / 2.6)) if m.full else max(1, round(length / 6))
        for i in range(count + (k == len(path) - 2)):
            p, q = lerp(edge[k], edge[k + 1], i / count), lerp(near[k], near[k + 1], i / count)
            m.beam(WOOD, (p[0], P.YARD - 0.2, p[1]), (p[0], y_in + 0.1, p[1]), 0.24)
            if not m.full:
                continue
            m.beam(WOOD, (q[0], P.WALK - 0.2, q[1]), (p[0], P.WALK - 0.2, p[1]), 0.2, 0.26)
            m.beam(WOOD, (q[0], P.WALK - 2.0, q[1]), (*lerp(q, p, 0.75)[:1], P.WALK - 0.3, lerp(q, p, 0.75)[1]), 0.16)
            m.beam(WOOD, (p[0], y_in - 1.0, p[1]), (*lerp(p, q, 0.35)[:1], y_in + 0.35, lerp(p, q, 0.35)[1]), 0.13)
            c = lerp(path[k], path[k + 1], i / count)
            m.beam(WOOD, (c[0], crest, c[1]), (c[0], y_top - 0.1, c[1]), 0.18)
        if m.full:
            for y, half in ((P.WALK - 0.34, 0.2), (y_in - 0.02, 0.18)):
                m.beam(WOOD, (edge[k][0], y, edge[k][1]), (edge[k + 1][0], y, edge[k + 1][1]), half)
    m.deck(1.0, *[(*p, P.WALK) for p in offset(path, 2.3)])
    rail = offset(path, 3.42)
    for k in range(len(path) - 1):
        for s0, s1 in openings_of(rail[k], rail[k + 1]):
            a, b = lerp(rail[k], rail[k + 1], s0), lerp(rail[k], rail[k + 1], s1)
            railing(m, (a[0], P.WALK, a[1]), (b[0], P.WALK, b[1]))
    near = offset(path, 0.9)
    for k in (0, -1):                                       # the ends of the gallery
        railing(m, (near[k][0], P.WALK, near[k][1]), (rail[k][0], P.WALK, rail[k][1]))


# Two flights from the courtyard: where they reach the gallery and where they start.
FLIGHTS = (((-840.4, 367.0), (-830.6, 372.4)), ((-815.6, 378.4), (-806.4, 374.0)))


def openings_of(a, b):
    """The parts of a railing that stay when the ways to the stairs are cut out of it."""
    length, cuts = math.dist(a, b), []
    for top, foot in FLIGHTS:
        turn = math.dist(top, foot)                        # the landing lies a metre past the last step
        top = tuple(p + (p - q) / turn for p, q in zip(top, foot))
        along = ((top[0] - a[0]) * (b[0] - a[0]) + (top[1] - a[1]) * (b[1] - a[1])) / length
        if -0.9 < along < length + 0.9 and math.dist(top, lerp(a, b, min(1, max(0, along / length)))) < 2.6:
            cuts.append((max(0, along - 1.1) / length, min(length, along + 1.1) / length))
    at, out = 0.0, []
    for s0, s1 in sorted(cuts):
        if (s0 - at) * length > 0.5:
            out.append((at, s0))
        at = s1
    if (1 - at) * length > 0.5:
        out.append((at, 1.0))
    return out


def flights(m):
    for top, foot in FLIGHTS:
        stairs(m, PLANKS, (*foot, P.yard(foot[0])), (*top, P.WALK), 1.05, rail=(-0.95, 0.95), solid=False)
        d, side, p = landing(top, foot)
        at = lambda u, v: (p[0] + d[0] * u + side[0] * v, P.WALK, p[1] + d[1] * u + side[1] * v)
        reach = to_rail(at)
        railing(m, at(-1.0, -1.0), at(1.0, -1.0))
        railing(m, at(1.0, -1.0), at(1.0, reach(1.0)))
        if reach(-1.0) > 1.6:
            railing(m, at(-1.0, 1.05), at(-1.0, reach(-1.0)))


def landing(top, foot):
    """The square at the top of a flight: its middle, the way of the steps, the way to the gallery."""
    length = math.dist(top, foot)
    d = ((top[0] - foot[0]) / length, (top[1] - foot[1]) / length)
    side = max(((-d[1], d[0]), (d[1], -d[0])), key=lambda v: v[1])          # the gallery lies to the south
    return d, side, (top[0] + d[0] * 1.0, top[1] + d[1] * 1.0)


def to_rail(at):
    """How far across the landing its side `u` meets the railing of the gallery."""
    rail = offset(GALLERY, 3.42)

    def reach(u):
        near = lambda v: min(from_line(at(u, v)[::2], a, b) for a, b in zip(rail, rail[1:]))
        return min((k * 0.05 for k in range(-20, 80)), key=near)
    return reach


def from_line(p, a, b):
    (dx, dz), (ex, ez) = (b[0] - a[0], b[1] - a[1]), (p[0] - a[0], p[1] - a[1])
    t = min(1, max(0, (ex * dx + ez * dz) / (dx * dx + dz * dz)))
    return math.hypot(ex - t * dx, ez - t * dz)


def east(m):
    """The wall to the town, rising from the gate to the south corner."""
    from gate import entrance

    entrance(m, loopholes(43.4, 3.4))


def outworks(m):
    """Outer walls: along the street over the moat, beside the approach, and above Karvasary."""
    Wall(P.STREET_WALL, 1.5, 6.0, [41.4, 39.4, 35.4, 35.1, 34.7, 34.6, 34.3, 34.2, 33.8], STONE_DARK, foot=1.6, foot_y=22.0).build(
        m, lambda k, length: [Hole(s, 30.4, 0.5, 0.7) for s in spaced(length, 6.5, 2.0)])

    def ports(k, length):
        low = min(31.6 + 0.8 * k, 33.4)
        return ([Hole(s, low, 0.6, 0.7, 0.25) for s in spaced(length, 3.2, 1.6)]
                + [Hole(s, low - 3.4, 0.6, 0.7, 0.25) for s in spaced(length, 3.2, 2.6)])
    tops = [34.4, 37.4, 40.2, 42.6, 44.0]

    line = P.APPROACH[::-1]
    Wall(line, 1.4, 8.0, tops, STONE, foot=1.6, foot_y=26.0, coping=STONE_DARK).build(m, ports)
    a, b = line[1:3]                                       # niches low on the inside, before the ticket office
    length, d = math.dist(a, b), unit((b[0] - a[0], b[1] - a[1]))
    for s in (7.8, 10.2, 12.6, 15.0, 17.2):
        x, z = a[0] + d[0] * s, a[1] + d[1] * s
        y = climb((x, z)) + 0.42
        for mat, half, low, high, proud in ((TRIM, 0.45, -0.1, 0.84, 0.72), (DARK, 0.31, 0, 0.68, 0.73)):
            m.box(mat, (x - d[1] * proud / 2, z + d[0] * proud / 2), d, half, proud / 2, y + low, y + high, bottom=True)
    crest(m, line, tops, 0.7, 749, turf=True)
    Wall(P.KARVASARY, 1.2, 10.0, [38.0, 29.6, 24.2, 24.0, 28.8, 24.6, 32.4, 36.6], STONE_DARK, foot=0.8, foot_y=22.0).build(
        m, None, lambda k, length: [])
