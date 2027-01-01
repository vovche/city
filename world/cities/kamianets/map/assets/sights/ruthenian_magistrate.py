"""The Ruthenian magistrate at 9 Piatnytska Street (house of the voit Keriachynskyi).

Measured from five photographs solved together against the front of the map outline (15.9 m; mean error
2-3 pixels). Heights are over the foot of the plaster, 0.42 m above the pavement:
- street front: exactly two gables, side by side. North: 8.86 m wide, top at 15.06; south: 7.06 m wide, top at
  14.34; the valley between them at 8.0. Five windows on each of two floors, one attic window in each gable;
- south side: two more gables 7.5 m wide, tops at 14.34 too, 3.7 and 11.2 m from the street; their ridges run into
  the ridge of the southern roof. North side: a plain eave with a deep cornice, a window on the upper floor;
- three chimneys: two on the northern ridge, a broad one on the southern ridge between the cross roofs;
- one dragon spout 2.3 m long in the valley of the front, crowned mask hoppers with pipes on the south side;
- a gate with a shingled roof on each side; a yard wall with two niches and a railing before it to the north.
The map cuts a slot into the street front: every photograph shows it closed, so the front is one straight wall.
guess: the east side (two gables like the front), the back windows, the last 1.5 m of the south side, what the
railing by the yard wall guards (drawn as a closed cellar hatch), the depth of the vaulted passage. The southern
gate is wider than the real one (2.0 m), for the map leaves 4.9 m between the house and its neighbour.
"""
import math

import ruthenian_magistrate_parts as parts
import ruthenian_magistrate_yard as yard
from sight_kit import DOWN, UP, Frame, Hole, Sight, outline

FRONT, SOUTH, NORTH = 'plaster_worn__e6c98a', 'plaster_worn__dbc79c', 'plaster_worn__cdbf92'
QUOIN, MOULD, REVEAL = 'stone_plinth__d8d5cb', 'plaster_worn__d9d3c4', 'plaster_worn__dedbd2'
EAVES = 'plaster_worn__c5b788'                            # the cornice of the north side is painted like its wall
RUBBLE, GLASS = 'stone_rubble__8b8577', 'glass__2a3036'
RED, PINK, DULL = 'roof_metal_tile__8f5a53', 'roof_metal_tile__987670', 'roof_metal_tile__8b8583'
GREY, BLUE, GREEN, BROWN = (f'roof_metal_tile__{k}' for k in ('8a979c', '7e8c91', '6b796f', '7f706c'))
RUST = 'roof_metal_tile__85605a'
EDGE, COPPER = 'metal_painted__5d6b68', 'metal_painted__4c7568'
WIDE = 15.92                                              # the street front
EAVE = 7.5                                                # the walls below are plain rectangles
VALLEY, NORTH_TOP, SOUTH_TOP = (8.86, 8.0), (4.24, 15.06), (12.52, 14.34)
SOUTH_LINE = [(0, 8.05), (3.72, 14.34), (7.45, 8.0), (11.18, 14.34), (14.95, 8.0)]
FRONT_LINE = [(0, 7.72), NORTH_TOP, VALLEY, SOUTH_TOP, (WIDE, 8.05)]
# windows of the front: left, right (metres from the north corner)
LOWER = [(1.78, 2.78), (4.35, 5.38), (6.91, 7.98), (10.14, 11.23), (13.12, 14.32)]
UPPER = [(1.62, 2.66), (4.22, 5.31), (6.84, 7.95), (10.15, 11.32), (13.25, 14.45)]


class Side(Frame):
    """A wall whose distances count from its left end; heights stay those of the map."""

    def at(self, s, o=0.0):
        return super().at(s - self.length / 2, o)


