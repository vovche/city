"""What the sides of Shevchenka street 18 share: levels, colours, the plan of the two mapped ways, rows of windows."""
import math

from shevchenka_18_parts import BROWN, WHITE, Wall, moulding, window
from shevchenka_18_worn import noise, patch
from sight_kit import walls

WAY, SOUTH_WAY = 354298427, 124495876
PINK, ROSE, RED, TAN = 'plaster_worn__dd9680', 'plaster_worn__c27a70', 'plaster_worn__b26e57', 'plaster_worn__c9a68a'
FOOT, SHOP, BLIND = 'plaster_worn__6f706e', 'plaster_worn__8b6d5f', 'metal_painted__b9b4ac'
GREY = 'plaster_worn__7d7c7a'
STONE, SLATE, PLASTIC = 'plaster_worn__b9b0a4', 'roof_slate__77756f', 'metal_painted__e6eaee'
BASE, BAND, TOP, EAVE = 88.6, 92.83, 103.5, 104.12
SILLS, HIGH = (93.89, 97.32, 100.7), 1.8
FLOORS = (BAND - .3, 96.5, 99.9, TOP)
OVER, PITCH = .68, .36
CORNICE = [(0, 103.42), (.07, 103.44), (.07, 103.52), (.16, 103.58), (.2, 103.7), (.27, 103.74), (.27, 103.8),
           (.5, 103.98),
           (.58, 104.0), (.58, 104.06), (OVER, 104.06), (OVER, EAVE)]
STRING = [(0, 92.5), (.09, 92.54), (.09, 92.68), (.15, 92.72), (.15, 92.79), (0, BAND)]
WEST, MID, DEEP, YARD, LONG = 39.36, 25.32, 13.86, 16.48, 55.47
AXES = (3.0, 6.55, 9.8, 13.3, 16.95, 19.8, 23.75, 27.85, 31.0, 34.3, 37.6, 41.05, 44.4, 48.1, 52.0)


class Plan:
    """Metres west and north of the mapped south-eastern corner."""

    def __init__(self):
        north, south = walls(WAY), walls(SOUTH_WAY)
        self.c = max(south, key=lambda p: p[0] * .9 + p[1])
        far, west = max(north, key=lambda p: p[0] * .9 - p[1]), min(south, key=lambda p: p[0] - p[1] * .5)
        unit = lambda p: tuple((p[k] - self.c[k]) / math.dist(p, self.c) for k in (0, 1))
        self.n = unit(far)
        self.w = (self.n[1], -self.n[0]) if (self.n[1] * (west[0] - self.c[0])) > 0 else (-self.n[1], self.n[0])

    def __call__(self, u, v):
        return tuple(self.c[k] + self.w[k] * u + self.n[k] * v for k in (0, 1))

    def wall(self, a, b):
        return Wall(self(*a), self(*b))


def style(k, axis):
    """Old brown sashes among the white ones."""
    return BROWN if noise(k + 1, axis) > .15 else WHITE


def storeys(m, w, axes, paint=PINK, turn=(1, 1), low=FLOORS[0], skip=(), half=.6, worn=.5, first=0):
    """Three rows of windows, a string course under them, a cornice over them, worn patches between.

    `skip`: (row, axis) drawn elsewhere; `first`: the lowest row whose plaster is drawn."""
    for k, sill in enumerate(SILLS):
        holes = []
        for s in axes:
            if (k, s) in skip:
                continue
            kind = style(k, s)
            holes.append(window(m, w, s, half, sill, sill + HIGH, kind, bar=.66 if kind == BROWN else 0))
        if k >= first:
            w.face(m, paint, 0, w.length, low if k == 0 else FLOORS[k], FLOORS[k + 1], holes)
    moulding(m, w, STONE, CORNICE, 0, w.length, turn)
    ends = [0, *axes, w.length]
    for i, (a, b) in enumerate(zip(ends, ends[1:])):
        a, b = a + (.8 if a else .15), b - (.8 if b < w.length else .15)
        for k in range(first, 3) if b - a > .7 else ():
            if noise(i * 5 + k, w.length) < worn * 2 - 1:
                tall = 1.5 + 1.2 * abs(noise(i + k, 4.1))
                y = FLOORS[k] + .55 + (3.0 - tall) * abs(noise(k, i + .5))
                patch(m, w, (RED, RED, TAN)[(i + 2 * k) % 3], a, b, y, min(y + tall, TOP - .15), i + k * .37)


def foot(m, w, s0, s1, mat=FOOT, holes=()):
    """The plain foot down into the ground."""
    w.face(m, mat, s0, s1, BASE, FLOORS[0], holes, edge=mat)
