"""The turning part of the observation wheel: hub, lattice spokes, two rims, sixteen open cabins.

All places are given as (s, y, n) in the frame of the wheel: s along the wheel to the right of someone who stands before
it, y over the sea, n along the axle towards him. Sizes are in metres, measured in the photograph of 2016 against R_RIM.
"""
import math

from sight_kit import ball

YELLOW, TEAL = 'metal_painted__d3a03c', 'metal_painted__1f4b50'
BLACK, TUBE = 'metal_painted__202123', 'metal_painted__8f8a6c'
COUNT, PHASE = 16, math.radians(2.6)            # spokes on either side; how far the topmost one is turned
R_RIM, R_TIP, R_HUB = 7.8, 8.6, 1.0
HALF = 1.09                                     # from the middle to the plane of either rim
FLOOR = 1.5                                     # the cabin's floor hangs so far under its pins
CHORD, DEPTH = .14, .07                         # half the height and half the thickness of a lattice spoke
PANELS, TIED = 10, (4, 7)                        # panels of a spoke; its posts that carry the bars across
BOW = .2                                        # how far the outer strip of the far rim swings out


def rod(m, mat, a, b, width, sides=3):
    """A thin bar with open ends: 3 sides are enough for what is seen from metres away."""
    d = [q - p for p, q in zip(a, b)]
    long = math.sqrt(sum(k * k for k in d))
    d = [k / long for k in d]
    u = (1.0, 0.0, 0.0) if abs(d[1]) > .95 else (-d[2], 0.0, d[0])
    along = sum(p * q for p, q in zip(u, d))
    u = [p - q * along for p, q in zip(u, d)]
    size = math.sqrt(sum(k * k for k in u))
    u = [k / size for k in u]
    v = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
    spoke = [(math.cos(t), math.sin(t)) for t in (2 * math.pi * (k + .5) / sides for k in range(sides))]
    round_ = [[u[i] * c + v[i] * s for i in range(3)] for c, s in spoke]
    r = width / 2 / math.cos(math.pi / sides) if sides > 3 else width / 1.6
    for p, q in zip(round_, round_[1:] + round_[:1]):
        m.face(mat, [tuple(e[i] + w[i] * r for i in range(3)) for e, w in ((a, p), (b, p), (b, q), (a, q))],
               tuple(p[i] + q[i] for i in range(3)))


def plate(m, mat, pts, out, thick=.02):
    """A flat gusset seen from both sides."""
    for sign in (1, -1):
        m.face(mat, [tuple(p[i] + out[i] * sign * thick / 2 for i in range(3)) for p in pts],
               tuple(sign * k for k in out))


class Turn:
    """A point of the wheel at radius r and height h beside a spoke, n along the axle."""

    def __init__(self, f, hub, k):
        a = 2 * math.pi * k / COUNT + PHASE
        self.f, self.hub, self.sin, self.cos = f, hub, math.sin(a), math.cos(a)

    def __call__(self, r, h, n):
        return self.f.p(r * self.sin + h * self.cos, self.hub + r * self.cos - h * self.sin, n)


def reach(k):
    """Radius of post k of a spoke; the last one stands just inside the rim."""
    return R_HUB - .05 + (R_RIM - R_HUB - .06) * k / PANELS


def post(m, mat, at, r, half, t, out, wide=.032):
    """A sheet post square to the chords, flared to a gusset at either of them."""
    for sign in (-1, 1):
        plate(m, mat, [at(r - .09, half * sign, t), at(r + .09, half * sign, t),
                       at(r + wide / 2, half * sign * .45, t), at(r - wide / 2, half * sign * .5, t)], out, .014)
    plate(m, mat, [at(r - wide / 2, -half * .45, t), at(r + wide / 2, -half * .45, t),
                   at(r + wide / 2, half * .45, t), at(r - wide / 2, half * .45, t)], out, .014)


