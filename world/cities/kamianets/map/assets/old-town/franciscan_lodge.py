"""Frantsyskanska 4: grey stone with two gables to Kuznechna Street, a tall front with a brick attic over the yard gate.

A guess: how far the tall part runs back, the south and east sides, the landing before the raised door.
"""
import math

from old_roofs import edges
from pink_parts import Arch, band, wall
from piatnytska_kit import bare_roof, pipe, railing, roof
from tatarska_kit import fence, part, plain, side
from town_kit import GLASS, IRON, WHITE, Frame, cross

STONE, BRICK, TILE = 'stone_rubble__97948a', 'brick_red__a9583c', 'roof_clay_tile__8a5340'
CREAM, BROWN, OAK = 'plaster_worn__e8e2d0', 'metal_painted__3c2a26', 'wood_planks__7d4426'
CAP = 'roof_metal_tile__7f3a30'


def four(m, ring, foot, floor, eave, top, grade):
    n, w = side(m, ring, (-211.7, 30.2), eave), side(m, ring, (-227.6, 31.9), eave)
    foot, h, k, split, high = foot - .08, n.length / 2, w.length / 2, -1.0, eave + 2.75
    bare_roof(m, ring, eave, TILE)
    street(m, n, h, foot, eave, grade)
    yard_front(m, w, k, split, foot, eave, high, grade)
    low = -(k + split) - .05                               # the tall part stands behind the first gable
    first, last = part(n, h - 11, h, low, 0), part(n, -h, 13.2 - h, -k * 2, 0)
    back = (-n.n[0], -n.n[1])
    for rect in (first, last):
        roof(m, rect, eave, TILE, 28, .35, (n.n, back), CREAM)
    roof(m, part(n, -8, h - 14, -k * 2, 0), eave, TILE, 24, .3)
    roof(m, part(n, -4, 8, low * 2, 0), eave, TILE, 24, .3)
    e = max(edges(ring), key=lambda e: e[4][0])
    wing = Frame(e[0], e[1])
    roof(m, part(wing, -wing.length / 2, wing.length / 2, -7.3, 0), eave, TILE, 27, .3, ((-.15, .99),), CREAM)
    for s, half in ((h - 5.5, .24), (6.6 - h, .22)):       # slits in the white gables
        slit = Arch(s, eave + .75, half * 2, 1.05, half)
        n.shape(m, GLASS, slit.top(0, 6) + [(s - half, slit.y), (s + half, slit.y)], .04)
        band(m, n, slit, 0, .09, slit.y, .07)
    tower(m, w, k, split, eave, high)
    gate(m, n, h, grade)


def street(m, f, h, foot, eave, grade):
    spots = (h - 5.4, h - 14, h - 24.6)
    windows = [Arch(s, eave - 3.1, 1.3, 2.45, .65, GLASS, .3) for s in spots]
    plain(m, f, STONE, foot, eave, windows, 'wood_planks__4a3a30')
    for x in windows:
        band(m, f, x, 0, .24, x.y - .1, .05)
        if m.full:                                         # basket bars
            for t in range(6):
                s = x.s - .6 + t * .24
                line = [(x.y + 2.2 - abs(s - x.s) * .6, .06), (x.y + .75, .1), (x.y + .35, .3), (x.y - .02, .3), (x.y - .05, .04)]
                for (y0, o0), (y1, o1) in zip(line, line[1:]):
                    m.beam(IRON, f.p(s, y0, o0), f.p(s, y1, o1), .025)
            for y, o in ((x.y + .75, .1), (x.y + .35, .3), (x.y + 1.5, .08)):
                m.beam(IRON, f.p(x.s - .65, y, o), f.p(x.s + .65, y, o), .03)
    f.block(m, CREAM, -h, h, eave - .32, eave - .04, -.03, .12)
    f.block(m, CREAM, -h, h, eave - .45, eave - .3, -.03, .06)
    for x in windows[2:]:                                  # the last window looks through the thicker wall
        l, r, spring, up = x.s - x.w / 2, x.s + x.w / 2, x.y + x.h - x.w / 2, eave - .46
        for a, b, y0, y1 in ((-h, l, foot, up), (r, 13.2 - h, foot, up), (l, r, foot, x.y)):
            f.block(m, STONE, a, b, y0, y1, -.05, .18)
        f.shape(m, STONE, x.top(0, 6) + [(l, up), (r, up)], .18, .18)
        band(m, f, x, 0, .24, spring, .22)
        for u in (-1, 1):
            f.block(m, CREAM, *sorted((x.s + u * .65, x.s + u * .9)), x.y - .1, x.y + 1.8, .1, .22)
    for s in (h - .12, h - 11.2, .12 - h):
        pipe(m, f, s, grade(*f.at(s, .4)), eave, BROWN)