def wall(m, f, mat, s0, s1, y0, y1, windows=()):
    """A piece of wall with windows (left, right, sill, top) set 0.36 m deep."""
    holes = [Hole((a + b) / 2 - (s0 + s1) / 2, low, b - a, top - low, back=GLASS, deep=.36) for a, b, low, top in windows]
    m.panel(mat, f.at(s0), f.at(s1), y0, y1, holes, edge=REVEAL)
    for w in windows:
        parts.window(m, f, *w)


def gable(m, f, mat, base, line, attic):
    """The wall over the eave under three points of the roof line, round one attic window."""
    (s0, y0), (sa, ya), (s1, y1) = line
    high = lambda s: y0 + (ya - y0) * (s - s0) / (sa - s0) if s < sa else ya + (y1 - ya) * (s - sa) / (s1 - sa)
    left, right, low, top = attic
    a, b, c = left - .12, right + .12, base + top + .1
    foot = base + EAVE
    for p, q, y in ((s0, a, foot), (a, b, c), (b, s1, foot)):          # left of the window, over it, right of it
        peak = [(sa, base + ya)] if p < sa < q else []
        f.shape(m, mat, [(p, y), (q, y), (q, base + high(q))] + peak + [(p, base + high(p))], 0)
    wall(m, f, mat, a, b, foot, c, [(left, right, base + low, base + top)])
    for (p, h0), (q, h1), toe in (((s0, y0), (sa, ya), 0), ((s1, y1), (sa, ya), 1)):
        edge = lambda drop, deep, o: f.shape(m, MOULD, [(p, base + h0 - drop), (q, base + h1 - drop),
                                                        (q, base + h1 - drop - deep), (p, base + h0 - drop - deep)], o, o + .02)
        p += toe * .03 - .015
        edge(.04, .62, .09 + toe * .004)
        if m.full:
            edge(.04, .3, .17 + toe * .004)
        m.beam(COPPER if mat == SOUTH else EDGE, f.p(p, base + h0 + .05, .08), f.p(q, base + h1 + .05, .08), .34, .09)


def quoins(m, f, base, south):
    """White blocks at a corner, long and short in turn; `south` = the right end of the wall."""
    if not m.full:
        return
    count = 17
    for k in range(count):
        size = (.62, .43)[k % 2]
        y = base + .29 + k * (7.05 / count)
        s0, s1 = (f.length - size, f.length + .025) if south else (-.025, size)
        f.block(m, QUOIN, s0, s1, y, y + 7.05 / count - .025, -.05, .03)


def plinth(m, f, low, base):
    """Rough rubble under the plaster, its upper edge uneven."""
    count = round(f.length / .9) if m.full else 1
    top = lambda k: base + .05 * math.sin(k * 2.3) + .04 * math.sin(k * 5.1)
    for k in range(count):
        s0, s1 = (-.07 + (f.length + .14) * q / count for q in (k, k + 1))
        m.face(RUBBLE, [f.p(s0, low, .07), f.p(s1, low, .07), f.p(s1, top(k + 1), .07), f.p(s0, top(k), .07)], f.out)
        m.face(RUBBLE, [f.p(s, top(q) + h, o) for s, q, h, o in ((s0, k, 0, .07), (s1, k + 1, 0, .07), (s1, k + 1, .03, -.1),
                                                                 (s0, k, .03, -.1))], UP)


