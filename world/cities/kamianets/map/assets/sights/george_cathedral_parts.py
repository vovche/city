"""Parts of the church of St George: arched windows under hoods, octagons, tents with gables, onions.

Angles in degrees in the axes of the church: 0 looks along its length to the apse (nearly east), 90 to the
south. `facing` gives the wall line of such a direction; s runs to the right as seen from outside.
"""
import math

from nevsky_parts import arc, bar, polar, strip
from sight_kit import DOWN, UP, Frame, Hole, ball, ring
from sky import crucifix, sky

WHITE, NICHE = 'plaster_worn__f3f2ee', 'plaster_worn__e6e5e1'
ROOF, BLUE = 'roof_tin__2f70d8', 'metal_painted__3a78d2'
GOLD, GLASS, PANE = 'metal_painted__c89c3a', 'glass__2a2f36', 'metal_painted__eceae4'
SHADE, IRON, DOOR = 'plain__241f1d', 'metal_painted__26272a', 'door_oak__5b4431'
TURN = math.atan2(3.14, 14.18)                # the church stands 12.5 degrees off the map axes
C = (-623.62, -109.04)                        # below the great tent
STEP, HALF8 = math.pi / 4, math.tan(math.pi / 8)
KOKOSHNIK = ((-1, 0), (-1, .13), (-.8, .2), (-.6, .36), (-.42, .6), (0, 1), (.42, .6), (.6, .36), (.8, .2), (1, .13), (1, 0))


def at(u, v, c=C):
    """Map point `u` metres towards the apse and `v` to the south of c."""
    k, s = math.cos(TURN), math.sin(TURN)
    return c[0] + u * k - v * s, c[1] + u * s + v * k


def facing(az, dist, c=C):
    a = math.radians(az) + TURN
    o = (math.cos(a), math.sin(a))
    x, z = c[0] + o[0] * dist, c[1] + o[1] * dist
    return Frame((x - o[1], z + o[0]), (x + o[1], z - o[0]))


def hood(m, f, s, y, inner, outer, o, ears=0.0):
    """An arch moulding like a small roof: a white face below, a blue slope from its edge back to the wall;
    `ears`: its level ends."""
    n = 8 if m.full else 3
    edge = outer - .55 * (outer - inner)
    low, mid, high = ([(s + a, h) for a, h in arc(r, y, r, n)] for r in (inner, edge, outer))
    lip = o + .05 if m.full else o
    turn = lambda a, b, sign, out: (f.d[0] * (a[0] + b[0] - 2 * s) * sign + f.n[0] * out, (a[1] + b[1] - 2 * y) * sign,
                                    f.d[1] * (a[0] + b[0] - 2 * s) * sign + f.n[1] * out)
    strip(m, f, WHITE, low, mid, o, o, f.out)
    for a, b, c, d in zip(mid, mid[1:], high, high[1:]):
        m.face(BLUE, [f.p(*a, lip), f.p(*b, lip), f.p(*d), f.p(*c)], turn(a, b, 1, .5))
        if m.full:
            m.face(BLUE, [f.p(*a, o), f.p(*b, o), f.p(*b, lip), f.p(*a, lip)], turn(a, b, -1, 0))
    if not m.full:
        return
    for a, b in zip(low, low[1:]):
        m.face(WHITE, [f.p(*a), f.p(*b), f.p(*b, o), f.p(*a, o)], turn(a, b, -1, 0))
    for side in (-1, 1) if not ears else ():                 # the ends of the arch, seen from below
        q = [s + side * r for r in (inner, edge, outer)]
        m.face(WHITE, [f.p(q[0], y), f.p(q[0], y, o), f.p(q[1], y, o), f.p(q[1], y, lip), f.p(q[2], y)], DOWN)
    for side in (-1, 1) if ears else ():
        a, b = sorted((s + side * (inner - .06), s + side * (outer + ears)))
        f.block(m, WHITE, a, b, y - .24, y - .05, -.05, o + .02)
        f.block(m, BLUE, a - .03, b + .03, y - .05, y + .01, -.05, o + .06)


def panes(m, f, s, y0, top, w, o, across=3, rows=8):
    """White glazing bars of an arched window."""
    if not m.full:
        return
    half, spring = w / 2, top - w / 2
    for k in range(1, across):
        x = -half + w * k / across
        f.wall(m, PANE, s + x - .025, s + x + .025, y0, spring + math.sqrt(half * half - x * x) - .02, o)
    for k in range(rows):
        y = y0 + .03 + (spring - y0) * k / (rows - 1)
        f.wall(m, PANE, s - half, s + half, y - .03, y + .03, o + .015)
    rim = [[(s + a, h) for a, h in arc(r, spring, r, 8)] for r in (half - .07, half)]
    strip(m, f, PANE, *rim, o + .02, o + .02, f.out)
    for x in (-half, half - .07):
        f.wall(m, PANE, s + x, s + x + .07, y0, spring, o + .02)


