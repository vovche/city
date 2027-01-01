"""The yard of the Armenian church of Saint Nicholas: foundations of the ruined church (way 679754045) in the grass, flagged
paths round it, and the walls of way 234868867.

Photograph 16 shows the plan from the bell tower: a nave of two rooms, wide walls half a metre high, an apse with a cut corner in
the east; photograph 14 the eastern side of the yard with a gap, a taller block and niches. The lawn is level behind the
arcade, see armenian_church_ground.py. guess: heights of the southern wall and of the northern one beyond the photographs.
"""
import math

from sight_kit import UP, Frame, Hole, leaves
from armenian_church_ground import (BY_HOUSE, CORNER, EAST_END, EAST_LAWN, HOUSE, LEVEL, WALL, WEST_LAWN, chance, level,
                                    paved, ruin)

STONE, PALE, OLD = 'stone_rubble__a0957f', 'stone_plinth__b9b0a0', 'stone_rubble__8f866f'
TOP, FLAGS, GRASS = 'floor_stone_rubble__b0a48c', 'floor_stone_rubble__9d9684', 'green_lawn'
AXIS = Frame((-55.05, 492.47), (-24.29, 498.54))               # the southern side of the church, west on the left
GAP = (8.0, 11.4)                                              # the way out in the eastern wall, metres from its northern end


def at(u, v):
    """Metres from the south-western corner of the church: east along its side, and north."""
    return AXIS.at(u - AXIS.length / 2, -v)


def lawn(m, grade):
    """The level ground behind the arcade; it runs out into the terrain in the east."""
    size = 1.0 if m.full else 3.0
    for a, b, high in ((HOUSE, BY_HOUSE, .3), (BY_HOUSE, EAST_END, .36)):       # the wall that holds its southern edge
        edge = Frame(a, b)
        low = min(grade(*a), grade(*b), grade(*edge.c)) - .8
        edge.block(m, STONE, -edge.length / 2 - .1, edge.length / 2 + .1, low, LEVEL + high, -.12, .2)
        m.solid(edge.at(-edge.length / 2 - .1, .04), edge.at(edge.length / 2 + .1, .04), .16, low, LEVEL + high)
    for outline in (WEST_LAWN, EAST_LAWN):
        for cell in clipped(WALL, size, outline):
            if any(grade(*p) < LEVEL + .05 for p in cell):
                m.face(GRASS, [(x, LEVEL, z) for x, z in cell], UP)
        lay_decks(m, grade, outline)


def lay_decks(m, grade, outline):
    """Strips a metre wide from west to east over the whole lawn, for the terrain under it is up to two metres lower."""
    z, end = min(p[1] for p in outline), max(p[1] for p in outline)
    while z < end - .05:
        wide = 1.0 if z < 494 else .5                          # narrow ones may end under the southern walls
        spans = [across(outline, z + wide * h) for h in (.02, .5, .98)]
        spans = [s for s in spans if s]
        most, least = (max, min) if wide == 1 else (min, max)
        x0, x1 = most(s[0] for s in spans), least(s[1] for s in spans)
        if x1 - x0 > .3 and min(grade(x0 + (x1 - x0) * k / 6, z + wide / 2) for k in range(7)) < LEVEL - .02:
            m.deck(wide / 2 + .02, (x0, z + wide / 2, LEVEL), (x1, z + wide / 2, LEVEL))
        z += wide


def across(outline, z):
    """From where to where a line of latitude lies in a convex outline."""
    xs = [a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in zip(outline, outline[1:] + outline[:1])
          if (a[1] > z) != (b[1] > z)]
    return (min(xs), max(xs)) if xs else None


def clipped(f, size, outline):
    """A lawn as cells of a grid along the street wall, cut by its outline."""
    n = lambda a, b: max(1, round((b - a) / size))
    side = f.length / 2
    for i in range(n(-side, side + 12)):
        for j in range(n(0, 20)):
            s, o = -side + i * size, -j * size
            cell = [f.at(s, o), f.at(s + size, o), f.at(s + size, o - size), f.at(s, o - size)]
            cell = cut(cell, outline)
            if len(cell) > 2:
                yield cell


