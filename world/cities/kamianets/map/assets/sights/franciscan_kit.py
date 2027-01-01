"""What the parts of the Franciscan monastery share: its grid, colours, bare walls, roofs, buttressed corners.

The west wing, the cells on the street and the church stand on one grid turned 15 degrees: `Plan` is such a
grid, u and v in metres from a corner, u along `d` and v to the right of it seen on the map (z south).
"""
import math
import random

from dominican_kit import seal
from old_roofs import Roof
from sight_kit import DOWN, Frame, Hole

STONE, BRICK, PLASTER = 'stone_rubble__a49a87', 'brick_old__9a6350', 'plaster_old__c6bfb0'
SLATE, TILE, WOOD = 'roof_slate__83817a', 'roof_metal_tile__8c3a35', 'wood_raw__5b4838'
RUBBLE, CAP = 'stone_rubble__8d8577', 'stone_plinth__6f6c67'
LIFT = .04                                                # of a roof over the tops of its walls
IRON, DARK, PALE = 'metal_painted__1f2023', 'plain__15130f', 'stone_plinth__bdb6a4'


class Plan:
    def __init__(self, origin, d):
        self.o, self.d, self.n = origin, d, (-d[1], d[0])

    def at(self, u, v):
        return tuple(self.o[k] + self.d[k] * u + self.n[k] * v for k in (0, 1))

    def frame(self, a, b):
        """A wall from (u, v) a to b, the left and the right end seen from outside."""
        return Frame(self.at(*a), self.at(*b))

    def sides(self, u0, v0, u1, v1):
        """Walls of a rectangle in the order u0, v1, u1, v0."""
        ring = self.ring(u0, v0, u1, v1)
        return [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]

    def ring(self, u0, v0, u1, v1):
        return [self.at(u0, v0), self.at(u0, v1), self.at(u1, v1), self.at(u1, v0)]


def bare(m, f, mat, y0, y1, holes=(), trim=BRICK, deep=.5, solid=True):
    """A wall without glass. holes: [(s, sill, w, h, arch), ...]; a sixth item closes them, a seventh frames them."""
    shut = lambda h: h[5] if len(h) > 5 else None
    rows = [Hole(*h[:5], back=shut(h) or 'dark', deep=.22 if shut(h) else deep, trim=h[6] if len(h) > 6 else trim)
            for h in holes]
    f.wall(m, mat, -f.length / 2, f.length / 2, y0, y1, 0, rows)
    for hole in rows if m.full and trim else ():
        seal(m, f, 0, hole, hole.trim)
    if solid:
        m.solid(f.a, f.b, .4, y0, y1)


def band(m, f, mat, y0, y1, o, ends=0.0):
    """A moulding along the whole wall; `ends` brings it round the corners."""
    f.block(m, mat, -f.length / 2 - ends, f.length / 2 + ends, y0, y1, -.05, o)


def plaster(m, f, y0, y1, holes, seed, share=.6, mat=PLASTER):
    """Ragged pieces of old plaster between the openings."""
    if not m.full:
        return
    r, edge = random.Random(seed), -f.length / 2 + .1
    busy = sorted((h[0] - h[2] / 2 - .26, h[0] + h[2] / 2 + .26) for h in holes) + [(f.length / 2 - .1, 0)]
    for a, b in busy:
        if a - edge > .55 and r.random() < share:
            wide = min(a - edge, 3.2)
            s0 = edge + r.random() * (a - edge - wide)
            low, high = y0 + r.random() * (y1 - y0) * .35, y1 - r.random() * (y1 - y0) * .3
            patch(m, f, mat, s0 + wide / 2, (low + high) / 2, wide, high - low, r.random())
        edge = b


def patch(m, f, mat, s, y, w, h, seed, o=.025):
    """One flake with an uneven outline, w by h metres at most."""
    r, points, turn = random.Random(seed), [], 0.0
    reach = .85
    while turn < 6.1:
        reach = max(.6, min(1, reach + (r.random() - .5) * .34))
        c, n = math.cos(turn), math.sin(turn)
        square = min(1 / max(abs(c), .01), 1 / max(abs(n), .01), 1.25)       # nearer to a rectangle than to a disc
        points.append((s + w / 2 * reach * max(-1, min(1, c * square)), y + h / 2 * reach * max(-1, min(1, n * square))))
        turn += .12 + r.random() * .34
    f.shape(m, mat, points, o)


