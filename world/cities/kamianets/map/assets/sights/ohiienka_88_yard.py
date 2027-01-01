"""Round the house at Ohiienka street 88: steps of the door, gas pipes, flue, things on the left flank, the garden."""
import math

from ohiienka_88_parts import BOARD, SHEET, WHITE, plate
from sight_kit import UP, bush, lathe, shade, sprout

STONES = ('limestone_slab__b5af9c', 'limestone_slab__a39c89', 'limestone_slab__c0baa8')
STEP, STEP_DARK = 'stone_plinth__857f72', 'stone_plinth__777164'
GAS, ZINC, RUST = 'metal_painted__c9a642', 'metal_painted__b4b8ba', 'metal_painted__6a4a3c'
POST, MESH = 'stone_plinth__9a978f', 'metal_painted__7c7a75'
VINE = ('plain__7f9a3e', 'plain__66852f', 'plain__93a94a')
FENCE = 13.7                                         # metres before the front
POSTS = ((-10.4, -8.2, -3.11, .5), (2.6, 5.8, 9.0))  # along it, a gate between the two runs


def rubble(m, f, half, zero, holes, grade):
    """Flat stones of uneven courses in the recess, up to the gas pipe; `holes`: (s0, s1, y0, y1) above `zero`."""
    y, k, low = zero + 2.68, 0, min(grade(*f.at(s)) for s in (-half, half)) - .1
    while m.full and y > low:
        high = (.11, .16, .09, .19, .13, .1, .17)[k % 7]
        cuts = sorted((a, b) for a, b, y0, y1 in holes if y - high < zero + y1 and y > zero + y0)
        edges = [-half] + [s for cut in cuts for s in cut] + [half]
        for a, b in zip(edges[::2], edges[1::2]):
            n = 0
            while b - a > .05:
                wide = .2 + .5 * ((k * 7 + n * 5) * .618 % 1)
                end = b if b - a - wide < .15 else a + wide
                drop = .02 * ((k + n * 3) % 3)
                plate(m, f, STONES[(k * 5 + n * 3) % 4 % 3], a + .008, end - .01, y - high + .014, y - .006 - drop, 0,
                      .014 + .01 * ((k + n) % 3))
                a, n = end, n + 1
        y, k = y - high, k + 1


def front_things(m, f, zero, half, back):
    """Two porcelain insulators between the left windows, a cable down the corner, a grey box beside the door."""
    if not m.full:
        return
    for s in (-4.86, -4.5):
        plate(m, f, WHITE, s - .03, s + .03, zero + 2.72, zero + 2.82, 0, .08)
    s = -half + .69
    plate(m, f, 'plain__6b5f50', s - .006, s + .006, zero - 1.9, zero + 2.8, 0, .037)
    plate(m, f, 'plain__9a9a96', -.97, -.78, zero + 2.32, zero + 2.56, -back, -back + .12)


def steps(m, f, top, grade, back):
    """A half-round landing of worn slabs and the steps round it, down to the grass; a bent pipe for a handrail."""
    foot = min(grade(*f.at(s, 1.3)) for s in (-1, 0, 1))
    count = max(2, round((top - foot) / .185))
    rise, sides = (top - foot) / count, 12 if m.full else 4
    for k in range(count):
        across, out, y = 1.08 + .11 * k, .95 + .27 * k, top - rise * k
        turn = [math.pi * j / sides for j in range(sides + 1)]
        row = [(across * math.cos(a), -back + .02 + out * math.sin(a)) for a in turn]
        mat = STEP if k % 2 == 0 else STEP_DARK
        m.lid(mat, [f.at(s, o) for s, o in row], y)
        for j, ((s0, o0), (s1, o1)) in enumerate(zip(row, row[1:])):
            a = math.pi * (j + .5) / sides
            out3 = tuple(f.d[i] * math.cos(a) + f.n[i] * math.sin(a) for i in (0, 1))
            low = y - rise - .1 if k < count - 1 else foot - .8
            m.face(shade(mat, .9 + .06 * (j % 3)), [f.p(s0, low, o0), f.p(s1, low, o1), f.p(s1, y, o1), f.p(s0, y, o0)],
                   (out3[0], 0, out3[1]))
    far = -back + .95 + .27 * count
    m.deck(1.0, (*f.at(0, far), foot), (*f.at(0, -back + .95), top), (*f.at(0, -back + .05), top))
    if m.full:
        m.beam(RUST, f.p(-1.08, top - .5, -.45), f.p(-.98, top + .62, -.5), .05)
        m.beam(RUST, f.p(-.98, top + .6, -.5), f.p(-.86, top + .72, -.85), .05)


def flue(m, c, y0, y1):
    """A tin pipe with a hat on the eave."""
    high = y1 - y0
    lathe(m, 'metal_painted__c9cccd', c, y0,
          [(.085, 0), (.085, high - .14), (.07, high - .1), (.17, high - .08), (.02, high)], 8)