def yard_front(m, f, k, split, foot, eave, high, grade):
    """Low to the street, then the tall front: a raised arched door, three windows in brick, an attic."""
    wall(m, f, STONE, -k, split, foot, eave)
    f.block(m, CREAM, -k, split, eave - .32, eave - .04, -.03, .12)
    door = Arch(1.85, eave - 4.5, 1.15, 2.5, .57, OAK, .25)
    lights = [Arch(s, eave - .75, .62, 1.3, .31, GLASS, .25) for s in (.2, 1.75, 3.2)]
    wall(m, f, STONE, split, k, foot, high, [door, *lights], 'wood_planks__7a4a30')
    for x in lights:
        brick_band(m, f, x, .2)
    if m.full:
        for s in (split + 1.95, split + 3.6):              # drainage lines of the stone front
            f.block(m, 'stone_rubble__85827a', s - .02, s + .02, foot, high, -.02, .02)
        f.block(m, OAK, 1.83, 1.87, door.y, door.y + 2.45, -.26, -.2)
        for u in (-.29, .29):
            for a, b in ((.15, .85), (1.0, 1.85)):
                f.block(m, 'wood_planks__6b371d', 1.85 + u - .19, 1.85 + u + .19, door.y + a, door.y + b, -.26, -.21)
    ground = min(grade(*f.at(s, .8)) for s in (.8, 3))
    f.block(m, STONE, .7, 3.0, ground - .5, door.y, .01, 1.3)
    steps = max(1, math.ceil((door.y - ground) / .2))
    for i in range(1, steps):
        f.block(m, STONE, .7 - .3 * i, 1.0 - .3 * i, ground - .5, door.y - (door.y - ground) * i / steps, .01, 1.3)
    railing(m, [f.p(.8, door.y, 1.22), f.p(2.92, door.y, 1.22), f.p(2.92, door.y, .1)], .95, .5)
    for low, up, out in ((0, .18, .08), (.18, .36, .16), (.36, .52, .26)):
        f.block(m, BRICK, split - out, k + out, high + low, high + up, -.45, out)
    a, b, mid, y = split, k, (split + k) / 2, high + .52
    line = [(a, y), (b, y), (b, y + 1.25), (b - 1.0, y + 1.25), (b - 1.0, y + 1.95), (mid, y + 3.75), (a + 1.0, y + 1.95),
            (a + 1.0, y + 1.25), (a, y + 1.25)]
    f.shape(m, STONE, line, 0, .45)
    for s0, s1, low, up in ((a - .05, a + .3, y, y + 1.3), (b - .3, b + .05, y, y + 1.3), (a + .85, a + 1.2, y + 1.1, y + 2.1),
                            (b - 1.2, b - .85, y + 1.1, y + 2.1), (a + .3, a + 1.85, y + .95, y + 1.2),
                            (b - 1.85, b - .3, y + .95, y + 1.2), (a + 1.6, a + 1.85, y, y + .95),
                            (b - 1.85, b - 1.6, y, y + .95), (a + .3, a + 1.6, y, y + .2), (b - 1.6, b - .3, y, y + .2)):
        f.block(m, BRICK, s0, s1, low, up, -.5, .1)
    for s0, s1, up in ((a - .15, a + 1.0, y + 1.3), (b - 1.0, b + .15, y + 1.3), (a + .78, a + 1.27, y + 2.1),
                       (b - 1.27, b - .78, y + 2.1)):
        f.block(m, CAP, s0, s1, up, up + .08, -.58, .18)
    for u in (-1, 1):
        half = (b - a) / 2 - 1.1
        m.beam(BRICK, f.p(mid + u * half, y + 2.0, -.2), f.p(mid, y + 3.72, -.2), .56, .2)
        m.beam(CAP, f.p(mid + u * half, y + 2.13, -.2), f.p(mid, y + 3.85, -.2), .72, .08)
    eye = Arch(mid, y + .75, .5, 1.05, .25)
    f.shape(m, GLASS, eye.top(0, 6) + [(mid - .25, eye.y), (mid + .25, eye.y)], .03)
    brick_band(m, f, eye, .14, .1)


