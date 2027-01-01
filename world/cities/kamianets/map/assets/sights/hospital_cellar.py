"""The old vaulted cellar in the yard of the hospital on Ohiienka street (OpenStreetMap way 348283985).

Photograph a-ohi-20a/02 (May 2016): a passage between two rubble walls runs level into a grassy bank to an arch of
white stone about as wide as high (2.2 m), thin wedge stones over it, a tunnel of dark rubble, a pale frame with two
leaves of an iron grille. The left wall is whole, whitewashed plaster near the arch, its flat coping falls with the
bank; the right one is broken into loose slabs, a big boulder lies at its end. The wall of a pinkish house stands
straight behind the bank, a window with a wide red-brown sill low over the grass, its corner 4 m left of the arch.
Chosen: the mapped house 348283985 is that house and the bank is its mound: the camera of the photograph (776, -962)
stood before its southern wall. The mound is a shape of the model; a pad lowers the hidden ground under its southern
half so that the passage falls to the arch as on the photograph.
guess: the whole house but the foot of its southern wall (one plain storey, a hipped slate roof), the three other
slopes of the mound, the cellar behind the grille, which stays shut.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from hospital_cellar_parts import (DEEP, FLOOR, GRASS, PINK, REDDISH, SLATE, STONE, arch, grille, left_wall, right_wall,
                                   tunnel, window)
from old_roofs import Roof
from sight_kit import UP, Frame, Sight, keep_clear, leaves, sprout, walls

WAY = 348283985
TOP, FALL = 96.7, .48                                       # the flat of the mound, its slope
SIDE, FACE = 1.4, 3.5                                       # the flat beside the house, from its south wall to the arch
HALF, WALL = 1.1, .5                                        # half the passage, thickness of its walls
MIDDLE = -1.2                                               # of the passage, from the middle of the south wall


class Mound:
    """Metres (s, o) along and out of the south wall; the flat top, the slopes and the passage in them."""

    def __init__(self, grade):
        ring = walls(WAY)
        south = max(range(4), key=lambda k: ring[k][1] + ring[(k + 1) % 4][1])
        self.f, self.grade, self.ring = Frame(ring[south], ring[(south + 1) % 4]), grade, ring
        self.half, self.deep = self.f.length / 2, math.dist(ring[(south + 1) % 4], ring[(south + 2) % 4])
        self.end = FACE + (TOP - self.ground(MIDDLE, FACE + 5.2)) / FALL        # the foot of the southern slope

    def ground(self, s, o):
        return self.grade(*self.f.at(s, o))

    def away(self, s, o):
        """Metres from the flat top."""
        return math.hypot(max(abs(s) - self.half - SIDE, 0), max(o - FACE, -self.deep - SIDE - o, 0))

    def height(self, s, o):
        return TOP - FALL * self.away(s, o)

    def p(self, s, o, lift=0.0):
        x, z = self.f.at(s, o)
        return x, max(self.height(s, o), self.ground(s, o) - .4) + lift, z


def lines(low, high, fixed, step):
    """Grid lines that go through the fixed places."""
    marks = [low, *fixed, high]
    out = [low]
    for a, b in zip(marks, marks[1:]):
        n = max(1, math.ceil((b - a) / step))
        out += [a + (b - a) * k / n for k in range(1, n + 1)]
    return out


def turf(m, h):
    """The grass of the mound: a grid without the house and the passage; what lies under the ground is left out."""
    step = 1.0 if m.full else 2.6
    left, right = MIDDLE - HALF - WALL + .08, MIDDLE + HALF + WALL - .08
    inner = h.half - .2
    xs = lines(-h.half - 6.5, h.half + 6.5, (-h.half - SIDE, -inner, left, right, inner, h.half + SIDE), step)
    zs = lines(-h.deep - 6.5, FACE + 6.5, (-h.deep - SIDE, -h.deep + .2, -.2, FACE - .42, FACE), step)
    for s0, s1 in zip(xs, xs[1:]):
        for o0, o1 in zip(zs, zs[1:]):
            s, o = (s0 + s1) / 2, (o0 + o1) / 2
            if abs(s) < inner and -h.deep + .2 < o < -.2 or left < s < right and o > FACE - .42:
                continue
            ring = [(s0, o0), (s1, o0), (s1, o1), (s0, o1)]
            if all(h.height(*q) < h.ground(*q) - .3 for q in ring):
                continue
            a, b, c, d = (h.p(*q) for q in ring)
            m.face(GRASS, [a, b, c], UP)
            m.face(GRASS, [a, c, d], UP)


def passage(m, h):
    """The trodden floor from the open ground to the grille."""
    marks = lines(FACE - DEEP - .1, h.end + 1.2, (FACE,), 1.2 if m.full else 3)
    for o0, o1 in zip(marks, marks[1:]):
        ring = [(MIDDLE - HALF - .05, o0), (MIDDLE + HALF + .05, o0), (MIDDLE + HALF + .05, o1),
                (MIDDLE - HALF - .05, o1)]
        pts = [(h.f.at(*q)[0], h.ground(*q) + .03, h.f.at(*q)[1]) for q in ring]
        m.face(FLOOR, pts[:3], UP)
        m.face(FLOOR, [pts[0], pts[2], pts[3]], UP)


def walk(m, h):
    """Decks up the slopes and round the house, solids at the walls of the passage."""
    ends = MIDDLE - HALF - WALL, MIDDLE + HALF + WALL
    out = h.half + SIDE
    level = lambda s, o: (*h.f.at(s, o), h.height(s, o) if h.height(s, o) > h.ground(s, o) else h.ground(s, o))
    foot = lambda s, o: (TOP - h.ground(s, o)) / FALL
    for s0, s1 in ((-out, ends[0]), (ends[1], out)):
        s = (s0 + s1) / 2
        m.deck((s1 - s0) / 2, level(s, .1), level(s, FACE), level(s, FACE + foot(s, FACE + 5)))
    back = -h.deep - SIDE
    m.deck(out, level(0, -h.deep), level(0, back), level(0, back - foot(0, back - 4)))
    for k in (-1, 1):
        o = (FACE + back) / 2
        m.deck((FACE - back) / 2, level(k * h.half, o), level(k * out, o), level(k * (out + foot(k * (out + 4), o)), o))
    m.deck(HALF + WALL, level(MIDDLE, .1), level(MIDDLE, FACE - .3))
    for k, o in ((-1, FACE), (1, FACE), (-1, back), (1, back)):             # the rounded corners in three strips
        for turn in (.26, .785, 1.31):
            d = k * math.cos(turn), math.sin(turn) * (1 if o > 0 else -1)
            long = foot(k * out + d[0] * 4.5, o + d[1] * 4.5)
            m.deck(1.2, level(k * out, o), level(k * out + d[0] * long, o + d[1] * long))
    low = h.ground(MIDDLE, FACE) - .6
    for k in (-1, 1):
        s = MIDDLE + k * (HALF + WALL / 2 + .02)
        cuts = [FACE - DEEP - .1, *(FACE + (h.end - FACE) * q / 5 for q in range(6))]
        for a, b in zip(cuts, cuts[1:]):
            m.solid(h.f.at(s, a), h.f.at(s, b), .26, low, h.height(s, max(b, FACE)) + (.1 if a < FACE else .3))
    m.solid(h.f.at(MIDDLE - HALF, FACE - DEEP - .15), h.f.at(MIDDLE + HALF, FACE - DEEP - .15), .27, low, TOP - .3)
    m.solid(h.f.at(MIDDLE - HALF - WALL, FACE - .15), h.f.at(MIDDLE + HALF + WALL, FACE - .15), .27, low + 2.8,
            TOP + .1)


def house(m, h):
    """One plain storey of pinkish plaster ; to the south a wide red-brown sill just over the grass. guess: the rest"""
    ring, eave = h.ring, TOP + 3.3
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        f = Frame(a, b)
        south = math.dist(f.c, h.f.c) < .1
        axes = (-3.2, 0, 3.2)
        low = [(s, TOP + .27, 1.9, 1.9) for s in (MIDDLE + .5, MIDDLE + 4.1)]     # the low wide sill of the photograph
        rows = low if south else [(s, TOP + 1.0, 1.1, 1.55) for s in axes if s or k != h_door(ring, h)]
        holes = [window(m, f, *row) for row in rows]
        f.wall(m, PINK, -f.length / 2, f.length / 2, h.ground(0, FACE) - .8, eave, 0, [q for q in holes if q])
        if not south:
            f.block(m, REDDISH, -f.length / 2 + .01, f.length / 2 - .01, TOP - .9, TOP + .3, -.1, .06)
        f.block(m, PINK, -f.length / 2 - .12, f.length / 2 + .12, eave - .22, eave, -.1, .12 + .001 * k)
        if k == h_door(ring, h):
            f.block(m, 'wood_planks__5d3a2a', -.5, .5, TOP + .3, TOP + 2.45, -.05, .05)
            f.block(m, STONE, -.8, .8, TOP - .5, TOP + .15, .05, .75)
        m.solid(f.at(-f.length / 2, -.3), f.at(f.length / 2, -.3), .3, TOP - 3, eave)
    roof = Roof(ring, [(0, .24), (9, 4.74)], .45)
    for _, face in roof.faces():
        m.face(SLATE, [(x, eave + y, z) for x, y, z in face], UP)
    line = roof.outline()
    m.lid('wood_planks__6d5f50', line, eave + .005, (0, -1, 0))
    for a, b in zip(line, line[1:] + line[:1]):
        m.panel('wood_planks__6d5f50', a, b, eave + .005, eave + .025)
    m.box('brick_old__8a5f4c', h.f.at(1.2, -h.deep * .6), h.f.d, .4, .3, eave + 1.2, eave + 3.4)


def h_door(ring, h):
    """Number of the northern wall, which has the door."""
    return min(range(4), key=lambda k: ring[k][1] + ring[(k + 1) % 4][1])


def plants(m, h):
    """Weeds of the photograph: low growth beside both walls, broad leaves at the right."""
    if not m.full:
        return
    for s, o, r, t in ((-4.0, 4.6, .3, .35), (-3.4, 5.7, .25, .3), (-5.4, 3.6, .5, .7), (1.8, 6.2, .4, .5),
                       (2.4, 6.9, .4, .45),
                       (1.1, 4.4, .25, .3), (3.4, 5.2, .3, .35)):
        x, y, z = h.p(s, o)
        leaves(m, (x, z), y - .05, r, t, 'plain__5d7a38')
    for k in range(44):
        s = MIDDLE + (HALF + WALL + .2 + 2.2 * (k * .755 % 1)) * (1 if k % 2 else -1)
        o = FACE + .2 + (k * .5698 % 1) * 4.2
        x, y, z = h.p(s, o)
        sprout(m, ('plain__6b8640', 'plain__56702f')[k % 2], (x, z), y - .03, .1 + .06 * (k % 3), .14 + .06 * (k % 4),
               5, k)


def build(m, grade):
    h = Mound(grade)
    turf(m, h)
    passage(m, h)
    arch(m, h, MIDDLE, HALF, WALL, FACE, TOP)
    tunnel(m, h, MIDDLE, HALF, FACE)
    grille(m, h, MIDDLE, FACE - DEEP)
    left_wall(m, h, MIDDLE - HALF, WALL, FACE)
    right_wall(m, h, MIDDLE + HALF, WALL, FACE)
    house(m, h)
    plants(m, h)
    walk(m, h)
    keep_clear(m, grade, [h.f.at(s, o) for s, o in ((-h.half - 6, -h.deep - 6), (h.half + 6, -h.deep - 6),
                                                    (h.half + 6, h.end + 3), (-h.half - 6, h.end + 3))])


SIGHTS = {'hospital-cellar': Sight('Старий льох лікарні на вулиці Огієнка', WAY, build, replaces=(WAY,), reach=25)}
