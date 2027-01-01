"""Polskyi Rynok 3/8: a green gabled house of 2015, balconies on its north side, a grey wing with a red roof behind it.

z_019 and z_016 look at both from the square, z_014 at the front and the north side, z_017 up at the balconies. A guess:
how far the green wing runs back, its south and west sides, the back of the grey wing.
"""
import math

from bastion_kit import fresh
from market_back_kit import foot_of
from piatnytska_kit import DARK, niche, pipe, railing, roof, row, steps
from pink_parts import Arch, mould
from side_kit import shade, skirt, slab
from town_kit import GLASS, WHITE, Frame

GREEN, SOCLE, GREY = 'plaster_worn__a2cc88', 'plaster_worn__6f7376', 'plaster_worn__b3b3b7'
CREAM, SOFFIT = 'plaster_worn__e4dfd2', 'plaster_worn__d8d2c6'
WINE, SHEET, TILE = 'metal_painted__5a2430', 'roof_metal_tile__5a3035', 'roof_metal_tile__a8433f'
BROWN = 'wood_planks__3f2d26'
NW, IN_N, IN, NE, SE, SW = (-79.3, 71.8), (-66.1, 74.8), (-67.9, 82.7), (-41.9, 88.8), (-45.2, 103.1), (-84.4, 94.6)
BACK = (-81.3, 79.8)                                        # where the green wing would meet the west wall
FIRST, UPPER = 3.25, 3.35                                   # heights of the storeys


