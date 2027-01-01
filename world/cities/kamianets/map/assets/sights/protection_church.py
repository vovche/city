"""The church of the Protection of the Virgin at Ruski Filvarky, Ivana Franka Street, with its porches and fence.

All three photographs show this one church (OpenStreetMap way 121822280, whose mapped porch is the one of 00):
- 00 (2017): the altar corner from the south, freshly white, side porch, attic, five gilded onions, the red tent behind;
- 01 (2013): the front from the street, still grey, gate and yard wall, scaffolds round the same tower;
- 02 (2021): the front from across the river, white, tent and domes in one line.
The cameras of 00 and 01 were found on the outline of the map; the heights come from there, within half a metre:
the cross of the tower stands 34 m over the yard, that of the dome 31 m. The outer walls stand on the map; the
middle part stands out by 1 m on the photographs, which the map leaves out, and 00 puts the side porch 1.6 m
nearer to the altar than the map does: built as photographed. Walls are white as today, plinth of bare cement as in 2017.
guess: the north-east side (like the south-west one, without a porch), the attic behind the small domes, the plain blue
of both front panels (02 shows blue behind trees, 01 empty panels), the fence away from the gate and from photograph 00.
"""
import math

from nevsky_parts import arc, archivolt, collar, prism
from protection_church_parts import (BRIGHT, CEMENT, GLASS, RED, SKY, STONE, WHITE, ZINC, Plan, cornice, course, doorway,
                                     glazing, hood, main_dome, octagon, porch, saint, sides)
from protection_church_tower import small_dome, tower
from protection_church_yard import front_stairs, side_step, yard
from sight_kit import Frame, Hole, Sight

WAY = 121822280
PLAN = Plan((-220.225, 965.755), (.78178, .62355))              # middle of the mapped front, towards the altar
LONG, HALF, OUT = 26.74, 5.87, 1.0                              # length, half width, how far the middle part stands out
WEST, EAST = 9.35, 21.25                                         # the middle part along the axis
MID = (WEST + EAST) / 2
PLINTH, STRING, CAP, EAVE = 2.6, 8.75, 10.4, 13.0


def outline(o=0.0):
    w, b = HALF + o, HALF + OUT + o
    half = [(-o, w), (WEST - o, w), (WEST - o, b), (EAST + o, b), (EAST + o, w), (LONG + o, w)]
    return PLAN.ring((-o, -w), *half, *((s, -d) for s, d in reversed(half[1:])))


def build(m, grade):
    y = round(grade(*PLAN.at(LONG - 3)), 2)
    low = min(grade(*q) for q in outline()) - 1.0
    ring = outline()
    makers = {0: front, 1: narthex, 3: middle, 5: altar_side, 6: altar_end, 7: altar_side, 9: middle, 11: narthex}
    for k, side in enumerate(sides(ring)):
        f, h = side[0], side[0].length / 2
        holes, gaps, arches = (*makers[k](m, f, y, k), ())[:3] if k in makers else ((), (), ())
        f.wall(m, WHITE, -h, h, y + PLINTH - .1, y + CAP, 0, holes)
        cornice(m, side, y + STRING, gaps, arches, RED if k in (5, 6, 7) else ZINC)
        m.solid(f.at(-h, -.35), f.at(h, -.35), .35, low, y + EAVE)
    m.lid(ZINC, ring, y + CAP)
    plinth(m, y, low)
    attic(m, y)
    altar_roof(m, y)
    tower(m, PLAN, 3.2, y + EAVE)
    for s in (-4.4, 4.4):
        for o in (-4.8, 4.8):
            small_dome(m, PLAN, PLAN.at(MID + s, o), y + EAVE + .1)
    main_dome(m, PLAN, PLAN.at(MID), y + EAVE)
    f = Frame(PLAN.at(0, -HALF), PLAN.at(0, HALF))
    porch(m, f, y, .3, low, 3.2)
    front_stairs(m, PLAN, y, grade)
    g = PLAN.side(MID, HALF + OUT, 1)
    porch(m, g, y, .12, low, 2.8, .72, STONE)
    side_step(m, g, y, grade)
    yard(m, PLAN, y, grade)


