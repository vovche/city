"""The monument to the heroes of the ATO: the shell of a rocket has gone slantwise through a boulder on a black plinth.

Photographs c12-gag-56/00 (from the south) and 02 (from the east). Base .74 m, boulder 1.25 x 1.35 x 1.2 m with
upright sides, a bevel over the plaque and a flat top, tail 2.7 m over the paving. Inscription on the bronze plaque
(02): ПАМ’ЯТІ / ГЕРОЇВ / АТО. Above it on a steel plate the small state coat of arms, ears to the left and leaves to
the right of it cut into the stone; no army emblem.
"""
import math

from sight_kit import shade                                 # first: it opens the way to the castle kit
from block_letters import write
from haharina_56_parts import Wall
from shevchenka_17_kit import wire
from castle_kit import cross

ROCK, BASE = 'stone_rubble__8f877a', 'stone_plinth__1d1d1f'
SHELL, TAIL, FIN = 'metal_painted__8d989c', 'metal_painted__a39a8a', 'metal_painted__91806f'
SHRED, BRONZE, COPPER = 'metal_painted__564f4a', 'metal_painted__2b2829', 'metal_painted__a5745a'
STEEL, GROOVE, HOLE = 'metal_painted__b4bfc8', 'metal_painted__46525e', 'plain__191715'
CUT = shade(ROCK, 1.16)
AT, HALF = (-9.6, 2.7), .36
# The boulder from above, metres (north, east) of the middle of the plinth; the first edge is the face with the plaque.
FACE, EDGE, BEVEL = .64, 1.32, (.36, 1.62)                 # that face, its upper edge, the upper edge of the bevel
RING = ((-.57, .64), (.55, .64), (.63, .52), (.64, 0), (.6, -.5), (.48, -.68), (-.02, -.72), (-.5, -.69), (-.62, -.56),
        (-.64, .02), (-.63, .52))
# height, size along north and east, shift to the south
LEVELS = ((.53, .82, .84, -.07), (.74, .96, .97, -.02), (1.04, 1, 1, 0), (EDGE, .98, 1, 0), (1.57, .93, .94, .02),
          (1.7, .5, .5, .03))
FOOT_END, TAIL_END = (-.88, 0.0, -.36), (.8, 2.7, -.18)    # the rocket: north, up, east
R = .145


def minus(a, b):
    return tuple(p - q for p, q in zip(a, b))


def monument(m, plan, y):
    ground = y(*AT) + .05
    w = lambda p: (plan(AT[0] + p[0], AT[1] + p[2])[0], ground + p[1], plan(AT[0] + p[0], AT[1] + p[2])[1])
    m.box(BASE, plan(*AT), plan.d, HALF, HALF, ground - .5, ground + .72)
    boulder(m, w)
    rocket(m, w)
    f = Wall(plan(AT[0] - .6, AT[1] + FACE), plan(AT[0] + .6, AT[1] + FACE), ground)
    plaque(m, f)
    if m.full:
        arms(m, f)
    m.round_solid(plan(*AT), .7, ground - .5, ground + 1.8)


def rock_rows():
    """Rings of corners from below up; the eastern face and the bevel over it are plane."""
    rows = []
    for j, (h, ks, ko, shift) in enumerate(LEVELS):
        row = []
        for i, (s, o) in enumerate(RING):
            high = h + (.1 if j in (0, 4) else 0) * s
            if i < 2 and j < 5:
                east = (.55, FACE, FACE, FACE, BEVEL[0])[j]
                row.append((s * ks + shift, BEVEL[1] if j == 4 else high, east))
                continue
            push = 1 + .03 * math.sin(i * 2.9 + j * 1.7)
            row.append((s * ks * push + shift, high + (.03 * math.sin(i * 1.9 + j * 2.3) if j else 0), o * ko * push))
        rows.append(row)
    return rows


def rough(p, q):
    """The middle between two corners, pushed in or out by what belongs to that place alone."""
    c = [(a + b) / 2 for a, b in zip(p, q)]
    k = .028 * math.sin(31 * c[0] + 17 * c[1] + 23 * c[2])
    return c[0] * (1 + k), c[1] + k * .5, c[2] * (1 + k)


