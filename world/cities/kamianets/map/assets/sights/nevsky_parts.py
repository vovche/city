"""Parts of the cathedral of Alexander Nevsky: scalloped drums, domes of diamond plates, portals, stairs, crosses.

Angles in radians from east towards south, as in castle_parts. Every drum of the church follows one
pattern: narrow bays with an arched window each, whose round tops lift the edge of the dome in scallops.
"""
import math

from sight_kit import DOWN, UP, Frame, lathe
from castle_kit import cross as normal, unit
from sky import crucifix, sky

WHITE, GLASS, FRAME = 'plaster_worn__f3f0ea', 'glass__23222a', 'metal_painted__3a2d2a'
TIN, SEAM = ('metal_painted__c4c8cd', 'metal_painted__c1c5ca', 'metal_painted__c7cbcf'), 'roof_tin__b1b6bc'
GOLD = ('metal_painted__b8943c', 'metal_painted__b08c36', 'metal_painted__bf9c45')
GILT, GRANITE, POLISHED = 'metal_painted__dcae3e', 'stone_rubble__4b4644', 'metal_painted__1d1c20'
STEP, DOOR, IRON = 'floor_stone_plinth__4a4646', 'wood_planks__5f3c22', 'metal_painted__2a2725'

C, Y = (585.4, -237.75), 71.0          # middle of the main dome; top of the plinth
LOW = 64.6
HALF, FRONT, BAY = 11.4, 12.1, 4.35    # corner blocks, arms of the cross (distance and half width)
ARM = FRONT - BAY                      # the middle of the drum over an arm
BELL = (566.2, -237.75)
EAST, SOUTH, WEST, NORTH = range(4)


def polar(c, r, a):
    return c[0] + r * math.cos(a), c[1] + r * math.sin(a)


def offset(ring, o):
    """A convex or concave outline (each side seen from outside left to right) moved outwards."""
    sides, out = [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])], []
    for f, g in zip(sides[-1:] + sides[:-1], sides):
        k = 1 + f.n[0] * g.n[0] + f.n[1] * g.n[1]
        out.append((g.a[0] + (f.n[0] + g.n[0]) * o / k, g.a[1] + (f.n[1] + g.n[1]) * o / k))
    return out


def prism(m, mat, ring, y0, y1, top=None):
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.panel(mat, a, b, y0, y1)
    if top:
        m.lid(top, ring, y1)


def collar(m, mat, inner, outer, y0, y1, out):
    """Sloping strips between two outlines with the same number of corners."""
    for k in range(len(inner)):
        j = (k + 1) % len(inner)
        f = Frame(outer[k], outer[j])
        m.face(mat, [(*outer[k][:1], y0, outer[k][1]), (*outer[j][:1], y0, outer[j][1]),
                     (*inner[j][:1], y1, inner[j][1]), (*inner[k][:1], y1, inner[k][1])], (f.n[0] * .3, out, f.n[1] * .3))


def moulding(m, mat, ring, y0, y1, o, top=None):
    """A course round an outline, `o` metres out; `top` covers it with metal."""
    edge = offset(ring, o)
    prism(m, mat, edge, y0, y1)
    collar(m, top or mat, ring, edge, y1, y1 + (.06 if top else 0), 1)
    if m.full:
        collar(m, mat, ring, edge, y0, y0, -1)


def arc(half, y, rise, n):
    """An arch from left to right."""
    return [(-half * math.cos(math.pi * i / n), y + rise * math.sin(math.pi * i / n)) for i in range(n + 1)]


def strip(m, f, mat, low, high, o0, o1, out):
    """Quads between two rows of (s, y) at the distances o0 and o1 from the wall."""
    for (a, b), (c, d) in zip(zip(low, low[1:]), zip(high, high[1:])):
        m.face(mat, [f.p(*a, o0), f.p(*b, o0), f.p(*d, o1), f.p(*c, o1)], out)


def archivolt(m, f, mat, s, y, half, rise, width=.16, o=.09, n=10, rim=True):
    """A raised arch moulding whose inner edge springs at `half` from s; `rim`: its outer edge is seen as well."""
    if not m.full:
        return
    inner = [(s + a, h) for a, h in arc(half, y, rise, n)]
    outer = [(s + a, h) for a, h in arc(half + width, y, rise + width, n)]
    strip(m, f, mat, inner, outer, o, o, f.out)
    for (p, q), (r, t) in zip(zip(inner, inner[1:]), zip(outer, outer[1:])):
        for a, b, sign in ((p, q, -1), (r, t, 1))[:2 if rim else 1]:
            mid = ((a[0] + b[0]) / 2 - s, (a[1] + b[1]) / 2 - y)
            m.face(mat, [f.p(*a), f.p(*b), f.p(*b, o), f.p(*a, o)],
                   (f.d[0] * mid[0] * sign, mid[1] * sign + .01, f.d[1] * mid[0] * sign))


