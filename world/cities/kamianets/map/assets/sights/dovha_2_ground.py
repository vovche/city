"""Earth and turf round the cellars of Dovha street 2/2: the grassy bank to the west, the overgrown terrace to the north
and the earth behind the eastern wall. The hollow is a pad of the terrain; these sheets lie over its rim, so that the
walls stand in the ground up to their tops. Plan metres (u, v): east and south of the corner of the outline."""
import math

from dovha_2_parts import chance, level
from sight_kit import UP  # first: it finds the kits
from castle_kit import cross

LAWN, RUBBLE = 'green_lawn', 'stone_rubble__7f7767'      # rubble where the turf would be too steep
XS, ZS = (35, 40, 45, 50), (485, 490, 495, 500)
BEFORE = ((53.05, 52.85, 51.76, 50.83), (52.78, 52.5, 51.23, 50.14), (52.51, 52.14, 50.71, 49.46),
          (52.19, 51.75, 50.17, 48.77))         # the terrain of the town at these places without the pad
STEP_V, KERB, FOOT = 5.2, 2.1, 51.12            # cross face in the bank; edge over the alley; turf south of the face
CREST = ((0, 51.62), (3.6, 51.52), (7.7, 51.3), (10.7, 50.85), (11.9, 50.3))    # earth behind the eastern wall
EAST, END = 10.78, 11.5


class Earth:
    """Heights of the banks over the terrain with its pad."""

    def __init__(self, at, grade):
        self.at, self.grade = at, grade

    def before(self, u, v):
        """The slope as it was, a little over the terrain above the pad and under it outside."""
        x, z = self.at(u, v)
        if not (XS[0] < x < XS[-1] and ZS[0] < z < ZS[-1]):
            return self.grade(x, z) - .06
        i, j = int((x - XS[0]) / 5), int((z - ZS[0]) / 5)
        a, b = (x - XS[i]) / 5, (z - ZS[j]) / 5
        rows = BEFORE[j], BEFORE[j + 1]
        near, far = (r[i] * (1 - a) + r[i + 1] * a for r in rows)
        return near * (1 - b) + far * b + .05

    def foot(self, u, v):
        """The bank south of the dark wall: it falls to the kerb."""
        fade = min(1, max(0, 1 + u / 4.6))
        return self.before(u, v) - max(0, self.before(KERB, v) - FOOT) * fade

    def bank(self, u, v, south):
        """The western bank: a step at the dark wall that runs out into a slope to the west."""
        high, low = self.before(u, STEP_V), self.foot(u, STEP_V)
        ease = min(1, max(0, -u)) * max(0, 1 - abs(v - STEP_V) / 1.3) * (high - low) / 2
        return self.foot(u, v) + ease if south else self.before(u, v) - ease

    def corner(self, u, v):
        """The southern end of the bank, falling round the end of its kerb."""
        return self.foot(KERB, v) - .7 * (u - KERB) - .9 * max(0, 12.6 - v)

    def rest(self, u, v):
        """The terrace and the earth behind the eastern wall."""
        aside = max(0, u - EAST) if u > 10.2 else 2.6 * (10.2 - u) if v > 10 else 0
        y = level(CREST, max(0, v)) - .12 * max(0, -v) - .5 * math.hypot(aside, max(0, v - END))
        if u < 10.2 and v > 10:
            y -= 1.3 * max(0, 11.8 - v)
        if .5 < v < 3 and 4.6 < u < 10:
            y += .1 * chance(round(u * 3), round(v * 3))
        return max(y, self.before(u, v)) if u < 8 else y


def steps(a, b, by):
    count = max(1, round((b - a) / by))
    return [a + (b - a) * k / count for k in range(count + 1)]


