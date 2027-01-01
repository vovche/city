"""Before Haharina street 56: the black iron fence on its white kerb, the paved cross with the monument, the garden.

Photographs c12-gag-56/00, 01, 02. Coordinates are those of haharina_56.Plan: metres north, metres out (east).
guess: the fence along the side street (02 shows it far behind), how far the white edging and the path along the wall
run.
"""
import math

from haharina_56_monument import monument
from haharina_56_parts import Wall
from shevchenka_17_kit import floor, wire
from sight_kit import keep_clear, leaves, sprout

IRON, LIME = 'metal_painted__17181a', 'plaster_worn__d6d4cb'
TILE, EDGE = ('floor_stone_plinth__c3bdb5', 'floor_stone_plinth__b3ada6',
              'floor_stone_plinth__cdc8c1'), 'floor_stone_plinth__98938c'
CONCRETE = 'floor_stone_plinth__98938a'
PAD, PATH = (-11.4, 1.1, -7.6, 4.9), (-10.45, 4.9, -8.75, 12.8)   # s0, o0, s1, o1 of the cross
FENCE = ((-.32, -.45), (-17.6, -1.35), (-18.5, -15.2))
RHOMB, KERB = .24, .06                                      # side of a stone, the edge round the paving


def yard(m, plan, grade):
    y = lambda s, o: grade(*plan(s, o))
    fence(m, plan, y, FENCE[0], FENCE[1], True)
    fence(m, plan, y, FENCE[1], FENCE[2], False)
    paving(m, plan, grade)
    monument(m, plan, y)
    garden(m, plan, grade, y)
    for s, o, turn in ((-7.1, 5.3, -1), (-11.9, 5.3, 1)):
        lamp(m, plan, y, s, o, turn)


def fence(m, plan, y, a, b, curls):
    """Posts 2.5 m apart, bars with spear heads, three rails, hearts of bent iron above and below."""
    long = math.dist(a, b)
    count = round(long / 2.5)
    at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    for k in range(count):
        p, q = at(k / count), at((k + 1) / count)
        low = (y(*p) + y(*q)) / 2
        f = Wall(plan(*p), plan(*q), low)
        f.block(m, LIME, 0, f.length, -.6, .2, -.15, .15)
        f.block(m, IRON, -.045, .045, .1, 1.7, -.045, .045)
        if k == count - 1:
            f.block(m, IRON, f.length - .045, f.length + .045, .1, 1.71, -.046, .046)
        f.solid(m, 0, f.length, -.6, 1.75, 0, .26)
        panel(m, f, curls)


def panel(m, f, curls):
    a, b = .045, f.length - .045
    for h in (.42, .56, 1.42):
        m.beam(IRON, f.p(a, h), f.p(b, h), .03 if m.full else .05)
    count = 18 if m.full else 5
    for k in range(1, count):
        s, tall = a + (b - a) * k / count, 1.68 if k % 2 else 1.6
        m.beam(IRON, f.p(s, .3), f.p(s, tall), .016 if m.full else .03)
        if not m.full:
            continue
        for u in ((.022, 0), (0, .022)):
            tip = [f.p(s - u[0], tall, -u[1]), f.p(s, tall + .03, 0), f.p(s + u[0], tall, u[1]), f.p(s, tall + .1, 0)]
            side = f.f.out if u[0] else (f.f.d[0], 0, f.f.d[1])
            for sign in (1, -1):
                m.face(IRON, [tip[0], tip[2], tip[3]], tuple(sign * v for v in side))
        if curls and k % 2:
            m.beam(IRON, f.p(s, .98), f.p(s, 1.02), .035)
            for side in (-1, 1):
                for base, up in ((1.27, 1), (.72, -1), (1.55, -1)):
                    size = .5 if base > 1.5 else 1
                    curl = [(0, -.13), (.055, -.05), (.05, .05), (.015, .03)]
                    wire(m, f, IRON, [(s + side * u, base + up * v * size) for u, v in curl], .012, .014, flat=True)