def spoke(m, at, n, side):
    """A lattice girder of four chords; past the rim it narrows to the yellow horn that carries a cabin."""
    start = reach(0)
    if not m.full:
        step = (R_RIM - start) / 5
        for h in (-CHORD, CHORD):
            rod(m, TEAL, at(start, h, n), at(R_RIM, h, n), .1)
        for k in range(5):
            h = CHORD if k % 2 else -CHORD
            rod(m, TEAL, at(start + step * k, h, n), at(start + step * (k + 1), -h, n), .06)
        rod(m, YELLOW, at(R_RIM, 0, n), at(R_TIP, 0, n), .16)
        return
    out = tuple(k * side for k in at.f.out)
    for t in (-DEPTH, DEPTH):
        for h in (-CHORD, CHORD):
            rod(m, TEAL, at(start, h, n + t), at(R_RIM, h, n + t), .026, 4)
            rod(m, YELLOW, at(R_RIM, h, n + t), at(R_TIP, h * .15, n + t * .5), .03)
        for k in range(PANELS):
            r0, r1 = reach(k), reach(k + 1)
            for h in (-CHORD, CHORD):
                rod(m, TEAL, at(r0, h, n + t), at(r1, -h, n + t), .011)
            post(m, TEAL, at, r1, CHORD, n + t, out, .08 if k + 1 in TIED else .032)
        post(m, YELLOW, at, R_RIM + .32, CHORD * .66, n + t * .8, out)
    for k in range(2, PANELS, 2):
        for h in (-CHORD, CHORD):
            rod(m, TEAL, at(reach(k), h, n - DEPTH), at(reach(k), h, n + DEPTH), .022)


def rim(m, at, to, n):
    """One piece of a rim between two spokes: a single bar in front, behind it a bar and a second one bowed outwards."""
    if not m.full:
        m.beam(YELLOW, at(R_RIM, 0, n), to(R_RIM, 0, n), .16, .16)
        return
    a, b = at(R_RIM, 0, n), to(R_RIM, 0, n)
    m.beam(YELLOW, at(R_RIM, -.1, n), at(R_RIM, .1, n), .18, .11)      # the bolted joint on the spoke
    m.beam(YELLOW, a, b, .08, .08)
    if n > 0:
        return

    def bow(t, more):
        """A point of the inner bar (more = 0) or of the strip outside it (1)."""
        x, y, z = (p + (q - p) * t for p, q in zip(a, b))
        middle = at.f.p(0, at.hub, n)
        far = math.dist((x, y, z), middle)
        k = 1 + (.03 + BOW * 4 * t * (1 - t)) * more / far
        return tuple(c + (p - c) * k for p, c in zip((x, y, z), middle))

    marks = [k / 6 for k in range(7)]
    for t0, t1 in zip(marks, marks[1:]):
        m.beam(YELLOW, bow(t0, 1), bow(t1, 1), .07, .045)
    for t in (1 / 3, 2 / 3):
        m.beam(YELLOW, bow(t, 0), bow(t, 1), .06, .05)


def ties(m, at, to):
    """Bars between the two halves of the wheel and thin rods that brace each sector."""
    inner, outer = (reach(k) for k in TIED)
    for r in (inner, outer):
        rod(m, TEAL, at(r, 0, -HALF), at(r, 0, HALF), .075 if m.full else .1, 4)
    if m.full:
        for n in (-HALF, HALF):
            rod(m, TEAL, at(inner, 0, n), to(outer, 0, n), .022)
            rod(m, TEAL, to(inner, 0, n), at(outer, 0, n), .022)
        rod(m, TEAL, at(outer, 0, -HALF), to(outer, 0, HALF), .022)


def bench(m, p, sign, dark):
    """One side of a cabin: a slatted seat and back, before it the bent foot plate of sheet metal."""
    plate_mat = TEAL if dark else YELLOW
    curve = [(.5, .0), (.9, .0), (.98, .04), (1.01, .13)] if m.full else [(.5, .0), (1.01, .06)]
    for (s0, h0), (s1, h1) in zip(curve, curve[1:]):
        for o in (0, -.03):
            m.face(plate_mat, [p(sign * s0, h0 + o, -.58), p(sign * s1, h1 + o, -.58), p(sign * s1, h1 + o, .58),
                               p(sign * s0, h0 + o, .58)], (0, 1 if not o else -1, 0))
    if not m.full:
        for a, b in (((.2, .42), (.6, .46)), ((.2, .42), (.14, .95))):
            for out in ((0, 1, 0), (0, -1, 0)) if b[0] > .3 else (p.out(sign), p.out(-sign)):
                m.face(BLACK, [p(sign * s, h, n) for (s, h), n in ((a, -.55), (b, -.55), (b, .55), (a, .55))], out)
        return
    rows = [((.22 + .076 * k, .43 + .008 * k), (.045, .02)) for k in range(6)]
    rows += [((.18 - .012 * k, .52 + .1 * k), (.02, .05)) for k in range(5)]
    for (s, h), (wide, high) in rows:
        m.beam(BLACK, p(sign * s, h, -.55), p(sign * s, h, .55), wide, high)
    for n in (-.4, 0, .4):
        rod(m, BLACK, p(sign * .2, .41, n), p(sign * .62, .45, n), .035)
        rod(m, BLACK, p(sign * .2, .41, n), p(sign * .115, .97, n), .035)
        rod(m, TUBE, p(sign * .52, 0, n + .02), p(sign * .52, .43, n + .02), .03)


