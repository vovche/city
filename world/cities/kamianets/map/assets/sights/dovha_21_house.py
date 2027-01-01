"""The house behind the gateway of Dovha street 21: walls, the broken hipped roof, the dormer and the porch under it."""
import math

from dovha_21_parts import BRICK, BRICKS, chance, rough, show_bricks, side, window
from sight_kit import DOWN, Frame, Hole, shade

EAVE, BREAK, RIDGE = 41.72, 44.0, 44.52                     # heights of the edges of the roof
OVER, INSET = .42, 2.35                                     # the eaves over the walls; the break from the walls
SLATE, FASCIA = 'roof_slate__565452', 'wood_planks__5a453c'
BEIGE, PALE, STONE = 'plaster_worn__cdbd9d', 'plaster_worn__d5d7d6', 'stone_rubble__a3a79f'
PINK, ORANGE = 'stone_plinth__c4707c', 'plaster_worn__b9614c'
BROWN, WHITE, GLASS = 'wood_planks__7d4224', 'wood_planks__d9d6cd', 'glass__2a343c'
DORMER, HALF = 8.8, 1.35                                    # from the street, half its width


def house(m, ring, grade, foot):
    north, west, south, east = sides(ring)
    low = min(grade(*p) for p in ring) - .9
    street_wall(m, west, grade, foot)
    plain_wall(m, north, grade, low, (2.0, 5.2, 13.6, 16.1), (2.0, 5.2))
    plain_wall(m, south, grade, low, (2.0, 5.0, 8.4, 11.8, 15.2), (8.4, 11.8, 15.2))
    plain_wall(m, east, grade, low, (2.2, 5.5), (2.2, 5.5))
    roof(m, ring, west, north)
    dormer(m, north)
    porch(m, north, grade)
    chimney(m, north)
    for f in (north, west, south, east):
        m.solid(f.at(-f.length / 2, -.3), f.at(f.length / 2, -.3), .3, low, EAVE)


def sides(ring):
    """Frames of the four walls: to the yard, to the street, to the south, down the slope."""
    n, e = min(ring, key=lambda p: p[1]), max(ring, key=lambda p: p[0])
    s, w = max(ring, key=lambda p: p[1]), min(ring, key=lambda p: p[0])
    return Frame(e, n), Frame(n, w), Frame(w, s), Frame(s, e)


def street_wall(m, f, grade, foot):
    """Rubble under patched brick for 3.95 m, then blocks of red-pink stone under plaster."""
    low = min(grade(*f.a), grade(*f.b)) - .9
    a, b, cut, out = side(f, 0), side(f, f.length), side(f, 3.95), .08
    rough(m, f, a, cut, low, foot, -.3, 0, STONE, 41, mortar=True)
    wide = side(f, 2.35)
    hole = Hole(wide - (a + cut) / 2, 40.05, 2.75, 1.2, back=GLASS, deep=.2)
    m.panel(BRICK, f.at(a, out), f.at(cut, out), foot, EAVE, [hole], u0=(a + cut) / 2)
    show_bricks(m, f, a, cut, foot, EAVE - .1, out, 43, [(wide - 1.45, wide + 1.45, 39.95, 41.3)])
    m.lid(shade(BRICK, .6), [f.at(s, o) for s, o in ((a, -.1), (cut, -.1), (cut, out), (a, out))], foot, DOWN)
    for s, sign in ((a, -1), (cut, 1)):
        m.face(BRICK, [f.p(s, foot, -.1), f.p(s, foot, out), f.p(s, EAVE, out), f.p(s, EAVE, -.1)],
               (f.d[0] * sign, 0, f.d[1] * sign))
    window(m, f, wide, 40.05, 2.75, 1.2, BROWN, None, 2, .2, out)
    second = side(f, 6.25)
    m.panel(PALE, f.at(cut), f.at(b), low, EAVE, [Hole(second - (cut + b) / 2, 40.05, 1.35, 1.2, back=GLASS, deep=.16)])
    window(m, f, second, 40.05, 1.35, 1.2, BROWN, PINK, 2)
    if not m.full:
        f.block(m, PINK, cut, b, low, foot + .08, -.05, .06)
        return
    pink_blocks(m, f, cut, b, low, foot)
    for k in range(33):                                    # a ragged edge of new brick beside the plaster
        y = foot + .56 + .083 * k
        if y < EAVE - .1:
            f.block(m, BRICKS[4 * (k % 3 == 0)], cut + .004, cut + .3 + .22 * chance(k, 3), y, y + .07, -.02, .03)