def boulder(m, w):
    rows, n, middle = rock_rows(), len(RING), (0, 1.1, 0)
    if not m.full:
        rows = [rows[k] for k in (0, 3, 4, 5)]
    for k, (low, high) in enumerate(zip(rows, rows[1:])):
        for i in range(n):
            j = (i + 1) % n
            quad = [low[i], low[j], high[j], high[i]]
            centre = tuple(sum(p[q] for p in quad) / 4 for q in range(3))
            side = minus(w(centre), w(middle))
            if not m.full or i == 0 and k < 4:
                for three in (quad[:3], [quad[0], *quad[2:]]):
                    m.face(ROCK, [w(p) for p in three], side)
                continue
            # edges shared with the plane eastern face stay straight
            plane = i == 0, i == n - 1 and k < 4, False, i == 1 and k < 4
            rim = []
            for a, b, even in zip(quad, quad[1:] + quad[:1], plane):
                rim += [a, tuple((p + q) / 2 for p, q in zip(a, b)) if even else rough(*sorted((a, b)))]
            hub = rough(centre, centre)
            for a, b in zip(rim, rim[1:] + rim[:1]):
                m.face(ROCK, [w(a), w(b), w(hub)], side)
    for row, out in ((rows[-1], 1), (rows[0], -1)):
        c = tuple(sum(p[q] for p in row) / n + (.04 * out if q == 1 else 0) for q in range(3))
        for i in range(n):
            a, b = row[i], row[(i + 1) % n]
            mid = rough(*sorted((a, b)))
            pairs = ((a, b),) if not m.full or (i == 0 and out < 0) else ((a, mid), (mid, b))
            for p, q in pairs:
                m.face(ROCK, [w(p), w(q), w(c)], (0, out, 0))


class Axis:
    """Points round the slanting axis of the rocket: metres along it, metres from it, angle."""

    def __init__(self, w):
        a, b = w(FOOT_END), w(TAIL_END)
        self.a, self.long = a, math.dist(a, b)
        self.d = tuple(v / self.long for v in minus(b, a))
        u = cross(self.d, (0, 1, 0))
        size = math.hypot(*u)
        self.u = tuple(v / size for v in u)
        self.v = cross(self.u, self.d)

    def out(self, t):
        return tuple(math.cos(t) * p + math.sin(t) * q for p, q in zip(self.u, self.v))

    def __call__(self, along, r, t):
        return tuple(a + d * along + r * e for a, d, e in zip(self.a, self.d, self.out(t)))


def tube(m, ax, mat, rows, sides):
    """A round skin through (metres along, radius), smooth in the light."""
    for (p, r), (q, s) in zip(rows, rows[1:]):
        for k in range(sides):
            t0, t1 = (2 * math.pi * e / sides for e in (k, k + 1))
            n0, n1 = ax.out(t0), ax.out(t1)
            middle = ax.out((t0 + t1) / 2) if abs(q - p) > .002 else tuple(v * (1 if s < r else -1) for v in ax.d)
            smooth = [n0, n1, n1, n0] if abs(q - p) > .002 else None
            m.face(mat, [ax(p, r, t0), ax(p, r, t1), ax(q, s, t1), ax(q, s, t0)], middle, normals=smooth)


def rocket(m, w):
    """The shell, its paler tail with square holes, four folded-out fins, torn metal where it enters and leaves."""
    ax, sides = Axis(w), 16 if m.full else 6
    end, joint = ax.long, ax.long - .62
    tube(m, ax, SHELL, [(-.25, R), (joint - .1, R), (joint - .1, R + .008), (joint, R + .008), (joint, R - .006)],
         sides)
    tube(m, ax, TAIL, [(joint, R - .006), (end - .06, R - .006), (end - .06, R + .006), (end, R + .006), (end, R - .03),
                       (end - .08, R - .031)], sides)
    for k in range(sides):
        t0, t1 = (2 * math.pi * e / sides for e in (k, k + 1))
        m.face(HOLE, [ax(end - .08, 0, 0), ax(end - .08, R - .03, t0), ax(end - .08, R - .03, t1)], ax.d)
    for q in range(4):
        t = math.pi * q / 2
        fin(m, ax, t, joint + .02)
        if m.full:
            for k in range(3):
                hatch(m, ax, t + math.pi / 4, joint + .11 + .15 * k)
    if m.full:
        shreds(m, ax, 2.02, 1, 13)
        shreds(m, ax, .8, -1, 9)


def fin(m, ax, t, start):
    """A bent oblong sheet."""
    line = ((0, 0), (.0, .1), (.03, .19), (.38, .2), (.42, .17), (.42, .1), (.42, 0))
    rim = [ax(start + a, R * .8 if b == 0 else R - .01 + b, t + .3 * b / .2) for a, b in line]
    side = ax.out(t + math.pi / 2)
    for sign in (1, -1):
        shift = tuple(v * .006 * sign for v in side)
        sheet = [tuple(p + q for p, q in zip(point, shift)) for point in rim]
        for a, b in zip(sheet[1:], sheet[2:]):
            m.face(FIN, [sheet[0], a, b], tuple(v * sign for v in side))


def hatch(m, ax, t, start):
    """A square hole in the tail, drawn as a dark plate."""
    pts = [ax(start + a, R + .002, t + b) for a, b in ((0, -.24), (0, .24), (.07, .24), (.07, -.24))]
    m.face(HOLE, pts, ax.out(t))