def bar(m, mat, points, width, faces=(0, 1, 2, 3)):
    """A bent rod through several points, without ends; faces: 0 below, 1 and 3 beside, 2 above."""
    for a, b in zip(points, points[1:]):
        d = unit(tuple(q - p for p, q in zip(a, b)))
        across = unit((-d[2], 0.0, d[0])) if abs(d[1]) < .999 else (1.0, 0.0, 0.0)
        up, w = normal(across, d), width / 2
        at = lambda p, u, v: tuple(p[k] + (across[k] * u + up[k] * v) * w for k in range(3))
        loop = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        for k in faces:
            u, v = loop[k], loop[(k + 1) % 4]
            out = tuple(across[i] * (u[0] + v[0]) + up[i] * (u[1] + v[1]) for i in range(3))
            m.face(mat, [at(a, *u), at(b, *u), at(b, *v), at(a, *v)], out)


def bars(m, f, s, y0, y1, w, o, rows=4, grille=False):
    """Glazing bars of a window, or its forged grille."""
    if m.full:
        for x in (-w / 6, w / 6) if grille else (0,):
            f.wall(m, FRAME, s + x - .025, s + x + .025, y0, y1 - .1, o)
        for k in range(1, rows + 1):
            y = y0 + (y1 - y0 - w * .3) * k / rows
            f.wall(m, FRAME, s - w / 2, s + w / 2, y - .022, y + .022, o + .02)


def bay(m, f, y0, valley, crown, window, wall=WHITE, deep=.3, back=GLASS, n=8):
    """One side of a drum under its own arch; window = (width, sill, top) or None."""
    h = f.length / 2
    if not window:
        f.shape(m, wall, [(-h, y0), (h, y0)] + arc(h, valley, crown - valley, n if m.full else 2)[::-1], 0)
        return
    w, sill, top = window
    w, spring = w / 2, top - w / 2
    hole = arc(w, spring, w, n)
    if not m.full:
        f.shape(m, wall, [(-h, y0), (h, y0)] + arc(h, valley, crown - valley, 2)[::-1], 0)
        f.shape(m, GLASS, [(-w, sill), (w, sill), (w, top - .2), (-w, top - .2)], .04)
        return
    over = arc(h, valley, crown - valley, n)
    put = lambda pts: m.face(wall, [f.p(*p) for p in pts], f.out)
    if sill > y0 + .01:
        put([(-h, y0), (h, y0), (h, sill), (-h, sill)])
    put([(-h, sill), (-w, sill), (-w, spring), (-h, valley)])
    put([(w, sill), (h, sill), (h, valley), (w, spring)])
    strip(m, f, wall, hole, over, 0, 0, f.out)
    loop = [(-w, sill)] + hole + [(w, sill)]
    for a, b in zip(loop, loop[1:] + loop[:1]):
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (sill + top) / 2)
        m.face(wall, [f.p(*a), f.p(*b), f.p(*b, -deep), f.p(*a, -deep)], (-f.d[0] * mid[0], -mid[1], -f.d[1] * mid[0]))
    if back:
        f.shape(m, back, hole + [(w, sill), (-w, sill)], -deep + .02)
        bars(m, f, 0, sill, top, w * 2, -deep + .06)
    slim = min(.16, (crown - valley) * .2)
    archivolt(m, f, wall, 0, valley, h - slim, crown - valley - slim, slim, .08, n, False)