def aerial(m, c, d, y0, y1):
    """A mast with a boom along `d` and five short rods across it."""
    (x, z), mat = c, 'metal_painted__5b5c5c'
    m.beam(mat, (x, y0, z), (x, y1, z), .035)
    m.beam(mat, (x - .35 * d[0], y1 - .06, z - .35 * d[1]), (x + .95 * d[0], y1 - .06, z + .95 * d[1]), .02)
    for k in range(5):
        cx, cz = (v + (-.3 + .29 * k) * w for v, w in zip(c, d))
        m.beam(mat, (cx - .2 * d[1], y1 - .04, cz + .2 * d[0]), (cx + .2 * d[1], y1 - .04, cz - .2 * d[0]), .015)


def gas(m, east, south, zero, half, wing, back):
    """The yellow pipes: two under the windows of the left wing, one over the door and down beside the windows."""
    if not m.full:
        return
    pipe = lambda f, *pts: [m.beam(GAS, f.p(s0, zero + y0, o0), f.p(s1, zero + y1, o1), .035)
                            for (s0, y0, o0), (s1, y1, o1) in zip(pts, pts[1:])]
    for y in (.27, .36):
        pipe(east, (-half - .09, y, .09), (-wing + .09, y, .09))
        pipe(east, (-wing + .09, y, .09), (-wing + .09, y, -back + .09))
    pipe(east, (-wing + .09, .3, -back + .06), (-1.01, .3, -back + .06), (-1.01, 2.64, -back + .06))
    o = -back + .12
    pipe(east, (-wing + .05, .3, o), (-wing + .05, 2.66, o), (wing - .1, 2.66, o), (wing - .1, .27, o),
         (wing - .1, .27, .09), (half, .27, .09))
    side = south.length / 2
    pipe(south, (side + .09, .36, .09), (side - 1.0, .36, .09), (side - 1.0, -.5, .09))


def side_things(m, f, zero):
    """On the left flank: the dish between the corner and the first window, a tall zinc flue at the far end."""
    half = f.length / 2
    s, o = half - 9.75, .44                          # a zinc flue: out of the plinth, up past the eave, with a branch
    lathe(m, ZINC, f.at(s, o), zero - 1.0, [(.1, 0), (.1, 5.3), (.02, 5.32)], 8)
    if not m.full:
        return
    m.beam(ZINC, f.p(s, zero - .92, 0), f.p(s, zero - .92, o), .17)
    m.beam(ZINC, f.p(s, zero + 1.9, o), f.p(s - .7, zero + 1.9, o + .1), .13)
    lathe(m, ZINC, f.at(s - .7, o + .1), zero + 1.8, [(.08, 0), (.08, 2.4), (.02, 2.42)], 8)
    hub, n = f.p(half - 1.3, zero + 1.2, .32), (-.12, .2, .95)
    size = math.sqrt(sum(v * v for v in n))
    n = [v / size for v in n]
    u = (n[2] / math.hypot(n[0], n[2]), 0, -n[0] / math.hypot(n[0], n[2]))
    v = (n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0])
    at = lambda r, a, d: tuple(hub[k] + (u[k] * math.cos(a) + v[k] * math.sin(a)) * r + n[k] * d for k in range(3))
    for k in range(14):
        a, b = math.tau * k / 14, math.tau * (k + 1) / 14
        for sign in (1, -1):
            m.face('plain__d5d6d4', [at(.02, a, -.0), at(.37, a, .1), at(.37, b, .1)], tuple(sign * c for c in n))
    m.beam(ZINC, f.p(half - .85, zero + 1.2, 0), hub, .05)
    m.beam(ZINC, at(.35, -math.pi / 2, .08), at(0, 0, .5), .025)
    m.beam('plain__3a3a3a', at(0, 0, .46), at(0, 0, .56), .07)


