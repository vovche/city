"""Parts of the brick house at Shevchenka street 49: mouldings of upright bricks, windows, rough corners, the foot.

Heights are metres over the sill course of the ground floor. Colours: photograph a-shev-49/00 (May 2015, noon).
"""
from lesi_38_parts import window
from lesi_55_parts import cellar, ears, plane
from sight_kit import shade

BRICK, OCHRE, JOINT = 'brick_old__e2d6bc', 'plaster_worn__d9c6a3', 'plain__a48f6c'
ROUGH, EDGE, FOOT = 'plaster_worn__c8b797', 'plaster_worn__dfd0b1', 'plaster_worn__8f8a82'
FRAME, ROOF, DARK = 'plain__e6e9e8', 'roof_tin__5e4a44', 'metal_painted__3a302d'
ZINC, RUST, DOOR = 'metal_painted__8b929a', 'metal_painted__8a4f38', 'metal_painted__4d443e'
SLAB, GREEN = 'stone_plinth__9a968d', 'metal_painted__2f9277'

FOOT_TOP, LOW, TOP = -.94, -4.9, 8.06
SILLS = [(0, -.32), (.05, -.32), (.05, -.27), (.12, -.07), (.15, -.06), (.15, 0), (0, .03)]
FLOORS = [(0, 2.86), (.06, 2.86), (.07, 2.9), (.12, 3.1), (.17, 3.12), (.23, 3.3), (.26, 3.31), (.26, 3.37), (0, 3.43)]
UPPER = [(o, y + 4.23) for o, y in SILLS]
HEADS = [(o, y + 7.0) for o, y in SILLS]
CORNICE = [(0, 7.36), (.06, 7.36), (.07, 7.4), (.17, 7.62), (.22, 7.64), (.24, 7.72), (.36, 7.97), (.4, 7.98),
           (.4, 8.05), (0, 8.06)]
BANDS = SILLS, FLOORS, UPPER, HEADS, CORNICE
GROUND, ABOVE = (.1, 2.07, 1.42), (4.27, 6.31, 5.53)        # sill, head, crossbar


def joints(m, f, profile, s0, s1, step=0.0, pitch=.086):
    """The dark joints between the upright bricks on the slanting faces of a moulding."""
    if not m.full:
        return
    count = round((s1 - s0) / pitch)
    n = f.f.out
    for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
        if y1 - y0 < .15 or y1 - y0 > .35 or not o1 > o0 > 0:
            continue
        for k in range(1, count):
            s = s0 + (s1 - s0) * k / count
            a, b, c, d = (f.p(u, v, o + step + .004) for u, v, o in
                          ((s - .006, y0, o0), (s + .006, y0, o0), (s + .006, y1, o1), (s - .006, y1, o1)))
            m.face(JOINT, [a, b, c, d], (n[0], -.4, n[2]))


def bands(m, f, seen, gap=None):
    """All mouldings of one side round both corners; `gap`: from, to, metres forward of a part that carries its
    own."""
    pieces = [(0, f.length, (1, 1), 0)]
    if gap:
        a, b, step = gap
        pieces = [(0, a, (1, 0), 0), (b, f.length, (0, 1), 0), (a, b, (0, 0), step)]
    for profile in BANDS:
        for s0, s1, mitre, step in pieces:
            f.moulding(m, OCHRE if m.full else BRICK, profile, s0, s1, mitre, step)
            if seen:
                joints(m, f, profile, s0, s1, step)


def opening(m, f, s0, s1, rows, o=0.0):
    """White plastic window with a crossbar: one post under it, or two full posts in a wide one."""
    y0, y1, rail = rows
    wide = s1 - s0
    posts = (s0 + wide * .32, s0 + wide * .68) if wide > 1.6 else ()
    return window(m, f, s0, s1, y0, y1, rail, posts, () if posts else ((s0 + s1) / 2,), FRAME)


def crown(m, f, s0, s1):
    """Over a window of the ground floor: a rough field between two hanging strips, a keystone."""
    c = (s0 + s1) / 2
    if not m.full:
        f.block(m, ROUGH, s0 - .15, s1 + .15, 2.1, 2.45, -.05, .05)
        return
    f.block(m, ROUGH, s0 - .06, s1 + .06, 2.07, 2.43, -.05, .018)
    for a, b in ((s0 - .16, s0 - .06), (s1 + .06, s1 + .16)):
        f.block(m, EDGE, a, b, 1.38, 2.46, -.05, .04)
    f.shape(m, EDGE, [(c - .09, 2.07), (c + .09, 2.07), (c + .12, 2.5), (c - .12, 2.5)], .06, .08)


def corner(m, f, wide, left):
    """A rough strip at one end of a wall between two smooth edges."""
    at = (lambda a, b: (a, b)) if left else (lambda a, b: (f.length - b, f.length - a))
    for y0, y1 in ((FOOT_TOP + .01, -.3), (.02, 2.88), (3.4, 3.93), (4.25, 6.7), (7.02, 7.38)):
        f.block(m, ROUGH, *at(.13, wide - .1), y0, y1, -.05, .03)
        if m.full:
            f.block(m, EDGE, *at(.0, .13), y0, y1, -.05, .045)
            f.block(m, EDGE, *at(wide - .1, wide), y0, y1, -.05, .045)


def side(m, f, places, seen, blind=(), cellars=(), gap=None):
    """One side of the house: `places` are the openings of both floors, `blind` those that lie under the staircase."""
    holes = [opening(m, f, a, b, rows) for a, b in places if (a, b) not in blind for rows in (GROUND, ABOVE)]
    plane(m, f, BRICK, 0, f.length, FOOT_TOP, TOP, 0, holes, shade(BRICK, .86))
    for a, b in places:
        crown(m, f, a, b)
    low = [cellar(m, f, a, b, y0, y1, .08, DARK) for a, b, y0, y1 in cellars]
    plane(m, f, FOOT, 0, f.length, LOW, FOOT_TOP, .08, low)
    ears(m, f, FOOT, 0, f.length, LOW, FOOT_TOP, .08)
    f.block(m, shade(FOOT, 1.08), -.08, f.length + .08, FOOT_TOP - .02, FOOT_TOP + .025, -.02, .1)
    bands(m, f, seen, gap)
    f.solid(m, 0, f.length, LOW, 8)


def pipe(m, f, s, low, wall=0.0):
    """A rainwater pipe from the eaves, bent round the mouldings."""
    if not m.full:
        return
    o = wall + .34
    f.tube(m, ZINC, [(s, 8.0, wall + .62), (s, 7.85, wall + .62), (s, 7.2, o - .1), (s, 3.6, o - .1), (s, 3.4, o),
                     (s, 2.95, o),
                     (s, 2.75, o - .14), (s, .1, o - .14)], .12)
    f.block(m, ZINC, s - .12, s + .12, 7.92, 8.1, wall + .5, wall + .74)
    if low < 0:
        f.tube(m, ZINC, [(s, .1, o - .14), (s, -.4, o - .1), (s, low + .3, o - .1), (s, low + .12, o + .1)], .12)
    for y in (1.2, 5.0, 6.4):
        f.block(m, shade(ZINC, .7), s - .08, s + .08, y, y + .04, -.02, o - .06)