def walls(m, corners, base, low):
    """Four sides with their windows and gables."""
    nw, sw, se, ne = corners
    front, south, east, north = Side(nw, sw), Side(sw, se), Side(se, ne), Side(ne, nw)
    rows = [(a, b, base + .9, base + 2.85) for a, b in LOWER] + [(a, b, base + 4.72, base + 6.53) for a, b in UPPER]
    wall(m, front, FRONT, 0, front.length, low, base + EAVE, rows)
    for w in rows[:5]:
        parts.grille(m, front, *w)
    gable(m, front, FRONT, base, FRONT_LINE[:3], (3.93, 4.58, 8.82, 10.07))
    gable(m, front, FRONT, base, FRONT_LINE[2:], (12.23, 12.82, 8.65, 9.6))
    quoins(m, front, base, False)
    quoins(m, front, base, True)

    long = south.length
    line = SOUTH_LINE
    door = (7.7, 8.75, base + .1, base + 2.2)
    rows = [(3.54, 4.71, base + 4.75, base + 6.62), (11.2, 12.3, base + 4.75, base + 6.62), (12.3, 13.35, base + .9, base + 2.85)]
    wall(m, south, SOUTH, 0, long, low, base + EAVE, rows)
    parts.grille(m, south, *rows[2])
    gable(m, south, SOUTH, base, line[:3], (3.3, 3.93, 8.79, 9.72))
    gable(m, south, SOUTH, base, line[2:], (10.86, 11.42, 8.85, 9.95))
    south.shape(m, SOUTH, [(14.95, base + EAVE), (long, base + EAVE), (long, base + 8.05), (14.95, base + 8.0)], 0)
    south.block(m, MOULD, 14.95, long + .02, base + 7.4, base + 7.98, -.1, .16)
    quoins(m, south, base, False)
    quoins(m, south, base, True)
    yard.side_door(m, south, *door)

    k = east.length
    rows = [(s - .55, s + .55, base + y, base + y + 1.85) for y in (.95, 4.72) for s in (2.6, 5.6, 9.4, 12.6)]
    wall(m, east, NORTH, 0, k, low, base + EAVE, rows)
    turned = [(k - s * k / WIDE, y) for s, y in reversed(FRONT_LINE)]
    gable(m, east, NORTH, base, turned[:3], (3.1, 3.7, 8.7, 9.65))
    gable(m, east, NORTH, base, turned[2:], (11.3, 11.9, 8.85, 10.0))

    k = north.length
    rows = [(k - 4.75, k - 3.52, base + 4.7, base + 6.42), (k - 11.4, k - 10.2, base + 4.7, base + 6.42),
            (k - 11.4, k - 10.2, base + .95, base + 2.85)]
    wall(m, north, NORTH, 0, k, low, base + EAVE, rows)
    quoins(m, north, base, True)
    for y0, y1, o in ((6.62, 6.8, .1), (6.8, 6.98, .18), (6.98, 7.16, .27)) if m.full else ((6.62, 7.16, .22),):
        north.block(m, EAVES, -.02, k + .02, base + y0, base + y1, -.1, o)
    m.lid(EAVES, [north.at(s, o) for s, o in ((0, -.05), (k, -.05), (k, .31), (0, .31))], base + 7.17, DOWN)
    for f in (front, south, east, north):
        plinth(m, f, low, base)
        m.solid(f.at(.3, -.35), f.at(f.length - .3, -.35), .35, low, base + 9)
    return front, south


