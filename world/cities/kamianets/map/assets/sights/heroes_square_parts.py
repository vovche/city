"""Parts of Heroes' Square: the white pedestal with the trident and the inscription, flags, the granite ball, the low dark walls,
lamps with white globes. Sizes were measured by solving the cameras of ten photographs
over the pedestal (6.2 m long, as the tank hull that used to stand on it)."""
import math

from heroes_square_letters import inscription
from sight_kit import DOWN, UP, Frame, annulus, ball, circle, lathe, ring
from sky import drawn, knit, thread

WHITE, CAP = 'plain__fbfbf8', 'plain__f7f7f4'              # fresh white paint: the worn plaster turned grey in the shade
BLACK, POLE, FOOT = 'metal_painted__17191b', 'metal_painted__8f9496', 'metal_painted__4a4b4b'
BLUE, YELLOW = 'plain__2f80b8', 'plain__f0cd1e'
GRANITE, DARK, PALE = 'stone_plinth__696c6e', 'stone_plinth__3c3f42', 'floor_stone_plinth__d2cdc0'
PANELS = ('metal_painted__1c1f22', 'metal_painted__24282b')
BALL, LAMP, POST = 'plain__a8a8a5', 'plain__f1f0ea', 'metal_painted__2a4a4a'
LONG, WIDE, HIGH = 6.2, 3.7, 4.2                        # the body of the pedestal, without its corbels
TOP = -.5                                               # the block with the pole stands nearer to the front

# Half of the state trident, (metres from the middle, metres over its lowest point); traced from photo 15,
# the foot of the middle tine drawn plain, as on the small coat of arms.
OUTER = [(0, 1.8), (.112, 1.66), (.12, 1.43), (.11, 1.13), (.088, .82), (.07, .67), (.09, .65), (.16, .68), (.215, .75),
         (.235, .84), (.21, 1.02), (.187, 1.16), (.208, 1.27), (.285, 1.37), (.44, 1.45), (.54, 1.51), (.545, 1.05),
         (.52, .64), (.52, .46), (.555, .25), (.42, .275), (.245, .262), (.215, .21), (.155, .165), (.075, .15), (0, 0)]
WINDOWS = [[(.44, 1.33), (.345, 1.26), (.295, 1.17), (.29, 1.07), (.31, .95), (.3, .86), (.275, .785), (.35, .77), (.425, .74),
            (.435, 1.02)],
           [(.44, .5), (.415, .435), (.345, .39), (.26, .355), (.455, .345)],
           [(.075, .52), (.15, .53), (.145, .6), (.2, .655), (.285, .645), (.345, .57), (.33, .49), (.27, .445), (.175, .43),
            (.16, .385), (.17, .325), (.13, .265), (.07, .245)]]
SLIT = [(0, 1.55), (.02, 1.42), (.028, 1.0), (.03, .7), (.07, .585)]


def wedge(m, mat, a, b, low, high, half):
    """A straight wall from (x, z) a to b; `low` and `high` are its heights at the two ends."""
    f = Frame(a, b)
    h = f.length / 2
    for o in (half, -half):
        m.face(mat, [f.p(-h, low[0], o), f.p(h, low[1], o), f.p(h, high[1], o), f.p(-h, high[0], o)],
               (f.n[0] * o, 0, f.n[1] * o))
    m.face(mat, [f.p(-h, high[0], -half), f.p(h, high[1], -half), f.p(h, high[1], half), f.p(-h, high[0], half)], UP)
    for s, k in ((-h, 0), (h, 1)):
        m.face(mat, [f.p(s, low[k], -half), f.p(s, low[k], half), f.p(s, high[k], half), f.p(s, high[k], -half)],
               (f.d[0] * s, 0, f.d[1] * s))


