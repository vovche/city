"""Parts of the People's House: colours, mouldings along an open path, courses, columns, small gables, roofs.

The house is built in its own metres and moved to the map at the end (commercial_bank_parts.place): x runs along the
street wall from its northern corner to the south-east, z away from the street, y up from the floor of the portico.
"""
import math

from boys_gymnasium_kit import offset, quad
from commercial_bank_parts import Side, slab, turned
from sight_kit import DOWN, UP, Frame

CREAM, ROSE, WHITE = 'plaster_worn__dfd3bb', 'plaster_worn__d1baa8', 'plaster_worn__ebe6dc'
RUBBLE, STEP, PAVING = 'stone_rubble__a39c8e', 'stone_plinth__a5a097', 'brick_red__a07a6c'
COPING, CELLAR = 'stone_plinth__bdb6a8', 'wood_planks__3a2620'
GLASS, FRAME, DOOR = 'glass__36414a', 'wood_planks__6d4330', 'wood_planks__6b3227'
SILL, PIPE, IRON = 'metal_painted__443231', 'metal_painted__3b2c2a', 'metal_painted__1f2022'
ROOF, ZINC, LAMP = 'roof_tin__54403a', 'roof_tin__8f9499', 'plain__efe8cf'


def shifted(path, o):
    """The points of an open path pushed out by `o`: square at the ends, mitred between."""
    sides = [Frame(a, b).n for a, b in zip(path, path[1:])]
    out = []
    for i, p in enumerate(path):
        u, v = sides[max(i - 1, 0)], sides[min(i, len(sides) - 1)]
        k = o / max(.2, 1 + u[0] * v[0] + u[1] * v[1])
        out.append((p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k))
    return out


def run(m, mat, path, profile):
    """A moulding along an open path of wall lines; `profile`: [(metres out, height), ...] from its foot to its top."""
    lines = [shifted(path, o) for o, _ in profile]
    for (o0, y0), (o1, y1), low, high in zip(profile, profile[1:], lines, lines[1:]):
        for i in range(len(path) - 1):
            n = Frame(path[i], path[i + 1]).n
            m.face(mat, [(low[i][0], y0, low[i][1]), (low[i + 1][0], y0, low[i + 1][1]), (high[i + 1][0], y1, high[i + 1][1]),
                         (high[i][0], y1, high[i][1])], (n[0] * (y1 - y0), o0 - o1, n[1] * (y1 - y0)))
        for i, sign in ((0, -1), (-1, 1)):
            f = Frame(*(path[:2] if i == 0 else path[-2:]))
            s = sign * f.length / 2
            m.face(mat, [f.p(s, y0, 0), f.p(s, y0, o0), f.p(s, y1, o1), f.p(s, y1, 0)], (f.d[0] * sign, 0, f.d[1] * sign))


def tooth(m, f, mat, s, y, half, tall, o0, o1):
    quad(m, f, mat, s - half, s + half, y, y + tall, o1)
    m.face(mat, [f.p(s - half, y, o0), f.p(s + half, y, o0), f.p(s + half, y, o1), f.p(s - half, y, o1)], DOWN)
    for k in (-1, 1):
        m.face(mat, [f.p(s + k * half, h, o) for h, o in ((y, o0), (y, o1), (y + tall, o1), (y + tall, o0))],
               (f.d[0] * k, 0, f.d[1] * k))


def teeth(m, mat, path, y, o0=.0, o1=.14, step=.26, tall=.14):
    """The row of blocks under a cornice."""
    for a, b in zip(path, path[1:]) if m.full else ():
        f = Side(a, b)
        count = max(1, round(f.length / step))
        for k in range(count):
            tooth(m, f, mat, f.length * (k + .5) / count, y, step * .28, tall, o0, o1)


