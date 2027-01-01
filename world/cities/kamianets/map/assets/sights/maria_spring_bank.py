"""The grassy bank over the spring of Mary: its shape, the trodden paths, plants, and the strips to walk on.

Local axes: `s` metres to the right of who looks at the mouth, `o` metres out of the wall towards the footbridge.
"""
import math

from castle_kit import cross
from grotto_well_parts import chance
from sight_kit import UP, Frame, keep_clear, leaves, sprout

BRIDGE, LOOK = (-1207.51, 380.88), (-.478, -.878)          # north end of the footbridge and the way it runs
AWAY = 3.2                                                # metres from there to the mouth
W, SPRING, CROWN, RING = 1.4, .9, 1.98, .4                 # half width, springing, crown; the arch stones
Y = 28.2                                                  # the yard, a hand lower than the footbridge
SKIN = .06, 1.35                                          # concrete over the vault: thickness, depth into the bank
LAWN, EARTH = 'green_lawn', 'plaster_worn__7d6d5c'
LEAVES = 'plain__557a35', 'plain__63873c', 'plain__6f9244'
GRASS = 'plain__6f8f3e', 'plain__7f9c49', 'plain__5e8038'
SKIRT = 1.123, 2.8                                        # on its left the concrete runs out as a slope: from, to
COLUMNS = (-10, -9, -8, -7, -6, -5, -4, -3.3, -2.85, -2.45, -2.1, -1.7, -1.2, -.6, 0, .6, 1.2, 1.7, 2.2, 2.7, 3.3, 4,
           5, 6, 7, 8, 9)
ROWS = (2.9, 2.4, 1.9, 1.4, .9, .45, .05, -.2, -.6, -1, -1.4, -1.9, -2.5, -3.1, -3.8, -4.6, -5.5, -6.5, -7.5, -8.5,
        -9.5, -10.5, -11.7)
SIDE = ((-9, 3.0), (-7, 2.1), (-5, 1.65), (-2.85, 1.42), (-1.9, 1.15), (-1.2, .5), (0, 0), (1.2, .3), (2, .65),
        (3, 1.15), (5, 1.7), (8, 2.6))
BROAD = (-10, 3.1), (-7, 1.9), (-5, 1.3), (-3, .8), (0, 0), (3, .7), (6, 1.4), (9, 2.6)   # the fall further up
SLOPE = ((1.2, 2.45), (2.5, 3.05), (12, 10.75), (16, 14.0))   # metres behind the mouth, height on its axis
PATHS = (((-1.9, 2.6), (-2.75, 1.5), (-3.2, .3), (-3.0, -.9), (-2.1, -2.0), (-1.5, -2.9), (-1.35, -3.5)),
         ((1.0, -1.55), (2.4, -1.9), (4.0, -2.9), (5.0, -4.6), (4.9, -6.4), (4.0, -8.0), (3.6, -9.4), (3.5, -10.9)))
ENDS = .5, .38                                            # how narrow a path has become at its upper end
PATCHES = ((-1.75, -4.15, .3), (-2.35, -3.55, .24), (-2.5, -4.5, .34), (-3.3, -4.1, .2), (-2.95, -5.4, .22))


def wall():
    """The line of the mouth, seen from the footbridge."""
    c = tuple(BRIDGE[k] + LOOK[k] * AWAY for k in (0, 1))
    d = (-LOOK[1], LOOK[0])
    return Frame(*(tuple(c[k] + d[k] * s for k in (0, 1)) for s in (-1, 1)))


def between(rows, v):
    """Linear between the rows of (place, value)."""
    for (a, p), (b, q) in zip(rows, rows[1:]):
        if v <= b:
            return p + (q - p) * max(0, (v - a) / (b - a))
    return rows[-1][1]


