"""Roofs of the Cleopatra hotel: hipped tile roofs with a steep foot, dormers, the tower."""
import math

from cleopatra_parts import SHEET, sash
from town_kit import DOWN, GLASS, UP, WHITE, Frame, Hole

TILE, CREAM = 'roof_metal_tile__4d4240', 'plaster_worn__e8d3b6'
VENT = 'plain__15130f'
OVER = 0.75
# Planes of a slope: (height over the wall line, metres up per metre in). The foot is steeper.
HIP, STEEP, FLAT = ((0.9, 1.1), (1.55, 0.62)), ((1.09, 1.35), (1.27, 1.15)), ((0.3, 0.27),)
BROW = (1.75, 2.2), (1.67, 1.27)                       # the front slope beside the dormer tower: a steep band under a lip
WEST = (0.9, 1.35), (1.48, 0.98)                       # climbs to the eaves of the raised part (cbell_004)
WING, BAY = ((0.9, 1.35), (1.7, 1.0)), ((0.9, 1.1), (1.6, 0.42))


def cut(poly, value):
    """The part of a convex (x, z) polygon where value(x, z) >= 0."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        a, b = value(*p), value(*q)
        if a >= -1e-7:
            out.append(p)
        if (a > 1e-7 and b < -1e-7) or (a < -1e-7 and b > 1e-7):
            t = a / (a - b)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def meet(f, g, over_f, over_g):
    """Where the lines of two walls cross after both moved outwards."""
    (ax, az), (bx, bz) = f.at(0, over_f), g.at(0, over_g)
    det = f.d[1] * g.d[0] - f.d[0] * g.d[1]
    t = ((bz - az) * g.d[0] - (bx - ax) * g.d[1]) / det
    return ax + f.d[0] * t, az + f.d[1] * t


def roof(m, corners, y, slopes, cap=99.0, shift=0.0, eaves=(1, 1, 1, 1), lips=()):
    """Lowest of the planes that rise from the sides of a convex plan.

    corners run like the outline of the hotel; slopes[i] belongs to the side from corner i on, or
    holds a number: a gable side filled with plaster down to that height, or None: an open side.
    A slope with 0 in `eaves` starts at its wall line without an overhang;
    the sides in `lips` have a projecting edge where the steep foot ends."""
    sides = [Frame(b, a) for a, b in zip(corners, corners[1:] + corners[:1])]
    hipped = [isinstance(s, tuple) for s in slopes]
    grow = [OVER + shift if h and e else 0.0 for h, e in zip(hipped, eaves)]
    foot = [meet(sides[i - 1], f, grow[i - 1], grow[i]) for i, f in enumerate(sides)]
    planes = [lambda x, z: cap]
    for f, slope, h in zip(sides, slopes, hipped):
        for base, rise in slope if h else ():
            planes.append(lambda x, z, f=f, base=base, rise=rise:
                          base + shift + rise * ((f.c[0] - x) * f.n[0] + (f.c[1] - z) * f.n[1]))
    for i, plane in enumerate(planes):
        cell = foot
        for other in planes[:i] + planes[i + 1:]:
            cell = cut(cell, lambda x, z: other(x, z) - plane(x, z)) if cell else cell
        if len(cell) < 3:
            continue
        m.face(TILE, [(x, y + plane(x, z), z) for x, z in cell], UP)
        for f, slope in [(sides[k], slopes[k]) for k in lips]:
            knee = (slope[1][0] - slope[0][0]) / (slope[1][1] - slope[0][1])
            for p, q in along(cell, f, knee) if abs(plane(*f.at(0, -1)) - slope[1][0] - shift - slope[1][1]) < 1e-6 else ():
                lip(m, f, p, q, y, plane)
        inside = cell
        for f, h in zip(sides, hipped):
            inside = cut(inside, lambda x, z: (f.c[0] - x) * f.n[0] + (f.c[1] - z) * f.n[1]) if h and inside else inside
        for f, slope, h, out in zip(sides, slopes, hipped, grow):
            for p, q in along(cell if h else inside, f, out) if slope is not None and (out or not h) else ():
                (gutter if h else gable_wall)(m, f, p, q, y, plane, out if h else slope)


def along(cell, f, out):
    """The edges of a cell on the line `out` metres before a wall."""
    off = lambda v: abs((v[0] - f.c[0]) * f.n[0] + (v[1] - f.c[1]) * f.n[1] - out)
    return [(p, q) for p, q in zip(cell, cell[1:] + cell[:1]) if off(p) < 0.01 and off(q) < 0.01 and math.dist(p, q) > .02]


def lip(m, f, p, q, y, plane):
    """The edge of the upper tiles: it stands out over the steep foot of a slope."""
    at = lambda v, o, h: (v[0] + f.n[0] * o, y + plane(v[0] + f.n[0] * o, v[1] + f.n[1] * o) + h, v[1] + f.n[1] * o)
    rows = [[at(v, o, h) for v in (p, q)] for o, h in ((-.35, .0), (.2, .1), (.2, -.03), (-.05, -.03))]
    for (a, b), (c, d), mat, out in zip(rows, rows[1:], (TILE, SHEET, SHEET), (UP, f.out, DOWN)):
        m.face(mat, [a, b, d, c], out)
    for k, side in ((0, -1), (1, 1)):
        m.face(SHEET, [row[k] for row in rows], tuple(side * (rows[0][1][i] - rows[0][0][i]) for i in range(3)))


def gable_wall(m, f, p, q, y, plane, low):
    """Plaster from a height up to the edge of the roof."""
    m.face(CREAM, [(p[0], y + low, p[1]), (q[0], y + low, q[1]),
                   (q[0], y + max(low, plane(*q) - .01), q[1]), (p[0], y + max(low, plane(*p) - .01), p[1])], f.out)


def gutter(m, f, p, q, y, plane, over):
    """Dark board along the eaves, a gutter and a white soffit back to the wall."""
    a, b = ((v[0], y + plane(*v), v[1]) for v in (p, q))
    drop = lambda v, h, o=0.0: (v[0] + f.n[0] * o, v[1] - h, v[2] + f.n[1] * o)
    m.face(SHEET, [a, b, drop(b, .2), drop(a, .2)], f.out)
    m.face(WHITE, [drop(a, .2), drop(b, .2), drop(b, .2, -over - .05), drop(a, .2, -over - .05)], DOWN)
    if m.full:
        m.beam(SHEET, drop(a, .1, .06), drop(b, .1, .06), .1)


def tent(m, f, y, half, rise, depth, over=.35, side=.28, under=WHITE):
    """Two tile slopes over a gable, thick and wider than the wall; `under` is the colour below."""
    k = rise / half
    low, top = y - side * k, y + rise
    for sign in (-1, 1):
        edge = sign * (half + side)
        for h, mat, up in ((.16, TILE, 1), (0, under, -1)):
            m.face(mat, [f.p(edge, low + h, over), f.p(0, top + h, over), f.p(0, top + h, -depth), f.p(edge, low + h, -depth)],
                   (f.d[0] * sign * k * up, up, f.d[1] * sign * k * up))
        m.face(SHEET, [f.p(edge, low, over), f.p(0, top, over), f.p(0, top + .16, over), f.p(edge, low + .16, over)], f.out)
        m.face(SHEET, [f.p(edge, low, over), f.p(edge, low, -depth), f.p(edge, low + .16, -depth), f.p(edge, low + .16, over)],
               (f.d[0] * sign, 0, f.d[1] * sign))


def dormer(m, f, y, half, tall, rise, depth, holes, wall=WHITE, side=TILE, over=.35, eave=.28):
    """A gabled dormer: f is its front line, y the foot of the front."""
    front = Frame(f.at(-half), f.at(half))
    m.panel(wall, front.a, front.b, y, y + tall, holes, edge=WHITE)
    back = Frame(f.at(half, -depth), f.at(-half, -depth))
    for g, mat in ((front, wall), (back, side)):
        g.shape(m, mat, [(-half, y + tall), (half, y + tall), (0, y + tall + rise)], 0)
    for a, b in ((front.b, back.a), (back.b, front.a)):
        m.panel(side, a, b, y, y + tall)
    tent(m, front, y + tall, half, rise, depth, over, eave)
    if not m.full:
        return
    for h in holes:
        sash(m, front, h, o=max(-.13, .04 - h.deep))
        front.block(m, SHEET, h.s - h.w / 2 - .1, h.s + h.w / 2 + .1, h.y - .07, h.y, -.05, .12)
    for s in (-half + .13, half - .13):
        front.block(m, WHITE, s - .13, s + .13, y, y + tall - .12, -.02, .07)
    front.block(m, WHITE, -half, half, y + tall - .12, y + tall + .04, -.02, .13)


def small_dormer(m, wall, s, y):
    """White roof window of the plain sides."""
    f = Frame(wall.at(s - 1, .45), wall.at(s + 1, .45))
    dormer(m, f, y - .05, .98, 2.35, .85, 4.7, [Hole(0, y + .67, 1.12, 1.4, back=GLASS, deep=.12)])


def skylight(m, wall, s, inset, y, slope):
    """A window that lies in a slope (height over the wall, rise), `inset` metres in from the wall."""
    at = lambda u, d, h: wall.p(s + u, y + slope[0] + slope[1] * (inset + d) + h, -inset - d)
    ring = [(-.4, -.45), (.4, -.45), (.4, .45), (-.4, .45)]
    m.face(GLASS, [at(u, d, .05) for u, d in ring], UP)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        m.beam(SHEET, at(*p, .03), at(*q, .03), .1)


def vent_house(m, f, y):
    """The raised part behind the north dormers with its chimneys; the size is read from cbell_004 and cbell_009."""
    front = Frame(f.at(2.2, -3.2), f.at(12.2, -3.2))
    back = Frame(front.at(5, -6), front.at(-5, -6))
    for g in (front, back):
        m.panel(CREAM, g.a, g.b, y + 2, y + 5.2)
        g.shape(m, CREAM, [(-5, y + 5.2), (5, y + 5.2), (0, y + 6.9)], 0)
    for a, b in ((front.b, back.a), (back.b, front.a)):
        m.panel(CREAM, a, b, y + 2, y + 5.2)
    tent(m, front, y + 5.2, 5, 1.7, 6, .5, .5)
    for s, w, o in ((-2.6, 1.0, -3.4), (1.4, .6, -4.2), (3.4, .55, -1.6)):
        hooded_stack(m, front, s - w, s + w, o - .5, o + .5, y + 5, y + 7.75)


def hooded_stack(m, f, s0, s1, o0, o1, y0, y1):
    """A chimney boxed in sheet: a row of vents under the small gabled roof along its length."""
    f.block(m, SHEET, s0, s1, y0, y1, o0, o1)
    c, half = (o0 + o1) / 2, (o1 - o0) / 2
    end = Frame(f.at(s1, c + 1), f.at(s1, c - 1))
    for g in (end, Frame(f.at(s0, c - 1), f.at(s0, c + 1))):
        g.shape(m, SHEET, [(-half, y1), (half, y1), (0, y1 + .42)], 0)
    tent(m, end, y1, half, .42, s1 - s0 + .14, .14, .16, SHEET)
    if not m.full:
        return
    count = round((s1 - s0) / .3)
    for k in range(count):
        s = s0 + (k + .5) * (s1 - s0) / count
        for o in (o0 - .03, o1 + .03):
            f.block(m, VENT, s - .08, s + .08, y1 - .36, y1 - .16, min(o, c), max(o, c))
    for s, g in ((-.25, end), (.25, end)):
        g.block(m, VENT, s - .1, s + .1, y1 - .36, y1 - .16, -.1, .03)


def tower(m, f, y):
    """The two-storey dormer over the entrance: consoles at its foot, pilasters, a broad gable with a deep moulded edge."""
    front = Frame(f.at(-1.36, .76), f.at(1.36, .76))
    holes = [Hole(0, y + h, 1.28, 2.1, back=GLASS, trim=WHITE, deep=.06) for h in (.2, 3.95)]
    dormer(m, front, y - .1, 1.36, 6.3, 1.33, 8.2, holes, CREAM, WHITE, .62, .46)
    rake(m, front, y + 6.2 + 1.33, 1.33 / 1.36, 1.72, ((.36, .12), (.17, .34)) if m.full else ((.36, .12),))
    front.block(m, WHITE, -1.46, 1.46, y + 3.45, y + 3.66, -.4, .22)
    front.block(m, SHEET, -1.5, 1.5, y + 3.66, y + 3.73, -.4, .28)
    if not m.full:
        return
    for sign in (-1, 1):
        x = lambda k: sign * k
        for s0, s1, y0, y1, o in ((1.05, 1.72, .02, 1.3, .16), (1.07, 1.56, 1.3, 2.4, .13), (1.09, 1.44, 2.4, 3.43, .1)):
            a, b = sorted((x(s0), x(s1)))
            front.block(m, WHITE, a, b, y + y0, y + y1, -.3, o)
        a, b = sorted((x(.92), x(1.34)))
        front.block(m, WHITE, a, b, y + 5.85, y + 6.05, -.02, .17)
    front.block(m, WHITE, -.8, .8, y + 2.72, y + 3.2, -.02, .05)
    for k in range(7):
        s = -.66 + .22 * k
        front.block(m, WHITE, s - .08, s + .08, y + 2.84, y + 3.08, .04, .1)
    medal = [(math.cos(k * math.pi / 5) * .3, y + 6.62 + math.sin(k * math.pi / 5) * .19) for k in range(10)]
    front.shape(m, WHITE, medal, .06, .05)


def rake(m, f, top, k, half, bands):
    """White mouldings along the edges of a gable: bands of (depth down, distance out) under its roof."""
    for deep, out in bands:
        line = [(-half, top - k * half), (0, top), (half, top - k * half)]
        f.shape(m, WHITE, [(s, y - .01) for s, y in line] + [(s, y - deep) for s, y in reversed(line)], out, out + .02)