def rows(m, f, mat, s0, s1, y0, y1, pitch=.54, o=.05, gap=.035, back=0.0):
    """Courses of drawn blocks; from afar one strip."""
    count = max(1, round((y1 - y0) / pitch)) if m.full else 1
    for k in range(count):
        a, b = (y0 + (y1 - y0) * q / count for q in (k, k + 1))
        slab(m, f, mat, s0, s1, a + (gap if k else 0), b, back + o, back)


def voussoirs(m, f, s, y, r, sides=.36, crown=.78, count=9, o=.06, back=0.0, mat=ROSE):
    """Wedge stones round an arch, taller towards the crown."""
    reach = lambda a: r + sides + (crown - sides) * math.sin(a) ** 2
    if not m.full:
        count = 4
    gap = .035 if m.full else 0
    for k in range(count):
        a, b = math.pi * k / count + gap / 2, math.pi * (k + 1) / count - gap / 2
        ring = [(s + q * math.cos(t), y + q * math.sin(t)) for q, t in ((r, a), (reach(a), a), (reach(b), b), (r, b))]
        f.shape(m, mat, ring, back + o, o if m.full else 0)


def gable(m, f, s0, s1, y, top, back, o=0.0, out=.4, thick=.24, roof=ROOF, mat=ROSE, field=CREAM):
    """A low pediment on a cornice whose upper edge is at `y`: raking mouldings, teeth, a roof `back` metres deep."""
    mid, half = (s0 + s1) / 2, (s1 - s0) / 2 + out
    slope = (top - y) / half
    f.shape(m, field, [(s0, y), (s1, y), (mid, y + slope * (half - out))], o)
    for k in (-1, 1):
        for low, up in ((thick, out - .12), (thick * .55, out)) if m.full else ((thick, out),):
            f.shape(m, mat, [(mid + k * half, y), (mid, top), (mid, top - low), (mid + k * (half - low / slope), y)], o + up, up)
        edge = lambda q, h=0.0: f.at(mid + k * (half + .05), q) if h else f.at(mid, q)
        a, b, c, d = edge(o + out + .06, 1), edge(o + out + .06), edge(-back), edge(-back, 1)
        for lift, sign in ((.05, 1), (.0, -1)):
            m.face(roof, [(p[0], h + lift, p[1]) for p, h in ((a, y - .05 * slope), (b, top), (c, top), (d, y - .05 * slope))],
                   (f.d[0] * k * slope * sign, sign, f.d[1] * k * slope * sign))
        m.face(roof, [(p[0], h, p[1]) for p, h in ((a, y - .05 * slope), (b, top), (b, top + .05), (a,
                y + .05 - .05 * slope))], f.out)
        m.face(roof, [(p[0], h, p[1]) for p, h in ((d, y - .05 * slope), (c, top), (c, top + .05), (d,
                y + .05 - .05 * slope))], tuple(-q for q in f.out))
        m.face(roof, [(p[0], h, p[1]) for p, h in ((a, y - .05 * slope), (d, y - .05 * slope), (d, y + .05), (a, y + .05))],
               (f.d[0] * k, 0, f.d[1] * k))
        count = int((half - out - .3) / .2) if m.full else 0
        for i in range(count):                           # teeth under the raking moulding
            s = mid + k * (i + .5) * .2
            tooth(m, f, mat, s, top - thick - slope * abs(s - mid) - .1, .05, .13, o, o + .1)
    m.face(field, [f.p(s0 - out, y, -back + .02), f.p(s1 + out, y, -back + .02), f.p(mid, top, -back + .02)],
           tuple(-k for k in f.out))


