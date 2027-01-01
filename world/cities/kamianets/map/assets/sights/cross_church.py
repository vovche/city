"""Wooden church of the Exaltation of the Cross in Karvasary, way 234868823, and its bell tower, way 234868824.

The heights come from fitting four photographs together (05, 07, 08, 14; mean error about 7 pixels of 1280), the scale from
the length on the map. The outline on the map is that of the eaves: the walls stand a skirt roof's width inside its sides.
Photographs 04, 05, 07, 08, 12-14: a tall middle of 6.0 x 6.6 m, two equal arms 4.2 m wide, a skirt roof with rounded corners
right round it on log ends (03, 16), 1.5 m over the sill at its edge; an octagon over the middle under a tent roof with a neck,
an onion and a gilt cross, 13.4 m over the sill. A door in the west end (07, 12, 14), a porch on four carved posts in the
north (01), a low annex with its own gable in the corner of the east arm and the middle (03, 16; not on the map), stained
glass in the east end (08). The footing of split limestone grows from nothing in the west to 1.2 m
in the east, where a dry wall holds the yard over the road (08, 16): a terrace here, for the terrain is a slope there.
Bell tower (00, 10, 12): boarded, leaning walls, a skirt, a storey with four eight-sided openings with grilles on each side,
a square tent that turns into an octagon. The well under a crooked tree trunk (14, 08) stands where the sight lines of these
two photographs cross; the point on the map is 4 m away, inside a house built since.
guess: the depth of the annex and its western side, windows of the north side behind the tree, the size of the bell tower
(its outline is drawn 0.2 m wider than the eaves built here), its western side, the wall south of the terrace and the kerb at
its north-west corner, the outline of the paving.
"""
import math

from sight_kit import DOWN, Frame, Hole, Sight, lathe, outline
from castle_kit import lerp
from cross_church_parts import (BEAM, EDGE, LOG, LOWER, PANES, ROOF, UPPER, Axes, boarded, bracket, cap, corners, eave,
                                gable_roof, grown, loft, octagon, settle, window)
from cross_church_yard import tower, yard

CHURCH, TOWER = 234868823, 234868824
SILL = 8.85                                                 # of the church, a hand over the ground at its west door
L, A, C, W = 7.15, 2.08, 3.0, 3.3                           # half length, half width of the arms, half sides of the middle
ANNEX_E, ANNEX_N = 5.9, -4.75
PORCH = -1.2, .7                                            # the gap of the skirt roof, u
SKIRT, SKIRT_TOP, REACH, CUT = SILL + 1.5, SILL + 2.65, .74, .75
ARM, RIDGE, MIDDLE, DRUM = SILL + 4.0, SILL + 6.4, SILL + 5.1, SILL + 7.0
OCTAGON, NECK = 2.55, SILL + 10.5
STONE, DOOR = 'limestone_slab__b5ae9d', 'wood_planks__4d3322'
STEP = 'stone_plinth__9c9789'
PLAN = [(-L, A), (-C, A), (-C, W), (C, W), (C, A), (L, A), (L, -A), (ANNEX_E, -A), (ANNEX_E, ANNEX_N), (C, ANNEX_N), (C, -W),
        (PORCH[1], -W), (PORCH[0], -W), (-C, -W), (-C, -A), (-L, -A)]
TABLET = 'metal_painted__2b2724'
BACK = 8                                                    # the side of PLAN that is the north end of the annex
GAP = 11                                                    # the side of PLAN behind the porch


def axes():
    """East along the church, from the middle of its outline."""
    p = outline(CHURCH)
    middle = lambda a, b: lerp(p[a], p[b], .5)
    west, east = middle(7, 8), middle(1, 2)
    n = math.dist(west, east)
    return Axes(lerp(west, east, .5), ((east[0] - west[0]) / n, (east[1] - west[1]) / n))


