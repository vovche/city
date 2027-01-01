"""Before Shevchenka street 17: the bed with its white kerb, slim thujas, peonies and irises, two white lamps,
two faceted planters, the path to the door, and the white concrete fence north of the house."""
import math

from shevchenka_17_kit import ASPHALT, GLASS, SHADE, WHITE, Wall, floor
from shevchenka_17_middle import LANDING
from shevchenka_17_top import STEP, WIDE
from sight_kit import UP, bush, lathe, leaves, sprout

KERB, LAMP = 'stone_plinth__e2e0da', 'metal_painted__d9dad8'
OUT, NORTH, SOUTH = 7.8, 1.0, 28.3                          # how far the bed reaches from the front, its ends
GATE = (12.3, 16.3)                                         # the path to the door between both halves of the bed
# Metres along the front and before it, height, radius. The slim columns of the photographs, lower than the 5 to 7 m there;
# the loose junipers between them are left out: they would hide the front.
THUJAS = ((1.3, 4.0, 3.9, .5), (3.3, 3.6, 4.8, .5), (4.2, 3.3, 5.0, .52), (9.2, 3.4, 4.9, .6), (21.1, 3.3, 4.4, .52),
          (25.4, 3.6, 4.0, .5))
ROUND = ((11.5, 5.8, 1.7), (17.2, 5.7, 1.4))
STEPS = (2.2, 2.62)                                         # metres before the front: the edges of both steps
COLUMN = ((0, .6), (.08, .88), (.25, 1), (.5, .97), (.72, .8), (.88, .5), (1, .04))    # share of the height, of the radius
NEEDLES = ('plain__2f4d29', 'plain__3d602f', 'plain__4b6f37')
GREEN, IRIS = 'plain__41662f', 'plain__5d7f45'


def yard(m, f, grade):
    beds(m, f, grade)
    for s, o in ((5.73, 5.35), (22.35, 5.9)):
        lamp(m, f.at(s, o), grade(*f.at(s, o)))
    for s in (12.15, 16.45):
        planter(m, f.at(s, 8.75), grade(*f.at(s, 8.75)))
    path(m, f, grade)
    for k, (s, o, high, radius) in enumerate(THUJAS):
        thuja(m, f.at(s, o), grade(*f.at(s, o)), high, radius, k)
    for s, o, high in ROUND:
        bush(m, f.at(s, o), high)
    fence(m, f, grade)


def thuja(m, c, y, height, radius, k):
    """A slim evergreen column: a dark heart under small twigs that point up."""
    rows = COLUMN if m.full else COLUMN[1::3] + COLUMN[-1:]
    lathe(m, NEEDLES[0 if m.full else 1], c, y - .1, [(radius * r, (height + .1) * t) for t, r in rows], 9 if m.full else 4, k)
    count = round(64 * height * radius * 2) if m.full else 0
    for j in range(count):
        t, a = .02 + .95 * (j + .5) / count, 2.39996 * j + k
        i = next(q for q in range(len(COLUMN) - 1) if t <= COLUMN[q + 1][0])
        (t0, r0), (t1, r1) = COLUMN[i:i + 2]
        r = radius * (r0 + (r1 - r0) * (t - t0) / (t1 - t0)) * .93
        d, lean, long = (math.cos(a), math.sin(a)), .1 + .1 * (j * .618 % 1), .3 + .16 * (j * .7549 % 1)
        x, h, z, w = c[0] + d[0] * r, y + height * t - .12, c[1] + d[1] * r, .085
        m.face(NEEDLES[j * 7 % 3], [(x - d[1] * w, h, z + d[0] * w), (x + d[1] * w, h, z - d[0] * w),
                                    (x + d[0] * lean, h + long, z + d[1] * lean)], (d[0], .35, d[1]))
    m.round_solid(c, .2, y - .3, y + 2.5)


