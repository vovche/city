"""Zarvanska 15: the neglected brick house south of the plot wall, as it stood in 2015-2020.

Photos: w_034 and w_073 (2016; the number plate «Зарванська 15» at the corner), w_145, w_150, w_104, w_170, and w_159
(2020) for the colours of the street front and the dark roof with a grey gable over its lower southern third.
Later state: w_006 (2023) shows the north wall down, w_204 (2024) new red brick with white windows behind the plot
wall; no photograph shows the street front after 2020, so the last one that is known is modelled.
The seven bays and the lower part together are longer than way 193652298; here they are fitted into its outline.
A guess: the glazing of the ground floor openings, all of the east and south walls, the roof over the seven bays,
how deep the dark roof goes.
"""
from front_kit import patch
from pink_parts import Arch, mould, wall
from piatnytska_kit import bare_roof, pipe
from town_kit import GLASS, Hole, wall_to

OCHRE, DIRTY, SHOP = 'plaster_old__b3a589', 'plaster_old__a39c8c', 'plaster_old__c4beb0'
BRICK, PEACH, LIME = 'brick_old__8a6352', 'plaster_worn__cfa98c', 'plaster_worn__d3cfc2'
STONE, LEDGE, GREY = 'stone_rubble__8f8778', 'stone_plinth__9d968a', 'plaster_worn__8b8d95'
DARK, OLD_ROOF, SILVER = 'roof_metal_tile__3a3a44', 'roof_slate__7f7a72', 'roof_tin__b4b8b8'
SASH, BOARD, SHUT = 'wood_planks__4e4438', 'wood_planks__3c3835', 'metal_painted__3c4247'
STAIN = 'plaster_old__958e80'
G = 55.85
FLOOR, EAVE, LOW = G + 3.85, G + 8.15, G + 7.2                # the storey, the eaves of both parts
JOINT = 15.2                                                  # where the lower part begins, from the north corner
WINDOWS = [2.0 + 2.05 * k for k in range(7)]
CREST = [(0, 8.3), (1.5, 9.0), (3.9, 9.5), (5.8, 9.8), (6.9, 10.35), (8.7, 10.95), (11, 10.2), (14, 9.2), (17.25, 8.2)]


def street(m, f, low, grade):
    h = f.length / 2
    at = lambda t: t - h
    j = at(JOINT)
    # upper storey: seven tall windows close together
    high = [Hole(at(t), G + 4.85, 1.0, 2.15, back=GLASS, deep=.22) for t in WINDOWS]
    wall(m, f, OCHRE, -h, j, FLOOR, EAVE, high, SASH)
    for x in high:
        f.block(m, LEDGE, x.s - .6, x.s + .6, x.y - .1, x.y - .01, -.05, .12)
        if m.full:
            f.block(m, DIRTY, x.s - .58, x.s + .58, G + 4.05, G + 4.6, -.02, .035)
            f.block(m, DIRTY, x.s - .6, x.s + .6, x.y + 2.15, x.y + 2.28, -.02, .07)
    for l, r in ((-h, .8 - h), (j - .45, j)):
        f.block(m, DIRTY, l, r, FLOOR + .1, EAVE - .5, -.03, .09)
    # shops below: a broad window, three narrow ones, a gateway
    shops = [Hole(at(2.75), G + .85, 2.1, 2.3, back=GLASS, deep=.25)]
    shops += [Hole(at(t), G + .85, 1.0, 2.3, back=GLASS, deep=.25) for t in (5.4, 7.2, 9.0)]
    door = Hole(at(12.2), G + .12, 2.7, 3.1, back=BOARD, deep=.4)
    wall(m, f, SHOP, -h, j, low, FLOOR, [*shops, door], SASH)
    for x in shops:
        for u in (-1, 1):
            f.block(m, LIME, *sorted((x.s + u * x.w / 2, x.s + u * (x.w / 2 + .14))), x.y, x.y + x.h + .12, -.03, .05)
    f.block(m, LIME, -h, .95 - h, G + .35, FLOOR - .3, -.03, .13)
    for l, r in ((1.35, 4.15), (4.6, 9.8)):                   # rubble under the windows with a slab on it
        f.block(m, STONE, at(l), at(r), low, G + .62, -.03, .3)
        f.block(m, LEDGE, at(l) - .06, at(r) + .06, G + .62, G + .74, -.03, .4)
    f.block(m, STONE, at(-.05), at(1.0), low, G + .22, -.03, .3)
    f.block(m, LEDGE, at(-.1), at(1.05), G + .22, G + .34, -.03, .36)
    f.block(m, LEDGE, door.s - 1.4, door.s + 1.4, low, G + .1, .0, .35)
    f.block(m, 'metal_painted__5c6a52', door.s - 1.4, door.s + 1.4, G + 3.2, G + 3.42, -.02, .2)
    mould(m, f, -h, j, FLOOR, [(-.25, -.1, .1), (-.1, .06, .24)], (1, 0), LEDGE)
    mould(m, f, -h, j, EAVE, [(-.55, -.4, .1), (-.4, -.2, .22), (-.2, .02, .38)], (1, 0), DIRTY)
    # the lower part: peach over whitewash, a dark awning between them
    lights = [Hole(at(t), G + 4.6, .95, 1.6, back=GLASS, deep=.2) for t in (17.2, 20.2)]
    wall(m, f, PEACH, j, h, FLOOR - .2, LOW, lights, SASH)
    doors = [Hole(at(t), G + .3, 1.05, 2.3, back=SHUT, deep=.2) for t in (17.2, 20.2)]
    wall(m, f, LIME, j, h, low, FLOOR - .2, doors)
    f.block(m, LEDGE, j, h, low, G + .28, -.03, .1)
    f.block(m, SHUT, j - .1, h - .4, G + 3.05, G + 3.13, .0, .9)
    for x in lights:
        f.block(m, LEDGE, x.s - .55, x.s + .55, x.y - .09, x.y - .01, -.05, .1)
    if m.full:                                                # bricks laid bare under the eaves and by the corner
        for t, y, a, b in ((6.1, 7.4, .8, .16), (11.4, 7.4, .9, .18), (3.0, 7.42, .5, .14)):
            patch(m, f, BRICK, at(t), G + y, a, b, .03)
        pipe(m, f, j + .1, grade(*f.at(j, .3)), LOW + .3, 'metal_painted__6f7274')


