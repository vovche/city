"""Entablature, attics, pediment and roofs of the former City Duma."""
import math

from city_duma_kit import (BRICK, CREAM, PALE, PINK, PL, TIN, WHITE, YELLOW, Win, disc, face, plate, ribbon, slab)
from sight_kit import Frame

ARCHITRAVE = [(-.95, 10.5), (0, 10.5), (0, 10.78), (.05, 10.8), (.05, 11.08), (.13, 11.2), (.16, 11.38), (0, 11.42)]
CORNICE = [(0, 12.3), (.08, 12.34), (.08, 12.44), (.16, 12.48), (.16, 12.66), (.44, 12.72), (.47, 12.92), (.6, 13.0), (.65, 13.2)]
PLAIN = [(0, 12.3), (.1, 12.36), (.16, 12.66), (.4, 12.74), (.45, 13.0), (.55, 13.2)]
SLOPE = .36
BREAK, RING = .24, .42                                   # step of the cornice over the end pilasters; the ring before the wall


def mitre(ring, o):
    out = []
    for i, p in enumerate(ring):
        u, v = Frame(ring[i - 1], p).n, Frame(p, ring[(i + 1) % len(ring)]).n
        k = o / max(.2, 1 + u[0] * v[0] + u[1] * v[1])
        out.append((p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k))
    return out


def sweep(m, mat, ring, sides, profile, bend=None):
    """A moulding along the numbered sides of a ring, smooth where the side lies on the round corner."""
    loops = [mitre(ring, o) for o, _ in profile]
    paint = mat if callable(mat) else lambda i: mat
    for (o0, h0), (o1, h1), low, high in zip(profile, profile[1:], loops, loops[1:]):
        for i in sides:
            j = (i + 1) % len(ring)
            n = Frame(ring[i], ring[j]).n
            pts = [(low[i][0], PL + h0, low[i][1]), (low[j][0], PL + h0, low[j][1]), (high[j][0], PL + h1, high[j][1]),
                   (high[i][0], PL + h1, high[i][1])]
            normals = None
            if bend and i in bend[1]:
                size = math.hypot(h1 - h0, o0 - o1)
                turn = [((p[0] - bend[0][0]), (p[2] - bend[0][1])) for p in pts]
                turn = [(a / math.hypot(a, b) * (h1 - h0), b / math.hypot(a, b) * (h1 - h0)) for a, b in turn]
                normals = [(a / size, (o0 - o1) / size, b / size) for a, b in turn]
            m.face(paint(i), pts, (n[0] * (h1 - h0), o0 - o1, n[1] * (h1 - h0)), None, normals)


def corner_block(f, m, s0, s1):
    """The entablature steps forward over the pilaster at an end of the round corner; 1.5 cm higher than its neighbours."""
    ring = [f.spot(s1, RING - .6), f.spot(s0, RING - .6), f.spot(s0, RING + BREAK), f.spot(s1, RING + BREAK)]
    up = lambda rows: [(o, h + .015) for o, h in rows]
    low, high = (ARCHITRAVE[1:], CORNICE) if m.full else ([ARCHITRAVE[k] for k in (1, 6, 7)], [CORNICE[k] for k in (0, 4, 5, 8)])
    edge = [(.65, 13.2), (.69, 13.21), (.69, 13.27)]
    for mat, rows in ((WHITE, low), (YELLOW, [(0, 11.4), (0, 12.32)]), (WHITE, high), (TIN, edge)):
        sweep(m, mat, ring, (1, 2, 3), up(rows))
    m.face(WHITE, [(x, PL + 10.515, z) for x, z in ring], (0, -1, 0))
    m.face(TIN, [(x, PL + 13.285, z) for x, z in mitre(ring, .69)], (0, 1, 0))


def dentils(f, m, s0, s1, o):
    n = round((s1 - s0) / .3) if m.full else 0
    for k in range(n):
        s = s0 + (s1 - s0) * (k + .5) / n
        slab(f, m, WHITE, s - .08, s + .08, 12.49, 12.65, o + .27, o + .16)


def coping(f, m, s0, s1, h, o, o0):
    slab(f, m, TIN, s0 - .06, s1 + .06, h, h + .07, o + .1, o0 - .1)