def green(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    corners = near(ring, (NW, IN_N, IN, NE, SE, SW))
    nw, inn, turn, ne, se, sw = corners
    east, north, south, west = Frame(se, ne), Frame(ne, turn), Frame(sw, se), Frame(BACK, sw)
    walls = (east, north, south, west)
    foot = foot_of(walls, grade)
    floor = max(grade(*f.at(s, .4)) for f in (east, north) for s in (-5, 0, 5)) + .75
    eave = floor + FIRST + UPPER
    for f in walls:
        skirt(m, f, SOCLE, foot, floor)
        m.solid(f.a, f.b, .25, foot, eave)
    front(m, east, floor, eave, grade)
    h = north.length / 2
    split = -h + 9.5                                        # the white part with the balconies
    row(m, north, CREAM, -h, split, floor, floor + FIRST, (-h + 6.6,), floor + .9, 1.0, 1.5, BROWN, 0,
        more=[Arch(-h + 2.2, floor + .02, 1.0, 2.2, 0, BROWN, .14)])
    row(m, north, CREAM, -h, split, floor + FIRST, eave, (-h + 6.6,), floor + FIRST + .9, 1.0, 1.5, BROWN, 0,
        more=[Arch(-h + 2.6, floor + FIRST + .05, 1.7, 2.3, 0, BROWN, .14)])
    rest = [split + 2.2 + 3.1 * k for k in range(int((h - split - 2.2) / 3.1) + 1)]
    for f, l, bays in ((north, split, rest), (south, -south.length / 2, [-16.2 + 3.6 * k for k in range(10)]),
                       (west, -west.length / 2, [-4.6, 0, 4.6])):
        for y in (floor, floor + FIRST):
            row(m, f, GREEN, l, f.length / 2, y, y + (FIRST if y == floor else UPPER), bays, y + .95, 1.0, 1.55, BROWN, 0)
    roof(m, [BACK, ne, se, sw], eave, SHEET, 42, .45, gables=((1, .23), (-1, -.23)), face=GREEN)
    attic(m, east, eave)
    loggia(m, north, -h, floor, eave)
    wing(m, [nw, inn, turn, BACK], foot, floor, eave, grade)


def near(ring, marks):
    return [min(ring, key=lambda p: math.dist(p, q)) for q in marks]


def front(m, f, floor, eave, grade):
    """Doors with balconies at the ends, a window and two walled-up ones between them."""
    h, up = f.length / 2, floor + FIRST
    doors, blind = (-4.1, 4.0), (-2.05, 1.85)
    row(m, f, GREEN, -h, h, floor, up, (-.1,), floor + .5, 1.05, 1.95, BROWN, .13,
        more=[Arch(s, floor + .02, 1.05, 2.45, 0, BROWN, .14) for s in doors])
    row(m, f, GREEN, -h, h, up, eave, (-.1,), up + .55, 1.0, 1.75, BROWN, 0,
        more=[Arch(s, up + .06, 1.05, 2.25, 0, GLASS, .14) for s in doors])
    for s in blind:
        niche(m, f, s, floor + .5, 1.3, 1.95, .12)
        niche(m, f, s, up + .55, 1.15, 1.75, .06, CREAM)
    for s in (*blind, -.1):
        niche(m, f, s, up + .12, .7, .32, .05, CREAM)
    for s in doors:
        for u in (-1, 1):
            f.block(m, WHITE, *sorted((s + u * .53, s + u * .66)), floor, floor + 2.6, -.03, .05)
        f.block(m, WHITE, s - .66, s + .66, floor + 2.47, floor + 2.6, -.03, .05)
        ground = grade(*f.at(s, .8))
        steps(m, f, s - .8, s + .8, ground, floor, 'stone_plinth__b7b3aa', .32, .7)
        balcony(m, f, s - 1.35, s + 1.35, up + .04, .95)
    for s in (*blind, -.1, *doors) if m.full else ():       # flat arched hoods over the upper row
        arc = [(s + .62 * math.cos(k * math.pi / 6), up + 2.45 + .3 * math.sin(k * math.pi / 6)) for k in range(7)]
        for (a, y), (b, z) in zip(arc, arc[1:]):
            m.beam(CREAM, f.p(a, y, .03), f.p(b, z, .03), .09)
    f.block(m, CREAM, -h, h, up - .2, up, -.03, .14)
    f.block(m, CREAM, -h, h, floor - .06, floor + .05, -.03, .07)


def balcony(m, f, s0, s1, y, deep):
    f.block(m, SOFFIT, s0, s1, y - .16, y - .02, -.03, deep)
    f.block(m, WINE, s0 - .02, s1 + .02, y - .24, y, deep - .06, deep + .02)
    for s in (s0, s1):
        f.block(m, WINE, s - .03, s + .03, y - .24, y, 0, deep)
    railing(m, [f.p(s0 + .04, y, .02), f.p(s0 + .04, y, deep - .04), f.p(s1 - .04, y, deep - .04), f.p(s1 - .04, y, .02)])


def attic(m, f, eave):
    """The gable: a skirt roof under it, a window between two walled-up ones."""
    h, y = f.length / 2, eave + .05
    slab(m, SHEET, [f.p(-h - .3, y - .1, .85), f.p(h + .3, y - .1, .85), f.p(h + .3, y + .5, .02), f.p(-h - .3, y + .5, .02)])
    mould(m, f, -h, h, eave, [(-.45, -.3, .1), (-.3, -.1, .24)], (0, 0), CREAM)
    f.block(m, CREAM, -.6, .6, y + .85, y + 2.6, -.02, .03)
    f.block(m, GLASS, -.47, .47, y + .97, y + 2.48, -.02, .05)
    f.block(m, BROWN, -.04, .04, y + .97, y + 2.48, -.02, .08)
    for s in (-1.95, 1.95):
        niche(m, f, s, y + .85, .95, 1.75, .06, CREAM)


def loggia(m, f, l, floor, eave):
    """The upper storey of the white part under a roof of its own, with galleries before it."""
    a, b, high = l + .5, l + 9.3, eave + 2.75
    f.block(m, CREAM, a, b, eave - .1, high, -4.6, 0)
    for s, w, mat in ((a + 2.0, 1.7, BROWN), (a + 5.7, 1.1, GLASS)):
        f.block(m, mat, s - w / 2, s + w / 2, eave + .1, eave + 2.3, -.02, .04)
    out = 1.75
    quad = [f.p(a - .5, high + .05, out + .35), f.p(b + .3, high + .05, out + .35), f.p(b + .3, high + 1.5, -4.7),
            f.p(a - .5, high + 1.5, -4.7)]
    slab(m, SHEET, quad, SOFFIT, .16)
    f.block(m, WINE, a - .5, b + .3, high - .14, high + .08, out + .3, out + .37)
    for y in (floor + FIRST, eave):
        balcony(m, f, a - .2, b, y + .04, out)
    for s in (a, (a + b) / 2, b - .1):
        f.block(m, WHITE, s - .05, s + .05, eave, high, out - .12, out - .02)
    pipe(m, f, b + .2, floor, eave, WINE)


def wing(m, ring, foot, floor, eave, grade):
    """Bare grey plaster; two windows and a door under a red hood look to the square."""
    nw, ne, se, sw = ring
    east, north, west = Frame(se, ne), Frame(ne, nw), Frame(nw, sw)
    h, up = east.length / 2, floor + FIRST
    door = Arch(-h + 2.1, floor + .02, 1.5, 2.2, 0, BROWN, .16)
    row(m, east, GREY, -h, h, floor, up, (.75,), floor + .9, 1.15, 1.6, BROWN, 0, more=[door])
    row(m, east, GREY, -h, h, up, eave, (.75,), up + .9, 1.15, 1.6, BROWN, 0)
    shade(m, east, door.s - 1.1, door.s + 1.1, floor + 2.85, 1.0, .35, TILE)
    steps(m, east, door.s - .9, door.s + .9, grade(*east.at(door.s, .8)), floor, 'stone_plinth__9d9a92')
    for f, bays in ((north, (-3.4, 0, 3.4)), (west, (-2.1, 2.1))):
        for y in (floor, up):
            row(m, f, GREY, -f.length / 2, f.length / 2, y, y + (FIRST if y == floor else UPPER), bays, y + .9, 1.1, 1.55,
                BROWN, 0)
    for f in (east, north, west):
        skirt(m, f, GREY, foot, floor)
        m.solid(f.a, f.b, .25, foot, eave)
    roof(m, ring, eave, TILE, 40, .3, gables=((.2, -1), (-.2, 1)), face=GREY)
    rise = math.tan(math.radians(40))
    for s in (-1.9, 1.9) if m.full else ():                 # skylights
        for d in (1.2, 3.4):
            quad = [east.p(s + a, eave + rise * (d + b) + .12, -d - b) for a, b in ((-.4, 0), (.4, 0), (.4, .9), (-.4, .9))]
            m.face(DARK, [(x, y - .03, z) for x, y, z in quad], (east.n[0], 1, east.n[1]))
            m.face(GLASS, quad, (east.n[0], 1, east.n[1]))
    north.block(m, WHITE, -.5, .5, eave + 3.6, eave + 6.6, -.75, -.05)
    north.block(m, TILE, -.6, .6, eave + 6.6, eave + 6.75, -.85, .05)