def block(m, mat, f, s, y, o):
    """Between two widths, heights and distances; s and o give (from, to) at the foot and at the top."""
    (s0, s1), (t0, t1) = s
    (o0, o1), (q0, q1) = o
    low = [(s0, o0), (s1, o0), (s1, o1), (s0, o1)]
    high = [(t0, q0), (t1, q0), (t1, q1), (t0, q1)]
    mid = f.at((s0 + s1) / 2, (o0 + o1) / 2)
    for k in range(4):
        j = (k + 1) % 4
        pts = [f.p(low[k][0], y[0], low[k][1]), f.p(low[j][0], y[0], low[j][1]), f.p(high[j][0], y[1], high[j][1]),
               f.p(high[k][0], y[1], high[k][1])]
        out = [(pts[0][i] + pts[1][i]) / 2 for i in (0, 2)]
        m.face(mat, pts, (out[0] - mid[0], 0, out[1] - mid[1]))
    m.face(mat, [f.p(a, y[1], b) for a, b in high], UP)
    m.face(mat, [f.p(a, y[0], b) for a, b in low], DOWN)


def fretwork(m, mat, f, loops, y, o, deep):
    """A flat figure with windows, cut into level strips; `loops` are its outlines (s, height)."""
    edges = [(a, b) for loop in loops for a, b in zip(loop, loop[1:] + loop[:1])]
    levels = sorted({round(p[1], 5) for loop in loops for p in loop})
    across = lambda e, h: e[0][0] + (e[1][0] - e[0][0]) * (h - e[0][1]) / (e[1][1] - e[0][1])
    for low, high in zip(levels, levels[1:]):
        mid = (low + high) / 2
        cut = sorted((e for e in edges if min(e[0][1], e[1][1]) < mid < max(e[0][1], e[1][1])), key=lambda e: across(e, mid))
        for left, right in zip(cut[::2], cut[1::2]):
            m.face(mat, [f.p(across(left, low), y + low, o), f.p(across(right, low), y + low, o),
                         f.p(across(right, high), y + high, o), f.p(across(left, high), y + high, o)], f.out)
            for e, k in ((left, -1), (right, 1)) if deep else ():
                s0, s1 = across(e, low), across(e, high)
                m.face(mat, [f.p(s0, y + low, o), f.p(s1, y + high, o), f.p(s1, y + high, o - deep), f.p(s0, y + low, o - deep)],
                       (f.d[0] * k, 0, f.d[1] * k))


def trident(m, f, y, o=.07):
    whole = lambda half: half + [(-s, h) for s, h in reversed(half) if s]
    if not m.full:
        light = [whole(OUTER[:2] + OUTER[3:6:2] + OUTER[8:16:2] + OUTER[16:20] + OUTER[21:23] + OUTER[-1:])]
        light += [q for w in (WINDOWS[0][::2], WINDOWS[2][::3]) for q in (w, [(-s, h) for s, h in reversed(w)])]
        fretwork(m, BLACK, f, light, y, o, 0)
        return
    loops = [whole(OUTER), whole(SLIT)]
    for w in WINDOWS:
        loops += [w, [(-s, h) for s, h in reversed(w)]]
    fretwork(m, BLACK, f, loops, y, o, .05)


def pedestal(m, c, y):
    """A white block of masonry with corbels round its corners, a buttress under a shelf on both long sides and
    a small block where the flag stands. The front with the trident looks west."""
    (x, z), a, b = c, LONG / 2, WIDE / 2
    corners = [(x - a, z - b), (x - a, z + b), (x + a, z + b), (x + a, z - b)]
    sides = [Frame(p, q) for p, q in zip(corners, corners[1:] + corners[:1])]
    m.box(WHITE, c, (1, 0), a, b, y - .5, y + HIGH)
    m.box(WHITE, c, (1, 0), a + .1, b + .1, y - .45, y + .11)
    pole = (x + TOP, z)
    m.box(CAP, pole, (1, 0), .66, .66, y + HIGH - .02, y + HIGH + .85)
    m.box(CAP, pole, (1, 0), .78, .78, y + HIGH + .8, y + HIGH + 1.0, bottom=True)
    for f in sides:
        for end in (-1, 1):
            corbel(m, f, end * f.length / 2, -end, y)
    for f in sides[1::2]:
        buttress(m, f, y)
    trident(m, sides[0], y + 2.12)
    inscription(m, BLACK, sides[0], y)
    m.solid((x - a, z), (x + a, z), b + .1, y - .5, y + 6)
    for f in sides[1::2]:
        m.solid(f.at(-1.5, .3), f.at(1.5, .3), .3, y - .5, y + 2.3)
    lathe(m, POLE, pole, y + HIGH + .98, [(.055, 0), (.05, 4.5), (.035, 9.0)], 8)
    ball(m, POLE, (pole[0], y + HIGH + 10.0, pole[1]), .07, 6 if m.full else 4)
    flag(m, pole, y + HIGH + 9.6, 5.0, .5, 0)