def post(f, m, mat, s, w, h, o, o0):
    slab(f, m, mat, s - w / 2, s + w / 2, 13.1, h, o + .07, o0 - .07, back=True)
    slab(f, m, mat, s - w / 2 - .07, s + w / 2 + .07, h, h + .12, o + .15, o0 - .15)
    slab(f, m, TIN, s - w / 2 - .11, s + w / 2 + .11, h + .12, h + .19, o + .19, o0 - .19, top=TIN)


def corner_attic(f, m, mat):
    """A curved parapet with three posts over the round corner."""
    c, o, o0, half, top, gap = f.length / 2, -.3, -.7, 9.8, 14.88, 3.3
    slab(f, m, mat, c - half, c + half, 13.1, top, o, o0, back=True)
    coping(f, m, c - half, c + half, top, o, o0)
    for a, b in ((c - half - .03, c - gap - .36), (c + gap + .36, c + half + .03)) if m.full else ():
        slab(f, m, WHITE, a, b, top - .13, top, o + .04, o - .02)
    for k in (-gap, 0, gap):
        post(f, m, mat, c + k, .74, top + .32, o, o0)


def risalit_attic(f, m, c, half, o):
    """Posts at both ends, a raised middle with upright shoulders and a slightly bent top, a small window in a white arch."""
    o0, wide, n = o - .45, 2.05, 6 if m.full else 2
    for k in (-1, 1):
        a, b = sorted((c + k * (half - .5), c + k * wide))
        slab(f, m, PINK, a, b, 13.1, 16.05, o, o0, back=True)
        slab(f, m, WHITE, a, b, 15.8, 16.05, o + .035, o - .02)
        coping(f, m, a, b, 16.05, o, o0)
        post(f, m, PINK, c + k * (half - .5), .95, 16.4, o, o0)
        post(f, m, PINK, c + k * 2.05, .75, 16.2, o + .1, o0)
    top = [(c + wide * (1 - 2 * k / n), 17.12 + .36 * (1 - (1 - 2 * k / n) ** 2)) for k in range(n + 1)]
    line = [(c - wide, 13.1), (c + wide, 13.1), *top]
    plate(f, m, PINK, line, o + .02, o0)
    back = (-f.out[0], 0, -f.out[2])
    for a, b in zip(top, top[1:]):                       # the back of the raised middle and its tin cap
        face(f, m, PINK, [(a[0], 13.1, o0), (b[0], 13.1, o0), (*b, o0), (*a, o0)], back)
        ds, dh = b[1] - a[1], a[0] - b[0]
        (sa, ha), (sb, hb), u, v = a, b, o + .1, o0 - .1
        lid = [(sa, ha + .05, u), (sb, hb + .05, u), (sb, hb + .05, v), (sa, ha + .05, v)]
        face(f, m, TIN, lid, (f.d[0] * ds, dh, f.d[1] * ds))
        face(f, m, TIN, [(sa, ha - .03, u), (sb, hb - .03, u), (sb, hb + .05, u), (sa, ha + .05, u)])
        face(f, m, TIN, [(sa, ha - .03, v), (sb, hb - .03, v), (sb, hb + .05, v), (sa, ha + .05, v)], back)
        for q, w in ((u, o), (o0, v)) if m.full else ():
            face(f, m, TIN, [(sa, ha - .03, q), (sb, hb - .03, q), (sb, hb - .03, w), (sa, ha - .03, w)], (0, -1, 0))
    w = Win(c, 13.75, .62, 1.05)
    face(f, m, 'plain__1c1b1c', [(s, h, o + .035) for s, h in w.curve()])
    bow = Win(c, 13.3, 1.12, 2.35, .56)
    if m.full:
        ribbon(f, m, WHITE, bow.curve(), bow.curve(.24), o + .12, o)
        plate(f, m, WHITE, [(c - .15, 15.5), (c + .15, 15.5), (c + .23, 16.2), (c - .23, 16.2)], o + .24, o)


def portico_attic(f, m, c, half, o):
    """Two steps behind the pediment, whitish plaster, posts at the ends."""
    o0 = o - .5
    for a, b, h in ((c - half, c - 5.2, 16.45), (c - 5.2, c + 5.2, 18.0), (c + 5.2, c + half, 16.45)):
        slab(f, m, PALE, a, b, 13.1, h, o, o0, back=True)
        slab(f, m, PALE, a - .05, b + .05, h - .3, h, o + .1, o0 - .1)
        coping(f, m, a, b, h, o + .03, o0 - .03)
    for k in (-1, 1):
        post(f, m, PALE, c + k * (half - .55), 1.1, 16.5, o, o0)
        slab(f, m, PALE, c + k * 4.85 - .4, c + k * 4.85 + .4, 16.4, 17.7, o + .06, o)


