"""Parts of the houses Zarvanska 9 and 11: walls measured from their left end, windows, shutters, painted blocks, swept
cornices, roofs of several slopes and the wrought-iron balcony. Heights count from BASE."""
import math

from boys_gymnasium_kit import spans
from sight_kit import DOWN, UP, Frame, Hole, shade

BASE = 53.55                                               # map height that is 0 in this model: the pavement at the corner
CORNER, END = (47.38, -49.74), (41.3, -18.78)              # the front on Zarvanska street, north to south
FRONT = Frame(CORNER, END)
WHITE, GLASS, PVC = 'plaster_worn__e6e1d6', 'glass__39444b', 'plain__e8e9e8'
BROWN, SHUTTER, LATH = 'wood_planks__6b3d22', 'metal_painted__4a342c', 'metal_painted__33231d'
IRON, TIN, PIPE = 'metal_painted__3c2a24', 'roof_tin__77736d', 'metal_painted__8f9496'
CONCRETE = 'plaster_worn__9a8770'


def place(s, o):
    """`s` metres along the front from the free corner, `o` metres out to the street."""
    return FRONT.at(s - FRONT.length / 2, o)


class Wall:
    """A wall between two points (s, o) of the plan: a on the left, seen from outside."""

    def __init__(self, a, b):
        self.f = Frame(place(*a), place(*b))
        self.length, self.half = self.f.length, self.f.length / 2

    def p(self, s, y, o=0.0):
        return self.f.p(s - self.half, y + BASE, o)

    def at(self, s, o=0.0):
        return self.f.at(s - self.half, o)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        self.f.block(m, mat, s0 - self.half, s1 - self.half, y0 + BASE, y1 + BASE, o0, o1)

    def shape(self, m, mat, points, o, deep=0.0):
        self.f.shape(m, mat, [(s - self.half, y + BASE) for s, y in points], o,
                     deep if m.full or deep > .2 else 0)

    def quad(self, m, mat, s0, s1, y0, y1, o):
        m.face(mat, [self.p(s0, y0, o), self.p(s1, y0, o), self.p(s1, y1, o), self.p(s0, y1, o)], self.f.out)

    def panel(self, m, mat, s0, s1, y0, y1, openings=(), edge=None):
        """`openings`: (middle, foot, width, height, rise, back, depth, ...)."""
        mid = (s0 + s1) / 2
        holes = [Flat(s - mid, y + BASE, w, h, rise, back, deep) for s, y, w, h, rise, back, deep, _ in openings]
        m.panel(mat, self.at(s0), self.at(s1), y0 + BASE, y1 + BASE, holes, edge=edge)

    def strip(self, m, mat, points, wide, o):
        """A flat iron bent along `points`, seen from both sides."""
        for (s0, y0), (s1, y1) in zip(points, points[1:]):
            k = wide / 2 / (math.hypot(s1 - s0, y1 - y0) or 1)
            ds, dy = (y0 - y1) * k, (s1 - s0) * k
            row = [self.p(s, y, o) for s, y in ((s0 - ds, y0 - dy), (s1 - ds, y1 - dy), (s1 + ds, y1 + dy), (s0 + ds, y0 + dy))]
            for sign in (1, -1):
                m.face(mat, row, tuple(sign * n for n in self.f.out))


def ragged(points, size=.22):
    """The outline of a scar with a broken edge: a steady jitter between its corners."""
    out = []
    for (s0, y0), (s1, y1) in zip(points, points[1:] + points[:1]):
        long = math.dist((s0, y0), (s1, y1))
        count = max(1, round(long / size))
        for k in range(count):
            t = k / count
            off = (math.sin((s0 + t) * 127.1 + y0 * 311.7) * 43758.5453 % 1 - .5) * size * .55 if k else 0
            out.append((s0 + (s1 - s0) * t - (y1 - y0) / long * off, y0 + (y1 - y0) * t + (s1 - s0) / long * off))
    return out


class Flat(Hole):
    """An opening under a flat segmental arch."""

    def top(self, grow=0.0, steps=6):
        half, spring = self.w / 2 + grow, self.y + self.h - self.arch
        if not self.arch:
            return super().top(grow, steps)
        rows = [1 - 2 * k / steps for k in range(steps + 1)]
        return [(self.s + half * x, spring + grow + self.arch * (1 - x * x)) for x in rows]