def smooth(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def skin(s, o=0.0):
    """Top of the concrete: round over the vault, a flat slope on the left of it; the grass rises over it."""
    half = W + RING + SKIN[0]
    if s > half or s < -SKIRT[1] - .25:
        return -9.0
    high = CROWN - SPRING + RING + SKIN[0]
    root = math.sqrt(1 - (max(s, -SKIRT[0]) / half) ** 2)
    less = high * SKIRT[0] / half ** 2 / root * max(0, -s - SKIRT[0])
    return SPRING + high * root - less - .08 * o / SKIN[1]


def reach(s):
    """How deep the concrete is seen: on the right the grass comes close to the arch."""
    return between(((.2, SKIN[1]), (1.2, .45)), s)


def rise(s, o):
    """Wanted height of the bank over the yard."""
    back = smooth((-o - 1.2) / 6)
    high = between(SLOPE, -o) - between(SIDE, s) * (1 - back) - between(BROAD, s) * back
    high += .05 * (chance(s, o, 7) - .5)
    if o > 0:
        edge = smooth((-s - 1.5) / .8) if s < 0 else smooth((s - 2.5) / .9)
        high = high * edge * max(0, 1 - o / (3.4 if s < 0 else 1.9)) - .3 * (1 - edge)
    elif o > -reach(s) and -SKIRT[1] < s < W + RING:
        high = min(high, skin(s, o) - .12)
    return high


class Bank:
    """A net of triangles over the ground which dips under it at its rim."""

    def __init__(self, f, grade):
        self.f, self.grade, self.y = f, grade, {}
        for s in COLUMNS:
            for o in ROWS:
                t = smooth(min((s - COLUMNS[0]) / 3, (COLUMNS[-1] - s) / 3, (o - ROWS[-1]) / 2.4, (ROWS[0] - o) / 1.2))
                low = self.crest(*f.at(s, o))
                self.y[s, o] = (Y + rise(s, o)) * t + (low - .12) * (1 - t)
                if t > .15 and (abs(s) > 2.8 or o < -2) and o < .6:     # the ground of the map stays under the net
                    self.y[s, o] = max(self.y[s, o], low + (.18 if o < -1 else .06))

    def crest(self, x, z):
        """The ground at its highest, whichever way its squares of 5 m are cut into triangles."""
        x0, z0 = 5 * math.floor(x / 5), 5 * math.floor(z / 5)
        u, v = (x - x0) / 5, (z - z0) / 5
        a, b, c, d = (self.grade(x0 + p, z0 + q) for p, q in ((0, 0), (5, 0), (5, 5), (0, 5)))
        one = a + (b - a) * u + (c - b) * v if u >= v else a + (c - d) * u + (d - a) * v
        two = a + (b - a) * u + (d - a) * v if u + v <= 1 else c + (d - c) * (1 - u) + (b - c) * (1 - v)
        return max(one, two)

    @staticmethod
    def open(s0, s1, o0):
        """The step of the wall, which stands there itself."""
        return o0 == .05 and -2.7 < (s0 + s1) / 2 < 2.9

    def draw(self, m):
        for s0, s1 in zip(COLUMNS, COLUMNS[1:]):
            for o0, o1 in zip(ROWS, ROWS[1:]):
                if self.open(s0, s1, o0) and not -1.7 < (s0 + s1) / 2 < 1.7:   # earth over the wall, no look under it
                    p = [self.f.p(s, y, o1) for s, y in ((s0, Y + .4), (s1, Y + .4), (s1, self.y[s1, o1]),
                                                         (s0, self.y[s0, o1]))]
                    m.face(EARTH, p[:3], self.f.out)
                    m.face(EARTH, [p[0], p[2], p[3]], self.f.out)
                if self.open(s0, s1, o0) or max(self.y[s, o] for s in (s0, s1) for o in (o0, o1)) < Y - .25:
                    continue
                p = [self.f.p(s, self.y[s, o], o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))]
                for tri in ((p[0], p[1], p[2]), (p[0], p[2], p[3])):
                    n = cross(*([q[k] - tri[0][k] for k in range(3)] for q in tri[1:]))
                    flat = abs(n[1]) / math.hypot(*n)
                    bare = flat < .71 and -3.5 < s0 < 3 and o0 > -1.5      # earth shows at the steep mouth only
                    m.face(EARTH if bare else LAWN, list(tri), UP)

    def __call__(self, s, o):
        """Height of the net at a place."""
        j = max(0, min(len(COLUMNS) - 2, sum(c <= s for c in COLUMNS) - 1))
        i = max(0, min(len(ROWS) - 2, sum(r >= o for r in ROWS) - 1))
        s0, s1, o0, o1 = *COLUMNS[j:j + 2], *ROWS[i:i + 2]
        u, v = (s - s0) / (s1 - s0), (o0 - o) / (o0 - o1)
        a, b, c, d = self.y[s0, o0], self.y[s1, o0], self.y[s1, o1], self.y[s0, o1]
        return a + (b - a) * u + (c - b) * v if u >= v else a + (c - d) * u + (d - a) * v

    def ground(self, s, o):
        """The net or the ground of the map, whichever is seen."""
        return max(self(s, o), self.grade(*self.f.at(s, o)))

    def walk(self, s, o):
        """What a foot finds: grass or the concrete."""
        return max(self.ground(s, o), Y + skin(s, o) if -SKIN[1] < o < 0 else -99)


def path(m, bank, line, key, end):
    """Bare trodden earth with a ragged rim, laid on the net."""
    spots = []
    for (s0, o0), (s1, o1) in zip(line, line[1:]):
        count = max(1, round(math.hypot(s1 - s0, o1 - o0) / .22))
        spots += [(s0 + (s1 - s0) * k / count, o0 + (o1 - o0) * k / count) for k in range(count)]
    spots.append(line[-1])
    rows = []
    for k, (s, o) in enumerate(spots):
        (a, b), (c, d) = spots[max(k - 1, 0)], spots[min(k + 1, len(spots) - 1)]
        long = math.hypot(c - a, d - b)
        n, wide = ((d - b) / long, (a - c) / long), 1 - (1 - end) * k / len(spots)
        wide *= .25 if k in (0, len(spots) - 1) else 1
        half = [wide * (.3 + .16 * chance(key, k, q)) for q in (1, 2)]
        cuts = [half[0] * t for t in (1, .5)] + [0] + [-half[1] * t for t in (.5, 1)]
        rows.append([(s + n[0] * t, o + n[1] * t) for t in cuts])
    at = lambda q: bank.f.p(q[0], bank(*q) + .045, q[1])
    for a, b in zip(rows, rows[1:]):
        for k in range(4):
            for tri in ((a[k], a[k + 1], b[k + 1]), (a[k], b[k + 1], b[k])):
                m.face(EARTH, [at(q) for q in tri], UP)


