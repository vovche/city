"""Roof and small parts of the Casemate tower: cone, saddle, valleys, eyebrows, dormer, chimney, lantern, year.

Plan coordinates: u runs along the drive from the east corner of the guardroom, v goes from the drive into the
building, metres; at(u, v) gives the map.
"""
import math

from castle_parts import ball, cone
from sight_kit import DOWN, UP, Frame, Hole, annulus, circle, lathe, ring
from sky import pole, sky

CORNER, ALONG, INTO = (-170.17, 382.79), (-0.881, -0.474), (-0.474, 0.881)
CU, CV, R, OUT = 6.5, 8.3, 6.5, 0.4                          # rotunda: centre, radius, overhang of the eaves
EAVE = 59.1
ROOF = EAVE + 0.12
STONE, PALE = 'stone_rubble__9a9282', 'stone_rubble__a59d8c'
SHINGLE, TIN = 'wood_shingle__6d6862', 'roof_tin__8a6a50'
TIMBER, OLD, BOARDS = 'wood_raw__8a4a2c', 'wood_raw__5b4838', 'wood_planks__a8703e'
BRICK, IRON, DARK = 'brick_old__97503c', 'metal_painted__26262a', 'plain__15130f'
CONE = ((1.0, 0.0), (0.82, 0.135), (0.64, 0.31), (0.48, 0.5), (0.33, 0.7), (0.2, 0.88), (0.13, 1.0))
CONE_RISE = 5.9
# Guardroom roof: height, line of the ridge, its ends, the rear eave line, the two side eaves.
RISE, RIDGE_V, RIDGE_U, REAR, SIDES = 4.6, 3.1, (3.5, 8.9), 7.2, (-0.4, 13.4)
SWEEP = ((0.0, 0.0), (0.25, 0.165), (0.5, 0.37), (0.75, 0.66), (1.0, 1.0))    # way from eave to ridge, share of RISE
FORK, SADDLE = 0.5, 4.4                                      # where the two valleys meet, ridge of the saddle


def at(u, v):
    return CORNER[0] + ALONG[0] * u + INTO[0] * v, CORNER[1] + ALONG[1] * u + INTO[1] * v


def spot(u, v, y):
    x, z = at(u, v)
    return x, y, z


def cone_height(r):
    """Height of the shingles at a distance from the axis."""
    share = r / (R + OUT)
    for (s0, t0), (s1, t1) in zip(CONE, CONE[1:]):
        if share >= s1:
            return ROOF + CONE_RISE * (t0 + (t1 - t0) * (s0 - share) / (s0 - s1))
    return ROOF + CONE_RISE


def cone_radius(y):
    return next(r / 100 for r in range(690, 0, -1) if cone_height(r / 100) >= y)


def slope_height(v):
    """Height of the drive slope of the guardroom."""
    way = (v + OUT) / (RIDGE_V + OUT)
    return ROOF + RISE * next(g0 + (g1 - g0) * (way - t0) / (t1 - t0)
                              for (t0, g0), (t1, g1) in zip(SWEEP, SWEEP[1:]) if way <= t1)


def rear_line(h):
    """The v at which the rear slope of the guardroom is h above the eave."""
    share = h / RISE
    way = next(t0 + (t1 - t0) * (share - g0) / (g1 - g0) for (t0, g0), (t1, g1) in zip(SWEEP, SWEEP[1:]) if share <= g1)
    return REAR + (RIDGE_V - REAR) * way


def roofs(m):
    """The cone, the hipped roof of the guardroom, swept like the cone, and a saddle on either side between them."""
    cone(m, SHINGLE, at(CU, CV), R + OUT, EAVE, CONE_RISE, 40, CONE, math.atan2(ALONG[1], ALONG[0]))
    a, b = ((u, RIDGE_V) for u in RIDGE_U)
    corners = (((SIDES[0], -OUT), a), ((12.3, -OUT), b), ((SIDES[1], REAR), b), ((SIDES[0], REAR), a))
    tiers = [[(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, ROOF + RISE * g) for p, q in corners]
             for t, g in SWEEP]
    for low, high in zip(tiers, tiers[1:]):
        for k, (du, dv) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
            j = (k + 1) % 4
            out = (ALONG[0] * du + INTO[0] * dv, 1.0, ALONG[1] * du + INTO[1] * dv)
            m.face(SHINGLE, [spot(*p) for p in (low[k], low[j], high[j], high[k])], out)
    for side in (-1, 1):
        saddle(m, side)
    if m.full:                                              # ridge boards
        rear = rear_line(SADDLE)
        for p, q in (((*a, ROOF + RISE), (*b, ROOF + RISE)), ((CU, rear, ROOF + SADDLE), (CU, CV - 1.9, ROOF + SADDLE))):
            m.beam(SHINGLE, spot(*p), spot(*q), 0.22, 0.08)