def hatch(m, f, zero, grade):
    """The way down to the cellar at the left corner: a low boarded box, a canopy of boards and brown sheets on posts
    over it; the yellow gas cabinets on the wall between them."""
    half = f.length / 2
    s0, s1, wide = half - 2.9, half - .95, 1.25
    low = min(grade(*f.at(s, wide)) for s in (s0, s1)) - .8
    top, edge, lid = zero - .12, zero - .42, zero - 1.05
    f.block(m, 'wood_planks__6e5a48', s0, s1, low, lid, 0, wide)
    for s in (s0, s1 - .08):
        f.block(m, BOARD, s, s + .08, lid, edge, wide - .1, wide - .02)
    a, b, o = s0 - .15, s1 + .15, wide + .22
    low_edge = top + (edge - top) / wide * o
    sheet = [f.p(a, top, 0), f.p(b, top, 0), f.p(b, low_edge, o), f.p(a, low_edge, o)]
    m.face('wood_planks__857b6d', sheet, UP)
    m.face(BOARD, [(x, y - .05, z) for x, y, z in sheet], (0, -1, 0))
    for p, q, away in ((sheet[1], sheet[2], 1), (sheet[3], sheet[0], -1)):
        m.face(SHEET, [p, q, (q[0], q[1] - .05, q[2]), (p[0], p[1] - .05, p[2])], (f.d[0] * away, 0, f.d[1] * away))
    m.solid(f.at(s0, wide / 2), f.at(s1, wide / 2), wide / 2, low, top)
    m.beam(SHEET, sheet[2], sheet[3], .07)
    if not m.full:
        return
    slope = lambda o: top + (edge - top) / wide * o
    m.face(SHEET, [f.p(s, slope(o) + .02, o) for s, o in ((s1 - .9, .05), (b, .05), (b, .75), (s1 - .7, .6))], UP)
    low, leaning = slope(.3) + .01, ((s1 - .8, 0, .3), (s1 - .1, 0, .3), (s1 - .1, 1, .04), (s1 - .7, .85, .04))
    for sign in (1, -1):                             # a sheet left leaning on the wall
        m.face(SHEET, [f.p(s, low + (top + .4 - low) * up, o) for s, up, o in leaning], tuple(sign * v for v in f.out))
    f.block(m, GAS, half - 2.5, half - 2.2, zero - .62, zero - .3, .04, .22)
    f.block(m, GAS, half - .62, half - .2, zero - .75, zero - .2, .02, .26)
    f.block(m, 'metal_painted__a98a34', half - .58, half - .24, zero - .71, zero - .24, .26, .28)


def garden(m, f, grade):
    """Bushes before the house, the mesh fence by the street with a gate left open, the old pole on a concrete foot."""
    for s, o, high in ((-2.9, 2.6, 2.1), (-1.9, 6.6, 3.9), (3.5, 4.4, 3.6), (5.7, 2.9, 2.2), (7.0, 7.6, 3.0),
                       (-8.6, 3.4, 3.2)):
        bush(m, f.at(s, o), high)
    for spots in POSTS:
        for s in spots:
            c, y = f.at(s, FENCE), grade(*f.at(s, FENCE))
            if s < -8:
                m.box(POST, c, f.d, .08, .08, y - .6, y + 1.87)
            else:
                lathe(m, POST, c, y - .6, [(.065, 0), (.065, 2.46), (.05, 2.46)], 8)
        for a, b in zip(spots, spots[1:]):
            net(m, f, a, b, grade)
            ya, yb = (grade(*f.at(s, FENCE)) for s in (a, b))
            m.solid(f.at(a, FENCE), f.at(b, FENCE), .26, min(ya, yb) - .3, max(ya, yb) + 1.6)
    for k in range(26 if m.full else 0):              # a vine on the mesh
        c = f.at(-5.6 + .2 * k, FENCE - .06 + .12 * (k % 2))
        sprout(m, VINE[k % 3], c, grade(*c) + .15 + 1.1 * (k * .618 % 1), .17, .2, 4, k)
    c = f.at(-10.72, 13.2)
    y = grade(*c)
    lathe(m, 'wood_raw__77706a', c, y + .25, [(.14, 0), (.12, 4), (.1, 7.6), (.02, 7.64)], 9)
    m.box('stone_plinth__aaa69c', f.at(-10.72, 13.46), f.d, .11, .1, y - .8, y + 1.75)
    if m.full:
        for h in (.6, 1.45):
            m.box('metal_painted__3c3a39', f.at(-10.72, 13.33), f.d, .16, .27, y + h, y + h + .07, bottom=True)
    m.round_solid(c, .3, y - .5, y + 3)


def net(m, f, s0, s1, grade):
    """Mesh of wire between two posts, hung on a rod; only the rod is left from afar."""
    y = lambda s: grade(*f.at(s, FENCE))
    rod = lambda s: y(s) + 1.55
    m.beam(RUST, f.p(s0, rod(s0), FENCE), f.p(s1, rod(s1), FENCE), .025)
    if not m.full:
        return
    step, high, half = .17, 1.47, .005
    for lean in (-1, 1):
        for k in range(math.ceil((s1 - s0 + high) / step)):
            a = s0 + k * step if lean < 0 else s0 - high + k * step
            lo, hi = (max(s0, a - high), min(s1, a)) if lean < 0 else (max(s0, a), min(s1, a + high))
            if hi - lo < .03:
                continue
            p, q = ((s, y(s) + .06 + abs(s - a)) for s in (lo, hi))
            for sign in (1, -1):
                away = tuple(sign * v for v in f.out)
                m.face(MESH, [f.p(p[0] - half, p[1], FENCE), f.p(p[0] + half, p[1], FENCE),
                              f.p(q[0] + half, q[1], FENCE), f.p(q[0] - half, q[1], FENCE)], away)