def path(m, f, grade):
    """An asphalt landing along the wall, two low steps with whitened edges over the whole path, the path to the street."""
    a, b = GATE
    foot = f.foot
    for k, edge in enumerate(STEPS):
        y = LANDING - .13 * k
        f.block(m, 'stone_plinth' + ASPHALT, a - .05, b + .05, foot, y, -STEP - .02 if k == 0 else STEPS[0] - .1, edge - .1)
        f.block(m, KERB, a - .07, b + .07, foot, y + .012, edge - .12, edge)
    low = f.at((a + b) / 2, STEPS[1] + .3)
    m.deck((b - a) / 2, (*low, grade(*low) + .03), (*f.at((a + b) / 2, STEPS[0] - .1), f.y + LANDING),
           (*f.at((a + b) / 2, .3), f.y + LANDING))
    floor(m, f, grade, 'floor_stone_plinth' + ASPHALT, a + .1, b - .1, STEPS[1] - .05, OUT, .03, 1.5)
    for s0, s1 in ((WIDE + .02, a - .05), (b + .05, f.length - WIDE - .02)):
        floor(m, f, grade, 'floor_stone_plinth' + ASPHALT, s0, s1, -STEP + .02, .5, .06)


def beds(m, f, grade):
    """Grass, a kerb that follows the slope, low plants."""
    for a, b in ((NORTH, GATE[0]), (GATE[1], SOUTH)):
        floor(m, f, grade, 'green_lawn', a, b, .5, OUT, .05, 2 if m.full else 4)
        inner = STEPS[1] + .1
        path = [(a, inner if a == GATE[1] else 1.2), (a, OUT), (b, OUT), (b, inner if b == GATE[0] else 1.2)]
        for p, q in zip(path, path[1:]):
            count = max(1, round(math.dist(p, q) / (2.5 if m.full else 6)))
            at = lambda t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            for k in range(count):
                kerb(m, f, grade, at(k / count), at((k + 1) / count))
    if not m.full:
        return
    row = [(1.9, 6.4), (4.4, 6.0), (6.6, 6.1), (8.4, 6.6), (9.9, 6.5), (6.9, 4.1),
           (18.4, 6.7), (20.4, 6.3), (23.3, 6.5), (26.0, 6.6), (27.3, 5.6)]
    for k, (s, o) in enumerate(row):
        c = f.at(s, o)
        leaves(m, c, grade(*c) - .05, .62 + .09 * (k % 3), .55 + .09 * (k * 2 % 3), GREEN)
    for k in range(25):
        s = NORTH + .5 + (SOUTH - NORTH - 1) * (k * .618 % 1)
        if GATE[0] - .4 < s < GATE[1] + .4:
            continue
        c = f.at(s, 7.1 + .4 * (k * .382 % 1))
        sprout(m, IRIS, c, grade(*c), .22, .45 + .06 * (k % 3), 5, k)


def kerb(m, f, grade, p, q, half=.09):
    """A piece of whitewashed kerb between two points of the front's own grid."""
    a, b = f.at(*p), f.at(*q)
    w = Wall(a, b, 0, 0)
    ya, yb = grade(*a), grade(*b)
    ends = ((-half * (p[1] == q[1]), ya), (w.length + half * (p[1] == q[1]), yb))
    top = [[w.p(s, y + .17, o) for s, y in ends] for o in (half, -half)]
    low = [[w.p(s, y - .3, o) for s, y in ends] for o in (half, -half)]
    m.face(KERB, [top[0][0], top[0][1], top[1][1], top[1][0]], UP)
    for k, sign in ((0, 1), (1, -1)):
        m.face(KERB, [low[k][0], low[k][1], top[k][1], top[k][0]], tuple(sign * v for v in w.f.out))
    for k, sign in ((0, -1), (1, 1)):
        m.face(KERB, [low[0][k], low[1][k], top[1][k], top[0][k]], (w.f.d[0] * sign, 0, w.f.d[1] * sign))