def half_column(m, f, s, y0, y1, r):
    """A column half sunk in the wall, on a small corbel."""
    if not m.full:
        return
    rows = [(.05, y0 - .3), (r + .07, y0 - .06), (r + .07, y0 + .06), (r, y0 + .16), (r * .93, y1 - .1), (r + .05, y1)]
    p, start = f.at(s), math.atan2(f.n[1], f.n[0])
    for (r0, h0), (r1, h1) in zip(rows, rows[1:]):
        for k in range(6):
            a, b = (start + math.pi * (.5 - q / 6) for q in (k, k + 1))
            m.panel(WHITE, polar(p, r0, a), polar(p, r0, b), h0, h1, (), polar(p, r1, a), polar(p, r1, b), axis=p)


def band(m, mat, c, r, y0, y1, o, sides=8):
    """A course round an octagon; r is the distance of its sides."""
    k = math.cos(math.pi / sides)
    ring(m, mat, c, [(r / k, y0 - .04), ((r + o) / k, y0), ((r + o) / k, y1), (r / k, y1 + .04)], sides,
         turn=TURN + math.pi / 8, smooth=False)


def octagon(m, c, r, y0, y1, opening, cover, column, blind=()):
    """Eight sides at the distance r with an arched opening each: opening = (width, sill, top, back),
    cover = (inner, outer, out) of the hoods, column = (radius, foot, top) at the corners."""
    w, sill, top, back = opening
    for k in range(8):
        f, h = facing(45 * k, r, c), r * HALF8
        shut = k in blind
        hole = Hole(0, sill, w, top - sill, w / 2, NICHE if shut else back, .16 if shut else .42)
        f.wall(m, WHITE, -h, h, y0, y1, 0, () if shut and not m.full else [hole])
        if back == GLASS:
            panes(m, f, 0, sill, top, w, -.34, 4, 8)
        hood(m, f, 0, top - w / 2, *cover)
        corner = polar(c, r / math.cos(STEP / 2) - .05, TURN + STEP * (k + .5))
        q, foot, head = column
        if m.full:
            ring(m, WHITE, corner, [(q + .09, foot), (q + .09, foot + .14), (q, foot + .24), (q * .94, head - .26),
                                    (q + .12, head - .12), (q + .12, head)], 8)
            for grow, y, out in ((.12, head, UP), (.09, foot, DOWN)):
                m.lid(WHITE, [polar(corner, q + grow, -STEP * j) for j in range(8)], y, out)


def gable(m, f, half, y, rise, deep):
    """A pointed gable over one side of an octagon, its roof running back into the tent."""
    line = [(s * half, y + h * rise) for s, h in (KOKOSHNIK if m.full else ((-1, 0), (-1, .1), (0, 1), (1, .1), (1, 0)))]
    f.shape(m, WHITE, line, .16)
    if m.full:
        inner = [(s * .74, y + .1 + (h - y) * .72) for s, h in line]
        strip(m, f, WHITE, inner, line, .24, .24, f.out)
        for a, b in zip(inner, inner[1:]):
            m.face(WHITE, [f.p(*a, .16), f.p(*b, .16), f.p(*b, .24), f.p(*a, .24)],
                   (-f.d[0] * a[0] - f.d[0] * b[0], .2 if a[1] < y + .2 else -1, -f.d[1] * a[0] - f.d[1] * b[0]))
        for k in (-1, 1):                                    # the short upright ends
            (s, low), (_, high) = sorted(q for q in line if q[0] == k * half)
            m.face(WHITE, [f.p(s, low, .24), f.p(s, high, .24), f.p(s, high, -.1), f.p(s, low, -.1)], (f.d[0] * k, 0, f.d[1] * k))
    for (s0, h0), (s1, h1) in list(zip(line, line[1:]))[1:-1]:
        out = (f.d[0] * (s0 + s1), half, f.d[1] * (s0 + s1))
        m.face(ROOF, [f.p(s0, h0 + .05, .3), f.p(s1, h1 + .05, .3), f.p(s1, h1 + .05, -deep), f.p(s0, h0 + .05, -deep)], out)
        m.face(ROOF, [f.p(s0, h0 - .03, .3), f.p(s1, h1 - .03, .3), f.p(s1, h1 + .05, .3), f.p(s0, h0 + .05, .3)], f.out)
        m.face(WHITE, [f.p(s0, h0 - .03, .3), f.p(s1, h1 - .03, .3), f.p(s1, h1 - .03, .1), f.p(s0, h0 - .03, .1)],
               tuple(-k for k in out))