def sash(m, w, s, y, wide, high, rise, mat=PVC, lights=1, deep=.24):
    """Frame, transom and upright of an upper window under a flat arch; `lights` below the transom."""
    if not m.full:
        return
    left, right, spring, t, o = s - wide / 2, s + wide / 2, y + high - rise, .075, -deep + .05
    curve = Flat(s, y, wide, high, rise).top()
    for (s0, y0), (s1, y1) in zip(curve, curve[1:]):
        m.face(mat, [w.p(s0, y0, o), w.p(s1, y1, o), w.p(s1, y1 - t, o), w.p(s0, y0 - t, o)], w.f.out)
    for s0 in (left, right - t):
        w.block(m, mat, s0, s0 + t, y, spring, -deep + .015, o)
    level = y + high * .64
    for y0 in (y, level):
        w.block(m, mat, left + t, right - t, y0, y0 + t, -deep + .015, o - .005)
    if lights == 2:
        w.block(m, mat, s - t / 2, s + t / 2, y + t, level, -deep + .015, o - .01)
    w.block(m, PIPE if mat == PVC else mat, left - .03, right + .03, y - .05, y + .012, -deep + .02, .075)


def surround(m, w, s0, s1, y0, y1, rise, side=.2, foot=.16, head=.22):
    """White plaster round a shop window: outer edges s0, s1, y0, y1 and the rise of its top."""
    top = [(s1, y1), *((s1 + (s0 - s1) * k / 6, y1 + rise * (1 - (1 - k / 3) ** 2)) for k in range(1, 6)), (s0, y1)] \
        if rise else [(s1, y1), (s0, y1)]
    w.shape(m, WHITE, [(s0, y1 - head), (s1, y1 - head), *top], .045, .06)
    for a, b in ((s0, s0 + side), (s1 - side, s1)):
        w.block(m, WHITE, a, b, y0, y1 - head, -.015, .045)
    if foot:
        w.block(m, WHITE, s0 + side, s1 - side, y0, y0 + foot, -.015, .045)


def roller(m, w, s0, s1, y0, y1, o, box=.28, out=.0):
    """A closed roller shutter: laths before the back of its opening, the case over it."""
    if m.full:
        for k in range(int((y1 - box - y0) / .11)):
            w.quad(m, LATH, s0, s1, y0 + .05 + k * .11, y0 + .078 + k * .11, o + .022)
    side = .02 if out else -.01
    w.block(m, SHUTTER, s0 - side, s1 + side, y1 - box, y1 - .01, o + .01, max(out, o + .24))


def shop_window(m, w, s0, s1, y0, y1, o):
    """Brown wooden shop window with a transom and two lights under the case of a shutter."""
    if m.full:
        level, t = y0 + (y1 - y0) * .68, .1
        for a, b, c, d in ((s0, s0 + t, y0, y1), (s1 - t, s1, y0, y1), (s0 + t, s1 - t, y0, y0 + t),
                           (s0 + t, s1 - t, level, level + t), ((s0 + s1) / 2 - .05, (s0 + s1) / 2 + .05, y0 + t, level)):
            w.block(m, BROWN, a, b, c, d, o + .015, o + .08)
    w.block(m, SHUTTER, s0 + .01, s1 - .01, y1 - .26, y1 - .01, o + .1, o + .34)


def chord(box, y):
    """From where to where a surround (s0, s1, y0, y1, rise) with an arched top covers the height y."""
    s0, s1, _, top, rise = box
    half = (s1 - s0) / 2 * (math.sqrt(1 - (y - top) / rise) if y > top else 1)
    return (s0 + s1) / 2 - half, (s0 + s1) / 2 + half


def blocks(m, w, mat, s0, s1, y0, y1, taken, row=.3, long=.56, shift=0.0):
    """Joints of the painted blocks; `taken`: (s0, s1, y0, y1, rise of the top) of the surrounds before them."""
    if not m.full:
        return
    count = round((y1 - y0) / row)
    row = (y1 - y0) / count
    for k in range(count):
        low = y0 + k * row
        for a, b in spans(s0, s1, [chord(box, low) for box in taken if box[2] < low < box[3] + box[4]]) if k else ():
            w.quad(m, mat, a, b, low - .012, low + .012, .02)
        off = s0 + shift + long * (.5 if k % 2 else 1)
        while off < s1 - .1:
            over = [(c - .01, d + rise * (1 - ((2 * off - p - q) / (q - p)) ** 2) + .01)
                    for p, q, c, d, rise in taken if p < off < q]
            for a, b in spans(low + .012, low + row - .012, over):
                w.quad(m, mat, off - .012, off + .012, a, b, .02)
            off += long