def paving(m, plan, grade):
    """The cross of pale stones laid as cubes: rhombs of three tones on a grey edge."""
    f = plan.wall((PAD[0], 0), (PAD[2], 0))
    tone = EDGE if m.full else TILE[1]
    sheet = lambda box, lift: floor(m, f, grade, tone, box[0] - PAD[0], box[2] - PAD[0], box[1], box[3], lift, 2.0)
    sheet(PAD, .045)
    sheet(PATH, .045)
    ring = lambda q, g=0: [plan(q[0] - g, q[1]), plan(q[2] + g, q[1]), plan(q[2] + g, q[3]), plan(q[0] - g, q[3])]
    keep_clear(m, grade, ring(PAD, 1.5))
    keep_clear(m, grade, ring(PATH, 1.0))
    if not m.full:
        return
    wide, r = RHOMB * math.sqrt(3), RHOMB
    step = 1.5 * r
    boxes = ((PAD[0] + KERB, PAD[1] + KERB, PAD[2] - KERB, PAD[3] - KERB),
             (PATH[0] + KERB, PATH[1] - KERB, PATH[2] - KERB, PATH[3] - KERB))
    for j in range(int((PATH[3] - PAD[1]) / step) + 2):
        for k in range(int((PAD[2] - PAD[0]) / wide) + 2):
            c = PAD[0] + wide * (k + j % 2 / 2), PAD[1] + step * j
            rim = [(c[0] + r * math.sin(math.pi * q / 3), c[1] + r * math.cos(math.pi * q / 3)) for q in range(6)]
            for q in range(3):
                rhomb = [c, rim[2 * q], rim[2 * q + 1], rim[(2 * q + 2) % 6]]
                mid = [sum(p[i] for p in rhomb) / 4 for i in (0, 1)]
                pts = [[mid[i] + (p[i] - mid[i]) * .95 for i in (0, 1)] for p in rhomb]
                for box in boxes:
                    cut = clip(pts, box)
                    if len(cut) > 2:
                        m.face(TILE[q], [(plan(*p)[0], grade(*plan(*p)) + .06, plan(*p)[1]) for p in cut], (0, 1, 0))


def clip(pts, box):
    """What of a convex shape lies within an oblong s0, o0, s1, o1."""
    for axis, edge, sign in ((0, box[0], 1), (0, box[2], -1), (1, box[1], 1), (1, box[3], -1)):
        kept = []
        for p, q in zip(pts, pts[1:] + pts[:1]):
            a, b = (p[axis] - edge) * sign, (q[axis] - edge) * sign
            if a >= 0:
                kept.append(p)
            if (a > 1e-6) != (b > 1e-6) and abs(a - b) > 1e-6 and a * b < 0:
                t = a / (a - b)
                kept.append([u + (v - u) * t for u, v in zip(p, q)])
        pts = kept
    return pts


def garden(m, plan, grade, y):
    """The concrete path at the foot of the wall, the whitewashed edging, box bushes and peonies between them."""
    f = plan.wall((0, 0), (18.6, 0))
    floor(m, f, grade, CONCRETE, .1, 18.5, .1, 1.35, .04, 2.5)
    keep_clear(m, grade, [plan(*p) for p in ((-1.2, .1), (18.5, .1), (18.5, 1.6), (-1.2, 1.6))])
    at = lambda s, o, h: (plan(s, o)[0], y(s, o) + h, plan(s, o)[1])
    for k in range(6):
        p, q = (-.9 + 11.9 * e / 6 for e in (k, k + 1))
        m.face(LIME, [at(s, o, .1) for s, o in ((-2.47, p), (-2.33, p), (-2.33, q), (-2.47, q))], (0, 1, 0))
        for s, sign in ((-2.47, -1), (-2.33, 1)):
            m.face(LIME, [at(s, p, -.4), at(s, q, -.4), at(s, q, .1), at(s, p, .1)],
                   (plan.d[0] * sign, 0, plan.d[1] * sign))
    m.face(LIME, [at(s, 11.0, h) for s, h in ((-2.47, -.4), (-2.33, -.4), (-2.33, .1), (-2.47, .1))],
           (plan.n[0], 0, plan.n[1]))
    for s, o, r, high in ((2.6, 2.6, .5, .95), (3.9, 3.4, .55, 1.0), (5.3, 3.3, .6, 1.05), (7.2, 2.7, .5, .8)):
        leaves(m, plan(s, o), y(s, o) - .03, r, high, 'plain__46562c')
    if m.full:
        for k in range(26):
            s, o = -1.4 + (k * 1.37) % 12.5, 2.0 + (k * .83) % 4.4
            tone, size = 'plain__4b6a30' if k % 3 else 'plain__5d7c3a', .3 + .04 * (k % 4)
            if abs(s - 4.3) > 2.2 or o > 4.3:
                sprout(m, tone, plan(s, o), y(s, o) - .02, size, .36 + .05 * (k % 3), 9, k)


def lamp(m, plan, y, s, o, turn):
    """A small black floodlight that looks at the monument."""
    if not m.full:
        return
    low = y(s, o)
    f = plan.wall((s - .5, o), (s + .5, o))
    f.y = low
    m.beam(IRON, f.p(.5, -.2), f.p(.5, .36), .035)
    m.beam(IRON, f.p(.5 + turn * .09, .36, -.02), f.p(.5 - turn * .05, .56, .02), .3, .07)
    m.beam('glass__6a7478', f.p(.5 + turn * .135, .41, -.02), f.p(.5 + turn * .005, .59, .02), .24, .015)
