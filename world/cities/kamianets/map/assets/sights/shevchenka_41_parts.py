"""Parts of the long yellow house at Shevchenka street 41: colours, mouldings along a broken line, columns, niches,
arches.

Heights are metres over the foot of the columns. Colours: photograph a-shev-41/00 (28 March 2013, low sun).
"""
import math

from lesi_55_parts import plane
from sight_kit import DOWN, UP, Hole, lathe, shade, triangulate

YELLOW, WHITE, FOOT = 'plaster_worn__e4cc97', 'plaster_worn__eceae3', 'plaster_worn__8b6961'
DULL, BOARDS = 'plaster_worn__b3a688', 'wood_planks__86604c'
TIN, DARK_TIN, FRAME = 'roof_tin__9aa0a0', 'roof_tin__4f4a48', 'wood_planks__5b4436'
GATE, IRON, CONCRETE = 'metal_painted__b14a2c', 'metal_painted__2b2a29', 'plaster_worn__7d7a74'
BRICK, WINE = 'brick_old__a9755a', 'plaster_worn__74403d'
DARK_ROOF = 'roof_tin__7d8484'
LOW, LEDGE = -3.5, -.24                                     # how deep the walls go; the top of the brown foot


def sweep(m, f, mat, path, profile, o, returns=None):
    """A moulding whose lower edge follows the line [(s, y), ...]; `returns`: metres it runs back at both ends."""
    if not m.full:
        profile = [profile[0], max(profile, key=lambda q: (q[0], q[1])), profile[-1]]
    n, d = f.f.out, f.f.d
    end = {0: -1, len(path) - 1: 1}
    at = lambda k, q: f.p(path[k][0] + (end.get(k, 0) * q[0] if returns else 0), path[k][1] + q[1], o + q[0])
    for p, q in zip(profile, profile[1:]):
        for k in range(len(path) - 1):
            m.face(mat, [at(k, p), at(k + 1, p), at(k + 1, q), at(k, q)],
                   (n[0] * (q[1] - p[1]), p[0] - q[0], n[2] * (q[1] - p[1])))
        for k, sign in end.items() if returns else ():
            s, y = path[k]
            back = lambda r: f.p(s + sign * r[0], y + r[1], o - returns)
            m.face(mat, [at(k, p), back(p), back(q), at(k, q)],
                   (d[0] * sign * (q[1] - p[1]), p[0] - q[0], d[1] * sign * (q[1] - p[1])))
    for k, sign in end.items() if returns else ():          # the end seen from behind
        s, y = path[k]
        rim = [(s + sign * r, y + v) for r, v in profile]
        for tri in triangulate([*rim, (s - sign * .06, rim[-1][1]), (s - sign * .06, rim[0][1])]):
            m.face(mat, [f.p(*q, o - returns) for q in tri], (-n[0], 0, -n[2]))


def waves(m, f, s0, s1, o0, y0, o1, y1, pitch=.16):
    """A little roof of corrugated sheets that falls from (o0, y0) to (o1, y1)."""
    rise = (y0 - y1) / (o1 - o0)
    f_out = f.f.out
    m.face(TIN, [f.p(s0, y0, o0), f.p(s1, y0, o0), f.p(s1, y1, o1), f.p(s0, y1, o1)], UP)
    m.face(shade(TIN, .7), [f.p(s0, y0 - .02, o0), f.p(s1, y0 - .02, o0), f.p(s1, y1 - .02, o1),
                            f.p(s0, y1 - .02, o1)], DOWN)
    m.face(TIN, [f.p(s0, y1 - .02, o1), f.p(s1, y1 - .02, o1), f.p(s1, y1, o1), f.p(s0, y1, o1)], f_out)
    count = round((s1 - s0) / pitch) if m.full else 0
    d = f.f.d
    for k in range(count):
        c, w = s0 + (s1 - s0) * (k + .5) / count, pitch * .3
        for sign in (-1, 1):
            m.face(TIN, [f.p(c, y0 + .03, o0), f.p(c, y1 + .03, o1), f.p(c + sign * w, y1, o1),
                         f.p(c + sign * w, y0, o0)],
                   (d[0] * sign + f_out[0] * rise, 1, d[1] * sign + f_out[2] * rise))
        m.face(shade(TIN, .85), [f.p(c - w, y1, o1 + .001), f.p(c + w, y1, o1 + .001), f.p(c, y1 + .03, o1 + .001)],
               f_out)