def brick_band(m, f, x, wide, out=.05):
    """Brick round an arched window."""
    n = 8 if m.full else 4
    a, b = x.w / 2 + wide, x.w / 2
    outer = [(x.s + a, x.y - .1)] + x.top(wide, n) + [(x.s - a, x.y - .1)]
    inner = [(x.s - b, x.y - .1)] + x.top(0, n)[::-1] + [(x.s + b, x.y - .1)]
    f.shape(m, BRICK, outer + inner, out, out if m.full else 0)
    f.block(m, BRICK, x.s - a, x.s + a, x.y - .22, x.y - .02, -.03, out + .02)


def tower(m, f, k, split, eave, high):
    """The tall part behind the front, its chimney and the little bell turret."""
    f.block(m, CREAM, split + .03, k - .05, eave - .3, high + .3, -14, -.45)
    f.block(m, CREAM, split + .03, split + .09, eave - .3, high, -.5, -.01)
    f.block(m, STONE, k - .05, k, eave - .3, high + .3, -14, -.01)
    f.block(m, CREAM, split - .1, split + .04, high + .05, high + .3, -14.1, -.46)
    roof(m, part(f, split, k, -14, -.75), high + .3, TILE, 33, .28, (f.n, (-f.n[0], -f.n[1])), CREAM)
    f.block(m, BRICK, split - .35, split + .75, eave + .2, high + 2.35, -5.2, -4.1)
    f.block(m, CAP, split - .45, split + .85, high + 2.35, high + 2.45, -5.3, -4.0)
    mid, y = (split + k) / 2, high + 1.75
    f.block(m, BROWN, mid - .45, mid + .45, y - .4, y + .35, -5.6, -4.7)
    for u in (-.38, .38):
        for o in (-5.53, -4.77):
            m.beam(BROWN, f.p(mid + u, y + .3, o), f.p(mid + u, y + 1.3, o), .09)
    tip, at = f.p(mid, y + 3.1, -5.15), [(-.68, -5.83), (.68, -5.83), (.68, -4.47), (-.68, -4.47)]
    for (a, o), (b, q) in zip(at, at[1:] + at[:1]):
        out = f.at(mid + (a + b) / 2, (o + q) / 2)
        m.face(BROWN, [f.p(mid + a, y + 1.25, o), f.p(mid + b, y + 1.25, q), tip], (out[0] - tip[0], .4, out[1] - tip[2]))
    f.block(m, BROWN, mid - .68, mid + .68, y + 1.2, y + 1.26, -5.83, -4.47)
    cross(m, (tip[0], tip[2]), tip[1] - .1, .75, along=f.d)


def gate(m, f, h, grade):
    """Stone piers with caps, a wicket and an iron gate between the lodge and Kuznechna 6."""
    o = -.4

    def pier(a, b, tall):
        g = min(grade(*f.at(s, o)) for s in (a, b))
        f.block(m, STONE, a, b, g - .6, g + tall, o - .4, o + .4)
        f.block(m, STONE, a - .1, b + .1, g + tall, g + tall + .16, o - .5, o + .5)
        f.block(m, STONE, a + .2, b - .2, g + tall + .16, g + tall + .32, o - .3, o + .3)
        m.solid(f.at(a, o), f.at(b, o), .4, g - 1, g + tall)

    for a, b, tall in ((h + .3, h + .95, 2.1), (h + 2.2, h + 3.5, 2.05), (h + 8.4, h + 9.3, 2.35)):
        pier(a, b, tall)
    fence(m, f, h + 9.3, h + 12.4, 2.0, STONE, grade, o, .25, 1.6)
    for a, b in ((h + .95, h + 2.2), (h + 3.5, h + 5.95), (h + 5.95, h + 8.4)):
        ends = [(*f.at(s, o), ) for s in (a, b)]
        railing(m, [(x, grade(x, z) + .1, z) for x, z in ends], 1.85, .15, 'metal_painted__3a322f')
        m.solid(*ends, .08, grade(*ends[0]) - .5, grade(*ends[0]) + 1.9)