def pediment(f, m, c, half, out):
    """A low gable with a relief of leaves on the cream field; its cornices stand 0.6 m forward."""
    foot, tip, o = 13.2, 16.05, out - .1
    plate(f, m, CREAM, [(c - half, foot), (c + half, foot), (c, tip)], o, o - .02)
    for k in (-1, 1):
        a, b = (c + k * (half + .72), foot - .02), (c, tip + .3)
        for t0, t1, u in ((0, .16, out + .68), (.16, .34, out + .5), (.34, .46, out + .2)):
            pts = [(a[0], a[1] - t0 + .3), (b[0], b[1] - t0 + .3), (b[0], b[1] - t1 + .3), (a[0], a[1] - t1 + .3)]
            plate(f, m, WHITE, pts if k < 0 else pts[::-1], u, o - .05)
        face(f, m, TIN, [(a[0], a[1] + .33, u) for u in (out + .71, -1.0)] + [(b[0], b[1] + .33, u) for u in (-1.0, out + .71)],
             (f.d[0] * k * .3, 1, f.d[1] * k * .3))
        face(f, m, TIN, [(a[0], a[1] + .33, out + .71), (b[0], b[1] + .33, out + .71), (b[0], b[1] + .25, out + .71),
                         (a[0], a[1] + .25, out + .71)])
    leaves = ((0, 1.0, .5), (-.85, .85, .34), (.85, .85, .34), (-1.6, .68, .3), (1.6, .68, .3), (-2.3, .55, .24), (2.3, .55, .24),
              (-2.9, .46, .18), (2.9, .46, .18), (0, 1.75, .3), (-.55, 1.45, .24), (.55, 1.45, .24), (-1.2, 1.2, .2),
              (1.2, 1.2, .2))
    for s, h, r in leaves if m.full else ((0, .9, .6),):
        disc(f, m, WHITE, c + s, foot + h, r, o + .09, o, 7)
        if m.full and r > .2:
            disc(f, m, WHITE, c + s, foot + h, r * .5, o + .16, o + .08, 5)


def hip(m, mat, quad, h, slope, ends=(True, True), wall_mat=PINK):
    """A roof over a, b, c, d (a-b and c-d are the long sides): hipped or with an upright gable at a-d and b-c."""
    a, b, c, d = quad
    half = (math.dist(a, d) + math.dist(b, c)) / 4
    long, top = math.dist(a, b), PL + h + half * slope
    lerp = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    left, right = lerp(a, d, .5), lerp(b, c, .5)
    t = half / long
    r0, r1 = lerp(left, right, t if ends[0] else 0), lerp(left, right, 1 - t if ends[1] else 1)
    up = lambda p, y=PL + h: (p[0], y, p[1])
    middle = lerp(left, right, .5)
    away = lambda p, y: (p[0] - middle[0], y, p[1] - middle[1])
    m.face(mat, [up(a), up(b), up(r1, top), up(r0, top)], away(lerp(a, b, .5), 60))
    m.face(mat, [up(c), up(d), up(r0, top), up(r1, top)], away(lerp(c, d, .5), 60))
    for p, q, r, slant in ((a, d, r0, ends[0]), (b, c, r1, ends[1])):
        m.face(mat if slant else wall_mat, [up(p), up(q), up(r, top)], away(lerp(p, q, .5), 60 if slant else 0))


def cone(m, mat, c, r, h, slope, turns, steps):
    """Part of a round roof between two angles: the corner between the two wings."""
    a0, a1 = turns
    at = lambda k: (c[0] + r * math.cos(a0 + (a1 - a0) * k / steps), PL + h, c[1] + r * math.sin(a0 + (a1 - a0) * k / steps))
    for k in range(steps):
        p, q = at(k), at(k + 1)
        m.face(mat, [p, q, (c[0], PL + h + r * slope, c[1])], (p[0] + q[0] - 2 * c[0], r * 2, p[2] + q[2] - 2 * c[1]))


def chimney(m, x, z, h0, h1):
    m.box(BRICK, (x, z), (1.0, 0.0), .5, .35, PL + h0, PL + h1)
    m.box(TIN, (x, z), (1.0, 0.0), .58, .43, PL + h1, PL + h1 + .08, bottom=m.full)