class Cabin:
    """Places in a cabin that hangs upright: s from its middle, h over its floor, n along the axle."""

    def __init__(self, f, s, y):
        self.f, self.s, self.y = f, s, y

    def __call__(self, s, h, n):
        return self.f.p(self.s + s, self.y + h, n)

    def out(self, sign):
        return self.f.d[0] * sign, .1, self.f.d[1] * sign


def cabin(m, f, at, dark):
    """Two benches back to back between tube guards, hung on the horns of both spokes."""
    x, y, z = at(R_TIP, 0, 0)
    s = (x - f.c[0]) * f.d[0] + (z - f.c[1]) * f.d[1]
    p = Cabin(f, s, y - FLOOR)
    tint = TEAL if dark else YELLOW
    for sign in (-1, 1):
        bench(m, p, sign, dark)
    for n in (-1, 1):
        pin = p(0, FLOOR - .04, n * .72)
        rod(m, tint, p(0, FLOOR, n * (HALF + .05)), p(0, FLOOR, n * .6), .07, 4)
        rod(m, tint, pin, p(0, 0, n * .6), .06, 4)
        for sign in (-1, 1):
            rod(m, TUBE, pin, p(sign * .62, .78, n * .6), .03)
            rod(m, TUBE, p(0, .78, n * .6), p(sign * 1.02, .78, n * .6), .03)
            rod(m, TUBE, p(0, -.02, n * .6), p(sign * .9, -.02, n * .6), .04)
            if m.full:
                hoop = [(.9, -.02), (1.08, .15), (1.15, .5), (1.12, .86), (1.02, .98), (.92, .86), (.84, .4), (.8, 0)]
                for q, r in zip(hoop, hoop[1:]):
                    rod(m, TUBE, p(sign * q[0], q[1], n * .6), p(sign * r[0], r[1], n * .6), .028)
    if not m.full:
        return
    for sign in (-1, 1):
        for s1, h in ((1.02, .78), (1.13, .45), (.3, -.02), (.9, -.03)):
            rod(m, TUBE, p(sign * s1, h, -.6), p(sign * s1, h, .6), .028)
    for n in (-.3, 0, .3):                      # the ornament of rings in the open middle of the floor
        ring = [(.1 * math.cos(math.pi * k / 3), .14 * math.sin(math.pi * k / 3)) for k in range(6)]
        for q, r in zip(ring, ring[1:] + ring[:1]):
            rod(m, TUBE, p(q[0], -.02, n + q[1]), p(r[0], -.02, n + r[1]), .022)


def drum(m, f, hub):
    """Axle and the two many-sided plates that the spokes are bolted to."""
    steps = COUNT if m.full else 8
    rod(m, BLACK, f.p(0, hub, -1.55), f.p(0, hub, 1.55), .3, 8 if m.full else 4)
    for n in (-HALF, HALF):
        ring = [(R_HUB * math.sin(2 * math.pi * (k + .5) / steps), R_HUB * math.cos(2 * math.pi * (k + .5) / steps))
                for k in range(steps)]
        f.shape(m, TEAL, [(s, hub + y) for s, y in ring], n + .15, .3)
        if m.full:
            for s, y in ring[::2]:
                ball(m, BLACK, f.p(s * .75, hub + y * .75, n + math.copysign(.15, n)), .05, 4)


def wheel(m, f, hub):
    """Everything that turns; the wheel stands still with a cabin near the top."""
    drum(m, f, hub)
    turns = [Turn(f, hub, k) for k in range(COUNT)]
    for k, (at, to) in enumerate(zip(turns, turns[1:] + turns[:1])):
        for side in (-1, 1):
            spoke(m, at, side * HALF, side)
            rim(m, at, to, side * HALF)
        ties(m, at, to)
        cabin(m, f, at, k % 2 == 1)
