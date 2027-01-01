"""The white house with a red roof at the north side of the bridge, behind Dovha 2/2.

t_004: its narrow end over the canyon beside Dovha 2/2, a hipped end of the roof, stacks with red hoods, a sloping sheet
on the short wall to the left. x_012: the same roof from the north bastion, before the roof of Dovha 2/2; both cameras
were solved and put this outline (two blocks set askew) on that roof.
A guess: all windows but those in the left third of the narrow end; the walls towards Dovha and to the south.
"""
from bastion_kit import fresh
from market_back_kit import Plan, foot_of, raw
from piatnytska_kit import DARK, PLASTIC, pipe, roof, row
from side_kit import slab
from town_kit import Frame

WALL, FOOT = 'plaster_worn__e6e0d5', 'plaster_worn__cfc8bb'
RED, HOOD = 'roof_metal_tile__983d30', 'metal_painted__9c4a38'
A, B, C, D = (121.8, -220.2), (126.1, -227.3), (131.3, -224.2), (135.5, -231.8)
E, F, G, H = (152.3, -222.8), (146.7, -212.5), (135.8, -218.4), (132.8, -213.6)


def storeys(m, f, foot, levels, bays, w=.95, h=1.6):
    """Rows of like windows, one to every storey that stands clear of the ground."""
    half = f.length / 2
    for y0, y1 in zip(levels, levels[1:]):
        row(m, f, WALL, -half, half, y0, y1, bays, y0 + .95, w, h, PLASTIC, 0)
    raw(m, f, FOOT, foot, levels[0])
    m.solid(f.a, f.b, .25, levels[0], levels[-1])


def white(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    walls = [Frame(p, q) for p, q in ((F, E), (E, D), (D, C), (C, B), (B, A), (A, H), (H, G), (G, F))]
    end, north, yard, notch, street, south, short, sunny = walls
    foot, up = foot_of(walls, grade), eave - 3.05
    storeys(m, end, foot, (up - 6.1, up - 3.05, up, eave), (-3.55, 0, 3.55))
    storeys(m, north, foot, (floor, up, eave), (-7.6, -3.8, 0, 3.8, 7.6))
    storeys(m, sunny, foot, (floor, up, eave), (-4.2, 0, 4.2))
    storeys(m, south, foot, (floor, up, eave), (-4.4, -1.5, 1.5, 4.4))
    storeys(m, street, foot, (floor, up, eave), (-2.2, 2.2))
    storeys(m, yard, foot, (floor, up, eave), (-2.3, 2.3))
    for f in (notch, short):
        storeys(m, f, foot, (floor, eave), ())
    slab(m, HOOD, [short.p(s, y, o) for s, y, o in ((-1.5, up - .95, .02), (1.7, up + .55, .02), (1.7, up + .55, 1.2),
                                                   (-1.5, up - .95, 1.2))], thick=.07)
    for s, y in ((-1.3, up - .95), (1.5, up + .4)):
        m.beam(DARK, short.p(s, y - .7, .02), short.p(s, y - .02, 1.1), .06)
    roof(m, [D, E, F, (129.9, -221.5)], eave, RED, 33.5, .4)
    roof(m, [A, B, (137.1, -220.6), H], eave, RED, 40, .4)
    dormer(m, north, eave)
    plan = Plan(F, G)                                       # each stack stands where the lines of sight of both cameras cross
    for (x, z), wide, tall in ((plan.at(11, 8.3), .85, 4.05), (plan.at(9, 5.6), .7, 4.5), (plan.at(12, 3), .5, 3.9),
                               ((126.6, -220.4), .8, 3.7)):
        stack(m, (x, z), (-plan.e[0], -plan.e[1]), eave, wide, tall)
    pipe(m, end, end.length / 2 - .2, foot + .8, eave, HOOD)
    pipe(m, end, .2 - end.length / 2, foot + .8, eave, HOOD)


def dormer(m, f, eave):
    """A long low dormer in the colour of the roof on the northern slope."""
    s0, s1, y = -8.0, 5.0, eave + 1.75
    f.block(m, RED, s0 + .15, s1 - .15, eave + .1, y - .08, -3.0, -.35)
    slab(m, RED, [f.p(s0, y - .1, -.25), f.p(s1, y - .1, -.25), f.p(s1, y + .15, -3.4), f.p(s0, y + .15, -3.4)], thick=.06)


def stack(m, c, along, eave, wide, tall):
    m.box('brick_old__a5684e', c, along, .34, wide, eave + .8, eave + tall)
    m.box(HOOD, c, along, .46, wide + .12, eave + tall, eave + tall + .14)