def hood(m, f, mat, valley, crown, c, r, y, a0, a1, n=8, o=.17):
    """Metal from the scalloped edge of a bay back to a circle of radius r at height y."""
    if not m.full:
        n, o = 2, .05
    edge = arc(f.length / 2 + o * math.tan(abs(a1 - a0) / 2), valley, crown - valley, n)
    back = [polar(c, r, a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    for i in range(n):
        p, q = (f.p(*edge[k], o) for k in (i, i + 1))
        a, b = ((back[k][0], y, back[k][1]) for k in (i, i + 1))
        m.face(mat, [p, q, b], (f.n[0] * .6, 1, f.n[1] * .6))
        m.face(mat, [p, b, a], (f.n[0] * .6, 1, f.n[1] * .6))
        if m.full:                                         # the turned edge and its underside
            low = [(edge[k][0], edge[k][1] - .09) for k in (i, i + 1)]
            m.face(mat, [p, q, f.p(*low[1], o), f.p(*low[0], o)], f.out)
            m.face(mat, [f.p(*low[0], o), f.p(*low[1], o), f.p(*low[1], -.02), f.p(*low[0], -.02)], DOWN)


def drum(m, c, r, bays, start, step, y0, valley, crown, window, cover, back=GLASS, n=8):
    """`bays` sides round c from the angle `start`; cover = (material, radius, height) where the dome begins."""
    frames = []
    for k in range(bays):
        a = start + k * step
        f = Frame(polar(c, r, a + step), polar(c, r, a))
        bay(m, f, y0, valley, crown, window, back=back, n=n)
        hood(m, f, cover[0], valley, crown, c, *cover[1:], a + step, a, n)
        frames.append(f)
    return frames


def dome(m, c, r, y, height, segments, rows, paint, start=0.0, share=1.0):
    """Half an ellipsoid of diamond plates, smooth; paint(row, column) names the metal of a plate."""
    scale = 1
    if not m.full:
        segments, scale, rows = segments // 3, rows / 3, 3
    count, step = round(segments * share), 2 * math.pi / segments

    def at(j, k):
        t, a = math.pi / 2 * j / rows, start + (k + j % 2 / 2) * step
        flat, up = math.cos(t), math.sin(t)
        n = (flat * math.cos(a) / r, up / height, flat * math.sin(a) / r)
        size = math.sqrt(sum(v * v for v in n))
        return (c[0] + r * flat * math.cos(a), y + height * up, c[1] + r * flat * math.sin(a)), tuple(v / size for v in n)

    def plate(row, column, *corners):
        pts, normals = zip(*(at(*p) for p in corners))
        m.face(paint(round(row * scale), column if m.full else 0), list(pts), normals[0], None, list(normals) if m.full else None)

    for j in range(rows - 1):
        odd = j % 2
        for k in range(count):
            plate(j, k, (j, k), (j, k + 1), (j + 1, k + odd))
            plate(j + 1, k, (j + 1, k), (j + 1, k + 1), (j, k + 1 - odd))
    tip = ((c[0], y + height, c[1]), UP)
    for k in range(count):
        (p, n), (q, o) = at(rows - 1, k), at(rows - 1, k + 1)
        m.face(paint(round((rows - 1) * scale), k if m.full else 0), [p, q, tip[0]], n, None, [n, o, UP] if m.full else None)


def tin(row, k):
    return TIN[(row * 5 + k * 3 + k // 4) % 3]


def gold(row, k):
    return GOLD[(row * 7 + k * 5 + k // 3) % 3]


def crowned(first):
    """Silver below, gold from the row `first` up, single gold plates under the zigzag."""
    return lambda row, k: gold(row, k) if row >= first or row == first - 2 and k % 4 == 1 else tin(row, k)


def big_cross(m, c, y, height):
    """Gilded cross with three bars that run north to south, the lowest aslant."""
    if m.full:
        lathe(m, GILT, c, y, [(.3, -.15), (.34, .12), (.16, .4), (.07, .5)], 10)
    t = sky(m, height * .05)
    upper = [(.89 * height, .11 * height)] if m.full else []
    crucifix(m, GILT, c, y, (0, 1), height, [*upper, (.75 * height, .28 * height)], height * .05)
    if m.full:
        m.beam(GILT, (c[0], y + height * .22, c[1] - height * .13), (c[0], y + height * .32, c[1] + height * .13), t)


def side(k, c=C):
    """A frame through the middle of the church that looks east, south, west or north."""
    out = ((1, 0), (0, 1), (-1, 0), (0, -1))[k]
    d = (out[1], -out[0])
    return Frame((c[0] - d[0], c[1] - d[1]), (c[0] + d[0], c[1] + d[1]))


def bury(m, outline, y0, y1, keep=(GLASS, FRAME, DOOR)):
    """Drops the triangles that lie wholly inside a convex body of the church, where nobody can see them."""
    walls = [Frame(a, b) for a, b in zip(outline, outline[1:] + outline[:1])]
    inside = lambda x, y, z: y0 < y < y1 and all(
        (x - f.a[0]) * f.n[0] + (z - f.a[1]) * f.n[1] < -.02 for f in walls)
    for mat, rows in m.groups.items():
        if mat not in keep:
            rows[:] = [t for t in rows if not all(inside(*p) for p, _, _ in t)]


def sink(m, grade):
    """Drops the undersides that lie in the ground."""
    for rows in m.groups.values():
        rows[:] = [t for t in rows if t[0][1][1] > -.9 or any(p[1] > grade(p[0], p[2]) - .15 for p, _, _ in t)]


def shift(f, o):
    return Frame(f.at(-1, o), f.at(1, o))


def turned(half, cut, c=C):
    """A square with cut corners, sides seen from outside left to right."""
    return [side(k, c).at(s, half) for k in (0, 3, 2, 1) for s in (-(half - cut), half - cut)]