def field(m, f, s0, s1, y0, y1, holes, seed, mat=PLASTER, o=.025):
    """Plaster that still hangs from the moulding at y1 over the piece s0..s1: whole round the openings,
    broken off along an uneven line that comes down to y0."""
    if not m.full:
        f.wall(m, mat, s0 + .2, s1 - .2, (y0 * 2 + y1) / 3, y1, o)
        for h in holes:
            if s0 < h[0] < s1:
                back, low = (h[5] if len(h) > 5 else None) or DARK, max(h[1], (y0 * 2 + y1) / 3)
                f.wall(m, back, h[0] - h[2] / 2, h[0] + h[2] / 2, low, h[1] + h[3], o + .05)
        return
    r, line, s, deep = random.Random(seed), [], s0, .5
    while s < s1:
        near = min(s - s0, s1 - s) < .5
        deep = max(.35 if near else 0, min(.6, deep + (r.random() - .55) * .3))
        line.append((s, y0 + (y1 - y0) * deep))
        s += .1 + r.random() * .4
    line.append((s1, y0 + (y1 - y0) * .6))
    low = lambda x: next(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
                         for a, b in zip(line, line[1:]) if x <= b[0] + 1e-9)
    under = lambda a, b: [(a, low(a))] + [p for p in line if a + .01 < p[0] < b - .01] + [(b, low(b))]
    side = .2                                             # clear of the frame of an opening
    row = sorted((max(s0, h[0] - h[2] / 2 - side), min(s1, h[0] + h[2] / 2 + side), h) for h in holes
                 if s0 < h[0] + h[2] / 2 + side and h[0] - h[2] / 2 - side < s1)
    edge = s0
    for a, b, h in row + [(s1, s1, None)]:
        if a - edge > .05:
            f.shape(m, mat, under(edge, a) + [(a, y1), (edge, y1)], o)
        if h and b - a > .05:
            f.shape(m, mat, [(a, h[1] + h[3] + side), (b, h[1] + h[3] + side), (b, y1), (a, y1)], o)
            sill = h[1] - .02
            points = [(x, min(v, sill - .03)) for x, v in under(a, b)]
            if min(v for _, v in points) < sill - .1:
                f.shape(m, mat, points + [(b, sill), (a, sill)], o)
        edge = b


def cover(m, plan, rect, eave, line, mat, over=.4, gables=(), under=WOOD):
    """A roof over a rectangle of the grid. `line`: its profile as in old_roofs. `gables`: numbers of the
    walls (order of Plan.sides) with no slope; the roof ends level with them, the gable is drawn apart."""
    grow = [over if k in gables else 0 for k in range(4)]
    u0, v0, u1, v1 = rect
    return cover_ring(m, plan.ring(u0 + grow[0], v0 + grow[3], u1 - grow[2], v1 - grow[1]), eave, line, mat, over, gables, under)


def cover_ring(m, ring, eave, line, mat, over=.4, gables=(), under=WOOD):
    roof, eave = Roof(ring, line, over, gables), eave + LIFT
    for i, face in roof.faces():
        n = roof.sides[i][4]
        m.face(mat, [(x, eave + y, z) for x, y, z in face], (n[0] * .4, 1, n[1] * .4))
    edge, low = roof.outline(), eave + roof.rise(-over)
    m.lid(under, edge, low - .1, DOWN)
    for i, (a, b) in enumerate(zip(edge, edge[1:] + edge[:1])):
        # outline() starts with the corner before the first wall
        if i not in gables:
            m.panel(mat, a, b, low - .1, low)
    return roof


def chimney(m, plan, u, v, y0, y1, mat=BRICK, half=.45, across=.32):
    c = plan.at(u, v)
    m.box(mat, c, plan.d, half, across, y0, y1)
    m.box(mat, c, plan.d, half + .08, across + .08, y1, y1 + .14, bottom=m.full)


def pier(m, c, along, y0, y1, half=.35, mat=RUBBLE, cap=CAP, peak=.14):
    """A gate pier: rubble under a grey slab that rises a hand to its middle (photograph 05)."""
    m.box(mat, c, along, half, half, y0 - .8, y1)
    ring = m.box(cap, c, along, half + .12, half + .12, y1, y1 + .12, bottom=True)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        mid = ((a[0] + b[0]) / 2 - c[0], 1.0, (a[1] + b[1]) / 2 - c[1])
        m.face(cap, [(a[0], y1 + .12, a[1]), (b[0], y1 + .12, b[1]), (c[0], y1 + .12 + peak, c[1])], mid)
    m.solid((c[0] - along[0] * half, c[1] - along[1] * half), (c[0] + along[0] * half, c[1] + along[1] * half), half, y0 - .5, y1)


def grille(m, a, b, y, high=1.5, low=1.1, step=.16):
    """An iron leaf or a piece of fence with a sagging upper rail and spear heads (photographs 05, 07)."""
    f = Frame(a, b)
    n = max(2, round(f.length / step)) if m.full else 3
    sag = lambda t: low + (high - low) * (2 * t - 1) ** 2
    for k in range(n + 1):
        t = k / n
        s, thick = -f.length / 2 + f.length * t, .05 if k in (0, n) else .022
        top = sag(t) + .2
        m.beam(IRON, f.p(s, y + .1), f.p(s, y + top), thick)
    parts = 6 if m.full else 2
    for k in range(parts):
        p, q = k / parts, (k + 1) / parts
        for drop in (0, .35) if m.full else (0,):
            m.beam(IRON, *(f.p(f.length * (t - .5), y + sag(t) - drop) for t in (p, q)), .035)
    m.beam(IRON, f.p(-f.length / 2, y + .18), f.p(f.length / 2, y + .18), .04)
    m.solid(a, b, .08, y - .3, y + high)
