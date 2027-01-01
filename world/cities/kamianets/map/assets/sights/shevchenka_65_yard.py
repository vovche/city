"""The garden before number 65: grass on the left, a trodden path to the door, a dug bed with currants, hostas and a
peony, a rubble kerb with an old moulded beam, a round bush at its corner, a grey sheet fence (photographs
a-shev-65/00 of 2015, 01 of 2016)."""
from shevchenka_17_kit import floor
from sight_kit import bush, leaves, shade, sprout

SOIL, GRASS, WALK = 'plain__4a3a30', 'green_lawn', 'floor_stone_plinth__8b8982'
RUBBLE, BEAM, WHITE = 'stone_plinth__a8a296', 'stone_plinth__b7afa1', 'plaster_worn__dcdad2'
SHEET, POST = 'metal_painted__6d7a7c', 'metal_painted__3d4344'
GREEN = ('plain__5d7f3d', 'plain__6f8f45', 'plain__4d6f35')
KERB, BED = 5.15, (8.75, 14.9)                              # metres before the front, the bed along it


def yard(m, f, grade):
    ground = lambda s, o: grade(*f.at(s, o)) - f.y
    floor(m, f, grade, GRASS, -2.6, 6.9, .1, KERB - .1, .04, 1.6 if m.full else 6)
    floor(m, f, grade, SOIL, *BED, 1.35, KERB - .3, .06, 1.6 if m.full else 6)
    floor(m, f, grade, WALK, 8.72, 15.2, .1, .95, .04, 2 if m.full else 7)
    kerb(m, f, ground)
    fence(m, f, ground)
    if m.full:
        plants(m, f, ground)


def kerb(m, f, ground):
    """Rough stones along the street and round the right end; a gap for the path; the pale beam before the bed."""
    count = 34
    for k in range(count if m.full else 0):
        a = -2.6 + 18.2 * k / count
        wide = 18.2 / count
        if 7.0 < a + wide / 2 < 8.4:
            continue
        y = ground(a, KERB + .1)
        f.block(m, shade(RUBBLE, 1 + .03 * ((k * 5) % 4 - 1.5)), a + .012, a + wide - .012, y - .4,
                y + .2 + .025 * ((k * 7) % 3), KERB - .1 - .02 * (k % 2), KERB + .16 + .02 * ((k * 3) % 3))
    for k in range(6 if m.full else 0):
        o = 2.0 + .5 * k
        y = ground(15.45, o)
        f.block(m, shade(RUBBLE, 1 + .06 * (k % 3 - 1)), 15.35, 15.62, y - .4, y + .2 + .03 * (k % 2), o + .012,
                o + .488)
    if not m.full:
        for a, b in ((-2.6, 7.0), (8.4, 15.6)):
            y = ground((a + b) / 2, KERB)
            f.block(m, RUBBLE, a, b, y - .5, y + .2, KERB - .1, KERB + .18)
        return
    for a, b in ((8.5, 11.4), (11.5, 14.8)):
        y0, y1 = ground(a, KERB - .25), ground(b, KERB - .25)
        m.beam(BEAM, f.p(a, y0 + .15, KERB - .28), f.p(b, y1 + .15, KERB - .28), .16, .24)
        m.beam(BEAM, f.p(a, y0 + .3, KERB - .25), f.p(b, y1 + .3, KERB - .25), .24, .07)
    m.beam(WHITE, f.p(8.75, ground(8.75, 1.0) + .04, 1.02), f.p(15.1, ground(15.1, 1.0) + .04, 1.02), .09, .16)


def fence(m, f, ground):
    """Grey profiled sheets on posts from the left corner to the north."""
    s0, s1, o = -3.4, -.1, -.6
    low, top = min(ground(s0, o), ground(s1, o)) - .3, ground(s1, o) + 1.75
    f.block(m, SHEET, s0, s1, low, top, o - .02, o + .02)
    for k in range(17 if m.full else 0):
        s = s0 + .04 + (s1 - s0 - .1) * k / 16
        f.block(m, shade(SHEET, 1.1), s, s + .07, low, top - .01, o, o + .045)
    for s in (s0, s1 - .06):
        f.block(m, POST, s, s + .06, low, top + .05, o - .09, o - .021)
    m.solid(f.at(s0, o), f.at(s1, o), .08, f.y + low, f.y + top)


def plants(m, f, ground):
    at = lambda s, o: (f.at(s, o), f.y + ground(s, o) + .03)
    bushes = ((11.4, 1.75, .55, 1.15), (9.3, 4.0, .4, .8), (10.8, 3.9, .42, .75), (13.0, 4.0, .4, .75),
              (12.0, 4.2, .3, .5),
              (7.0, 4.4, .38, .8), (2.0, 1.2, .5, .95), (4.0, 1.0, .4, .8), (16.4, 1.6, .6, .9),
              (2.1, 3.2, .7, 1.2), (2.9, 3.6, .6, 1.0))
    for s, o, h in ((14.8, 4.2, 1.35), (.6, 1.6, 1.4), (-1.6, 1.8, 1.7)):
        bush(m, f.at(s, o), h)
    for k, (s, o, r, h) in enumerate(bushes):
        leaves(m, *at(s, o), r, h, ('plain__54753a', 'plain__6a8a42', 'plain__4a6a34')[k % 3])
    for k in range(16):                                     # the red flowers of the quince
        t = 2.4 * k
        c, y = at(2.45 + .95 * ((k * .618) % 1 * 2 - 1), 3.4 + .7 * ((k * .382) % 1 * 2 - 1))
        sprout(m, 'plain__c23a2c', c, y + .4 + .6 * ((k * .27) % 1), .07, .07, 3, t)
    for k, s in enumerate((10.2, 12.4, 13.2, 14.1, 14.7)):  # hostas
        for turn in (0, 1.3):
            sprout(m, 'plain__79a544', *at(s, 1.75), .38 - .08 * turn, .26 + .1 * turn, 7, k + turn)
    for k in range(7):                                      # a columbine in flower
        c, y = at(11.4 + .13 * (k % 3), 4.1 + .1 * (k % 2))
        sprout(m, 'plain__b8537c', c, y + .45, .07, .09, 3, k)
    for k in range(60):                                     # uncut grass and irises
        s, o = -2.2 + 8.6 * (k * .618 % 1), 1.0 + 3.8 * (k * .382 % 1)
        sprout(m, GREEN[k % 3], *at(s, o), .2, .28 + .06 * (k % 4), 5, k)