def roofs(m, corners, base):
    """Two long roofs from the street to the yard; two cross roofs behind the southern gables."""
    nw, sw, se, ne = corners
    deep = 16.43

    def at(s, d, y):
        u, v = s / WIDE, d / deep
        x, z = ((1 - v) * ((1 - u) * nw[k] + u * sw[k]) + v * ((1 - u) * ne[k] + u * se[k]) for k in (0, 1))
        return x, base + y, z
    (rn, yn), (rv, yv), (rs, ys) = NORTH_TOP, VALLEY, SOUTH_TOP
    front, back = -.1, deep + .1
    (_, y0), (d1, _), (dv, _), (d2, _), (d3, y3) = SOUTH_LINE
    j1, j2 = (rs, d1, ys), (rs, d2, ys)
    foot0, foot1, foot2 = (WIDE, 0, y0), (WIDE, dv, yv), (WIDE, d3, y3)
    top1, top2 = (WIDE + .1, d1, ys + .01), (WIDE + .1, d2, ys + .01)
    slopes = [(NORTH, [(rn, front, yn), (rn, back, yn), (-.32, back, 7.18), (-.32, front, 7.18)]),
              (SOUTH, [(rn, front, yn), (rn, back, yn), (rv, back, yv), (rv, front, yv)]),
              (WIDE, [(rv, front, yv), (rv, back, yv), (rs, back, ys), (rs, front, ys)]),
              (SOUTH, [(rs, front, ys), j1, foot0]), (SOUTH, [j1, j2, foot1]),
              (SOUTH, [j2, (rs, back, ys), (WIDE, back, y3), foot2]),
              (FRONT, [foot0, j1, top1]), (FRONT, [foot1, j1, top1]), (FRONT, [foot1, j2, top2]), (FRONT, [foot2, j2, top2])]
    faded = {NORTH: (GREY, BLUE, GREEN, RUST, BROWN), WIDE: (RED, BROWN, GREEN, GREEN)}
    for k, (side, pts) in enumerate(slopes):
        parts.sheets(m, [at(*p) for p in pts], faded.get(side, (RED, PINK, DULL, GREY)), k,
                     moss=side in faded, rust=(3.5, 4.5) if side == NORTH else None)
    lift = lambda p, h: (p[0], p[1] + h, p[2])
    for a, b in (((rn, front, yn), (rn, back, yn)), ((rs, front, ys), (rs, back, ys)), (j1, top1), (j2, top2)):
        m.beam(EDGE, lift(at(*a), .02), lift(at(*b), .02), .2, .1)
    if m.full:
        for a, b in ((foot0, j1), (foot1, j1), (foot1, j2), (foot2, j2), ((rv, front, yv), (rv, back, yv))):
            m.beam('metal_painted__8b9492', lift(at(*a), .0), lift(at(*b), .0), .2, .06)
        a, b = at(-.4, front, 7.12), at(-.4, back, 7.12)
        m.beam(EDGE, a, b, .1, .1)
    d = Frame(nw, ne).d
    for s, depth, half, across, top in ((rn, 8.3, .4, .36, 15.95), (rn, 11.7, .33, .32, 15.75), (rs, 7.2, .38, .38, 14.78)):
        x, _, z = at(s, depth, 0)
        m.box('plaster_worn__a09c90', (x, z), d, half, across, base + top - 2.3, base + top - .14)
        m.box('stone_plinth__7f7c74', (x, z), d, half + .08, across + .08, base + top - .14, base + top, bottom=True)
        if s == rs and m.full:                             # green sheet over the ridge
            m.box(EDGE, (x, z), d, half + .04, across + .04, base + ys + .02, base + ys + .13, bottom=True)


def build(m, grade):
    """The house on the outer corners of the outline, its gates, passage and yard wall."""
    ring = outline(193661530)
    corner = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    corners = corner(-21, 360), corner(-28, 375), corner(-12, 382), corner(-6, 367)
    street = Side(corners[0], corners[1])
    base = sum(grade(*street.at(s, .5)) for s in (0, 5, 11, 16)) / 4 + .42
    low = min(min(grade(*p) for p in corners), base - .42) - 1.0
    front, south = walls(m, corners, base, low)
    roofs(m, corners, base)
    parts.dragon(m, front, VALLEY[0], base + 7.95, base)
    parts.hopper(m, front.at(WIDE + .16, .16), base + 7.72, base + 5.15, south.d, front, .92)
    parts.hopper(m, south.at(7.45, .28), base + 7.85, base + 3.6, south.d, front, .75)
    yard.north_gate(m, front, base, low, grade)
    yard.south_gate(m, front, base, low)
    yard.passage(m, south, base, low, grade)
    if m.full:
        front.block(m, 'metal_painted__26407e', 15.06, 15.74, base + 2.14, base + 2.61, 0, .05)
    yard.street_lamp(m, front.at(6.1, 2.2), grade)


SIGHTS = {'ruthenian-magistrate': Sight('Руський магістрат', 193661530, build, replaces=(193661530,), reach=40)}
