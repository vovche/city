"""The white house at the bend of Svidnytskoho Street: a gable with an attic window to the lane, a lower wing beside it.

The front follows a Google Street View screenshot of June 2015 that a player sent for reference. guess: the yard side, the south wall and the back.
"""
from sight_kit import flight
from skoro_kit import WHITE, Face, Win

LIME, SLATE, UNDER = 'plaster_worn__ebe9e2', 'roof_slate__9a9184', 'wood_planks__8f8a80'
SOCLE, DOOR, BRICK = 'plaster_worn__b9b5aa', 'wood_planks__6d4a35', 'brick_red__a8705a'
SE, NE, NW, SW = (-726.05, -194.32), (-725.39, -206.2), (-741.34, -207.07), (-742.0, -195.21)
GABLE, WING = 7.6, 8.0              # width of the gable along the lane, depth of the wing behind the lane
EAVE, TOP, WING_EAVE, WING_TOP = 3.1, 5.8, 3.0, 5.2
SLOPE = (TOP - EAVE) / (GABLE / 2)


def white_house(m, grade):
    foot = min(grade(*p) for p in (SE, NE, NW, SW)) - .4
    base = max(grade(*p) for p in (SE, NE)) + .1
    long, deep = 11.9, 15.97
    d = [(NE[k] - SE[k]) / long for k in (0, 1)]
    w = [(SW[k] - SE[k]) / deep for k in (0, 1)]
    at = lambda s, t: (SE[0] + d[0] * s + w[0] * t, SE[1] + d[1] * s + w[1] * t)
    p = lambda s, t, h: (at(s, t)[0], base + h, at(s, t)[1])

    def wall(a, b, high, wins=(), door=None):
        f = Face(a, b, base)
        e = f.length / 2
        holes = [Win(s, 1.15, wide, 1.4) for s, wide in wins]
        if door is not None:
            holes.append(Win(door, .15, .95, 2.05, back=DOOR, panes=1, bars=0))
        f.sheet(m, LIME, -e, e, foot - base, high, holes)
        f.slab(m, SOCLE, -e, e, foot - base, .15, .05)
        for win in holes:
            if win.back != DOOR:
                f.glaze(m, win)
                f.sill(m, WHITE, win)
            elif not m.full:
                f.glaze(m, win)
        m.solid(f.at(-e, -.25), f.at(e, -.25), .25, foot, base + high)
        return f

    front = wall(at(0, 0), at(GABLE, 0), EAVE, ((-1.15, .95), (1.2, .95)))
    wall(at(GABLE, 0), at(long, 0), WING_EAVE, ((-.3, .95),))
    yard = wall(at(long, 0), at(long, WING), WING_EAVE, ((-2.2, .95),), door=1.4)
    wall(at(long, WING), at(GABLE, WING), WING_EAVE)
    wall(at(GABLE, WING), at(GABLE, deep), EAVE, ((0, 1.0),))
    back = wall(at(GABLE, deep), at(0, deep), EAVE, ((0, 1.0),))
    wall(at(0, deep), at(0, 0), EAVE, ((-4.5, 1.0), (0, 1.0), (4.5, 1.0)))
    step = yard.at(1.4, 1.3)
    flight(m, SOCLE, step, yard.at(1.4, .05), .7, grade(*step), base + .15, grade=grade)

    for f in (front, back):             # the gables, a small attic window in the front one
        m.face(LIME, [f.p(-GABLE / 2, EAVE), f.p(GABLE / 2, EAVE), f.p(0, TOP)], f.out)
    attic = Win(0, 3.75, .6, .75, bars=0)
    front.quad(m, 'glass__3a444d', -.3, .3, 3.75, 4.5, .03)
    if m.full:
        front.ribbon(m, WHITE, attic.curve(), attic.curve(.09), .06)
        front.quad(m, WHITE, -.03, .03, 3.75, 4.5, .05)
    m.face(LIME, [yard.p(-WING / 2, WING_EAVE), yard.p(WING / 2, WING_EAVE), yard.p(0, WING_TOP)], yard.out)

    out = .35                           # how far the slates pass the walls
    low = EAVE - out * SLOPE
    fall = (WING_TOP - WING_EAVE) / (WING / 2)
    joint = GABLE / 2 + (TOP - WING_TOP) / SLOPE
    side = GABLE / 2 + (TOP - WING_EAVE + out * fall) / SLOPE
    slopes = [([(-out, -out, low), (GABLE / 2, -out, TOP), (GABLE / 2, deep + out, TOP), (-out, deep + out, low)], (-d[0],
              -d[1])),
              ([(GABLE + out, -out, low), (GABLE / 2, -out, TOP), (GABLE / 2, deep + out, TOP), (GABLE + out, deep + out,
               low)], d)]
    for t, way in ((-out, -1), (WING + out, 1)):
        eave = WING_EAVE - out * fall
        slopes.append(([(joint, WING / 2, WING_TOP), (long + out, WING / 2, WING_TOP), (long + out, t, eave), (side, t, eave)],
                       (w[0] * way, w[1] * way)))
    for ring, (x, z) in slopes:
        m.face(SLATE, [p(s, t, h + .06) for s, t, h in ring], (x * .6, 1, z * .6))
        if m.full:
            m.face(UNDER, [p(s, t, h - .03) for s, t, h in ring], (-x * .6, -1, -z * .6))
            for (s0, t0, h0), (s1, t1, h1) in zip(ring, ring[1:] + ring[:1]):
                for sign in (1, -1):
                    n = (sign * ((s1 - s0) * w[0] - (t1 - t0) * d[0]), 0, sign * ((s1 - s0) * w[1] - (t1 - t0) * d[1]))
                    m.face(UNDER, [p(s0, t0, h0 - .03), p(s1, t1, h1 - .03), p(s1, t1, h1 + .06), p(s0, t0, h0 + .06)], n)
    for s, t, wide in ((3.0, 5.2, .24), (9.6, 4.6, .3)):
        m.box(BRICK, at(s, t), d, wide, wide, base + 4.2, base + 6.6)
        m.box(SOCLE, at(s, t), d, wide + .06, wide + .06, base + 6.6, base + 6.72, bottom=True)