def lower(m, x, grade):
    """Footing, sill log, boarded lower walls with doors, brackets."""
    plan = [x.at(*p) for p in PLAN]
    base = min(grade(*p) for p in grown(plan, .2)) - .9
    foot, sill = grown(plan, .16), grown(plan, .05)
    loft(m, STONE, [(foot, base), (foot, SILL - .2)])
    loft(m, STONE, [(foot, SILL - .2), (sill, SILL - .19)])
    loft(m, LOG, [(sill, SILL - .19), (sill, SILL + .06), (grown(plan, 0), SILL + .061)])
    for k, (a, b) in enumerate(zip(plan, plan[1:] + plan[:1])):
        f = Frame(a, b)
        west, north = k == len(plan) - 1, k == GAP
        door = Hole(0, SILL + .06, 1.15, 1.52, back=DOOR, deep=.12) if west else \
            Hole(-.1, SILL + .06, .95, 1.6, back=DOOR, deep=.12) if north else None
        m.panel(LOWER, a, b, SILL + .03, SKIRT_TOP - .3, [door] if door else ())
        m.solid(a, b, .22, base, SKIRT_TOP + 1.5)
        if door and m.full:
            leaves(m, f, door, 2 if west else 1)
        if k == BACK and m.full:                             # a dark tablet beside the corner logs (03, 16), its text left out
            f.block(m, TABLET, -f.length / 2 + .3, -f.length / 2 + .66, SILL + .95, SILL + 1.68, -.02, .04)
    if m.full:
        for k, kind in enumerate(corners(plan)):
            if kind > 0:
                for q in (plan[k - 1], plan[(k + 1) % len(plan)]):
                    d = tuple((plan[k][i] - q[i]) / math.dist(plan[k], q) for i in (0, 1))
                    side = (q[0] + plan[k][0]) / 2 - x.at(0, 0)[0], (q[1] + plan[k][1]) / 2 - x.at(0, 0)[1]
                    n = (-d[1], d[0]) if -d[1] * side[0] + d[0] * side[1] < 0 else (d[1], -d[0])
                    bracket(m, (plan[k][0] + n[0] * .075, plan[k][1] + n[1] * .075), d, SILL - .02)


def leaves(m, f, h, count):
    """Posts and lintel of a door, its panels."""
    a, b, y0, y1 = h.s - h.w / 2, h.s + h.w / 2, h.y, h.y + h.h
    for s0, s1, q0, q1 in ((a - .16, a, y0, y1 + .13), (b, b + .16, y0, y1 + .13), (a, b, y1, y1 + .13)):
        f.block(m, BEAM, s0, s1, q0, q1, 0, .07)
    f.block(m, BEAM, a - .16, b + .16, y0 - .1, y0 + .02, -.02, .14)
    wide = h.w / count
    for k in range(count):
        for q0, q1 in ((.1, .6), (.7, 1.0), (1.1, h.h - .1)):
            f.block(m, BEAM, a + wide * k + .1, a + wide * (k + 1) - .1, y0 + q0, y0 + q1, -.115, -.075)
    if count == 2:
        f.block(m, BEAM, h.s - .025, h.s + .025, y0, y1, -.115, -.065)


def skirt(m, x):
    """The skirt roof with fanned corners; it stops at both sides of the porch."""
    plan = [x.at(*p) for p in PLAN]
    rows = ((1.0, 0.0), (.55, .5), (0.0, 1.0))
    rings = [(grown(plan, REACH * r, CUT * r), SKIRT + (SKIRT_TOP - SKIRT) * h) for r, h in rows]
    count = [2 if k > 0 else 1 for k in corners(plan)]
    skip = (sum(count[:GAP + 1]) - 1,)
    loft(m, ROOF, rings, skip)
    eave(m, rings[0][0], rings[-1][0], SKIRT, SKIRT + .32, skip)
    for u, s in zip(PORCH, (1, -1)):
        side = [(u, -W - REACH * r, SKIRT + (SKIRT_TOP - SKIRT) * h) for r, h in rows]
        shape = [x.p(*p) for p in side] + [x.p(u, -W, SKIRT + .32), x.p(u, -W - REACH, SKIRT - .09)]
        m.face(BEAM, [shape[4], shape[0], shape[1], shape[3]], x.way(s, 0))
        m.face(BEAM, [shape[3], shape[1], shape[2]], x.way(s, 0))


