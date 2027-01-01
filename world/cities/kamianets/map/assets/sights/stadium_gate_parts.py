"""Parts of the stadium gate: moulded boxes, columns with leafy capitals, arches, iron leaves, windows."""
import math

from sight_kit import UP, DOWN, Hole, lathe

WHITE, TRIM, BASE = 'plaster_worn__d2dae6', 'plaster_worn__e2e6ec', 'plain__7d3f3a'
IRON, GLASS, FRAME = 'metal_painted__202224', 'glass__2b3036', 'metal_painted__3a2620'
R0, R1, OUT0, OUT1 = 1.58, 2.0, .34, .42        # an arch: opening, outer edge, its two bands before the columns' axis
BACK = -1.09                                    # axis of the back columns
HALF = 1.91                                     # half a bay of the arcade


def loft(m, f, mat, rect, rows, bottom=True):
    """One body over a rectangle (u0, u1, o0, o1) of the frame `f`: `rows` are heights and how far it stands out."""
    u0, u1, o0, o1 = rect
    loop = lambda g: [(u0 - g, o1 + g), (u1 + g, o1 + g), (u1 + g, o0 - g), (u0 - g, o0 - g)]
    if not m.full:                              # the plain body and its widest slab
        wide = max(rows, key=lambda r: r[1])
        rows = [rows[0], (max(rows[0][0], wide[0] - .3), rows[0][1]), (wide[0] - .15, wide[1]), (rows[-1][0], wide[1])]
    sides = ((0, 1), (1, 0), (0, -1), (-1, 0))
    for (y0, g0), (y1, g1) in zip(rows, rows[1:]):
        low, high = loop(g0), loop(g1)
        for k, (du, do) in enumerate(sides):
            j = (k + 1) % 4
            out = (f.d[0] * du + f.n[0] * do, (g0 - g1) / max(y1 - y0, .02), f.d[1] * du + f.n[1] * do)
            m.face(mat, [f.p(low[k][0], y0, low[k][1]), f.p(low[j][0], y0, low[j][1]),
                         f.p(high[j][0], y1, high[j][1]), f.p(high[k][0], y1, high[k][1])], out)
    m.face(mat, [f.p(u, rows[-1][0], o) for u, o in loop(rows[-1][1])], UP)
    if bottom:
        m.face(mat, [f.p(u, rows[0][0], o) for u, o in loop(rows[0][1])], DOWN)


def crown(low, high, reach):
    """Rows of a cornice between two heights: small steps, a hollow, the slab on top."""
    h = high - low
    return [(low, 0), (low, reach * .14), (low + h * .14, reach * .18), (low + h * .16, reach * .32),
            (low + h * .32, reach * .36), (low + h * .4, reach * .62), (low + h * .58, reach * .8),
            (low + h * .62, reach * .94), (high - .02, reach), (high, reach * .97)]


def leaf(m, c, y, a, r, wide, tall, curl):
    """A leaf of a capital: it hugs the bell and its tip rolls outwards."""
    d = (math.cos(a), math.sin(a))
    rows = ((r + .015, 0, .6), (r + .045, tall * .5, 1), (r + curl * .7, tall, .75), (r + curl, tall * .78, .2))
    at = lambda q, s: (c[0] + d[0] * q[0] - d[1] * s * wide * q[2], y + q[1],
                       c[1] + d[1] * q[0] + d[0] * s * wide * q[2])
    for k, (p, q) in enumerate(zip(rows, rows[1:])):
        out = (d[0], (-.2, -.2, .6)[k], d[1])
        m.face(TRIM, [at(p, -1), at(p, 1), at(q, 1), at(q, -1)], out)
        if k:
            m.face(TRIM, [at(p, -1), at(p, 1), at(q, 1), at(q, -1)], tuple(-v for v in out))