def pink_blocks(m, f, s0, s1, low, foot):
    """Courses of split blocks 0.62 by 0.46 m with open joints, one more at the edge of the old wall."""
    f.block(m, shade(PINK, .62), s0, s1, low, foot + .02, -.05, .03)
    top, j = foot + .5, 0
    while top > low + .5:
        s, k = s0, 0
        while s < s1 - .02:
            w = min(.62 if j % 2 or k else .36, s1 - s)
            if j or not k:
                w = .62 if not j else w
                f.block(m, shade(PINK, .82 + .3 * chance(j, k)), s + .008, s + w - .008, top - .452, top, -.02,
                        .06 + .035 * chance(j, k, 2))
            s, k = s + w, k + 1
        top, j = top - .464, j + 1


def plain_wall(m, f, grade, low, windows, lower):
    """Beige plaster on a rubble foot; a lower row of windows where the slope leaves room for it."""
    ground = lambda s: grade(*f.at(s, .3))
    holes, dress = [], []
    for d in windows:
        s = side(f, d)
        holes.append(Hole(s, 39.75, 1.15, 1.4, back=GLASS, deep=.16))
        dress.append((s, 39.75, 1.15, 1.4))
    for y, w, h in ((36.95, 1.0, 1.15), (34.3, .9, .8)):
        for s in (side(f, d) for d in lower):
            if ground(s) < y - .5:
                holes.append(Hole(s, y, w, h, back=GLASS, deep=.16))
                dress.append((s, y, w, h))
    m.panel(BEIGE, f.a, f.b, low, EAVE, holes)
    for box in dress:
        window(m, f, *box, WHITE)
    count = 6 if m.full else 2                             # the rubble foot follows the ground in steps
    for k in range(count):
        s0, s1 = (-f.length / 2 + f.length * q / count for q in (k, k + 1))
        top = min(max(ground(s0), ground(s1)) + .45, 38.9)
        for s, y, w, _ in dress:
            if s0 - w < s < s1 + w and y < 39:
                top = min(top, y - .12)
        f.block(m, STONE, s0, s1, low, top, -.05, .07)
    if m.full:
        f.block(m, shade(BEIGE, .9), -f.length / 2, f.length / 2, EAVE - .28, EAVE - .12, -.02, .06)


def roof(m, ring, west, north):
    """Four steep slopes to a break near the top, four gentle ones over it; corrugated slate."""
    long, wide = north.length, west.length
    d, n = tuple(-k for k in north.d), tuple(-k for k in north.n)        # from the street down the slope, and south
    at = lambda u, v, y: (north.b[0] + d[0] * u + n[0] * v, y, north.b[1] + d[1] * u + n[1] * v)
    box = lambda g, y: [at(g, g, y), at(long - g, g, y), at(long - g, wide - g, y), at(g, wide - g, y)]
    low, mid = box(-OVER, EAVE - .1), box(INSET, BREAK)
    half = wide / 2 - .01
    a, b = at(half, wide / 2, RIDGE), at(long - half, wide / 2, RIDGE)
    outs = ((-n[0], -n[1]), d, n, (-d[0], -d[1]))
    for k, o in enumerate(outs):
        j = (k + 1) % 4
        m.face(SLATE, [low[k], low[j], mid[j], mid[k]], (o[0], 1, o[1]))
        top = [mid[k], mid[j], *((b, a), (b,), (a, b), (a,))[k]]
        m.face(SLATE, top, (o[0], 2, o[1]))
        drop = lambda p: (p[0], p[1] - .13, p[2])
        m.face(FASCIA, [low[k], low[j], drop(low[j]), drop(low[k])], (o[0], 0, o[1]))
    m.lid(FASCIA, [(p[0], p[2]) for p in low], EAVE - .23, DOWN)
    if not m.full:
        return
    lift = lambda p, h: (p[0], p[1] + h, p[2])
    pale = shade(SLATE, 1.5)
    m.beam(pale, lift(a, .02), lift(b, .02), .22, .06)
    for p, q in ((mid[0], a), (mid[3], a), (mid[1], b), (mid[2], b)):
        m.beam(pale, lift(p, .02), lift(q, .02), .16, .05)
    for p, q in zip(low, mid):
        m.beam(pale, lift(p, .02), lift(q, .02), .16, .05)
    for t in (.33, .66, 1):                                # laps of the sheets
        rows = [tuple(p[k] + (q[k] - p[k]) * t for k in range(3)) for p, q in zip(low, mid)]
        for k, (p, q) in enumerate(zip(rows, rows[1:] + rows[:1])):
            m.beam(shade(SLATE, .85), p, q, .05, .03)
    waves(m, low, mid, outs)