def upper(m, x):
    """Walls over the skirt, the roofs of the arms and of the middle."""
    y0 = SKIRT_TOP - .3
    small = lambda s: window(s, SKIRT_TOP + .1, .55, .8)
    tall = lambda s: window(s, SKIRT_TOP + .3, .64, 1.08)
    for sign in (1, -1):
        arm = Axes(x.c, (x.d[0] * sign, x.d[1] * sign))
        wall = lambda p, q, holes=(), colours=(): boarded(m, UPPER, arm.at(*p), arm.at(*q), y0, ARM - .09, holes, colours, .33)
        wall((C, A), (L, A), [small(.25 * sign)])
        wall((L, A), (L, -A), [window(.05, SKIRT_TOP + .1, .66, .98)] if sign > 0 else (), (PANES[1], PANES[2], PANES[2],
                                                                                            PANES[1], PANES[2], PANES[1]))
        wall((L, -A), (C, -A), [small(.25 * sign)] if sign < 0 else ())
        gable_roof(m, arm, A, L, 2.2, ARM, RIDGE)
        middle = lambda p, q, holes=(): boarded(m, UPPER, arm.at(*p), arm.at(*q), y0, MIDDLE - .09, holes, foot=.33)
        middle((-C, W), (C, W), [tall(-.72 * sign), tall(.98 * sign)] if sign > 0 else [tall(-.98), tall(.72)])
        middle((C, W), (C, -W))
    box = lambda o: [x.at(u, v) for u, v in ((-C - o, W + o), (C + o, W + o), (C + o, -W - o), (-C - o, -W - o))]
    loft(m, ROOF, [(box(.32), MIDDLE), (box(-.1), MIDDLE + .28), (box(-1.42), MIDDLE + 1.33)])
    eave(m, box(.32), box(0), MIDDLE, MIDDLE - .09)
    if m.full:
        loft(m, BEAM, [(box(.07), MIDDLE - .26), (box(.07), MIDDLE - .09)])


def drum(m, x):
    ring = octagon(x, OCTAGON)
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        boarded(m, UPPER, a, b, MIDDLE, DRUM - .09, [window(.55, DRUM - 1.0, .32, .5, PANES[2])] if k in (0, 4) else ())
    rows = ((.32, 0), (-.1, .36), (-.5, .93), (-1.4, 2.3), (-2.17, 3.52)) if m.full else ((.32, 0), (-.3, .6), (-2.17, 3.52))
    loft(m, ROOF, [(octagon(x, OCTAGON + o), DRUM + h) for o, h in rows])
    eave(m, octagon(x, OCTAGON + .32), ring, DRUM, DRUM - .09)
    if m.full:
        loft(m, BEAM, [(octagon(x, OCTAGON + .07), DRUM - .25), (octagon(x, OCTAGON + .07), DRUM - .09)])
    cap(m, x, NECK, 1.25, (-x.d[1], x.d[0]))


def annex(m, x):
    """The low room at the north-east: its roof begins right over the skirt."""
    half = (ANNEX_E - C) / 2
    side = Axes(x.at(C + half, 0), (x.d[1], -x.d[0]))        # along it to the north
    y = SKIRT_TOP + .34
    ends = [side.at(1.9, -half), side.at(-ANNEX_N, -half), side.at(-ANNEX_N, half), side.at(1.9, half)]
    for a, b in zip(ends, ends[1:]):
        m.panel(BEAM, b, a, SKIRT_TOP - .3, y - .09)
    gable_roof(m, side, half, -ANNEX_N, 1.4, y, SKIRT_TOP + 1.86, over=.26)