def column(m, f, u, o, zero, foot):
    """A smooth round column, 6.6 m with its capital: two tiers of leaves, corner scrolls and a thin slab."""
    c, sides = f.at(u, o), 20
    lathe(m, BASE, c, zero, [(.47, foot - zero), (.47, -.08), (.43, -.02), (.385, 0)], sides)
    lathe(m, WHITE, c, zero, [(.385, 0), (.38, 1.6), (.355, 3.8), (.32, 5.84)], sides)
    lathe(m, TRIM, c, zero, [(.32, 5.84), (.35, 5.86), (.35, 5.9), (.31, 5.92), (.32, 6.3), (.4, 6.56)], sides)
    loft(m, f, TRIM, (u - .37, u + .37, o - .37, o + .37), [(zero + 6.54, 0), (zero + 6.57, .05), (zero + 6.63, .05)])
    if not m.full:
        return
    turn = math.atan2(f.n[1], f.n[0])
    for k in range(8):
        a = turn + math.pi * k / 4
        leaf(m, c, zero + 5.91, a, .32, .078, .28, .14)
        leaf(m, c, zero + 6.1, a + math.pi / 8, .325, .075, .33, .17)
    for k in range(4):
        a = turn + math.pi * (k / 2 + .25)
        d = (math.cos(a), math.sin(a))
        at = lambda r, y: (c[0] + d[0] * r, zero + y, c[1] + d[1] * r)
        m.beam(TRIM, at(.33, 6.22), at(.5, 6.5), .08)
        m.beam(TRIM, at(.5, 6.52), at(.53, 6.4), .1)


def archivolt(m, f, centre, y, joined):
    """A round arch through the whole thickness, two bands on each face; it ends where it meets the next arch.
    `joined`: is there an arch to the left, to the right."""
    split = math.acos(HALF / R1)
    count = 24 if m.full else 8
    angles = sorted({math.pi * k / count for k in range(count + 1)} | {split, math.pi - split})
    middle = BACK / 2

    def section(a):
        side = joined[1] if math.cos(a) > 0 else joined[0]
        far = min(R1, HALF / max(abs(math.cos(a)), 1e-6)) if side else R1
        band = min(far, R0 + .28)
        half = OUT0 - middle
        return [(R0, half), (band, half), (band, half + .08), (far, half + .08)], side and far < R1 - 1e-6
    for a, b in zip(angles, angles[1:]):
        (p, cut0), (q, cut1) = section(a), section(b)
        at = lambda r, t, o: f.p(centre + r * math.cos(t), y + r * math.sin(t), middle + o)
        mid = (a + b) / 2
        out = (f.d[0] * math.cos(mid), math.sin(mid), f.d[1] * math.cos(mid))
        for sign in (1, -1):
            face = tuple(k * sign for k in f.out)
            for i in (0, 1, 2):
                ring = ((a, p[i]), (a, p[i + 1]), (b, q[i + 1]), (b, q[i]))
                m.face(WHITE, [at(r, t, o * sign) for t, (r, o) in ring], tuple(-k for k in out) if i == 1 else face)
        m.face(WHITE, [at(R0, a, p[0][1]), at(R0, a, -p[0][1]), at(R0, b, -p[0][1]), at(R0, b, p[0][1])],
               tuple(-k for k in out))
        if not (cut0 or cut1):
            m.face(TRIM, [at(R1, a, p[3][1]), at(R1, a, -p[3][1]), at(R1, b, -p[3][1]), at(R1, b, p[3][1])], out)


def spandrel(m, f, left, right, y, low, high, over=0.0):
    """The wall between two arches up to `high`, heights over their feet at y. `left`, `right`: middle of the arch
    on that side, or ('end', u) for the straight end of the wall."""
    reach = lambda h: math.sqrt(max(0, R1 ** 2 - h * h)) - .03
    count = 7 if m.full else 3
    hs = [low + (high - low) * k / count for k in range(count + 1)]
    a = [(left[1], low), (left[1], high)] if isinstance(left, tuple) else [(left + reach(h), h) for h in hs]
    b = [(right[1], low), (right[1], high)] if isinstance(right, tuple) else [(right - reach(h), h) for h in hs]
    o0, o1 = BACK - OUT0 + .06 - over, OUT0 - .06 + over
    f.shape(m, TRIM if over else WHITE, [(u, y + h) for u, h in b + a[::-1]], o1, o1 - o0)