def waves(m, low, mid, outs):
    """Every third wave of the slate as a thin rib up the slope."""
    for k, o in enumerate(outs):
        p, q, r, s = low[k], low[(k + 1) % 4], mid[(k + 1) % 4], mid[k]
        long, run = math.dist(p, q), OVER + INSET
        rise = mid[0][1] - low[0][1]
        for j in range(1, int(long / .4)):
            x = .4 * j
            t = min(1, x / run, (long - x) / run)
            foot = [p[i] + (q[i] - p[i]) * x / long for i in range(3)]
            head = (foot[0] - o[0] * run * t, foot[1] + rise * t, foot[2] - o[1] * run * t)
            e = ((q[0] - p[0]) / long * .045, (q[2] - p[2]) / long * .045)
            peak = lambda c: (c[0] + o[0] * .02, c[1] + .035, c[2] + o[1] * .02)
            for sign in (-1, 1):
                edge = [(c[0] + e[0] * sign, c[1] + .003, c[2] + e[1] * sign) for c in (foot, head)]
                m.face(shade(SLATE, 1.1), [edge[0], edge[1], peak(head), peak(foot)],
                       (e[0] * sign * 9 + o[0], 1, e[1] * sign * 9 + o[1]))


def dormer(m, f):
    """A steep gable over the porch with an eight-sided window; its ridge runs into the break of the roof."""
    c, base, apex, front = f.length / 2 - DORMER, EAVE - .1, 44.2, .3
    y, r = 42.62, .44
    oct_ = [(c + r * math.cos(math.pi * (k + .5) / 4), y + r * math.sin(math.pi * (k + .5) / 4)) for k in range(8)]
    slope = (apex - base) / (HALF + .12)
    tip = base + slope * HALF
    if m.full:
        flat = r * math.cos(math.pi / 8)
        right = [(c, base), (c + HALF, base), (c, tip), (c, y + flat), *[oct_[k] for k in (1, 0, 7, 6)], (c, y - flat)]
        for flip in (1, -1):
            f.shape(m, BEIGE, [(c + (s - c) * flip, h) for s, h in right], .06)
        for p, q in zip(oct_, oct_[1:] + oct_[:1]):
            mid = ((p[0] + q[0]) / 2 - c, (p[1] + q[1]) / 2 - y)
            m.face(PALE, [f.p(*p, .06), f.p(*q, .06), f.p(*q, -.06), f.p(*p, -.06)],
                   (-f.d[0] * mid[0], -mid[1], -f.d[1] * mid[0]))
            grown = [(c + (s - c) * 1.36, y + (h - y) * 1.36) for s, h in (p, q)]
            f.shape(m, shade(PINK, 1 + .1 * (oct_.index(p) % 2)), [p, grown[0], grown[1], q], .095, .06)
        f.shape(m, 'glass__7d92a0', oct_, -.05)
        for s in (-.15, .15):
            f.block(m, FASCIA, c + s - .02, c + s + .02, y - r * .92, y + r * .92, -.05, -.01)
    else:
        f.shape(m, BEIGE, [(c - HALF, base), (c + HALF, base), (c, tip)], .06)
        f.shape(m, PINK, [(c + (s - c) * 1.36, y + (h - y) * 1.36) for s, h in oct_], .08)
        f.shape(m, 'glass__7d92a0', oct_, .1)
    top, back = f.p(c, apex, front), f.p(c, apex, -INSET - .62)
    for sign in (-1, 1):
        corner = f.p(c + sign * (HALF + .12), base, front)
        heel = f.p(c + sign * (HALF + .12), base, -OVER * .0)
        out = (f.d[0] * sign * slope, 1, f.d[1] * sign * slope)
        m.face(SLATE, [corner, top, back, heel], out)
        m.face(FASCIA, [(p[0], p[1] - .05, p[2]) for p in (corner, top, back, heel)], tuple(-k for k in out))
        if m.full:
            m.beam(FASCIA, (corner[0], corner[1] - .04, corner[2]), (top[0], top[1] - .04, top[2]), .05, .17)
    if m.full:
        m.beam('metal_painted__8f979b', (top[0], top[1] + .02, top[2]), (back[0], back[1] + .02, back[2]), .2, .04)