def porch(m, x, grade):
    """Four posts turned with an axe under a small gabled roof, stone steps (01)."""
    mid, half = sum(PORCH) / 2, 1.24
    levels = ((-W, -4.38, .3), (-4.38, -5.3, .55), (-5.3, -5.65, .74))
    base = min(grade(*x.at(mid + s, v)) for s in (-1, 1) for v in (-W, -5.6)) - .8
    for k, (v0, v1, drop) in enumerate(levels):
        wide = 1.2 + .12 * k
        m.box(STEP if k else STONE, x.at(mid, (v0 + v1) / 2), x.d, wide, (v0 - v1) / 2, base, SILL - drop, top=STEP)
        m.deck(wide, (*x.at(mid, v0 - .02), SILL - drop), (*x.at(mid, v1), SILL - drop))
    for s in (-1, 1):
        for v, drop in ((-5.05, .55), (-4.12, .3)):
            post(m, x.at(mid + s * .93, v), SILL - drop, 2.0 + drop)
        m.beam(BEAM, x.p(mid + s * .93, -5.25, SILL + 2.02), x.p(mid + s * .93, -W, SILL + 2.02), .16, .14)
        eaves, top = SILL + 2.0, SILL + 3.0
        m.face(ROOF, [x.p(mid + s * half, v, eaves) for v in (-5.35, -W)] + [x.p(mid, v, top) for v in (-W, -5.35)], x.way(s,
                0, 1.2),
               [(5.35, 0), (W, 0), (W, -1.6), (5.35, -1.6)])
        m.face(BEAM, [x.p(mid + s * half, v, eaves - .07) for v in (-5.35, -W)] + [x.p(mid, v, top - .07) for v in (-W, -5.35)],
               x.way(-s, 0, -1.2))
        m.face(EDGE, [x.p(mid + s * half, v, eaves - h) for v, h in ((-5.35, .07), (-W, .07), (-W, 0), (-5.35, 0))], x.way(s, 0))
        m.beam(LOG, x.p(mid + s * (half + .02), -5.37, eaves - .04), x.p(mid, -5.37, top - .04), .05, .16)
    if m.full:
        f = Frame(x.at(mid + 1, -5.2), x.at(mid - 1, -5.2))
        f.shape(m, UPPER, [(-1.0, SILL + 2.1), (-.5, SILL + 2.22), (.5, SILL + 2.22), (1.0, SILL + 2.1), (0, SILL + 2.88)], 0,
                .05)
        for a, b in ((-1.0, -.5), (-.5, .5), (.5, 1.0)):     # the boarded ceiling, a low vault
            h = lambda s: SILL + (2.1 if abs(s) == 1 else 2.22)
            m.face(LOWER, [f.p(a, h(a), -.02), f.p(b, h(b), -.02), f.p(b, h(b), -1.88), f.p(a, h(a), -1.88)], DOWN)


def post(m, c, y, high):
    """A carved post: blocks with vases between them."""
    m.solid((c[0] - .12, c[1]), (c[0] + .12, c[1]), .12, y, y + high)
    if not m.full:
        m.box(LOG, c, (1, 0), .1, .1, y, y + high)
        return
    rows, h, unit = [(.12, 0), (.12, .4)], .4, (high - .6) / 4
    for _ in range(4):
        rows += [(.075, h + .03), (.125, h + unit * .35), (.07, h + unit - .14), (.12, h + unit - .11), (.12, h + unit)]
        h += unit
    lathe(m, LOG, c, y, rows + [(.075, h + .03), (.12, high - .14), (.12, high)], 8, turn=math.pi / 8)


def benches(m, x, grade):
    """By the walls of the west arm and of the middle (04, 05, 07)."""
    back = (-x.d[0], -x.d[1])
    for u, v, seat, d, length in ((-4.9, A + .95, '7a4a33', x.d, 3.0), (-.2, W + .95, 'b9b6ac', x.d, 2.2),
                                  (-5.5, -A - .95, 'b4622a', back, 2.1), (-2.9, -W - 1.0, 'c9c2ae', back, 2.1)):
        c = x.at(u, v)
        settle(m, c, grade(*c) + .05, d, length, f'wood_planks__{seat}')


def build(m, grade):
    x = axes()
    lower(m, x, grade)
    skirt(m, x)
    upper(m, x)
    drum(m, x)
    annex(m, x)
    porch(m, x, grade)
    benches(m, x, grade)
    tower(m, outline(TOWER), grade)
    yard(m, x, grade)


SIGHTS = {'cross-church': Sight('Церква Воздвиження Чесного Хреста на Карвасарах', CHURCH, build, replaces=(CHURCH, TOWER),
                                reach=40)}
