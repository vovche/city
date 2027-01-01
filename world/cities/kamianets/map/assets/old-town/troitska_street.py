"""Troitska Street and the bridge approach: fences, walls, lanterns, seats and the kiosk.

The cemented fence is from t_097, t_002 and tri_057, the board fence behind its low wall from s_148 and t_009,
the rest is described in troitska_side, troitska_walls, troitska_iron and troitska_kiosk. A guess: the opening in the
cemented fence, the sides of the building site away from the street, the exact places of most lanterns and of their bowls.
The seats by the stair of the church are from tri_042 and tri_003, small there: their legs and planks are a guess.
"""
import math
import random

from town_kit import IRON, Frame, triangulate
from troitska_iron import lantern
from troitska_kiosk import kiosk
from troitska_side import street_side
from troitska_walls import SLAB, parapets, rubble, slabs, solids, strip, sweep, toothing

CEMENT, SMOOTH, BARE = 'plaster_worn__8f887c', 'plaster_worn__a09a8e', 'stone_rubble__b5a184'
RAILS, BOARDS = 'metal_painted__35593f', ('wood_planks__24604a', 'wood_planks__2d6f55', 'wood_planks__1e5240')
GRASS = 'plain__5f6b3c', 'plain__6f7a45', 'plain__4d5c30'
UMBER = 'wood_planks__3b2b24'
RUN = 1.3                               # length of the grassy slopes at both ends of the filled strip
SECTION = [(.31, -1.3), (.295, .93), (.22, 1.0), (-.22, 1.0), (-.295, .93), (-.31, -1.3)]
# (place, turn of the arms, side of the bowl of flowers). The arms reach across the street: t_009, t_010, t_091, s_148.
LAMPS = [((-56.984, 1.208), .42, 0), ((-58.938, -30.882), .28, 0), ((-37.681, -55.505), .28, 0),
         ((-41.915, -87.758), .32, 0), ((-19.669, -111.491), .32, -1), ((-16.64, -142.92), .62, 1),
         ((13.042, -158.06), 1.0, -1), ((32.3, -178.93), .6, 1), ((62.85, -163.04), -.6, 0),
         ((75.4, -186.4), -1.05, -1), ((126.58, -152.12), 1.76, -1), ((126.2, -168.05), 1.76, 1)]


def tapered(m, mat, f, s, y, tiers):
    """A square shaft along the fence from [(half width, height), ...]."""
    corner = lambda w, k: f.at(s + w * (-1, 1, 1, -1)[k % 4], w * (1, 1, -1, -1)[k % 4])
    for (w0, h0), (w1, h1) in zip(tiers, tiers[1:]):
        for k in range(4):
            m.panel(mat, corner(w0, k), corner(w0, k + 1), y + h0, y + h1, (), corner(w1, k), corner(w1, k + 1))


def fence_post(m, f, s, y):
    """A cemented post: a spread foot, a slightly leaning shaft, a neck and a weathered cap."""
    f.block(m, CEMENT, s - .29, s + .29, y + .88, y + 1.1, -.27, .27)
    shaft = [(.265, 1.09), (.24, 1.2), (.22, 2.24)]
    tapered(m, CEMENT, f, s, y, shaft if m.full else shaft[::2])
    if m.full:
        f.block(m, SMOOTH, s - .25, s + .25, y + 2.22, y + 2.29, -.25, .25)
    f.block(m, SMOOTH, s - .3, s + .3, y + 2.28, y + 2.41, -.3, .3)
    tapered(m, SMOOTH, f, s, y, [(.28, 2.41), (.05, 2.52)])
    f.block(m, SMOOTH, s - .05, s + .05, y + 2.45, y + 2.522, -.05, .05)


def grille(m, f, s0, s1, y0, y1):
    """Green bars, long and short in turn, with half rings under the upper rail and on the lower one."""
    high = lambda s: y0 + (y1 - y0) * (s - s0) / (s1 - s0)
    for v in (1.16, 2.0) if m.full else (1.55, 2.0):
        m.beam(RAILS, f.p(s0, high(s0) + v), f.p(s1, high(s1) + v), .03, .045)
    if not m.full:
        return
    n = round((s1 - s0) / .17)
    step = (s1 - s0) / n
    for k in range(1, n):
        s = s0 + k * step
        low, top = high(s) + 1.02, high(s) + (2.14 if k % 2 else 1.72)
        m.box(RAILS, f.at(s), f.d, .011, .011, low, top)
        if k % 4 == 1 and k + 2 < n:
            arcs(m, f, s + step, step, high(s + step))


def arcs(m, f, s, r, y):
    for v, sign in ((1.98, -1), (1.18, 1)):
        points = [f.p(s + r * math.cos(math.pi * j / 5), y + v + sign * r * math.sin(math.pi * j / 5), .025) for j in range(6)]
        for a, b in zip(points, points[1:]):
            m.beam(RAILS, a, b, .02)


