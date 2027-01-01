"""The hipped shingle roof of the manor with eaves on rafters, and its brick chimney."""
from armenian_manor_parts import LONG, SHINGLE, SHORT, SOFFIT, TIMBER, Y, at, p, tabs
from dovha_17_parts import chance, shade, sheet
from sight_kit import Frame

OVER, EAVE, PITCH = .45, 6.66, .74
BRICK = 'brick_old__a06f58'


def slopes():
    """Eaves corners (left, right seen from outside) and the ends of the ridge over them."""
    a, b, c, d = (-OVER, -OVER), (LONG + OVER, -OVER), (LONG + OVER, SHORT + OVER), (-OVER, SHORT + OVER)
    half = SHORT / 2 + OVER
    r, q = (half - OVER, SHORT / 2), (LONG + OVER - half, SHORT / 2)
    low, high = EAVE, EAVE + half * PITCH
    eave, ridge = lambda k: (*k, low), lambda k: (*k, high)
    return [tuple(g(k) for g, k in zip((eave, eave, ridge, ridge),
                                       row)) for row in ((b, a, r, q), (a, d, r, r), (d, c, q, r),
                                                                                    (c, b, q, q))]


def mix(a, b, t):
    return tuple(u + (v - u) * t for u, v in zip(a, b))


def shingled(m, corners, rows, key):
    """Courses of shingles, each with its lower edge lifted over the one below."""
    a, b, c, d = corners
    if not m.full:
        ring = [p(*a), p(*b), p(*c)] if c == d else [p(*k) for k in corners]
        sheet(m, SHINGLE, ring, .1)
        return
    for k in range(rows):
        t0, t1 = k / rows, (k + 1) / rows
        lift = lambda q, h: (q[0], q[1], q[2] + h)
        ring = [lift(mix(a, d, t0), .05), lift(mix(b, c, t0), .05), mix(b, c, t1), mix(a, d, t1)]
        if k == rows - 1 and c == d:
            ring = ring[:3]
        sheet(m, shade(SHINGLE, .86 + .28 * chance(k, key)), [p(*q) for q in ring], .06)


def main_roof(m):
    for k, corners in enumerate(slopes()):
        shingled(m, corners, 19, k)
        a, b, c, d = corners
        inner = [mix(a, d, .3), mix(b, c, .3)]
        down = lambda q, h=.09: p(q[0], q[1], q[2] - h)
        if m.full:
            sheet(m, SOFFIT, [down(a), down(b), down(inner[1]), down(inner[0])], .03)
            tabs(m, p(*a), p(*b), 7 + k)
            rafters(m, corners)
            for u, v in ((a, d), (b, c)):                     # hips
                m.beam(shade(SHINGLE, .8), p(u[0], u[1], u[2] + .05), p(v[0], v[1], v[2] + .05), .2, .07)
    a, b = slopes()[0][2:]
    m.beam(shade(SHINGLE, .8), p(a[0], a[1], a[2] + .05), p(b[0], b[1], b[2] + .05), .28, .1)
    chimney(m, 2.2, 6.1)


def rafters(m, corners):
    a, b, c, d = corners
    long = max(abs(a[0] - b[0]), abs(a[1] - b[1]))
    n = round(long / 1.05)
    rise = (0, 1) if abs(a[0] - b[0]) > 1 else (1, 0)
    sign = 1 if d[rise[1]] > a[rise[1]] else -1
    for k in range(1, n):
        u = mix(a, b, k / n)
        v = (u[0] + rise[0] * sign * 1.1, u[1] + rise[1] * sign * 1.1, u[2] + 1.1 * PITCH)
        u = mix(u, v, .08)
        m.beam(TIMBER, p(u[0], u[1], u[2] - .15), p(v[0], v[1], v[2] - .15), .11, .1)


def chimney(m, u, v):
    """Bare bricks, a collar, a small arched hood of bricks."""
    f = Frame(at(u, v - .3), at(u, v + .3))
    top = Y + 10.75
    f.block(m, BRICK, -.26, .26, Y + 7.8, top, -.23, .23)
    f.block(m, shade(BRICK, .9), -.31, .31, top - .5, top - .38, -.28, .28)
    f.block(m, shade(BRICK, 1.1), -.3, .3, top, top + .08, -.27, .27)
    for s in (-.2, .2):
        f.block(m, BRICK, s - .06, s + .06, top + .08, top + .26, -.23, .23)
    arch = [(-.29, top + .26), (.29, top + .26), (.2, top + .37), (0, top + .43), (-.2, top + .37)]
    f.shape(m, shade(BRICK, .9), arch, .25, .5)
    f.block(m, 'plain__1b1918', -.14, .14, top + .08, top + .1, -.18, .18)