def porch(m, f, grade):
    """A lean-to under the dormer: slate, red plaster, wooden bars; its lower storey is a guess."""
    c, half, deep = f.length / 2 - DORMER, 1.95, 1.75
    s0, s1, floor = c - half, c + half, 39.0
    a, b = f.at(s0, deep), f.at(s1, deep)
    front = Frame(a, b)
    low = min(grade(*p) for p in (a, b)) - .8
    door = max(grade(*front.at(s, .3)) for s in (-1.2, -.2)) + .1
    top = 40.8
    holes = [Hole(-.7, door, .95, 2.05, back='wood_planks__6b3d28', deep=.12),
             Hole(0, floor + .55, 3.2, 1.05, back=GLASS, deep=.2)]
    m.panel(ORANGE, a, b, low, top, holes)
    for p, q in ((f.at(s0), a), (b, f.at(s1))):
        m.panel(ORANGE, p, q, low, top)
        g = Frame(p, q)
        h = g.length / 2
        high = (1, 0) if p == f.at(s0) else (0, 1)
        m.face(ORANGE, [g.p(-h, top), g.p(h, top), g.p(h, top + .62 * high[1]), g.p(-h, top + .62 * high[0])], g.out)
        m.solid(p, q, .26, low, top)
    m.solid(front.at(-half, -.26), front.at(half, -.26), .26, low, top)
    e = .3
    upper = [f.p(s0 - e, top + .7, .07), f.p(s1 + e, top + .7, .07)]
    lower = [f.p(s1 + e, top - .04, deep + e), f.p(s0 - e, top - .04, deep + e)]
    m.face(SLATE, upper + lower, (f.out[0], 2, f.out[2]))
    m.face(FASCIA, [(p[0], p[1] - .06, p[2]) for p in upper + lower], (-f.out[0], -2, -f.out[2]))
    if not m.full:
        return
    m.beam(FASCIA, lower[1], lower[0], .05, .13)
    for p, q in zip(upper, lower[::-1]):
        m.beam(FASCIA, (p[0], p[1] - .02, p[2]), (q[0], q[1] - .02, q[2]), .05, .12)
    for k in range(1, 11):
        ends = (upper[0], upper[1]), (lower[1], lower[0])
        p, q = ([x[i] + (y[i] - x[i]) * k / 11 for i in range(3)] for x, y in ends)
        m.beam(shade(SLATE, 1.1), (p[0], p[1] + .005, p[2]), (q[0], q[1] + .005, q[2]), .07, .03)
    for k in range(17):                                    # upright bars before the glass
        s = -1.55 + 3.1 * k / 16
        front.block(m, BROWN, s - .035, s + .035, floor + .55, floor + 1.6, -.12, -.06)
    front.block(m, BROWN, -1.68, 1.68, floor + .45, floor + .56, -.1, .06)
    front.block(m, STONE, -1.35, -.05, low, door - .02, -.05, .7)


def chimney(m, f):
    """A pipe of pale blocks with a tin hood on the slope east of the dormer."""
    c = f.at(f.length / 2 - 12.0, -.75)
    y = EAVE - .1 + (BREAK - EAVE + .1) * (OVER + .75) / (OVER + INSET)
    m.box('plaster_worn__aaa79f', c, f.d, .14, .14, y - .4, y + 1.95)
    if m.full:
        for k in range(5):
            m.box('plaster_worn__8f8c85', c, f.d, .147, .147, y + .15 + .36 * k, y + .17 + .36 * k, bottom=True)
        for o in (-.12, .12):
            for s in (-.12, .12):
                p = (c[0] + f.d[0] * s + f.n[0] * o, c[1] + f.d[1] * s + f.n[1] * o)
                m.beam('metal_painted__6d6d6b', (p[0], y + 1.9, p[1]), (p[0], y + 2.12, p[1]), .025)
        for sign in (-1, 1):
            q = [(c[0] + f.d[0] * s + f.n[0] * o, h, c[1] + f.d[1] * s + f.n[1] * o)
                 for s, o, h in ((-.2, 0, y + 2.25), (.2, 0, y + 2.25), (.2, .24 * sign, y + 2.1),
                                 (-.2, .24 * sign, y + 2.1))]
            m.face('metal_painted__6d6d6b', q, (f.n[0] * sign, 2, f.n[1] * sign))
            m.face('metal_painted__6d6d6b', q, (-f.n[0] * sign, -2, -f.n[1] * sign))