def plinth(m, y, low):
    """The cement foot with its cap; doors stand before it, cellar windows lie in the altar part, a slit near the front
    (photograph 01, on the north-east side a guess)."""
    for k, side in enumerate(sides(outline(.12))):
        f, h = side[0], side[0].length / 2
        cellar = [Hole(0, y + .55, 1.7, .7, back=GLASS, deep=.3)] if k in (5, 7) else ()
        slit = [Hole(1.3 - h if k == 1 else h - 1.3, y + 1.3, .45, .7, back=GLASS, deep=.2)] if k in (1, 11) else ()
        f.wall(m, CEMENT, -h, h, low, y + PLINTH - .25, 0, cellar or slit)
        gap = ((-.97, .97),) if k == 3 else ((-1.17, 1.17),) if k == 0 else ()
        course(m, BRIGHT, side, y + PLINTH - .3, y + PLINTH - .12, .1, gap)
        course(m, BRIGHT, side, y + PLINTH - .12, y + PLINTH, .2, gap)
        if cellar and m.full:
            for s in (-.42, .42):
                f.wall(m, CEMENT, s - .05, s + .05, y + .55, y + 1.25, -.2)


def front(m, f, y, _):
    """The wall under the tower: a proud middle, two tall panels with a blue ground, a door."""
    f.block(m, WHITE, -3.2, 3.2, y + PLINTH - .05, y + STRING + .02, -.05, .1)
    doorway(m, f, y + .3, y + 3.55, .95)
    for s in (-4.52, 4.52):
        f.block(m, BRIGHT, s - .85, s + .85, y + 3.2, y + 3.3, -.05, .08)
    return [Hole(s, y + 3.32, 1.55, 4.8, back=SKY, deep=.16) for s in (-4.52, 4.52)], ()


def narthex(m, f, y, _):
    return (), ()


def altar_side(m, f, y, k):
    """One slim arched window under a heavy hood."""
    s = .15 if k == 5 else -.15
    hood(m, f, s, y + 5.6, .52)
    glazing(m, f, s, y + 2.65, y + 5.9, .9, -.3, 3)
    return [Hole(s, y + PLINTH + .05, .95, 3.5, .475, back=GLASS, deep=.36)], ()


def altar_end(m, f, y, _):
    """The blind niche with the painted Protection: the Virgin holds a long white veil."""
    hood(m, f, 0, y + 5.62, .72)
    if m.full:
        saint(m, f, 0, y + 3.15, 2.75, -.115)
        f.shape(m, 'plain__ece8e0', [(-.62, y + 4.75), (0, y + 4.4), (.62, y + 4.75), (.5, y + 4.95), (0, y + 4.62),
                                     (-.5, y + 4.95)], -.05)
    return [Hole(0, y + PLINTH + .05, 1.35, 3.65, .675, back=SKY, deep=.14)], ()


def middle(m, f, y, k):
    """Two blind arches under half-round gables with shells, a pointed gable between, a tall panel on either side."""
    holes = []
    for s in (-2.05, 2.05):
        holes.append(Hole(s, y + 5.55, 1.35, 3.625, .675, back=BRIGHT, deep=.32))
        archivolt(m, f, BRIGHT, s, y + 8.5, .85, .85, .22, .23)
        for a in (-1.07, .85) if m.full else ():
            m.face(BRIGHT, [f.p(s + a, y + 8.5), f.p(s + a + .22, y + 8.5), f.p(s + a + .22, y + 8.5, .23),
                            f.p(s + a, y + 8.5, .23)], (0, -1, 0))
        f.block(m, BRIGHT, s - .85, s + .85, y + 5.36, y + 5.53, -.05, .16)
        for t in (-.96, .96) if m.full else ():
            f.block(m, BRIGHT, s + t - .11, s + t + .11, y + 5.1, y + 8.5, -.05, .1)
        shell(m, f, s, y + 10.05)
    for s in (-4.55, 4.55):
        holes.append(Hole(s, y + 2.85, 1.35, 5.2, back=BRIGHT, deep=.2))
        f.block(m, BRIGHT, s - .75, s + .75, y + 2.7, y + 2.83, -.05, .08)
    gable(m, f, y)
    if k == 3:
        doorway(m, f, y + .12, y + 2.95, .75)
    else:
        holes.append(Hole(0, y + 3.4, 1.0, 2.9, .5, back=GLASS, deep=.3, trim=BRIGHT, sill=True))
        glazing(m, f, 0, y + 3.4, y + 6.2, 1.0, -.26, 5)
    return holes, ((-3.82, -.26), (.26, 3.82)), ((-2.91, -1.19), (1.19, 2.91))