def shreds(m, ax, along, way, count):
    """Crumpled lumps and fingers of torn metal that hug the shell at the stone; `way` 1: up along it."""
    for k in range(count):
        t, long = 2 * math.pi * k / count, .1 + .13 * (k * .618 % 1)
        tone, wide = SHRED if k % 2 else shade(SHRED, 1.25), .05 + .02 * (k % 3) / 2
        knee = ax(along + way * long * .5, R + .03 + .035 * (k % 2), t + .12)
        m.beam(tone, ax(along - way * .12, R + .06, t), knee, wide + .015)
        m.beam(tone, knee, ax(along + way * long, R + .015, t + .05 * (k % 3)), wide)
        m.beam(tone, ax(along - way * .02, R + .085, t - .2), ax(along + way * .03, R + .07, t + .4), .05)


def plaque(m, f):
    """The ragged bronze plaque on the eastern face with its three lines."""
    c, y = .58, EDGE - .16
    rim = ((-.2, .15), (.19, .15), (.215, .07), (.16, .045), (.21, .02), (.215, -.05), (.15, -.075), (.19, -.11),
           (.1, -.14),
           (.02, -.165), (-.06, -.15), (-.13, -.14), (-.2, -.11), (-.215, -.02), (-.18, .03), (-.21, .06))
    f.shape(m, BRONZE, [(c + s * 1.05, y + h) for s, h in rim[::-1]], .022, .04 if m.full else 0)
    if not m.full:
        return
    write(m, f.f, COPPER, 'ПАМ’ЯТІ', c - .125 - f.length / 2 - .01, f.y + y + .055, .031, .058, .04, .031, bold=.0095)
    write(m, f.f, COPPER, 'ГЕРО В', c - .13 - f.length / 2, f.y + y - .03, .034, .058, .046, .031, bold=.0095)
    s, low = c - .13 + .046 * 4 + .0165, y - .03             # the letter Ї: its two dots apart at this small size
    for a, b, h0, h1 in ((-.0048, .0048, 0, .04), (-.0155, -.006, .049, .0585), (.006, .0155, .049, .0585)):
        f.shape(m, COPPER, [(s + a, low + h0), (s + b, low + h0), (s + b, low + h1), (s + a, low + h1)], .031)
    write(m, f.f, COPPER, 'АТО', c - .068 - f.length / 2, f.y + y - .115, .036, .058, .05, .031, bold=.0095)


class Slope:
    """The even slope over the plaque as a wall for `wire`: heights run up the stone."""

    def __init__(self, f):
        self.base, self.lean = f, math.atan2(FACE - BEVEL[0], BEVEL[1] - EDGE)
        self.f = self
        self.d = f.f.d
        c, s = math.cos(self.lean), math.sin(self.lean)
        self.out = (f.f.out[0] * c, s, f.f.out[2] * c)

    def p(self, s, y, o=0.0):
        c, q = math.cos(self.lean), math.sin(self.lean)
        return self.base.p(s, EDGE + y * c + o * q, -y * q + o * c)


def arms(m, f):
    """The trident cut into a plate of pale steel; ears to the left of it and leaves to the right cut into the stone."""
    g, c = Slope(f), .58
    plate = [(c - .12, .004), (c + .12, .004), (c + .115, .33), (c - .115, .33)]
    m.face(STEEL, [g.p(*q, .02) for q in plate], g.out)
    for p, q in zip(plate, plate[1:] + plate[:1]):
        side = (p[0] + q[0]) / 2 - c, (p[1] + q[1]) / 2 - .165
        out = minus(g.p(c + side[0], .165 + side[1]), g.p(c, .165))
        m.face(STEEL, [g.p(*p, .02), g.p(*q, .02), g.p(*q, -.01), g.p(*p, -.01)], out)
    half = ([(0, .05), (0, .29)], [(.08, .28), (.08, .09), (0, .09)], [(.08, .125), (.045, .125), (.02, .2), (0, .29)],
            [(.032, .09), (.022, .05), (0, .025)])
    for side in (-1, 1):
        for line in half:
            wire(m, g, GROOVE, [(c + side * s, y) for s, y in line], .025, .019, flat='front')
    for k in range(4):
        leaf(m, g, c - .15 - .012 * k, .05 + .055 * k, 205 - 22 * k, .2, .03)
        leaf(m, g, c + .15 + .012 * k, .03 + .06 * k, -8 + 20 * k, .22 if k % 2 else .17, .055)


def leaf(m, g, s, y, turn, long, wide):
    """A pointed leaf or an ear of corn, a flat cut in a slightly paler tone."""
    a = math.radians(turn)
    u, v = math.cos(a), math.sin(a)
    row = ((0, 0), (.35, -1), (.7, -.8), (1, 0), (.7, .8), (.35, 1))
    pts = [(s + u * long * p - v * wide / 2 * q, y + v * long * p + u * wide / 2 * q) for p, q in row]
    m.face(CUT, [g.p(min(max(p, .07), 1.1), min(max(q, .012), .3), .012) for p, q in pts], g.out)