def garden(m, grade):
    """Stop way 291733337 before it enters the road reserve. A clear 1.6 m between the gateposts."""
    start, bend, end = (-22.8, -85.5), (-11.8, -120.8), (-8.564681, -127.954526)
    f = Frame(start, bend)
    mid = math.dist(bend, end) / 2
    low_wall(m, grade, [start, f.at(mid - .8)], [(3.3 - f.length / 2, .42), (mid - 7.3, .55)])
    low_wall(m, grade, [f.at(mid + .8), bend], [(mid + 4.0, .5)], [end])
    posts(m, grade, f, .32 - f.length / 2, mid - 1.12)
    posts(m, grade, f, mid + 1.12, f.length / 2)
    f = Frame(bend, end)
    posts(m, grade, f, -f.length / 2, f.length / 2 - .32, first=1)


def posts(m, grade, f, start, end, first=0):
    """Posts about 2.95 m apart, each with its whole foot on the wall, and the bars between them."""
    n = max(2, round((end - start) / 2.95))
    step = (end - start) / n
    for i in range(n + 1):
        s = start + i * step
        y = grade(*f.at(s))
        if i >= first:
            fence_post(m, f, s, y)
        if i < n:
            after = grade(*f.at(s + step))
            m.solid(f.at(s - .3), f.at(s + step + .3), .31, min(y, after) - 1.2, max(y, after) + 2.4)
            grille(m, f, s + .2, s + step - .2, y, after)


def low_wall(m, grade, span, holes, rest=()):
    """The cemented wall along a span and on through `rest`; holes are (place, width) of fallen cement."""
    f, at = Frame(*span), span[0]
    whole = Frame((-22.8, -85.5), (-11.8, -120.8))
    for s, w in holes if m.full else ():
        a, b = whole.at(s - w), whole.at(s + w)
        sweep(m, grade, [at, a], CEMENT, SECTION)
        sweep(m, grade, [a, b], CEMENT, SECTION, skip=5)
        broken(m, Frame(b, a), w, grade)
        at = b
    sweep(m, grade, [at, span[1], *rest], CEMENT, SECTION)


def broken(m, f, w, grade):
    """The street face of the wall round a hole in the cement, 4 cm deep, with bare stones in it (t_097)."""
    rnd, e = random.Random(round(f.a[0] * 9)), f.length / 2
    out = lambda h: .295 + (.93 - h) * .015 / 2.23
    at = lambda s, h, o=0.0: f.p(s, grade(*f.at(s)) + h, out(h) - o)
    rim = [(w / 2 * math.cos(a) * r, .33 + .19 * math.sin(a) * r) for a, r in
           ((math.pi * k / 8, rnd.choice((.72, .85, 1, 1.12))) for k in range(16))]
    upper = [(-e, .93), (-e, .33), *rim[8::-1], (e, .33), (e, .93)]
    lower = [(-e, -1.3), (-e, .33), *rim[8:], rim[0], (e, .33), (e, -1.3)]
    for part in (upper, lower):
        for tri in triangulate(part):
            m.face(CEMENT, [at(*p) for p in tri], f.out)
    m.face(BARE, [at(s, h, .04) for s, h in ((-w, .08), (w, .08), (w, .58), (-w, .58))], f.out)
    for p, q in zip(rim, rim[1:] + rim[:1]):
        into = (-(p[0] + q[0]) / 2, .33 - (p[1] + q[1]) / 2)
        m.face(SMOOTH, [at(*p), at(*q), at(*q, .045), at(*p, .045)], (f.d[0] * into[0], into[1], f.d[1] * into[0]))


def boards(m, grade, a, b, high, seed, plank=.19):
    """Green planks in bays with a common top each, rails and posts behind them."""
    f, rnd = Frame(a, b), random.Random(seed)
    h = f.length / 2
    if not m.full:
        strip(m, grade, [a, b], BOARDS[0], .04, -.8, high + .03, collision=False)
        return
    bays = max(1, round(f.length / 2.7))
    for i in range(bays):
        s0, s1 = (f.length * k / bays - h for k in (i, i + 1))
        lift, n = high + rnd.uniform(-.06, .1), round((s1 - s0) / plank)
        y0, y1 = grade(*f.at(s0)), grade(*f.at(s1))
        for k in range(n):
            s, w = s0 + (k + .5) * (s1 - s0) / n, plank * rnd.uniform(.41, .475)
            y = y0 + (y1 - y0) * (k + .5) / n
            m.box(rnd.choice(BOARDS), f.at(s, rnd.choice((0, .012))), f.d, w, .014, y - .8, y + lift + rnd.uniform(-.03, .03))
        for v in (.5, high - .4):
            m.beam(BOARDS[2], f.p(s0, y0 + v, -.06), f.p(s1, y1 + v, -.06), .06, .1)
        f.block(m, BOARDS[2], s0 - .06, s0 + .06, y0 - .8, y0 + high - .1, -.21, -.095)