def shell(m, f, s, y):
    """A half-round gable with a fan of ribs and a red sheet over its back."""
    n = 14 if m.full else 5
    f.shape(m, WHITE, [(s - 1.72, y - .35), (s + 1.72, y - .35)] + [(s + a, h) for a, h in reversed(arc(1.72, y, 1.85, n))],
            .06, .8)
    f.block(m, BRIGHT, s - 1.78, s + 1.78, y - .45, y - .33, -.05, .22)
    archivolt(m, f, BRIGHT, s, y, 1.42, 1.55, .3, .2, n)
    edge = [(s + a, h) for a, h in arc(1.84, y, 1.97, n)]
    for (a, b), (c, d) in zip(edge, edge[1:]):
        mid = ((a + c) / 2 - s, (b + d) / 2 - y)
        up = (f.d[0] * mid[0], mid[1], f.d[1] * mid[0])
        m.face(RED, [f.p(a, b, .3), f.p(c, d, .3), f.p(c, d, -1.0), f.p(a, b, -1.0)], up)
        m.face(WHITE, [f.p(a, b - .05, .3), f.p(c, d - .05, .3), f.p(c, d - .05, -.1), f.p(a, b - .05, -.1)],
               tuple(-v for v in up))
        m.face(RED, [f.p(a, b, .3), f.p(c, d, .3), f.p(c, d - .05, .3), f.p(a, b - .05, .3)], f.out)
    if m.full:
        for k in range(1, 12):
            a = math.pi * k / 12
            x, h = math.cos(a), math.sin(a)
            m.beam(BRIGHT, f.p(s + .32 * x, y + .1 + .32 * h, .07), f.p(s + 1.2 * x, y + .1 + 1.2 * h, .07), .1, .07)
        f.shape(m, BRIGHT, [(s + a, h) for a, h in arc(.28, y + .08, .28, 8)], .12, .1)


def gable(m, f, y):
    """The pointed gable in the middle, its red roof runs back into the roof of the church."""
    foot, top = y + 10.3, y + 13.75
    f.shape(m, WHITE, [(-2.6, foot), (2.6, foot), (0, top)], -.2, .3)
    for k in (-1, 1):
        m.beam(BRIGHT, f.p(k * 2.62, foot + .02, -.12), f.p(0, top + .05, -.12), .3, .3)
        m.face(RED, [f.p(k * 2.75, foot + .16, .02), f.p(0, top + .34, .02), f.p(0, top + .34, -3.4),
                     f.p(k * 2.75, foot + .16, -3.4)],
               (f.d[0] * k, .7, f.d[1] * k))
        m.face(BRIGHT, [f.p(k * 2.75, foot + .06, .02), f.p(0, top + .24, .02), f.p(0, top + .24, -.25),
                        f.p(k * 2.75, foot + .06, -.25)],
               (-f.d[0] * k, -.7, -f.d[1] * k))
        m.face(RED, [f.p(k * 2.75, foot + .06, .02), f.p(0, top + .24, .02), f.p(0, top + .34, .02),
                     f.p(k * 2.75, foot + .16, .02)], f.out)
    if m.full:
        back = Frame(f.at(-1, -.2), f.at(1, -.2))
        for s in (-.42, .42):
            archivolt(m, back, BRIGHT, s, y + 11.9, .27, .3, .1, .08)
            f.block(m, BRIGHT, s - .37, s + .37, y + 11.0, y + 11.1, -.25, -.12)