def corbel(m, f, s, k, y):
    """The corbel at one end of a wall; `k` leads from that end inwards. The two at a corner share its square."""
    span = lambda out, inner: tuple(sorted((s - k * out, s + k * inner)))
    lift = .004 if k > 0 else 0                             # the pair overlaps on the corner
    for y0, y1, o0, o1, i0, i1 in ((3.36, 3.5, .43, .43, .98, .98), (3.13, 3.361, .19, .39, .8, .95),
                                   (2.96, 3.131, .185, .185, .78, .78)):
        block(m, CAP, f, (span(o0 - lift, i0), span(o1 - lift, i1)), (y + y0 + lift, y + y1 + lift),
              ((-.05, o0 - lift), (-.05, o1 - lift)))
    if m.full:
        for inner in (0, .6):
            tooth = tuple(sorted((s + k * inner, s + k * (inner + .19))))
            block(m, CAP, f, (tooth, tooth), (y + 2.67, y + 2.97), ((-.05, .1), (-.05, .15)))


def buttress(m, f, y):
    block(m, WHITE, f, ((-1.58, 1.58), (-1.2, 1.2)), (y - .4, y + 1.93), ((-.05, .6), (-.05, .24)))
    block(m, WHITE, f, ((-1.7, 1.7), (-1.7, 1.7)), (y - .42, y + .12), ((-.05, .7), (-.05, .7)))
    block(m, CAP, f, ((-1.22, 1.22), (-1.38, 1.38)), (y + 1.9, y + 2.13), ((-.05, .26), (-.05, .55)))
    block(m, CAP, f, ((-1.42, 1.42), (-1.42, 1.42)), (y + 2.12, y + 2.27), ((-.05, .59), (-.05, .59)))


# How the three flags hang: the side of the fly (north -1), the share of the cloth on that side of the pole, and the cells
# (column, row) where the blue half shows between the yellow folds. Photo 15: tall pole, left, right.
HANG = [(-1, .74, ((0, 3), (0, 4))), (-1, .55, ((0, 4), (1, 4), (0, 5))), (1, .5, ((0, 3), (0, 4), (1, 4)))]


def flag(m, c, top, drop, width, hang):
    """One blue and yellow cloth that hangs without wind in folds from the west side of its pole: a point at the top,
    widest in the middle; the corner of the fly falls lowest."""
    side, share, blue = HANG[hang]
    n, rows = (6, (0, .12, .28, .42, .55, .7, .86, 1)) if m.full else (2, (0, .28, .6, 1))
    folds = (.02, -.045, .035, -.03, .045, -.02, .015)

    def at(q, r, back):
        h, u = rows[r], q / n
        grow = min(1, .16 + h * 2.4) * (1 - .4 * max(0, h - .6) / .4)
        s = side * width * grow * (u - 1 + share) + .02 * math.sin(9 * h + 2 * hang) * min(1, 3 * h)
        fold = folds[(q + hang) % 7] * min(1, h * 3) if m.full else 0
        return c[0] - .1 + fold + (.025 if back else 0), top - drop * h * (.88 + .12 * u), c[1] + s

    last = len(rows) - 1
    for r in range(last):
        for q in range(n):
            mat = BLUE if rows[r] < .28 or (m.full and (q, r) in blue) else YELLOW
            for back in (False, True):
                pts = [at(q, r, back), at(q + 1, r, back), at(q + 1, r + 1, back), at(q, r + 1, back)]
                m.face(mat, pts, (1 if back else -1, 0, 0))
            for k, sign in ((0, -1), (n, 1)):
                if m.full and q in (k, k - 1):
                    m.face(mat, [at(k, r, False), at(k, r, True), at(k, r + 1, True), at(k, r + 1, False)], (0, 0, side * sign))
    for q in range(n if m.full else 0):
        m.face(BLUE, [at(q, 0, False), at(q + 1, 0, False), at(q + 1, 0, True), at(q, 0, True)], UP)
        m.face(YELLOW, [at(q, last, False), at(q + 1, last, False), at(q + 1, last, True), at(q, last, True)], DOWN)