def iron_leaf(m, f, u, o, side, wide, zero, swing, crest):
    """A leaf of the iron gate hung at u: bars, three rails, a top that swells to the middle, a forged twig.
    `side`: +1 the leaf runs to the right when shut; `swing`: radians it stands open to the yard."""
    if not m.full:
        return
    p = lambda s, y: f.p(u + side * s * math.cos(swing), zero + y, o - s * math.sin(swing))
    top = lambda s: 2.38 + crest * (3 * (s / wide) ** 2 - 2 * (s / wide) ** 3)
    bar = lambda a, b, t=.022: m.beam(IRON, p(*a), p(*b), t)
    count = round(wide / .135)
    for k in range(count + 1):
        s = wide * k / count
        edge = k in (0, count)
        bar((s, .03), (s, top(s) + (.02 if edge else .11)), .045 if edge else .02)
    for y in (.12, .34, 2.2):
        bar((0, y), (wide, y), .03)
    steps = [wide * k / 6 for k in range(7)]
    for a, b in zip(steps, steps[1:]):
        bar((a, top(a)), (b, top(b)), .035)
    twig = [(wide * t, y) for t, y in ((.95, .75), (.78, .82), (.6, 1.02), (.5, 1.3), (.46, 1.6))]
    for a, b in zip(twig, twig[1:]):
        bar(a, b, .018)
    for s, y in ((wide * .46, 1.66), (wide * .66, 1.2), (wide * .36, 1.36), (wide * .74, 1.02), (wide * .3, .8)):
        ring = [p(s, y - .07), p(s + .045, y), p(s, y + .08), p(s - .045, y)]
        for sign in (1, -1):
            m.face(IRON, [tuple(v + sign * .014 * w for v, w in zip(q, f.out)) for q in ring],
                   tuple(sign * k for k in f.out))
    for y in (.5, 1.2, 1.95):
        m.beam(IRON, p(-.14, y), p(.02, y), .03)


def sash(m, f, u0, u1, y0, y1, panes=3, bar=.7, deep=.16, frame=FRAME, sill=TRIM):
    """A sunk window: dark glass, a thick frame, mullions, one transom at the share `bar`, a sill. Returns its hole."""
    hole = Hole((u0 + u1) / 2, y0, u1 - u0, y1 - y0, back=GLASS, deep=deep)
    if m.full:
        back, front = -deep + .012, -deep + .07
        for a, b, c, d in ((u0, u1, y0, y0 + .07), (u0, u1, y1 - .07, y1), (u0, u0 + .07, y0 + .07, y1 - .07),
                           (u1 - .07, u1, y0 + .07, y1 - .07)):
            f.block(m, frame, a, b, c, d, back, front)
        for k in range(1, panes):
            u = u0 + (u1 - u0) * k / panes
            f.block(m, frame, u - .025, u + .025, y0 + .07, y1 - .07, back, front - .01)
        if bar:
            y = y0 + (y1 - y0) * bar
            f.block(m, frame, u0 + .07, u1 - .07, y - .025, y + .025, back, front - .02)
        f.block(m, sill, u0 - .06, u1 + .06, y0 - .06, y0 - .002, -.02, .07)
    return hole


def clip(ring, a, b):
    """The part of a convex ring on the inner side of the line a, b (map metres), `inner` being the left hand."""
    side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    out = []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        s, t = side(p), side(q)
        if s >= 0:
            out.append(p)
        if s * t < 0:
            out.append(tuple(p[k] + (q[k] - p[k]) * s / (s - t) for k in (0, 1)))
    return out


def sheet(m, mat, ring, grade, lift=.04, cell=5):
    """Thin paving over a convex ring of map points. The ground is a net of 5 m squares that may be cut along either
    diagonal: the sheet breaks along the squares and both diagonals and follows the higher one, so no ground shows."""
    ring = [tuple(p) for p in ring]
    lo, hi = ([fn(p[k] for p in ring) for k in (0, 1)] for fn in (min, max))
    for i in range(math.floor(lo[0] / cell), math.ceil(hi[0] / cell)):
        for j in range(math.floor(lo[1] / cell), math.ceil(hi[1] / cell)):
            c = [((i + a) * cell, (j + b) * cell) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
            h = [grade(*p) for p in c]
            centre, y = ((i + .5) * cell, (j + .5) * cell), max(h[0] + h[2], h[1] + h[3]) / 2
            for k in range(4):
                a, b, piece = c[k], c[(k + 1) % 4], ring
                for p, q in ((a, b), (b, centre), (centre, a)):
                    piece = clip(piece, p, q) if piece else piece
                piece = [p for n, p in enumerate(piece) if math.dist(p, piece[n - 1]) > 1e-4]
                if len(piece) < 3:
                    continue
                along = lambda p: ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / cell ** 2
                deep = lambda p: 2 * abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / cell ** 2
                high = lambda p: (h[k] + (h[(k + 1) % 4] - h[k]) * along(p)
                                  + (y - (h[k] + h[(k + 1) % 4]) / 2) * deep(p) + lift)
                m.face(mat, [(p[0], high(p), p[1]) for p in piece], UP)