def cut(cell, outline):
    """Sutherland-Hodgman; the outline is convex."""
    middle = [sum(p[k] for p in outline) / len(outline) for k in (0, 1)]
    for a, b in zip(outline, outline[1:] + outline[:1]):
        where = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        sign = 1 if where(middle) > 0 else -1
        out = []
        for p, q in zip(cell, cell[1:] + cell[:1]):
            wp, wq = where(p) * sign, where(q) * sign
            if wp >= 0:
                out.append(p)
            if (wp > 0) != (wq > 0) and abs(wp - wq) > 1e-9:
                t = wp / (wp - wq)
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        cell = out
        if not cell:
            break
    return cell


def bed(m, a, b, wide, high, ground, piece=1.5):
    """A low broad wall: flagstones on rubble, every piece of another height; one walks on it."""
    f = Frame(a, b)
    n = max(1, round(f.length / (piece if m.full else 7)))
    for k in range(n):
        s0, s1 = (-f.length / 2 + f.length * q / n for q in (k, k + 1))
        c = f.at((s0 + s1) / 2)
        w = wide / 2 + (.12 * chance(k, a[0]) if m.full else 0)
        top = max(ground(*f.at((s0 + s1) / 2, o)) for o in (-w, 0, w)) + high + (.1 * chance(k, b[1]) if m.full else 0)
        low = min(ground(*f.at(s, o)) for s in (s0, s1) for o in (-w, w)) - .8
        m.box(STONE, c, f.d, (s1 - s0) / 2, w, low, top, TOP)
        if m.full and chance(k, a[0], 4) > .35:                # a loose slab
            d = (math.cos(k * 1.7), math.sin(k * 1.7))
            spot = f.at(s0 + .5, wide * (chance(k, 6) - .5) * .5)
            m.box(PALE, spot, d, .22 + .2 * chance(k, 7), .2, top - .05, top + .07 + .1 * chance(k, 8))
    top = lambda p: ground(*p) + high + .05
    m.deck(max(.05, wide / 2 - .55), (*f.at(-f.length / 2 + .3), top(a)), (*f.at(f.length / 2 - .3), top(b)))


def church(m, ground):
    """Measured on photograph 16 inside the outline of the map: u east, v north."""
    for (u0, v0), (u1, v1), wide, high in (
            ((.75, 0), (.75, 9.8), 1.5, .42), ((1.5, .9), (11.0, .9), 1.7, .36), ((11.0, 1.2), (25.0, 1.2), 2.3, .3),
            ((1.5, 9.1), (11.0, 9.4), 1.5, .38), ((11.0, 9.7), (25.0, 10.4), 2.4, .32), ((11.6, 2.35), (11.6, 8.5), .6, .2),
            ((25.8, .2), (25.8, 11.4), 1.5, .45), ((26.6, .7), (31.0, .7), 1.4, .5), ((31.0, .2), (32.4, 8.6), 1.4, .54),
            ((32.0, 9.0), (26.6, 10.9), 1.4, .48)):
        bed(m, at(u0, v0), at(u1, v1), wide, high, ground)
    if not m.full:
        return
    for k in range(13):                                        # weeds in the apse and along the walls
        u, v = (27.6 + 2.4 * chance(k, 1), 2.5 + 5.5 * chance(k, 2)) if k < 8 else (2 + 22 * chance(k, 3), (-.35, 7.9)[k % 2])
        c = at(u, v)
        leaves(m, c, ground(*c) - .05, .22 + .3 * chance(k, 4), .3 + .5 * chance(k, 5), ('plain__55702f', 'plain__6a7d3a')[k % 2])
    for k in range(16):                                        # the heap of dressed blocks beside the northern wall
        c = at(13.2 + 3.4 * chance(k, 11), 10.8 + 1.9 * chance(k, 12))
        d, y = (math.cos(k), math.sin(k)), ground(*c)
        low = .12 * (k % 3)
        m.box(PALE if k % 3 else STONE, c, d, .3 + .35 * chance(k, 13), .2 + .12 * chance(k, 14),
              y - .1 + low, y + .3 + low + .25 * chance(k, 15), bottom=True)
    y = ground(*at(14.9, 11.8))
    m.solid(at(13.2, 11.8), at(16.7, 11.8), 1.0, y - .5, y + .55)