def north(m, f, low):
    """Peeled plaster with two blind arches under a broken gable of bare brick; t is the way from the street."""
    h = f.length / 2
    at = lambda t: h - t
    niche = Arch(at(1.75), G + 3.15, 2.1, 2.05, .35, 'plaster_old__b9b8b2', .22)
    cellar = Arch(at(2.1), G + 1.0, 2.4, 1.2, .4, 'plain__2a2723', .4)
    f_low = [(0, 6.95), (3.6, 6.4), (7.7, 5.95), (17.25, 5.7)]
    wall(m, f, DIRTY, -h, h, low, G + 5.6, [niche, cellar])
    f.shape(m, DIRTY, [(at(t), G + y) for t, y in f_low] + [(at(17.25), G + 5.6), (at(0), G + 5.6)], 0)
    f.shape(m, BRICK, [(at(t), G + y) for t, y in f_low] + [(at(t), G + y) for t, y in reversed(CREST)], 0)
    back = [(at(t), G + y) for t, y in CREST] + [(at(17.25), G + 7.4), (at(0), G + 7.4)]
    type(f)(f.at(h, -.4), f.at(-h, -.4)).shape(m, BRICK, [(-s, y) for s, y in back], 0)
    for (t0, y0), (t1, y1) in zip(CREST, CREST[1:]):          # the broken top, a wall thick
        rim = [(t0, y0, 0), (t1, y1, 0), (t1, y1, -.4), (t0, y0, -.4)]
        m.face(BRICK, [f.p(at(t), G + y, o) for t, y, o in rim], (0, 1, 0))
    f.block(m, 'brick_old__8d5a47', at(4.25), at(3.65), G + 9.2, G + 10.75, -.45, .02)
    f.block(m, LEDGE, at(1.0), at(-.02), FLOOR - .1, FLOOR + .06, -.03, .24)
    f.block(m, DIRTY, at(.9), at(0), G + 5.4, EAVE - .5, -.03, .06)
    if m.full:
        f.block(m, LEDGE, at(7.5), at(.9), G + 6.0, G + 6.08, -.03, .05)
        for k in range(16):                                   # odd bricks left along the edge
            t, y = .6 + k * .98, 0
            for (t0, y0), (t1, y1) in zip(CREST, CREST[1:]):
                if t0 <= t < t1:
                    y = y0 + (y1 - y0) * (t - t0) / (t1 - t0)
            f.block(m, BRICK, at(t + .42), at(t), G + y - .25, G + y + .03 + .06 * (k * 7 % 3), -.38, -.02)
        for t, y, a, b in ((4.2, 5.0, 1.0, .3), (6.6, 4.7, 1.5, .5), (4.6, 3.6, 1.7, .4), (8.2, 3.5, 1.6, .45),
                           (10.5, 4.6, 1.8, .6), (12.6, 3.4, 1.7, .5), (2.0, 2.75, 1.7, .28)):
            patch(m, f, STAIN, at(t), G + y, a, b, .035)
        for t, y, a, b in ((6.4, 2.6, 1.1, .25), (13.9, 5.0, 1.2, .35)):
            patch(m, f, BRICK, at(t), G + y, a, b, .035)