def flagpole(m, c, y, hang):
    m.box(FOOT, c, (1, 0), .42, .42, y - .3, y + .04)
    lathe(m, POLE, c, y + .03, [(.05, 0), (.045, 3), (.04, 5.25)], 8)
    ball(m, POLE, (c[0], y + 5.3, c[1]), .055, 6 if m.full else 4)
    flag(m, c, y + 5.05, 2.4, .38, hang)
    m.solid((c[0] - .1, c[1]), (c[0] + .1, c[1]), .1, y, y + 3)


def globe(m, mat, p, r, sides, rows):
    """A smooth ball."""
    turn = lambda k, q: (math.cos(2 * math.pi * k / sides) * math.sin(math.pi * q / rows), -math.cos(math.pi * q / rows),
                         math.sin(2 * math.pi * k / sides) * math.sin(math.pi * q / rows))
    for k in range(sides):
        for q in range(rows):
            n = [turn(k, q), turn(k + 1, q), turn(k + 1, q + 1), turn(k, q + 1)]
            n = n[1:] if q == 0 else n[:3] if q == rows - 1 else n
            mid = tuple(sum(v[i] for v in n) for i in range(3))
            m.face(mat, [tuple(p[i] + v[i] * r for i in range(3)) for v in n], mid, normals=n)


def granite_ball(m, floor, c, y):
    """The ball on a black ring over a round step, a pale disc in the paving round it."""
    sides = 40 if m.full else 14
    disc = [[(x, floor(x, z) + .025, z) for x, z in circle(c, r, sides)] for r in (.85, 1.6)]
    for k in range(sides):
        m.face(PALE, [disc[0][k], disc[0][k - 1], disc[1][k - 1], disc[1][k]], UP)
    ring(m, GRANITE, c, [(.91, y - .4), (.91, y + .15)], sides)
    annulus(m, 'floor_stone_plinth__77797a', c, .3, .91, y + .15, sides)
    ring(m, DARK, c, [(.47, y + .14), (.45, y + .42)], 16 if m.full else 8, smooth=False)
    m.lid(DARK, circle(c, .45, 16 if m.full else 8), y + .42)
    globe(m, BALL, (c[0], y + .98, c[1]), .585, 36 if m.full else 12, 20 if m.full else 7)
    m.round_solid(c, .91, y - .4, y + 1.6)


def arc(a, mid, b, n):
    """Points of a flat curve from a over mid to b."""
    bend = [2 * q - (p + r) / 2 for p, q, r in zip(a, mid, b)]
    at = lambda t: tuple(p * (1 - t) ** 2 + 2 * q * t * (1 - t) + r * t * t for p, q, r in zip(a, bend, b))
    return [at(k / n) for k in range(n + 1)]