def column(m, f, s, o, high):
    """A swelling shaft on two worn rings, a ring under the neck, a capital that opens in three steps."""
    c, y = f.at(s, o), f.y
    lathe(m, shade(WHITE, .8), c, y, [(.47, -.22), (.49, -.12), (.46, -.08), (.47, -.02), (.44, .02)], 18)
    lathe(m, WHITE, c, y, [(.425, .02), (.43, high * .3), (.4, high * .65), (.365, high - .6)], 18)
    lathe(m, WHITE, c, y, [(.365, high - .6), (.41, high - .59), (.41, high - .54), (.37, high - .53),
                           (.375, high - .32),
                           (.42, high - .3), (.42, high - .22), (.47, high - .14), (.5, high - .13), (.5, high + .01)],
                           18)


def band(m, f, c, spring, r0, r1, o0, o1, mat=WHITE):
    """A flat arch moulding of radius r0 to r1 round the point (c, spring), `o0` to `o1` out of the wall."""
    n = 14 if m.full else 6
    at = lambda r, a, o: f.p(c + r * math.cos(a), spring + r * math.sin(a), o)
    for k in range(n):
        a, b = math.pi * k / n, math.pi * (k + 1) / n
        m.face(mat, [at(r0, a, o1), at(r1, a, o1), at(r1, b, o1), at(r0, b, o1)], f.f.out)
        for r, sign in ((r1, 1), (r0, -1)) if m.full else ():
            u, v = math.cos((a + b) / 2) * sign, math.sin((a + b) / 2) * sign
            m.face(mat, [at(r, a, o0), at(r, b, o0), at(r, b, o1), at(r, a, o1)], (f.f.d[0] * u, v, f.f.d[1] * u))


def arch(f, c, half, y0, spring, back, deep):
    """A round-headed opening for a wall face."""
    return Hole(c, f.y + y0, 2 * half, spring + half - y0, half, back=back, deep=deep)


def imposts(m, f, c, half, spring, wide=.36, out=.09):
    for sign in (-1, 1):
        a, b = sorted((c + sign * (half - .05), c + sign * (half + wide)))
        f.block(m, WHITE, a, b, spring - .2, spring - .05, -.1, out - .03)
        f.block(m, WHITE, a - .02, b + .02, spring - .07, spring + .01, -.1, out)


def tall_window(m, f, c, half, y0, spring, deep=.26):
    """A window under a round arch: dark brown frame, a crossbar at the springing, one post, thin bars."""
    if m.full:
        o = -deep + .012
        for a, b, u, v in ((c - half, c - half + .07, y0, spring), (c + half - .07, c + half, y0, spring),
                           (c - half, c + half, y0, y0 + .08),
                           (c - half, c + half, spring - .06, spring + .05),
                           (c - .045, c + .045, y0, spring + half - .02),
                           (c - half, c + half, y0 + (spring - y0) * .5 - .025, y0 + (spring - y0) * .5 + .025)):
            f.block(m, FRAME, a, b, u, v, o, -.13)
        band(m, f, c, spring, half - .075, half - .002, o, -.13, FRAME)
        f.block(m, TIN, c - half - .06, c + half + .06, y0 - .03, y0 + .025, -.2, .12)
    return arch(f, c, half, y0, spring, 'glass__2a3238', deep)


def wall(m, f, mat, s0, s1, y0, y1, holes=(), o=0.0, edge=None):
    """A plastered wall; the light model gets round heads of six pieces, the kit would draw pointed ones."""
    holes = list(holes)
    for h in () if m.full else [h for h in holes if h.arch]:
        curve = [(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y), *h.top(steps=6)]
        m.face(shade(mat, .6) if h.back == 'open' else h.back, [f.p(s, y - f.y, o + .04) for s, y in curve], f.f.out)
        holes.remove(h)
    plane(m, f, mat, s0, s1, y0, y1, o, holes, edge)