def roofs(m, f, deep):
    """A low old roof behind the brick gable; over the south third a steep dark one with a grey gable."""
    h = f.length / 2
    j, mid = JOINT - h, 8.7
    q = lambda s, d, y: f.p(s, y, -d)
    back = lambda k: (f.n[0] * k, 1, f.n[1] * k)
    top = G + 10.5
    m.face(OLD_ROOF, [q(-h + .4, -.45, EAVE + .02), q(j, -.45, EAVE + .02), q(j, mid, top), q(-h + .4, mid, top)], back(.3))
    m.face(OLD_ROOF, [q(-h + .4, deep, EAVE), q(j, deep, EAVE), q(j, mid, top), q(-h + .4, mid, top)], back(-.3))
    m.face(BOARD, [q(-h + .4, -.45, EAVE - .02), q(j, -.45, EAVE - .02), q(j, .1, EAVE + .16), q(-h + .4, .1, EAVE + .16)],
           (0, -1, 0))
    f.block(m, DIRTY, -h, j + .4, LOW - .15, EAVE + .02, -deep - .06, -deep + .12)      # the yard wall up to this roof
    f.block(m, 'brick_old__8c7f70', -h + 6.6, -h + 7.2, EAVE + .4, EAVE + 2.0, -2.6, -2.0)
    tall, d0, d1, e = G + 12.6, 3.6, deep - 3.6, .5           # d0, d1: edges of the flat top
    skirt = [(-e, LOW - .05), (d0, tall), (d1, tall - .4), (deep + .2, LOW - .05)]
    f_n = type(f)(q(j, deep, 0)[::2], q(j, 0, 0)[::2])
    f_n.shape(m, GREY, [(deep / 2 - d, y) for d, y in skirt], 0)
    s1, s0 = h + e, h - 2.6
    m.face(DARK, [q(j - .15, -e, LOW), q(s1, -e, LOW), q(s0, d0, tall), q(j - .15, d0, tall)], back(1))
    m.face(DARK, [q(j - .15, deep + .2, LOW), q(s1, deep + .2, LOW), q(s0, d1, tall - .4), q(j - .15, d1, tall - .4)], back(-1))
    m.face(DARK, [q(s1, -e, LOW), q(s1, deep + .2, LOW), q(s0, d1, tall - .4), q(s0, d0, tall)], (f.d[0], 1, f.d[1]))
    m.face(DARK, [q(j - .15, d0, tall), q(s0, d0, tall), q(s0, d1, tall - .4), q(j - .15, d1, tall - .4)], (0, 1, 0))
    m.face(BOARD, [q(j - .15, -e, LOW - .06), q(s1, -e, LOW - .06), q(s1, .1, LOW - .06), q(j - .15, .1, LOW - .06)], (0, -1, 0))
    s, y = j + 2.6, G + 9.3                                   # the dormer under a sheet of bright tin
    f.block(m, LIME, s - .9, s + .9, y, y + 2.0, -3.4, -.95)
    f.block(m, GLASS, s - .6, s + .6, y + .6, y + 1.7, -.97, -.9)
    sheet = [(s - 1.1, .55, y + 1.95), (s + 1.1, .55, y + 1.95), (s + 1.1, 3.5, y + 2.75), (s - 1.1, 3.5, y + 2.75)]
    m.face(SILVER, [q(*k) for k in sheet], back(.2))
    m.face(BOARD, [q(a, b, c - .05) for a, b, c in sheet], (0, -1, 0))
    for u in (-.9, .9):
        m.face(LIME, [q(s + u, .95, y + 2), q(s + u, 3.4, y + 2), q(s + u, 3.4, y + 2.68), q(s + u, .95, y + 2.02)],
               (f.d[0] * u, 0, f.d[1] * u))


def fifteen(m, ring, foot, floor, eave, top, grade):
    f, side = wall_to(ring, (-1, -.24)), wall_to(ring, (.24, -1))
    bare_roof(m, ring, eave, 'roof_slate__7f7a72')
    for name in list(m.groups):                               # everything of the plain house but its unseen walls
        def drop(t):
            for g in (f, side):
                off = [((p[0] - g.c[0]) * g.n[0] + (p[2] - g.c[1]) * g.n[1], (p[0] - g.c[0]) * g.d[0] + (p[2] - g.c[1]) * g.d[1])
                       for p, _, _ in t]
                if all(abs(o) < .3 and abs(s) < g.length / 2 + .3 for o, s in off):
                    return True
            return False
        m.groups[name] = [t for t in m.groups[name] if not drop(t)]
        if not m.groups[name]:
            del m.groups[name]
    low = min(grade(*p) for p in ring) - .5
    street(m, f, low, grade)
    north(m, side, low)
    roofs(m, f, side.length)