def flags(m, a, b, wide, ground):
    """Fieldstones in the grass, three centimetres over the ground."""
    f = Frame(a, b)
    piece = .8 if m.full else 1.5
    n, rows = max(1, round(f.length / piece)), max(1, round(wide / piece))
    for k in range(n):
        for j in range(rows):
            s0, s1 = (-f.length / 2 + f.length * q / n for q in (k, k + 1))
            o0, o1 = (-wide / 2 + wide * q / rows for q in (j, j + 1))
            if m.full:                                         # ragged edges
                o0 -= .3 * chance(k, a[1]) * (j == 0)
                o1 += .3 * chance(k, b[0]) * (j == rows - 1)
            stone = [(x, ground(x, z) + .05, z) for x, z in (f.at(s0, o0), f.at(s1, o0), f.at(s1, o1), f.at(s0, o1))]
            if max(p[1] for p in stone) - min(p[1] for p in stone) < .5:           # not over the wall down to the street
                m.face(FLAGS, stone, UP)


def paths(m, ground):
    west = Frame(at(-1.4, .3), at(-1.7, 11.0))
    flags(m, west.a, west.b, 1.7, ground)
    from armenian_church_arcade import E, F
    flags(m, F.at(E, -.95), F.at(E, -3.4), 2.2, ground)
    flags(m, at(.3, -1.4), at(14, -1.4), 1.5, ground)
    flags(m, at(-.9, 11.4), at(12.5, 12.2), 2.0, ground)


def boundary(m, grade):
    """The walls round the yard; openings look into it."""
    corner = level(grade)
    thick = .8
    # beside the street down to the house in the south-western corner of the yard
    ruin(m, [CORNER, HOUSE], thick, [LEVEL + 3.4, LEVEL + 2.6], grade, STONE, level=True)
    ruin(m, [(-46.6, 505.3), (-43.6, 507.5), (-32.0, 509.6), (-14.85, 511.44)], thick, 2.3, grade, OLD)
    ruin(m, [(-34.9, 467.82), (-24.0, 472.7), (-14.0, 477.1), (-4.26, 481.46)], 1.0, [4.4, 4.5, 3.6, 2.2],
         grade, STONE, north=True)
    f = Frame((-4.26, 481.46), (-14.85, 511.44))
    p = lambda s: f.at(s - f.length / 2)
    ruin(m, [p(0), p(GAP[0])], .7, 1.5, grade, OLD)
    y = grade(*p(15)) + .6
    block = [Hole(s, y + h, w, r, .25, back='brick_old__8d5a45' if w < 1 else 'plaster_old__c4beb2', deep=.3) for s, h, w, r in
             ((-2.2, .7, 1.5, 1.6), (.4, .9, .7, 1.0), (2.2, .6, 1.6, 1.7))]
    top = grade(*p(15)) + 3.9
    ruin(m, [p(GAP[1]), p(19.0)], 1.4, [top, top - .1], grade, STONE, {0: block}, level=True)
    y = grade(*p(25.5))
    arches = [Hole(s, y + .3, 1.7, 1.9, .6, back='stone_rubble__7f7564', deep=.35) for s in (-4, 0, 4)]
    ruin(m, [p(19.0), f.b], .9, [y + 2.9, y + 2.7], grade, OLD, {0: arches}, level=True)
    # the low retaining wall north of the church, photographs 17 and 20
    ruin(m, [at(1.5, 14.2), at(12, 15.0), at(24, 15.4)], .55, [.6, .7, .4], corner, STONE)


def yard(m, grade):
    ground = level(grade)
    lawn(m, grade)
    church(m, ground)
    paths(m, paved(grade))
    boundary(m, grade)