def attic(m, y):
    """The second storey over front and middle, its plain cornice and the low red roofs."""
    w, b = HALF, HALF + OUT - .3
    half = [(0, w), (WEST + .3, w), (WEST + .3, b), (EAST - .1, b)]
    ring = PLAN.ring((0, -w), *half, *((s, -o) for s, o in reversed(half[1:])))
    prism(m, WHITE, ring, y + CAP - .1, y + EAVE - .1)
    for k, side in enumerate(sides(ring)):
        f = side[0]
        mid = {3: -.1, 5: .1}.get(k)                            # the pointed gable breaks through the cornice
        gaps = ((mid - .9, mid + .9),) if mid else ()
        for y0, y1, o in ((.62, .42, .12), (.42, .2, .26), (.2, 0, .42)) if m.full else ((.6, 0, .35),):
            course(m, WHITE, side, y + EAVE - y0, y + EAVE - y1, o, gaps)
        course(m, RED, side, y + EAVE, y + EAVE + .06, .52, gaps)
        if k == 0:
            for s in (-4.35, 0, 4.35):
                octagon(m, f, s, y + 11.32, s != 0)
        elif k in (1, 7):
            octagon(m, f, .1 if k == 1 else -.1, y + 11.32, False)
    base, e, d = y + EAVE + .04, .5, 3.4
    outer = PLAN.ring((WEST + .3 - e, -b), (WEST + .3 - e, b), (EAST - .1 + e, b), (EAST - .1 + e, -b))
    inner = PLAN.ring((MID - d, -d), (MID - d, d), (MID + d, d), (MID + d, -d))
    collar(m, RED, inner, outer, base, base + 1.45, 1)
    point = lambda s, o, h: (*PLAN.at(s, o)[:1], base + h, PLAN.at(s, o)[1])
    ridge = (point(5.5, 0, 1.4), point(MID - d, 0, 1.4))
    m.face(RED, [point(-e, -w - e, 0), point(-e, w + e, 0), ridge[0]], (-PLAN.d[0], 2, -PLAN.d[1]))
    for k in (-1, 1):
        m.face(RED, [point(-e, k * (w + e), 0), point(MID - d, k * (w + e), 0), ridge[1], ridge[0]],
               (PLAN.n[0] * k, 2, PLAN.n[1] * k))


def altar_roof(m, y):
    """A low ridge roof over the altar behind a gable with sloping dentils."""
    f = Frame(PLAN.at(LONG, HALF), PLAN.at(LONG, -HALF))
    low, top, w = y + CAP + .06, y + 12.15, HALF + .68
    f.shape(m, WHITE, [(-HALF, y + CAP - .02), (HALF, y + CAP - .02), (0, top)], 0)
    back = -(LONG - EAST) - .4
    for k in (-1, 1):
        rise = lambda s: low + (top + .35 - low) * (1 - s / w)
        m.face(RED, [f.p(k * w, low, .68), f.p(0, rise(0), .68), f.p(0, rise(0), back), f.p(k * w, low, back)],
               (f.d[0] * k, 3, f.d[1] * k))
        m.face(RED, [f.p(k * w, low, .68), f.p(0, rise(0), .68), f.p(0, rise(0) - .07, .68), f.p(k * w, low - .07, .68)], f.out)
        m.face(WHITE, [f.p(k * w, low - .07, .68), f.p(0, rise(0) - .07, .68), f.p(0, rise(0) - .07, 0),
                       f.p(k * w, low - .07, 0)], (-f.d[0] * k, -3, -f.d[1] * k))
        for o, drop, thick in ((.62, .12, .16), (.42, .27, .18)) if m.full else ((.55, .18, .3),):
            a, b = f.p(k * (w - .2), rise(w - .2) - drop, o / 2), f.p(0, rise(0) - drop, o / 2)
            m.beam(WHITE, a, b, o, thick)
        for j in range(1, 10) if m.full else ():
            s = j * .58
            f.block(m, WHITE, k * s - .15, k * s + .15, rise(s) - .72, rise(s) - .46, -.05, .2)


SIGHTS = {'protection-church': Sight('Церква Покрови Пресвятої Богородиці на Руських фільварках', WAY, build,
                                     replaces=(WAY,), reach=30)}