def saddle(m, side):
    """Shingles in level courses between the cone and the rear slope, sheet metal in both valleys, its edges sunk in."""
    steps, rows = 10 if m.full else 4, []
    start, end = rear_line(FORK), CV - cone_radius(ROOF + SADDLE)
    for k in range(steps + 1):
        t = k / steps
        h = FORK + (SADDLE - FORK) * t
        r, v = cone_radius(ROOF + h), start + (end - start) * t
        u = math.sqrt(max(0, r * r - (CV - v) ** 2))
        back, y = rear_line(h), ROOF + h
        lift = 0 if m.full else 0.08                        # the light cone has fewer tiers and stands higher
        near = u - 0.5 * math.sin(math.pi * t)              # keeps the valley straight to the eye
        on = lambda d, y: (u + (near - u) * d, v + (back - v) * d, y)      # along the course, d of its length
        wing = min(0.2 / max(v - back, 0.01), 0.5)
        turn = math.atan2(CV - v, u) - 0.2 / r
        inner = 0.07 - 0.08 * min(1, (v - back) / 0.4)      # flat where the valleys meet
        # On the cone, the valley, on the saddle; on the saddle, the valley, on the rear slope; the shingles.
        rows.append(((r * math.cos(turn), CV - r * math.sin(turn), y - 0.01 + lift), on(0, y + 0.07 + lift), on(wing, y + inner),
                     on(1 - wing, y + inner), on(1, y + 0.07), (near + 0.28, back, y - 0.01),
                     (u, v + 0.05, y), (near, back - 0.05, y)))
    out = (ALONG[0] * side, 1.0, ALONG[1] * side)
    strip = lambda mat, i, j: [m.face(mat, [spot(CU + side * c[0], *c[1:]) for c in tri], out)
                               for p, q in zip(rows, rows[1:]) for tri in ((p[i], p[j], q[j]), (p[i], q[j], q[i]))]
    strip(SHINGLE, 6, 7)
    for i in (0, 1, 3, 4):
        strip(TIN, i, i + 1)
    edge = math.sqrt((R + OUT) ** 2 - (CV - REAR) ** 2)     # the sliver of the eave between the two roofs
    m.face(SHINGLE, [spot(CU + side * u, v, ROOF) for u, v in ((R + OUT, REAR), (R + OUT, CV), (edge - 0.05, REAR))], UP)