def sheet(m, earth, us, vs, height):
    """Turf over the points of a grid; its edge dips under the terrain, what is buried is left out."""
    spot = {}
    for u in us:
        for v in vs:
            x, z = earth.at(u, v)
            low, y = earth.grade(x, z) - .06, height(u, v)
            spot[u, v] = (x, max(y, low), z), y > low
    for u0, u1 in zip(us, us[1:]):
        for v0, v1 in zip(vs, vs[1:]):
            a, b, c, d = (spot[k] for k in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)))
            for tri in ((a, b, c), (a, c, d)):
                if any(seen for _, seen in tri):
                    p, q, r = (p for p, _ in tri)
                    n = cross([j - i for i, j in zip(p, q)], [j - i for i, j in zip(p, r)])
                    m.face(LAWN if abs(n[1]) > .74 * math.hypot(*n) else RUBBLE, [p, q, r], UP)


def lanes(m, earth, line, height, half):
    """A strip to walk on along points (u, v), as far as the turf is over the terrain."""
    points = [(u, v, height(u, v)) for u, v in line]
    over = [y > earth.grade(*earth.at(u, v)) - .02 for u, v, y in points]
    if any(over):
        first, last = max(0, over.index(True) - 1), len(over) - over[::-1].index(True)
        spots = [(*earth.at(u, v), y) for u, v, y in points[first:last + 1]]
        m.deck(half, *((x, z, max(y, earth.grade(x, z) - .03)) for x, z, y in spots))


def banks(m, at, grade):
    """All the turf and the strips to walk on."""
    earth, fine = Earth(at, grade), 1 if m.full else 2.2
    north, south = (lambda u, v: earth.bank(u, v, False)), (lambda u, v: earth.bank(u, v, True))
    west = [-5.2, *steps(-4.4, -1, 1.1 * fine), 0, 1.0, KERB]
    sheet(m, earth, west, [-1.6, *steps(-1, STEP_V, .9 * fine)], north)
    sheet(m, earth, west, [*steps(STEP_V, 12.4, .9 * fine), 13.4, 14.4], south)
    sheet(m, earth, steps(KERB, 4.9, .7 * fine), steps(11.4, 14.7, .55 * fine), earth.corner)
    head, rows = [-1.6, -1, *steps(0, 1.3, .65 * fine)], steps(1.3, 3.3, .7 * fine)
    top = [-5.5, *steps(-4.7, -2.3, 1.2 * fine), *head]
    sheet(m, earth, steps(KERB, 4.3, 1.1), top, earth.rest)
    sheet(m, earth, steps(4.3, 10.5, .8 * fine), top + rows[1:], earth.rest)
    down = [*steps(3.3, 12.1, .9 * fine), *steps(12.7, 16, .7 * fine)]
    sheet(m, earth, [10.5, EAST, *steps(11.5, 15.4, .65 * fine)], top + rows[1:] + down[1:], earth.rest)
    inside = [*steps(11.0, 12.1, .6 * fine), *steps(12.7, 16, .7 * fine)]
    sheet(m, earth, steps(8.2, 10.5, .46 * fine), inside, earth.rest)
    for k in range(6):
        u = -4.6 + 1.2 * k
        lanes(m, earth, [(u, v) for v in (-1.6, -1, 0, 1, 2, 3, 3.9, STEP_V + .03)], north, .6)
        lanes(m, earth, [(u, v) for v in (STEP_V - .03, 6.5, 8, 9.5, 11, 12.4, 13.4, 14.4)], south, .6)
    for u, last in ((2.7, 1.0), (3.8, 1.0), (4.9, 3.1), (6.0, 3.1), (7.1, 3.1), (8.2, 3.1), (9.3, 3.1), (10.4, 3.1)):
        lanes(m, earth, [(u, v) for v in (-5.5, -4, -3, -2, -1, 0, last)], earth.rest, .58)
    for v in steps(-1.4, 14.2, 1.3):
        us = (*((8.4, 9.2, 10.0) if v > 12.2 else ()), 10.6, 10.9, 11.6, 12.4, 13.2, 14, 14.8, 15.4)
        lanes(m, earth, [(u, v) for u in us], earth.rest, .66)
    for v in (12.6, 13.8):
        lanes(m, earth, [(u, v) for u in (KERB, 2.7, 3.5, 4.6)], earth.corner, .6)
    return earth