def capital(m, f, s, o, y, r, h, wide=1.0, deep=1.0, front=False, mat=WHITE):
    """A Corinthian capital: a bell, two rows of leaves, scrolls at the corners, a hollow-sided slab.
    `front`: only the half before a wall."""
    at = lambda p, q, k: f.p(s + p * wide, y + k * h, o + q * deep)
    seen = lambda a: not front or math.sin(a) > -.05
    sides = 12 if m.full else 6
    bell = [(r * .92, 0), (r * .96, .45), (r * 1.08, .72), (r * 1.3, .86)]
    for (r0, y0), (r1, y1) in zip(bell, bell[1:]) if m.full else ((bell[0], bell[-1]),):
        for k in range(sides):
            a, b = 2 * math.pi * k / sides, 2 * math.pi * (k + 1) / sides
            if seen((a + b) / 2):
                c, d = math.cos((a + b) / 2), math.sin((a + b) / 2)
                m.face(mat, [at(q * math.cos(t), q * math.sin(t), u) for q, t, u in ((r0, a, y0), (r0, b, y0), (r1, b, y1),
                        (r1, a, y1))],
                       (f.d[0] * c + f.n[0] * d, 0, f.d[1] * c + f.n[1] * d))
    slab_ring = []
    for k in range(4):
        a = math.pi / 4 + math.pi / 2 * k
        for turn, reach in ((-.09, 1.95), (.09, 1.95), (math.pi / 4, 1.32)):
            slab_ring.append((r * reach * math.cos(a + turn), r * reach * math.sin(a + turn)))
    if front:
        slab_ring = [(p, max(q, 0)) for p, q in slab_ring]
    for (p, q), (u, v) in zip(slab_ring, slab_ring[1:] + slab_ring[:1]):
        if math.dist((p, q), (u, v)) > 1e-6 and (q > 0 or v > 0 or not front):
            m.face(mat, [at(p, q, .87), at(u, v, .87), at(u, v, 1), at(p, q, 1)], (f.d[0] * (p + u) + f.n[0] * (q + v), 0,
                                                                              f.d[1] * (p + u) + f.n[1] * (q + v)))
            m.face(mat, [at(0, 0, .87), at(p, q, .87), at(u, v, .87)], DOWN)
    if not m.full:
        return
    for low, high, count, turn, out in ((.02, .42, 8, 0, 1.38), (.3, .74, 8, math.pi / 8, 1.5)):
        for k in range(count):
            a = turn + 2 * math.pi * k / count
            if seen(a):
                leaf(m, f, at, a, r, low, high, out, mat)
    for k in range(4):
        a = math.pi / 4 + math.pi / 2 * k
        if seen(a):
            scroll(m, f, at, a, r, mat)


def leaf(m, f, at, a, r, low, high, out, mat):
    """A leaf that lies on the bell and curls over at its tip."""
    c, d = math.cos(a), math.sin(a)
    row = lambda q, w, k: [at(q * c - w * d * e, q * d + w * c * e, k) for e in (-1, 1)]
    lines = [row(r * 1.02, r * .3, low), row(r * 1.16, r * .36, (low + high) / 2), row(r * out, r * .22, high),
             row(r * (out + .1), r * .1, high - .09)]
    for p, q in zip(lines, lines[1:]):
        for sign in (1, -1):
            m.face(mat, [p[0], p[1], q[1], q[0]], ((f.d[0] * c + f.n[0] * d) * sign, .2 * sign, (f.d[1] * c + f.n[1] * d) * sign))


def scroll(m, f, at, a, r, mat):
    """A corner scroll: a flat eight-sided coil on a stalk."""
    c, d = math.cos(a), math.sin(a)
    coil = [(r * 1.62 + r * .3 * math.cos(math.pi * k / 4), .74 + .12 * math.sin(math.pi * k / 4)) for k in range(8)]
    for e in (-1, 1):
        side = (e * (f.n[0] * c - f.d[0] * d), 0, e * (f.n[1] * c - f.d[1] * d))
        m.face(mat, [at(q * c - e * .07 * r * 2 * d, q * d + e * .07 * r * 2 * c, k) for q, k in coil], side)
        m.face(mat, [at(q * c - e * .1 * r * d, q * d + e * .1 * r * c, k) for q, k in ((r * 1.0, .42), (r * 1.5, .66),
                (r * 1.4, .8),
                                                                                (r * .95, .56))], side)
    for (q0, k0), (q1, k1) in zip(coil, coil[1:] + coil[:1]):
        mid = ((q0 + q1) / 2 - r * 1.62, ((k0 + k1) / 2 - .74) * 2)
        m.face(mat, [at(q * c - e * .14 * r * d, q * d + e * .14 * r * c, k) for q, k, e in ((q0, k0, -1), (q0, k0, 1), (q1,
                k1, 1), (q1, k1, -1))],
               ((f.d[0] * c + f.n[0] * d) * mid[0], mid[1], (f.d[1] * c + f.n[1] * d) * mid[0]))