def dark_wall(m, floor, line, inside, piers=()):
    """A low curved wall of dark granite: a plinth, black panels that lean back under a coping, slanted ends.
    `line` is the foot of its front; `inside` lies before it; `piers` are nodes with an upright block."""
    pieces = []
    for a, b in zip(line, line[1:]):
        f = Frame(a, b)
        pieces.append(f if (inside[0] - a[0]) * f.n[0] + (inside[1] - a[1]) * f.n[1] > 0 else Frame(b, a))
    outs = [pieces[0].n] + [tuple((p + q) / 2 for p, q in zip(f.n, g.n)) for f, g in zip(pieces, pieces[1:])] + [pieces[-1].n]
    ys = [floor(*p) for p in line]
    rows = [(0, -.9), (0, .27), (.24, .27), (.85, 1.08), (.85, 1.23), (1.25, 1.23), (1.25, -.9)]
    at = lambda k, o, h: (line[k][0] - outs[k][0] * o, ys[k] + h, line[k][1] - outs[k][1] * o)
    for k, f in enumerate(pieces):
        for q, ((o0, h0), (o1, h1)) in enumerate(zip(rows, rows[1:])):
            pts = [at(k, o0, h0), at(k + 1, o0, h0), at(k + 1, o1, h1), at(k, o1, h1)]
            out = (f.n[0] * (h1 - h0), o1 - o0, f.n[1] * (h1 - h0))
            m.face(PANELS[k % 2] if q == 2 else DARK if q in (0, 1) else GRANITE, pts, out)
        m.solid(at(k, .62, 0)[::2], at(k + 1, .62, 0)[::2], .62, ys[k] - .9, ys[k] + 1.3)
    for k, sign in ((0, -1), (len(line) - 1, 1)):
        j = k - sign
        along = (line[k][0] - line[j][0], line[k][1] - line[j][1])
        size = math.hypot(*along)
        move = lambda p, t: (p[0] + along[0] / size * t, p[1], p[2] + along[1] / size * t)
        shape = [at(k, o, h) for o, h in ((-.05, -.9), (-.05, .32), (.12, .34), (.8, 1.28), (1.29, 1.28), (1.29, -.9))]
        near, far = [move(p, -.03) for p in shape], [move(p, .2) for p in shape]
        for face, t in ((far, 1), (near, -1)):
            for tri in ((0, 1, 2), (0, 2, 5), (2, 3, 4), (2, 4, 5)):
                m.face(GRANITE, [face[i] for i in tri], (along[0] * t, 0, along[1] * t))
        mid = [sum(p[i] for p in shape) / 6 for i in range(3)]
        for i in range(5):
            pts = [near[i], near[i + 1], far[i + 1], far[i]]
            m.face(GRANITE, pts, [0 if q == 1 and i in (0, 4) else pts[0][q] + pts[1][q] - 2 * mid[q] for q in range(3)])
    for k, wide, high in piers:
        f = pieces[min(k, len(pieces) - 1)]
        c = at(k, .62, 0)
        m.box(GRANITE, (c[0], c[2]), f.d, wide, .68, c[1] - .9, c[1] + high)
        m.box(DARK, (c[0], c[2]), f.d, wide + .04, .72, c[1] - .9, c[1] + .12)
        if m.full:
            g = Frame(*(tuple((c[0], c[2])[i] + f.d[i] * s + f.n[i] * .68 for i in (0, 1)) for s in (-wide, wide)))
            g.block(m, BLACK, -wide * .7, wide * .7, c[1] + .42, c[1] + high - .18, -.02, .02)


def lamp(m, c, y, turn=0.0):
    """Two slim posts side by side, each with a white globe on an arm."""
    d = (math.cos(turn), math.sin(turn))
    at = lambda s: (c[0] + d[0] * s, c[1] + d[1] * s)
    had = drawn(m)
    for s, h in ((-.13, 3.0), (.13, 3.0)):
        m.beam(POST, (*at(s)[:1], y - .2, at(s)[1]), (*at(s)[:1], y + h, at(s)[1]), .07)
        m.beam(POST, (at(s)[0], y + h - .04, at(s)[1]), (at(s * 2.4)[0], y + h - .04, at(s * 2.4)[1]), .05)
        p = at(s * 2.4)
        globe(m, LAMP, (p[0], y + h + .16, p[1]), .19, 12 if m.full else 5, 8 if m.full else 3)
        thread(m, LAMP, [(at(s * v)[0], y + h - low, at(s * v)[1]) for v, low in ((1, .6), (1, .04), (2.4, .04))])
    if m.full:
        for h in (.5, 1.7, 2.7):
            m.beam(POST, (at(-.13)[0], y + h, at(-.13)[1]), (at(.13)[0], y + h, at(.13)[1]), .04)
    m.box(POST, c, d, .24, .1, y - .3, y + .06)
    knit(m, had, POST, LAMP)
    m.solid(at(-.2), at(.2), .1, y - .3, y + 3)