def patch(m, bank, s, o, r):
    """A bare spot with a ragged rim."""
    ring = lambda t, q: [(s + r * t * (.7 + .6 * chance(s, k, q)) * math.cos(.571 * k) * 1.3,
                          o + r * t * (.7 + .6 * chance(s, k, q)) * math.sin(.571 * k)) for k in range(11)]
    inner, outer, at = ring(.5, 1), ring(1, 2), lambda q: bank.f.p(q[0], bank(*q) + .045, q[1])
    for k in range(11):
        n = (k + 1) % 11
        for tri in (((s, o), inner[k], inner[n]), (inner[k], outer[k], outer[n]), (inner[k], outer[n], inner[n])):
            m.face(EARTH, [at(q) for q in tri], UP)


def near_path(s, o, gap):
    """Is the place on a path or a bare spot?"""
    if any(math.hypot(s - a, o - b) < r + gap / 2 for a, b, r in PATCHES):
        return True
    for line in PATHS:
        for (a, b), (c, d) in zip(line, line[1:]):
            t = min(1, max(0, ((s - a) * (c - a) + (o - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)))
            if math.hypot(s - a - (c - a) * t, o - b - (d - b) * t) < gap:
                return True
    return False


def nettles(m, bank, s, o, radius, high, k):
    """A clump of upright stems with broad leaves round a low leafy heart."""
    leaves(m, bank.f.at(s, o), bank.ground(s, o) - .1, radius * .55, high * .6, LEAVES[k % 3])
    for n in range(9 if m.full else 0):
        a, r = 2.4 * n + k, radius * (.35 + .75 * chance(n, k, 8))
        p = s + r * math.cos(a), o + r * math.sin(a)
        for step in (.0, .3, .6):
            sprout(m, LEAVES[(n + k) % 3], bank.f.at(*p),
                   bank.ground(*p) - .04 + high * step * (.7 + .5 * chance(n, k, 9)),
                   .15 - .05 * step, high * .38, 5, a + 5 * step)


def plants(m, bank):
    """Nettles and burdock round the mouth, thickest on its left; tufts of tall grass on the whole bank."""
    spots = ((-1.75, .35, .34, .5), (-1.62, .85, .36, .42), (-1.85, 1.35, .4, .45), (-1.75, 1.95, .32, .35),
             (-2.15, .75, .36, .42), (-4.3, -1.7, .5, .55), (-4.6, -.3, .55, .6),
             (-3.5, -2.6, .45, .5),
             (-4.1, 1.0, .5, .5), (2.35, -.6, .38, .42), (2.8, -.35, .45, .5), (3.2, .45, .4, .4), (3.7, -.9, .5, .5),
             (4.4, .2, .45, .4), (-.75, -1.62, .22, .3), (-1.0, -2.45, .28, .3), (.95, -2.4, .3, .32))
    for k, (s, o, radius, high) in enumerate(spots):
        nettles(m, bank, s, o, radius, high, k)
    for k in range(620 if m.full else 0):
        s, o = -7.4 + 15.4 * chance(k, 3), 2.3 - 12.8 * chance(k, 4)
        steep = o > -.3 and -2.4 < s < 3
        if steep or near_path(s, o, .5) or (-3 < s < 2 and -1.6 < o) or (abs(s) < .7 and o > -2.6):
            continue
        sprout(m, GRASS[k % 3], bank.f.at(s, o), bank.ground(s, o) - .03, .1 + .1 * chance(k, 5),
               .16 + .26 * chance(k, 6), 5, k)


def strips(m, bank):
    """Strips side by side from the foot of the bank up to the slope behind it."""
    for k in range(16):
        s = -7.0 + k
        first = 2.4 if s < -1.2 else 1.8 if s > 2.2 else -.25
        stops = [first] + [o for o in (1.6, .8, 0, -.6, -1.2, -1.9, -2.6, -3.4, -4.4, -5.5, -6.6, -7.7, -8.8, -10,
                                       -11.2) if o < first - .2]
        high = lambda o: max(bank.walk(s + t, o) for t in (-.45, -.2, 0, .2, .45)) + .02
        m.deck(.52, *((*bank.f.at(s, o), high(o)) for o in stops))


def bank_of(m, f, grade):
    bank = Bank(f, grade)
    bank.draw(m)
    for k, line in enumerate(PATHS):
        path(m, bank, line, k + 1, ENDS[k])
    for spot in PATCHES:
        patch(m, bank, *spot)
    plants(m, bank)
    strips(m, bank)
    keep_clear(m, grade, [f.at(s, o) for s, o in ((-6.4, 2.8), (6.4, 2.8), (6.4, -7.2), (-6.4, -7.2))])
    return bank