def column(m, f, s, o, top):
    """A smooth white column on a grey block; its shaft swells a little."""
    f.block(m, 'stone_plinth__77736b', s - .68, s + .68, -.3, .24, o - .68, o + .68)
    foot = [(.64, .24), (.66, .3), (.64, .38), (.56, .41), (.54, .45), (.57, .5), (.5, .55)]
    shaft = [(.495, .6), (.49, 3.2), (.45, 6.0), (.4, top - .08), (.44, top - .06), (.44, top - .01), (.39, top)]
    turned(m, WHITE, f.at(s, o), foot + shaft if m.full else [(.62, .24), (.5, .55), (.4, top)], 24)


def parapet(m, path, y0, y1, thick=.45, mat=CREAM, cap=ROOF):
    """A masonry block or low wall on a roof along an open path, with a moulded head and a metal cover."""
    inner = shifted(path, -thick)
    ring = list(path) + inner[::-1]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.panel(mat, a, b, y0, y1)
    if m.full:
        for o0, h0, o1, h1 in ((0, y1 - .2, .09, y1 - .14), (.09, y1 - .14, .09, y1)):
            low, up = offset(ring, o0), offset(ring, o1)
            for i in range(len(ring)):
                j = (i + 1) % len(ring)
                n = Frame(ring[i], ring[j]).n
                m.face(ROSE, [(low[i][0], h0, low[i][1]), (low[j][0], h0, low[j][1]), (up[j][0], h1, up[j][1]), (up[i][0],
                        h1, up[i][1])],
                       (n[0], -.5 if o1 > o0 else 0, n[1]))
    high = offset(ring, .11)
    m.lid(cap, high, y1 + .03, UP)
    m.lid(cap, high, y1 - .02, DOWN)
    for a, b in zip(high, high[1:] + high[:1]):
        m.panel(cap, a, b, y1 - .02, y1 + .03)


def hip(m, mat, box, y, ridge, out=.5):
    """A hipped roof over a rectangle (x0, z0, x1, z1), its eaves `out` metres before the walls."""
    x0, z0, x1, z1 = box[0] - out, box[1] - out, box[2] + out, box[3] + out
    run_ = min(x1 - x0, z1 - z0) / 2
    long_x = x1 - x0 > z1 - z0
    a, b = ((x0 + run_, (z0 + z1) / 2), (x1 - run_, (z0 + z1) / 2)) if long_x else (((x0 + x1) / 2, z0 + run_),
            ((x0 + x1) / 2, z1 - run_))
    p = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    faces = ([p[0], p[1], b, a], [p[2], p[3], a, b], [p[1], p[2], b], [p[3], p[0], a]) if long_x else \
            ([p[1], p[2], b, a], [p[3], p[0], a, b], [p[0], p[1], a], [p[2], p[3], b])
    for ring in faces:
        m.face(mat, [(x, ridge if (x, z) in (a, b) else y, z) for x, z in ring], UP)
    m.face(mat, [(x, y - .02, z) for x, z in p], DOWN)
    for a, b in zip(p[::-1], p[::-1][1:] + p[-1:]):
        m.panel(mat, a, b, y - .02, y)