def eyebrow(m, side):
    """A half-round louvred window in the cone, side -1 to the south-east, 1 to the north-west."""
    y = ROOF + 2.3
    u = CU + side * (cone_radius(y) - 0.05)
    f = Frame(at(u, CV - side), at(u, CV + side))
    steps = 10 if m.full else 4
    bow = lambda w, h: [(w * math.cos(math.pi * k / steps), y + h * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    outer, inner = bow(0.56, 0.55), bow(0.43, 0.41)
    for (s0, y0), (s1, y1), (a0, b0), (a1, b1) in zip(outer, outer[1:], inner, inner[1:]):
        mid = (s0 + s1) / 2
        out = (f.d[0] * mid, (y0 + y1) / 2 - y, f.d[1] * mid)
        m.face(SHINGLE, [f.p(s0, y0, 0.12), f.p(s1, y1, 0.12), f.p(s1, y1 + 0.1, -1.7), f.p(s0, y0 + 0.1, -1.7)], out)
        m.face(SHINGLE, [f.p(s0, y0, 0.12), f.p(s1, y1, 0.12), f.p(a1, b1, 0.12), f.p(a0, b0, 0.12)], f.out)
        m.face(OLD, [f.p(a0, b0, 0.12), f.p(a1, b1, 0.12), f.p(a1, b1, -0.1), f.p(a0, b0, -0.1)], tuple(-k for k in out))
    f.shape(m, DARK, inner[::-1], -0.06)
    for k in range(3 if m.full else 0):
        h = 0.02 + 0.115 * k
        half = 0.43 * math.sqrt(1 - ((h + 0.05) / 0.41) ** 2) - 0.02
        f.block(m, OLD, -half, half, y + h, y + h + 0.05, -0.05, 0.05)


def dormer(m):
    """The boarded dormer over the drive: a double louvred shutter, a small gable, shingles."""
    f = Frame(at(4.85, 0.6), at(6.55, 0.6))
    low, w, half = slope_height(0.6), 0.85, 0.57
    side, top = low + 1.3, low + 1.95
    f.shape(m, BOARDS, [(-w, low - 0.1), (w, low - 0.1), (w, side), (0, top), (-w, side)], 0)
    for s, out in ((-w, -1), (w, 1)):
        n = tuple(k * out for k in (f.d[0], 0, f.d[1]))
        m.face(BOARDS, [f.p(s, low - 0.1, 0), f.p(s, side, 0), f.p(s, side, -1.45), f.p(s, low - 0.1, -1.45)], n)
        e, drop = s + out * 0.16, 0.11                       # slope with an overhang
        slope = [f.p(e, side - drop, 0.22), f.p(0, top + 0.03, 0.22), f.p(0, top + 0.03, -1.75), f.p(e, side - drop, -1.4)]
        m.face(SHINGLE, slope, (n[0], 1.5, n[2]))
        under = [(p[0], p[1] - 0.08, p[2]) for p in slope]
        m.face(BOARDS, under, (-n[0], -1.5, -n[2]))
        m.face(TIMBER, [slope[0], slope[1], under[1], under[0]], f.out)
        m.face(TIMBER, [slope[0], slope[3], under[3], under[0]], n)
    if not m.full:
        f.shape(m, DARK, [(-half, low + 0.1), (half, low + 0.1), (half, side), (-half, side)], 0.03)
        return
    f.block(m, DARK, -half, half, low + 0.12, side - 0.02, -0.02, 0.012)
    for s in (-half, 0, half):
        f.block(m, BOARDS, s - 0.035, s + 0.035, low + 0.08, side, 0, 0.06)
    for y in (low + 0.08, side - 0.06):
        f.block(m, BOARDS, -half + 0.04, half - 0.04, y, y + 0.06, 0, 0.055)
    for k in range(11):
        y = low + 0.18 + k * 0.088
        f.block(m, BOARDS, -half + 0.035, half - 0.035, y, y + 0.045, 0, 0.04)


def chimney(m):
    """Stone stack out of the drive slope just before the ridge, two courses proud of it, four flues at the top."""
    c, top = at(5.5, RIDGE_V - 0.65), ROOF + RISE + 1.15
    box = lambda mat, u, v, y0, y1: m.box(mat, c, ALONG, u, v, y0, y1, bottom=m.full)
    box(PALE, 0.7, 0.45, ROOF + 1.9, top - 0.02)
    box(PALE, 0.8, 0.55, top - 0.92, top - 0.78)
    box(PALE, 0.8, 0.55, top - 0.42, top - 0.28)
    if m.full:
        for v in (-0.46, 0.46):
            for u in (-0.3, 0.3):
                p = (c[0] + ALONG[0] * u + INTO[0] * v, c[1] + ALONG[1] * u + INTO[1] * v)
                m.box(DARK, p, ALONG, 0.09, 0.012, top - 0.25, top - 0.03)
        box(PALE, 0.73, 0.48, top - 0.02, top + 0.05)


def lantern(m):
    """The stone drum, the brick lantern with eight arched openings, its metal cap and the vane."""
    c, y, n = at(CU, CV), ROOF + CONE_RISE - 0.1, 8
    lathe(m, SHINGLE, c, y, [(1.08, -0.12), (0.92, 0.1), (0.8, 0.12)], 20)
    lathe(m, BRICK, c, y, [(0.84, 0.05), (0.84, 0.27), (0.7, 0.28)], 20)
    lathe(m, PALE, c, y, [(0.8, 0.2), (0.77, 1.25)], 20)
    lathe(m, BRICK, c, y, [(0.77, 1.2), (0.86, 1.3), (0.95, 1.41), (0.95, 1.55), (0.88, 1.63), (0, 1.67)], 20)
    foot, top = y + 1.63, y + 2.45
    outer, inner = circle(c, 0.8, n), circle(c, 0.6, n)
    for k in range(n):
        f = Frame(outer[k], outer[(k + 1) % n])
        opening = Hole(0, foot + 0.14, 0.34, 0.5, 0.17, back='open' if m.full else 'dark', deep=0.18)
        f.wall(m, BRICK, -f.length / 2, f.length / 2, foot, top, 0, [opening])
        if not m.full:
            f.shape(m, DARK, [(-0.17, foot + 0.14), (0.17, foot + 0.14), (0.17, foot + 0.5), (0, foot + 0.64),
                              (-0.17, foot + 0.5)], 0.03)
        else:
            back = Frame(inner[(k + 1) % n], inner[k])
            back.wall(m, BRICK, -back.length / 2, back.length / 2, foot, top, 0,
                      [Hole(0, foot + 0.14, 0.34, 0.5, 0.17, back='open', deep=0.01)])
    ring(m, BRICK, c, [(0.8, top - 0.1), (0.9, top + 0.02), (0.9, top + 0.12)], n, smooth=False)
    annulus(m, IRON, c, 0.02, 1.0, top + 0.12, n, DOWN)
    ring(m, IRON, c, [(1.0, top + 0.12), (0.98, top + 0.16), (0.5, top + 0.55), (0.05, top + 1.0)], n, smooth=False)
    ball(m, IRON, (c[0], top + 1.06, c[1]), 0.11)
    vane(m, c, top + 1.1)


def vane(m, c, y):
    """A forged arrow with a toothed tail on a tall rod."""
    if not m.full:
        m.beam(IRON, (c[0], y, c[1]), (c[0], y + 1.65, c[1]), sky(m, .05))
        return
    pole(m, IRON, c, y, (.8, -.6), 1.65, .05, (.62, .88, 1.05))
    p = lambda s, h: (c[0] + 0.8 * s, y + h, c[1] - 0.6 * s)
    m.beam(IRON, p(-0.45, 1.3), p(0.75, 1.05), 0.035)
    m.beam(IRON, p(0.05, 0.98), p(0.7, 0.86), 0.03)
    for out in ((0.6, 0, 0.8), (-0.6, 0, -0.8)):
        m.face(IRON, [p(-0.62, 1.34), p(-0.42, 1.38), p(-0.45, 1.21)], out)
        for s in (0.1, 0.3, 0.5):
            tooth = ((0, 1.17), (0.15, 1.14), (0.13, 0.95), (0.02, 0.97))
            m.face(IRON, [p(s + e, h - s * 0.2) for e, h in tooth], out)


def year(m, f, s, y):
    """The framed slab with the year 1783 and the dark plate to the left of it."""
    pale = 'stone_plinth__bdb6a4'
    f.block(m, IRON, s - 1.0, s - 0.56, y - 0.31, y + 0.31, -0.02, 0.04)
    f.block(m, pale, s - 0.5, s + 0.5, y - 0.3, y + 0.3, -0.02, 0.03)
    for a, b, c, d in ((-0.5, 0.5, 0.23, 0.3), (-0.5, 0.5, -0.3, -0.23), (-0.5, -0.43, -0.23, 0.23), (0.43, 0.5, -0.23, 0.23)):
        f.block(m, pale, s + a, s + b, y + c, y + d, 0, 0.065)
    strokes = {'1': 'bc', '7': 'abc', '8': 'abcdefg', '3': 'abcdg'}
    lines = {'a': (0, .1, .19, .22), 'b': (.075, .1, .01, .2), 'c': (.075, .1, -.0, .2), 'd': (0, .1, 0, .03),
             'e': (0, .025, 0, .1), 'f': (0, .025, .1, .2), 'g': (0, .1, .095, .125)}
    for k, digit in enumerate('1783'):
        for name in strokes[digit]:
            a, b, c, d = lines[name]
            x = s - 0.29 + 0.15 * k
            f.block(m, 'stone_plinth__8d897d', x + a, x + b, y - 0.11 + c, y - 0.11 + d, 0.02, 0.045)
