"""The mansion on Shevchenka street 17 (the Peasants' bank of old), OpenStreetMap way 124495877. State of 2017.

Photographs a-shev-17/00 (2016), 01 (2017), 03 (2015), 04 (2014) were fitted together with a camera each on the mapped
28.6 m of the front: windows come out within two pixels. A white front of two storeys, five axes between two pavilions that
stand 1.4 m out. Pavilion: 6.8 m wide, cut joints on its corners, a window of three lights below, a balcony on balusters and
twin arched windows under a wide arch above (02 shows its relief close), cornice at 11.8 m, terrace with a railing, four
pedestals with vases. Middle: eaves at 11.1 m, tin hipped roof with a half round dormer, two brown pipes, a porch with a curved
gable. Grey plinth. 00 shows a red brick gable behind the northern corner: the rear wing. Before the front a bed with thujas,
a white kerb, two white lamps, two faceted planters; an
asphalt landing and two low steps before the door (00, 01, 03). The ground falls from the wall to the kerb there: the terrain is
levelled to that by a pad. The sign over the door and the notices in the windows are left out.
guess: the windows of all sides but the front, the back, the low part behind the southern end, the rear wing beyond its
gable, how far the concrete fence goes.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from old_roofs import Roof
from shevchenka_17_kit import GLASS, IRON, PLINTH, SHADE, TIN, WHITE, WOOD, Wall, arc, bars, panel, rail, ribbon, run
from shevchenka_17_middle import middle
from shevchenka_17_pavilion import inner_side, pavilion, rustic
from shevchenka_17_top import DEEP, STEP, WIDE
from shevchenka_17_yard import yard
from sight_kit import UP, Sight, walls

WAY = 124495877
Y = 86.2                                                    # zero of all heights: the ground before the door
BACK, TOP, EDGE, PITCH = 18.85, 10.9, 11.2, .345             # depth of the main body, its walls, its eaves, its roof
BRICK, YELLOW, BRICK_DARK = 'brick_red__a9593f', 'plaster_worn__cdb373', 'brick_red__874531'
CORNICE = [(0, 10.5), (.05, 10.53), (.05, 10.6), (.03, 10.8), (.34, 10.92), (.48, 11.05)]


def corner(x, z):
    """The mapped corner next to a point."""
    return min(walls(WAY), key=lambda p: math.dist(p, (x, z)))


def window(m, w, s, y, h, wide=1.25, trim=WHITE):
    """A plain window with a flat frame and a sill: the sides no photograph shows. The hole goes to the wall."""
    bars(m, w, WOOD, s, y, wide, h, (.5,), (.7,), -.07)
    left, right = s - wide / 2, s + wide / 2
    for a, b, c, d in ((left - .2, left - .02, y, y + h + .2), (right + .02, right + .2, y, y + h + .2),
                       (left - .02, right + .02, y + h + .02, y + h + .2)) if m.full else ():
        rail(m, w, trim, a, b, c, d, 0, .05)
    if m.full:
        w.block(m, trim, left - .26, right + .26, y - .1, y + .012, -.05, .1)
    return w.hole(s, y, wide, h, back=GLASS, deep=.2)


def flank(m, w, axes, top=TOP, low=2.36, strings=True):
    """A plastered side of the main body: grey plinth, two strings, two rows of windows."""
    holes = [window(m, w, s, y, h) for s in axes for y, h in ((low, 2.28), (6.99, 2.3 if top > 10 else 1.9))]
    panel(m, w, WHITE, 0, w.length, w.foot, top, holes)
    run(m, w, PLINTH, 0, w.length, [(.06, w.foot), (.06, 1.48), (0, 1.52)])
    if strings and m.full:
        run(m, w, WHITE, 0, w.length, [(0, 2.16), (.05, 2.18), (.1, 2.28), (.1, 2.33), (0, 2.35)])
        run(m, w, WHITE, 0, w.length, [(0, 5.6), (.06, 5.66), (.1, 5.84), (.18, 5.9), (.18, 5.96), (0, 6.0)])


def front(m, f):
    """Plinth and sill string round the pavilions, then the pavilions and the middle."""
    south = f.length - WIDE
    for s0 in (0, south):
        run(m, f, PLINTH, s0 - .06, s0 + WIDE + .06, [(.07, f.foot), (.07, 1.48), (0, 1.52)])
        run(m, f, WHITE, s0 - .1, s0 + WIDE + .1, [(0, 2.16), (.05, 2.18), (.11, 2.28), (.11, 2.33), (0, 2.35)])
        pavilion(m, f, s0)
        side = inner_side(m, f, s0, s0 == 0)
        run(m, side, PLINTH, 0, STEP, [(.06, f.foot), (.06, 1.48), (0, 1.52)])
        run(m, side, WHITE, 0, STEP, [(0, 2.16), (.05, 2.18), (.1, 2.28), (.1, 2.33), (0, 2.35)])
    for a, b in ((WIDE, 12.55), (15.95, south)):
        run(m, f, PLINTH, a, b, [(.06, f.foot), (.06, 1.48), (0, 1.52)], -STEP)
    middle(m, f, south)


def body(m, f, foot):
    """The two flanks, the back and the low part behind the southern end."""
    at, end = f.at, f.length
    north, south = Wall(at(0, -BACK), at(0, 0), Y, foot), Wall(at(end, 0), at(end, -BACK), Y, foot)
    flank(m, north, (4.9, 8.4, 11.9, 15.4))
    flank(m, south, (3.4, 6.9, 10.4, 13.9, 17.2))
    rustic(m, north, BACK - 1.1, BACK)
    rustic(m, south, 0, 1.1)
    back = Wall(at(end, -BACK), at(0, -BACK), Y, foot)
    flank(m, back, (10.6, 13.9, 17.2), strings=False)
    for w, a, b in ((north, 0, BACK - DEEP + .12), (south, DEEP - .12, BACK), (back, -.48, end + .48)):
        run(m, w, WHITE, a, b, CORNICE)
        run(m, w, TIN, a - .04 * (w is back), b + .04 * (w is back), [(.4, 11.05), (.53, 11.07), (.53, 11.18), (.5, 11.2)])
    toward = tuple(-k for k in back.f.out)                  # the backs of both corners of the cornice, seen from the street
    for mat, reach, y0, y1 in ((WHITE, .48, 10.5, 11.05), (TIN, .52, 11.05, 11.2)):
        for a, b in ((-reach, 0), (end, end + reach)):
            m.face(mat, [back.p(a, y0), back.p(b, y0), back.p(b, y1), back.p(a, y1)], toward)
    inner, outer = at(end - 8.8, -BACK), at(end - 8.8, -23.8)
    rear = [Wall(at(end, -BACK), at(end, -23.8), Y, foot), Wall(at(end, -23.8), outer, Y, foot), Wall(outer, inner, Y, foot)]
    for w, axes, slope in zip(rear, ((2.5,), (2.2, 6.4), ()), ((10.3, 9.3), None, (9.3, 10.3))):
        flank(m, w, axes, 9.3)
        if slope:
            w.shape(m, WHITE, [(0, 9.3), (w.length, 9.3), (w.length if slope[1] > 10 else 0, 10.3)], 0)
    lean = [f.p(s, y, o) for s, y, o in ((end - 9.05, 10.36, -BACK), (end + .25, 10.36, -BACK), (end + .25, 9.28, -24.1),
                                         (end - 9.05, 9.28, -24.1))]
    m.face(TIN, lean, UP)
    m.face(SHADE, [(x, y - .1, z) for x, y, z in lean], (0, -1, 0))
    for a, b in zip(lean, lean[1:] + lean[:1]):
        middle_x, middle_z = (a[0] + b[0]) / 2 - at(end - 4.4, -21.4)[0], (a[2] + b[2]) / 2 - at(end - 4.4, -21.4)[1]
        m.face(TIN, [a, b, (b[0], b[1] - .1, b[2]), (a[0], a[1] - .1, a[2])], (middle_x, 0, middle_z))
    return [north, south, back, *rear]


def roof(m, f):
    """The hipped roof, cut away where it would come out through the pavilions, its dormer and the aerial mast."""
    at, end = f.at, f.length
    whole = Roof([at(0, -STEP), at(end, -STEP), at(end, -BACK), at(0, -BACK)], [(0, .5 * PITCH), (30, 30.5 * PITCH)], .5)
    ox, oz = at(0, 0)
    local = lambda p: ((p[0] - ox) * f.f.d[0] + (p[1] - oz) * f.f.d[1], (p[0] - ox) * f.f.n[0] + (p[1] - oz) * f.f.n[1])
    for i, face in whole.faces():
        ring = [(x, z) for x, _, z in face]
        behind = Roof.cut(ring, lambda p: -DEEP + .1 - local(p)[1])
        before = Roof.cut(ring, lambda p: local(p)[1] + DEEP - .1)
        for value in (lambda p: local(p)[0] - .1, lambda p: end - .1 - local(p)[0]):
            before = Roof.cut(before, value) if len(before) > 2 else before
        for part in (behind, before):
            if len(part) > 2:
                m.face(TIN, [(x, Y + EDGE + whole.rise(whole.inset(i, (x, z))), z) for x, z in part], UP)
    for a, b in ((-.5, .1), (end + .5, end - .1)):          # the open end of the eaves beside a pavilion
        m.face(TIN, [f.p(a, EDGE, .12 - DEEP), f.p(b, EDGE, .12 - DEEP), f.p(b, EDGE + .6 * PITCH, .12 - DEEP)], f.f.out)
    high = lambda o: EDGE + (-STEP + .5 - o) * PITCH
    if m.full:
        seams(m, f, high)
    dormer(m, f, high)
    if m.full:
        top = f.p(15.87, 16.7, -9.8)
        m.beam(IRON, f.p(15.87, 13.9, -9.8), top, .06)
        for y in (15.0, 15.45, 15.9, 16.3, 16.6):
            m.beam(IRON, f.p(15.67, y, -9.8), f.p(16.07, y, -9.8), .035)
            for k in (-1, 1):
                m.beam(IRON, f.p(15.87 + k * .2, y, -9.8), f.p(15.87 + k * .2, y + .12, -9.8), .06)


def seams(m, f, high):
    """Standing seams of the slope over the street."""
    for k in range(1, 29):
        s = float(k)
        low = -STEP + .45 if WIDE + .1 < s < f.length - WIDE - .1 else -DEEP - .05
        up = max(-10.1, -STEP - min(s, f.length - s))
        if low - up > .5 and not (17.8 < s < 19.1):
            m.beam(TIN, f.p(s, high(low) + .015, low), f.p(s, high(up) + .015, up), .035)


def dormer(m, f, high):
    """Half a barrel of tin with a round-headed light."""
    s, o, r = 18.45, -4.05, .58
    base = high(o)
    steps = 12 if m.full else 5
    ribbon(m, f, WHITE, arc(s, base, r - .1, r - .1, steps=steps), arc(s, base, r, r, steps=steps), o + .04, .1)
    f.shape(m, GLASS, [(s + r * .95, base - .03), *arc(s, base, r * .95, r * .95, steps=steps), (s - r * .95, base - .03)], o)
    f.block(m, WHITE, s - r, s + r, base - .08, base + .05, o - .1, o + .05)
    if m.full:
        f.block(m, WHITE, s - .02, s + .02, base, base + r - .08, o - .05, o + .03)
    rim = arc(s, base, r + .03, r + .03, steps=steps)
    for a, b in zip(rim, rim[1:]):
        out = ((a[0] + b[0]) / 2 - s, (a[1] + b[1]) / 2 - base)
        ends = [o - (y - base) / PITCH - .15 for _, y in (a, b)]
        m.face(TIN, [f.p(*a, o + .08), f.p(*b, o + .08), f.p(*b, ends[1]), f.p(*a, ends[0])],
               (f.f.d[0] * out[0], out[1], f.f.d[1] * out[0]))


def rear_wing(m, foot):
    """The brick wing behind: its gable looks to the street past the northern corner. Yellow plaster below, brick above."""
    nw, ne, se = corner(518.3, -742.4), corner(544.1, -743.5), corner(544.7, -728)
    sw = (nw[0] + se[0] - ne[0], nw[1] + se[1] - ne[1])      # hidden in the main body
    west, north, east = Wall(nw, sw, Y, foot), Wall(ne, nw, Y, foot), Wall(se, ne, Y, foot)
    south = Wall(sw, se, Y, foot)
    eaves, ridge = 7.5, 9.85
    for w, axes in ((west, (2.2, 4.9)), (north, (4, 9, 14, 19, 23.5)), (east, ()), (south, (6.5, 11.5, 16.5, 21.5))):
        panel(m, w, YELLOW, 0, w.length, w.foot, 5.1, [window(m, w, s, 2.5, 1.9, 1.1) for s in axes])
        panel(m, w, BRICK, 0, w.length, 5.1, eaves, [window(m, w, s, 5.45, 1.6, 1.1, BRICK_DARK) for s in axes])
        run(m, w, WHITE, 0, w.length, [(0, 5.02), (.08, 5.06), (.08, 5.16), (0, 5.2)])
        for y in (7.2, 7.4) if m.full else ():
            run(m, w, BRICK_DARK, 0, w.length, [(0, y), (.06, y + .01), (.06, y + .08), (0, y + .09)])
        if w in (west, east):
            w.shape(m, BRICK, [(0, eaves), (w.length, eaves), (w.length / 2, ridge)], 0)
    slope = (ridge - eaves) / (west.length / 2)
    for sign, w in ((1, north), (-1, south)):
        half, a, b = west.length / 2, -.3, w.length + .3
        edge = [w.p(a, eaves + .08 - .4 * slope, .4), w.p(b, eaves + .08 - .4 * slope, .4), w.p(b, ridge + .08, -half),
                w.p(a, ridge + .08, -half)]
        m.face(TIN, edge, UP)
        low = [(x, y - .12, z) for x, y, z in edge]
        m.face(WOOD, low, (0, -1, 0))
        n, d = w.f.out, w.f.d
        for i, out in ((0, n), (1, (d[0], 0, d[1])), (3, (-d[0], 0, -d[1]))):
            j = (i + 1) % 4
            m.face(TIN, [edge[i], edge[j], low[j], low[i]], out)
    return [north, east, Wall(corner(521.8, -727), se, Y, foot), Wall(nw, corner(518.5, -735.8), Y, foot)]


def build(m, grade):
    f = Wall(corner(502.5, -735.1), corner(503.8, -706.5), Y, 0)
    foot = f.foot = min(grade(*p) for p in walls(WAY)) - 1.0 - Y
    front(m, f)
    around = body(m, f, foot)
    roof(m, f)
    around += rear_wing(m, foot)
    for w in around:
        w.solid(m, 0, w.length, 9)
    south = f.length - WIDE
    for s0, s1 in ((0, WIDE), (south, f.length)):
        f.solid(m, s0, s1, 11)
    for s in (WIDE - .3, south + .3):
        m.solid(f.at(s, 0), f.at(s, -STEP), .3, Y + foot, Y + 11)
    m.solid(f.at(WIDE, -STEP - .35), f.at(south, -STEP - .35), .3, Y + foot, Y + 11)
    for s in (12.95, 15.55):
        m.solid(f.at(s, -STEP), f.at(s, -.25), .38, Y + foot, Y + 5)
    yard(m, f, grade)


SIGHTS = {'shevchenka-17': Sight('Особняк на вулиці Шевченка, 17', WAY, build, replaces=(WAY,), reach=40)}