def sweep(m, mat, path, profile):
    """A moulding along the plan: `path` holds ((s, o), direction outwards), corners with both directions;
    `profile` (metres out, height) from the foot to the top."""
    if not m.full:
        wide = max(range(len(profile)), key=lambda k: profile[k])        # up to the drip: it closes the wall under the roof
        profile = [profile[0], profile[(wide + 1) // 2], profile[wide], profile[-1]]
    point = lambda q, r, y: (*(lambda c: (c[0], y + BASE, c[1]))(place(q[0][0] + q[1][0] * r, q[0][1] + q[1][1] * r)),)
    for a, b in zip(path, path[1:]):
        n = [(p + q) / 2 for p, q in zip(a[1], b[1])]
        flat = tuple(1 if abs(k) > .7 else 0 for k in n)
        n = (math.copysign(flat[0], n[0]), math.copysign(flat[1], n[1]))
        world = (FRONT.d[0] * n[0] + FRONT.n[0] * n[1], FRONT.d[1] * n[0] + FRONT.n[1] * n[1])
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            tone = shade(mat, .74) if r1 - r0 > y1 - y0 else mat       # the hollows are grimy
            m.face(tone, [point(a, r0, y0), point(b, r0, y0), point(b, r1, y1), point(a, r1, y1)],
                   (world[0] * (y1 - y0), r0 - r1 + 1e-6, world[1] * (y1 - y0)))
    for q, other in ((path[0], path[1]), (path[-1], path[-2])):
        out = [a - b for a, b in zip(place(*q[0]), place(*other[0]))]
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            m.face(mat, [point(q, 0, y0), point(q, r0, y0), point(q, r1, y1), point(q, 0, y1)], (out[0], 0, out[1]))


def roof(m, mat, s0, s1, line, thick=.09):
    """Slopes along the street over `line` [(o, y), ...] from the front eaves to the rear ones, with edges and soffits."""
    p = lambda s, q, drop=0.0: (*(lambda c: (c[0], q[1] - drop + BASE, c[1]))(place(s, q[0])),)
    for a, b in zip(line, line[1:]):
        m.face(mat, [p(s0, a), p(s1, a), p(s1, b), p(s0, b)], UP)
        m.face(mat, [p(s0, a, thick), p(s1, a, thick), p(s1, b, thick), p(s0, b, thick)], DOWN)
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [p(s, a), p(s, b), p(s, b, thick), p(s, a, thick)], (FRONT.d[0] * sign, 0, FRONT.d[1] * sign))
    for q, sign in ((line[0], 1), (line[-1], -1)):
        m.face(mat, [p(s0, q), p(s1, q), p(s1, q, thick), p(s0, q, thick)], (FRONT.n[0] * sign, 0, FRONT.n[1] * sign))


def downpipe(m, points, mat=PIPE, wide=.12):
    """A rain pipe through points (s, y, o)."""
    rows = [(*(lambda c: (c[0], y + BASE, c[1]))(place(s, o)),) for s, y, o in points]
    for a, b in zip(rows, rows[1:]) if m.full else ():
        m.beam(mat, a, b, wide)


def spiral(s, y, r, turn, start, steps=9):
    """A scroll that winds from radius r into its middle; `turn` 1 or -1."""
    return [(s + r * (1 - .72 * k / steps) * math.cos(start + turn * 4.9 * k / steps),
             y + r * (1 - .72 * k / steps) * math.sin(start + turn * 4.9 * k / steps)) for k in range(steps + 1)]


def grille(m, w, y0, y1):
    """One side of the railing: band of scrolls under the hand rail, bars with leaves and hearts, small scrolls below."""
    n, o = max(2, round(w.length / .27)), 0.0
    step, band = w.length / n, y1 - .19
    for y, t in ((y0 + .05, .03), (band, .025), (y1 - .02, .04)):
        w.block(m, IRON, 0, w.length, y - t / 2, y + t / 2, o - .015, o + .015)
    if not m.full:
        for k in range(0, n + 1, 2):
            w.block(m, IRON, k * step - .02, k * step + .02, y0, band, -.01, .01)
        return
    for k in range(n + 1):
        w.block(m, IRON, k * step - .009, k * step + .009, y0, y1 - .04, -.009, .009)
    for k in range(n):
        c, mid = (k + .5) * step, y0 + .42
        for q in (-1, 1):
            turn = lambda pts, q=q: [(c + q * (s - c), y) for s, y in pts]
            for pts in (spiral(c + .058, band + .085, .058, 1, math.pi, 7), spiral(c + .062, y0 + .14, .06, -1, 2.6, 7),
                        spiral(c + .055, mid - .02, .055, 1, -2.6, 7),
                        [(c, y0 + .2), (c + .075, y0 + .3), (c + .1, mid - .03)],
                        [(c, mid + .06), (c + .03, mid + .2), (c + .09, mid + .29), (c + .115, mid + .25)]):
                w.strip(m, IRON, turn(pts), .014, 0)
        w.strip(m, IRON, [(c, y0 + .05), (c, band - .08)], .014, .003)