def tent(m, c, r, foot, y, rise, top, neck, onion, height, tall):
    """From the cornice at y up: eight gables, the blue tent, the white lantern, the gilded onion, the cross.

    foot, neck: half widths of the tent at the cornice and at its top."""
    k8, turn = math.cos(math.pi / 8), TURN + math.pi / 8
    slope = (foot - neck) / (top - y)
    ring(m, ROOF, c, [(foot / k8, y), (neck / k8, top)], 8, turn=turn, smooth=False)
    for k in range(8):
        gable(m, facing(45 * k, r, c), (r + .16) * HALF8, y, rise, r - foot + rise * slope + .3)
        if m.full:                                           # the standing ridges of the tent
            a, b = (polar(c, q / k8, turn + k * STEP) for q in (foot - rise * slope * .6, neck))
            bar(m, ROOF, [(a[0], y + rise * .6, a[1]), (b[0], top, b[1])], .07)
    lan = onion * .72
    head = top + height
    for k in range(8):
        f = facing(45 * k, lan * k8, c)
        w = lan * k8 * HALF8
        f.wall(m, WHITE, -w, w, top - .1, head, 0,
               [Hole(0, top + height * .24, w * .95, height * .56, w * .47, SHADE, .1)] if m.full else ())
        if not m.full:
            f.wall(m, SHADE, -w * .5, w * .5, top + height * .25, top + height * .8, .04)
    if m.full:
        band(m, WHITE, c, lan * k8, top - .03, top + .08, neck - lan * k8 + .05)
        band(m, WHITE, c, lan * k8, head - .1, head, .08)
    rows = ((.66, 0), (.86, .07), (.98, .18), (1, .28), (.94, .39), (.8, .5),
            (.58, .62), (.36, .73), (.2, .83), (.1, .92), (.05, 1))
    tip = head + onion * 2.05
    shape = [(onion * q, head + .02 + (tip - head) * h) for q, h in (rows if m.full else rows[::2])]
    turned(m, GOLD, c, shape, 16 if m.full else 8)
    ball(m, GOLD, (c[0], tip + .08, c[1]), onion * .15, 8 if m.full else 5)
    cross(m, c, tip + .1, tall)


def turned(m, mat, c, rows, sides):
    """A round body of [(radius, y), ...] from the bottom up, shaded smoothly in both directions."""
    lean = []
    for k in range(len(rows)):
        (r0, y0), (r1, y1) = rows[max(k - 1, 0)], rows[min(k + 1, len(rows) - 1)]
        size = math.hypot(r1 - r0, y1 - y0)
        lean.append(((y1 - y0) / size, (r0 - r1) / size))
    spot = lambda k, a: (c[0] + rows[k][0] * math.cos(a), rows[k][1], c[1] + rows[k][0] * math.sin(a))
    normal = lambda k, a: (lean[k][0] * math.cos(a), lean[k][1], lean[k][0] * math.sin(a))
    for k in range(len(rows) - 1):
        for j in range(sides):
            a, b = 2 * math.pi * j / sides, 2 * math.pi * (j + 1) / sides
            corners = ((k, a), (k, b), (k + 1, b), (k + 1, a))
            m.face(mat, [spot(*q) for q in corners], normal(k, (a + b) / 2), None, [normal(*q) for q in corners])


def cross(m, c, y, height):
    """Three bars that run across the church, the lowest aslant."""
    t = sky(m, height * .05)
    one = at(0, 1, c)
    arms = [(.88 * height, .14 * height)] if m.full else []
    crucifix(m, GOLD, c, y, (one[0] - c[0], one[1] - c[1]), height, [*arms, (.74 * height, .3 * height)], height * .05)
    if m.full:
        a, b = at(0, -height * .17, c), at(0, height * .17, c)
        m.beam(GOLD, (a[0], y + height * .44, a[1]), (b[0], y + height * .28, b[1]), t)


def disc(m, f, s, y, r, o, mat, n=20):
    n = n if m.full else 8
    f.shape(m, mat, [(s + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n)) for k in range(n)], o)


def hoop(m, f, s, y, r0, r1, o0, o1, mat, n=20):
    """A raised ring on a wall between the distances o0 and o1."""
    n = n if m.full else 8
    turn = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n + 1)]
    low, high = ([(s + r * a, y + r * b) for a, b in turn] for r in (r0, r1))
    strip(m, f, mat, low, high, o1, o1, f.out)
    for line, sign in ((low, -1), (high, 1)):
        for a, b in zip(line, line[1:]):
            mid = (a[0] + b[0]) / 2 - s, (a[1] + b[1]) / 2 - y
            m.face(mat, [f.p(*a, o0), f.p(*b, o0), f.p(*b, o1), f.p(*a, o1)],
                   (f.d[0] * mid[0] * sign, mid[1] * sign, f.d[1] * mid[0] * sign))


def slab(m, mat, pts, thick=.12):
    """A sheet of roof seen from above, with its turned edge and the underside."""
    m.face(mat, pts, UP)
    low = [(x, y - thick, z) for x, y, z in pts]
    m.face(WHITE, low, DOWN)
    mid = [sum(p[k] for p in pts) / len(pts) for k in (0, 2)]
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        out = ((pts[i][0] + pts[j][0]) / 2 - mid[0], 0, (pts[i][2] + pts[j][2]) / 2 - mid[1])
        m.face(mat, [pts[i], pts[j], low[j], low[i]], out)