def slope(m, grade, tip, inside, side):
    """The end of the filled strip runs down to the ground beside the end of the wall; `side`: where the strip lies."""
    f = Frame(inside, tip)
    e = f.length / 2
    high, low = ([f.p(s, grade(*f.at(s)) + h, side * o) for o in (.2, 1.26)] for s, h in ((e - RUN - .02, .6), (e - .06, -.12)))
    m.face(GRASS[0], [*high, *low[::-1]], (f.d[0], 1, f.d[1]))
    for k, u in ((0, -side), (1, side)):
        m.face(GRASS[0], [high[k], low[k], (high[k][0], low[k][1] - .6, high[k][2])], (f.n[0] * u, 0, f.n[1] * u))


def earth(m, grade, street):
    """The strip behind the low wall is filled up to the slabs; grass hangs over their back edge (s_148, t_009)."""
    first, last = Frame(*street[:2]), Frame(*street[-2:])
    slope(m, grade, street[0], street[1], 1)
    slope(m, grade, street[-1], street[-2], -1)
    street = [first.at(RUN - first.length / 2), *street[1:-1], last.at(last.length / 2 - RUN)]
    sweep(m, grade, street, GRASS[0], [(-.2, -1.3), (-.2, .64), (-1.26, .66), (-1.26, -1.3)], 1.5, random.Random(74))
    rnd = random.Random(75)
    for a, b in zip(street, street[1:]):
        f = Frame(a, b)
        solids(m, grade, [f.at(-f.length / 2, -.65), f.at(f.length / 2, -.65)], .5, -1.3, .68)
        for _ in range(round(f.length * 16) if m.full else 0):
            s, o, w = rnd.uniform(-.49, .49) * f.length, -.36 - .7 * rnd.random() ** 2, rnd.uniform(.03, .07)
            y, lean = grade(*f.at(s)) + .58, rnd.uniform(-.1, .14)
            blade = [f.p(s - w, y, o), f.p(s + w, y, o), f.p(s + lean, y + rnd.uniform(.16, .34), o + lean)]
            for out in (f.out, tuple(-k for k in f.out)):
                m.face(rnd.choice(GRASS), blade, out)


def site(m, grade):
    """Boards round the works; along the street they stand a step behind a low wall with a broad top."""
    plot = [(-86.2, -148.1), (-90.1, -149.1), (-96.1, -125), (-38.8, -106.1), (-35, -124.7), (-37, -129.5), (-62.2, -140.8)]
    street, bend = plot[3:6], Frame(plot[4], plot[5])
    front = Frame(*plot[3:5])
    inner = [front.at(-front.length / 2, -1.15), front.at(front.length / 2 - .3, -1.15), bend.at(bend.length / 2, -.8)]
    rubble(m, grade, street, .25, .66, 71)
    past = 0 if m.full else .03                     # the far wall has no toothed ends to hide a common plane
    cap = [front.at(-front.length / 2 - past), street[1], bend.at(bend.length / 2 + past)]
    sweep(m, grade, cap, SLAB, [(.228, .54), (.228, .725), (-.345, .725), (-.345, .54)], 2)
    slabs(m, grade, street, .275, .78, 72)
    earth(m, grade, street)
    for tip, inside in (street[:2], street[:0:-1]):
        toothing(m, grade, tip, inside, .25, .66, 73)
    ring = plot[:3] + inner + plot[6:]
    for i, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        boards(m, grade, a, b, 2.62 if i in (3, 4) else 2.2, 80 + i, .19 if i in (2, 3, 4) else .3)
        m.solid(a, b, .1, min(grade(*a), grade(*b)) - .8, max(grade(*a), grade(*b)) + 2.6)


def bridge_fence(m, grade):
    """Green boards behind the south wall of the bridge head, nearer to it at the bridge (t_091); the west part is a guess."""
    path = [(97, -151.6), (110, -150.4), (125.2, -147.9)]
    for k, (a, b) in enumerate(zip(path, path[1:])):
        boards(m, grade, a, b, 2.0, 90 + k, .25)
        m.solid(a, b, .1, min(grade(*a), grade(*b)) - .8, max(grade(*a), grade(*b)) + 2)


def square(m, grade):
    """The lanterns, and four dark seats without backs along the churchyard wall, two on each side of its stair."""
    for c, turn, flowers in LAMPS:
        lantern(m, c, grade(*c), turn, flowers)
    f = Frame((36.5, -166.6), (23.8, -166.8))
    for s in (-5.06, -2.52, 2.52, 5.06):
        y = grade(*f.at(s))
        for o in (.13, .32):
            f.block(m, UMBER, s - .82, s + .82, y + .41, y + .47, o - .088, o + .088)
        for t in (s - .6, s + .6):
            f.block(m, IRON, t - .025, t + .025, y + .355, y + .415, .03, .39)
            f.block(m, IRON, t - .025, t + .025, y - .22, y + .36, .3, .35)
        m.solid(f.at(s - .82, .22), f.at(s + .82, .22), .19, y - .2, y + .47)


def build(m, grade):
    garden(m, grade)
    site(m, grade)
    street_side(m, grade)
    parapets(m, grade)
    bridge_fence(m, grade)
    kiosk(m, grade)
    square(m, grade)


ASSETS = {'troitska-things': ('Огорожі й мури Троїцької', 291733337, build, [])}
