"""The buttressed wall over the path at the Tailors' tower and the earth it holds.

kravets/03, 07 and 08: bays of some four metres between buttresses that rise over the crest; in 03 the crest ends about 1.5 m
under the line of the eaves, in 08 it reaches the openings under them, that is 8.4 m over the path. 06 shows the wall along
the path south of the tower as well. In life a terrace lies behind it; the terrain of the game is level there, so a bank of
turf comes down from the crest to it.
guess: where the wall begins and ends, its lower ruined ends, the bank.
"""
import math

from kravets_tower_parts import GRASS, chance, stubs, tuft
from sight_kit import UP, Frame

WALL, BUTTRESS = 'limestone_slab__b3ab99', 'limestone_slab__c0b8a5'
SLABS = ('limestone_slab__c4b796', 'limestone_slab__a5a196', 'limestone_slab__bdb6a6')
HIGH, FACE, BACK = 8.0, 2.9, 3.8                          # over the path; metres from its axis
FALL = .68                                                # slope of the bank


class Line:
    """Stations at the buttresses; at(k, o): `o` metres west of the axis of the path at station k."""

    def __init__(self, path, first, bays):
        (a, b, c), self.p, self.n = path, [], []
        for (p, q), start, count in (((a, b), first, bays[0]), ((b, c), 0, bays[1])):
            size = math.dist(p, q)
            d = ((q[0] - p[0]) / size, (q[1] - p[1]) / size)
            pitch = (size - start) / count if start else 4.0
            for k in range(count + (start == 0)):
                self.p.append((p[0] + d[0] * (start + pitch * k), p[1] + d[1] * (start + pitch * k)))
                self.n.append((-d[1], d[0]))
        k = bays[0]                                        # at the bend: half way between the two directions
        n = tuple(u + v for u, v in zip(self.n[k - 1], self.n[k]))
        self.n[k] = tuple(v / math.hypot(*n) for v in n)

    def at(self, k, o):
        return self.p[k][0] + self.n[k][0] * o, self.p[k][1] + self.n[k][1] * o


def heights(line, grade):
    """Crest of every bay: over the path, stepping down at the two ruined ends."""
    last, out = len(line.p) - 2, []
    for k in range(last + 1):
        near = min(k, last - k)
        path = sum(grade(*line.at(j, 1)) for j in (k, k + 1)) / 2
        out.append(path + (2.4, 4.6, 6.7)[near] if near < 3 else path + HIGH + .35 * chance(k, 4))
    return out


def wall(m, path, grade):
    """`path`: three points of the mapped path, from north to south."""
    line = Line(path, 5.3, (15, 18))
    tops = heights(line, grade)
    crest = [max(tops[max(0, k - 1):k + 1]) for k in range(len(line.p))]
    for k, top in enumerate(tops):
        f = Frame(line.at(k + 1, FACE), line.at(k, FACE))
        foot = min(grade(*line.at(j, o)) for j in (k, k + 1) for o in (1.9, BACK)) - 1
        half = f.length / 2
        f.block(m, WALL, -half, half, foot, top, FACE - BACK, 0)
        m.solid(f.at(-half, -.45), f.at(half, -.45), .45, foot, top + 1.1)
        if m.full:
            stubs(m, f, SLABS, 26, foot + 1.2, top - .2, lambda s, y: abs(s) < half - .5, k)
            for n in range(6):
                x, y, z = f.p((half - .5) * (2 * chance(k, n) - 1), top, -.15 - .5 * chance(k, n, 2))
                tuft(m, (x, y, z), .12 + .18 * chance(k, n, 3))
    for k, top in enumerate(crest):
        buttress(m, line, k, top, grade)
    bank(m, line, tops, grade)


def buttress(m, line, k, top, grade):
    p, q = line.at(k, FACE), line.n[k]
    f = Frame((p[0] + q[1], p[1] - q[0]), (p[0] - q[1], p[1] + q[0]))
    foot = min(grade(*line.at(k, o)) for o in (1.9, BACK)) - 1
    high = top + .45
    step = top - .8
    for y0, y1, o1, wide in ((foot, step, .9, .42), (step, high, .65, .4)):
        f.block(m, BUTTRESS, -wide, wide, y0, y1, -.95, o1)
    m.solid(f.at(-.42, 0), f.at(.42, 0), .92, foot, high + .6)


def bank(m, line, tops, grade):
    """Turf from the crest down to the terrain behind the wall, with a way up in every bay, and low walls at its ends."""
    steps = 7 if m.full else 3
    rows = []
    for k in range(len(line.p)):
        top = min(tops[max(0, k - 1):k + 1]) - .12
        far = BACK + 1.6
        while top - FALL * (far - BACK - 1.6) > grade(*line.at(k, far)) and far < 24:
            far += .25
        row = [(*line.at(k, BACK - .15), top)]
        for n in range(steps + 1):
            o = BACK + 1.6 + (far - BACK - 1.6) * n / steps
            x, z = line.at(k, o)
            y = top - FALL * (o - BACK - 1.6) + (.45 * (chance(k, n, 6) - .5) if m.full and 0 < n < steps else 0)
            row.append((x, z, grade(x, z) - .25 if n == steps else max(y, grade(x, z) + .1)))
        rows.append(row)
    for k, (a, b) in enumerate(zip(rows, rows[1:])):
        for p, q, r, s in zip(a, b, b[1:], a[1:]):
            quad = [(x, y, z) for x, z, y in (p, q, r, s)]
            m.face(GRASS, quad[:3], UP)
            m.face(GRASS, [quad[0], *quad[2:]], UP)
        m.deck(2.05, *[tuple((u + v) / 2 for u, v in zip(p, q)) for p, q in reversed(list(zip(a, b)))])
    for k, out in ((0, -1), (len(rows) - 1, 1)):
        wing(m, rows[k], out, grade)


def wing(m, row, out, grade):
    """The end of the bank: a worn wall that comes down with the turf."""
    for (x0, z0, y0), (x1, z1, y1) in zip(row[::2], row[2::2] + row[-1:]):
        if math.dist((x0, z0), (x1, z1)) < .1:
            continue
        a, b = ((x1, z1), (x0, z0)) if out > 0 else ((x0, z0), (x1, z1))
        f = Frame(a, b)
        half = f.length / 2
        foot = min(grade(x0, z0), grade(x1, z1)) - 1
        f.block(m, WALL, -half, half, foot, max(y0, y1) + .25, -.3, .35)
        m.solid(f.at(-half, 0), f.at(half, 0), .35, foot, max(y0, y1) + .9)
