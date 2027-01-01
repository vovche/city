"""Parts of the house at Trynitarska street 6: corrugated slate laid in rows, windows, rails, painted corners."""
import math

from sight_kit import shade

CREAM, WHITE = 'plaster_worn__ddd0b2', 'plaster_worn__dfe0e2'
CONCRETE, IRON = 'plaster_worn__b7b2a6', 'metal_painted__3b2f2b'
GLASS, FRAME = 'glass__2f383d', 'wood_planks__d9d5c6'
SLATE = 'roof_slate__8b8179', 'roof_slate__7d736c', 'roof_slate__968e86'
WAVE, SWELL, ROW = .19, .022, 1.62                          # corrugations of the slate, the length of its sheets


def chance(*key):
    """A steady number from 0 to 1."""
    return math.sin(sum((k + 1.3) * w for k, w in zip(key, (127.1, 311.7, 74.7)))) * 43758.5453 % 1


def slate(m, corner, along, down, mats=SLATE):
    """Corrugated sheets between three points: the upper corner, the other end of the upper edge, the lower corner.

    Every row lies over the next one; some sheets are of another age."""
    long, fall = math.dist(corner, along), math.dist(corner, down)
    u, v = ([(q - p) / d for p, q in zip(corner, end)] for end, d in ((along, long), (down, fall)))
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    n = n if n[1] > 0 else tuple(-k for k in n)
    at = lambda a, b, lift: tuple(corner[k] + u[k] * a + v[k] * b + n[k] * lift for k in range(3))
    if not m.full:
        for lift, sign in ((0, 1), (-.05, -1)):
            m.face(mats[0], [at(0, 0, lift), at(long, 0, lift), at(long, fall, lift), at(0, fall, lift)],
                   tuple(sign * k for k in n))
        for a, b, c, d, out, sign in ((0, 0, 0, fall, u, -1), (long, 0, long, fall, u, 1), (0, 0, long, 0, v, -1),
                                      (0, fall, long, fall, v, 1)):
            m.face(mats[0], [at(a, b, 0), at(c, d, 0), at(c, d, -.05), at(a, b, -.05)], tuple(sign * k for k in out))
        return
    rows, waves = max(1, round(fall / ROW)), max(2, round(long / WAVE) * 2)
    for r in range(rows):
        b0, b1 = fall * r / rows, min(fall, fall * (r + 1) / rows + .06)
        for k in range(waves):
            a0, a1 = long * k / waves, long * (k + 1) / waves
            h0, h1 = ((SWELL if q % 2 else -SWELL) for q in (k, k + 1))
            mat = mats[(0, 0, 0, 1, 0, 2)[int(chance(r, k // 12, long) * 6)] % len(mats)]
            for sink, sign in ((0, 1), (-.014, -1)):
                pts = [at(a0, b0, h0 + sink), at(a1, b0, h1 + sink), at(a1, b1, h1 + sink + .03),
                       at(a0, b1, h0 + sink + .03)]
                m.face(mat, pts, tuple(sign * q for q in n))
            low = [at(a, b1, h + s) for a, h, s in ((a0, h0, .03), (a1, h1, .03), (a1, h1, .016), (a0, h0, .016))]
            m.face(mat, low, v)
            for a, h, edge, sign in ((a0, h0, k == 0, -1), (a1, h1, k == waves - 1, 1)):
                if edge:
                    side = [at(a, b, h + s) for b, s in ((b0, 0), (b1, .03), (b1, .016), (b0, -.014))]
                    m.face(mat, side, tuple(sign * q for q in u))


def window(m, f, c, y0, y1, half, mat=FRAME, deep=.2, trim=CREAM, bars=True):
    """A sunk window: frame, post, crossbar, a thin border on the plaster and a sill; returns its opening."""
    s0, s1, t = c - half, c + half, .06
    if m.full:
        bar = lambda a, b, u, v, near: f.block(m, mat, a, b, u, v, -deep + .012, -deep + near)
        for a, b, u, v in ((s0, s0 + t, y0, y1), (s1 - t, s1, y0, y1), (s0 + t, s1 - t, y0, y0 + t),
                           (s0 + t, s1 - t, y1 - t, y1)):
            bar(a, b, u, v, .08)
        bar(c - .04, c + .04, y0 + t, y1 - t, .07)
        level = y0 + (y1 - y0) * .64
        for a, b in ((s0 + t, c - .04), (c + .04, s1 - t)) if bars else ():
            bar(a, b, level - .035, level + .035, .065)
            bar(a, b, level + (y1 - level) * .5 - .015, level + (y1 - level) * .5 + .015, .05)
        f.block(m, 'stone_plinth__8f897c', s0 - .06, s1 + .06, y0 - .07, y0 + .015, -deep + .02, .07)
        for a, b, u, v in ((s0 - .16, s0 - .11, y0 - .16, y1 + .16), (s1 + .11, s1 + .16, y0 - .16, y1 + .16),
                           (s0 - .11, s1 + .11, y1 + .11, y1 + .16),
                           (s0 - .11, s1 + .11, y0 - .16, y0 - .11)) if trim else ():
            f.block(m, trim, a, b, u, v, -.02, .022)
    return f.hole(s0, s1, y0, y1, GLASS, deep)


def rail(m, f, s0, s1, o, high=1.0, gap=1.15, floor=0.0):
    """Thin iron posts on the edge of the terrace and one bar on their heads."""
    count = max(1, round((s1 - s0) / gap))
    f.tube(m, IRON, [(s0, floor + high, o), (s1, floor + high, o)], .05)
    for k in range(count + 1):
        s = s0 + (s1 - s0) * k / count
        f.block(m, IRON, s - .018, s + .018, floor - .1, floor + high, o - .018, o + .018)


def flaked(m, f, s0, s1, y0, y1, o, mat, count, key):
    """Small ragged scraps of bare plaster where the paint of a corner strip came off, most of them low down."""
    for k in range(count if m.full else 0):
        c, r = s0 + .04 + (s1 - s0 - .08) * chance(k, key, 1), .025 + .055 * chance(k, key, 2) ** 2
        y, points = y0 + (y1 - y0) * ((k + .5) / count) ** 1.6, []
        for q in range(9):
            a, big = math.tau * q / 9, r * (.55 + .8 * chance(k, q, key))
            points.append((min(max(c + big * math.cos(a), s0 + .01), s1 - .01), y + 1.5 * big * math.sin(a)))
        f.shape(m, mat, points, o)


def flue(m, p, y, high, wide=.13, mat='metal_painted__c2c1bb'):
    """A tin flue with a cone over it."""
    if m.full:
        m.beam(mat, (p[0], y - .4, p[1]), (p[0], y + high, p[1]), wide)
        m.box(shade(mat, .8), p, (1, 0), wide, wide, y + high + .08, y + high + .12, bottom=True)
        m.beam(mat, (p[0], y + high, p[1]), (p[0], y + high + .09, p[1]), .03)