def lamp(m, c, y):
    """A white post with a rung and a six-sided lantern."""
    post = [(.17, 0), (.17, .75), (.12, .82), (.085, .95), (.07, 2.95), (.1, 3.0), (.06, 3.08), (.12, 3.2), (.15, 3.26)]
    roof = [(.22, 3.66), (.33, 3.72), (.33, 3.76), (.12, 3.95), (.05, 3.99), (.06, 4.05), (.01, 4.2)]
    if not m.full:
        post, roof = post[1::3], roof[::3]
    lathe(m, LAMP, c, y - .1, post, 10 if m.full else 4)
    lathe(m, GLASS, c, y, [(.13, 3.17), (.25, 3.72)], 6 if m.full else 4)
    lathe(m, LAMP, c, y, roof, 6 if m.full else 4)
    if not m.full:
        return
    for k in range(6):
        a = 2 * math.pi * k / 6
        x, z = math.cos(a), math.sin(a)
        m.beam(LAMP, (c[0] + .14 * x, y + 3.16, c[1] + .14 * z), (c[0] + .27 * x, y + 3.73, c[1] + .27 * z), .03)
    m.beam(LAMP, (c[0], y + 2.82, c[1] - .33), (c[0], y + 2.82, c[1] + .33), .035)
    m.round_solid(c, .17, y - .2, y + 3)


def planter(m, c, y):
    """Concrete, faceted: four slanting sides, a scalloped white rim turned down over them, plants inside."""
    turn = math.pi / 4 + .05
    lathe(m, SHADE, c, y - .05, [(.42, 0), (.95, .52)], 4, turn)
    corner = [(c[0] + 1.02 * math.cos(turn + k * math.pi / 2), c[1] + 1.02 * math.sin(turn + k * math.pi / 2)) for k in range(4)]
    m.lid('plain__4a3b2c', corner, y + .46)
    for a, b in zip(corner, corner[1:] + corner[:1]):
        middle = ((a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1])
        at = lambda t, drop, a=a, b=b: (a[0] + (b[0] - a[0]) * t - middle[0] * drop * .7, y + .56 - drop,
                                        a[1] + (b[1] - a[1]) * t - middle[1] * drop * .7)
        count = 6 if m.full else 1
        for k in range(count):
            t0, t1, t = k / count, (k + 1) / count, (k + .5) / count
            low = .16 + .2 * (1 - abs(2 * t - 1))
            shape = [at(t0, 0), at(t1, 0), at(t1, low * .75), at(t, low), at(t0, low * .75)]
            m.face(WHITE, shape, (middle[0], -.3, middle[1]))
            m.face(WHITE, shape, (-middle[0], .3, -middle[1]))
        inner = [((p[0] - c[0]) * .86 + c[0], (p[1] - c[1]) * .86 + c[1]) for p in (a, b)]
        m.face(WHITE, [(a[0], y + .56, a[1]), (b[0], y + .56, b[1]), (inner[1][0], y + .47, inner[1][1]),
                       (inner[0][0], y + .47, inner[0][1])], UP)
    m.round_solid(c, .7, y - .2, y + .55)
    for k in range(9) if m.full else ():
        r = .5 * math.sqrt(k / 9)
        sprout(m, IRIS, (c[0] + r * math.cos(2.4 * k), c[1] + r * math.sin(2.4 * k)), y + .44, .2, .42, 5, k)


def fence(m, f, grade):
    """White concrete panels between posts from the northern corner on, and back to the rear wing."""
    path = [f.at(-.25, -.3), f.at(-7.55, -.3), f.at(-7.55, -15.6)]
    for a, b in zip(path, path[1:]):
        whole = Wall(b, a, 0, 0)
        count = round(whole.length / 2.5)
        for k in range(count):
            s0, s1 = whole.length * k / count, whole.length * (k + 1) / count
            heights = [grade(*whole.at(s)) for s in (s0, s1)]
            low, top = min(heights) - .6, max(heights) + 2.55
            w, foot = Wall(whole.at(s0), whole.at(s1), 0, low), max(heights) + .32
            w.block(m, WHITE, 0, w.length, low, top, -.07, .07)
            w.block(m, WHITE, -.02, w.length + .02, top, top + .09, -.13, .13)
            w.block(m, WHITE, -.15, .15, low, top + .16, -.16, .16)
            m.solid(w.at(0), w.at(w.length), .15, low, top)
            if m.full:
                for side in (-1, 1):
                    w.block(m, SHADE, .15, w.length - .15, foot, foot + .08, *sorted((side * .05, side * .12)))
    c = path[1]
    m.box(WHITE, c, (1.0, 0.0), .19, .19, grade(*c) - .6, grade(*c) + 2.85)
