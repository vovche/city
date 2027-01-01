"""Two neighbours on Starobulvarna Street: house 4 with the cafe under an awning, and the timber pavilion beside it.

House 4 (274562424): Commons, house 4 in 2016 and 2017, Starobulvarna Street 01 (2018). It is drawn as in 2017 and 2018, when
its grey plaster was off: old brick below, a storey of white blocks on top, a timber balcony to the south-west. The pavilion
(800123525): a red shingled roof over plank walls on the same photographs. The letters and the umbrellas are left out.
A guess: the back walls, the north balcony, the length of the pavilion (the map).
"""
from bastion_kit import crossed, fresh
from boulevard_kit import over
from market_back_kit import foot_of
from piatnytska_kit import pipe, row
from pink_parts import Arch
from side_kit import pillar, skirt, slab
from town_kit import GLASS, IRON, LAMP, Frame

BRICK, BLOCK, STONE = 'brick_old__b98a70', 'brick_old__d9d2cc', 'stone_rubble__a49a88'
SHEET, OAK, PINE, RED = 'roof_metal_tile__4a3b37', 'wood_planks__5a3826', 'wood_planks__a5703f', 'metal_painted__6e2f2a'
FRAME, WHITE, SHINGLE = 'wood_planks__6d3527', 'plaster_worn__e6e2d8', 'roof_clay_tile__702c30'
A, B, C, D = (-193.9, 230.5), (-199.4, 235.6), (-207.6, 226.8), (-202.1, 221.7)
UP, HIGH, TOP = 3.3, 3.5, 2.7


def four(m, ring, foot, floor, eave, top, grade):
    """`front` faces the street between A and B, `long` the pavilion, `side` house 6."""
    fresh(m)
    front, long, back, side = Frame(B, A), Frame(C, B), Frame(D, C), Frame(A, D)
    foot = foot_of((front, long, back, side), grade)
    y = grade(*front.at(0, .5)) + .15
    a, b, c = y + UP, y + UP + HIGH, y + UP + HIGH + TOP
    for f, low, high, last in ((front, (-1.9, 1.6), (-2.55, -.85, .85, 2.55), (-1.6, 1.6)),
                               (long, (-3.6, 1.2), (-4, -1.4, 1.4, 4), (-3.8,)),
                               (back, (0,), (-1.9, 1.9), (0,)), (side, (-3, 2), (-3.8, 0, 3.8), (-3.6, -.4, 3.4))):
        h = f.length / 2
        skirt(m, f, STONE, foot, y)
        row(m, f, STONE, -h, h, y, a, () if f is front else low, y + .9, 1.0, 1.4, FRAME, 0, sill=False,
            more=[Arch(-1.7, y + .05, 1.7, 2.3, 0, GLASS, .2), Arch(1.0, y + .05, 1.0, 2.3, 0, FRAME, .2)] if f is front else ())
        row(m, f, BRICK, -h, h, a, b, high, a + .85, 1.0, 1.9, FRAME, .14 if f is front else 0, trim=WHITE, sill=f is front)
        row(m, f, BLOCK, -h, h, b, c, last, b + .6, 1.0, 1.5, FRAME, 0, sill=False)
        f.block(m, WHITE, -h, h, b - .1, b + .08, -.03, .04)
        m.solid(f.a, f.b, .3, foot, b)
    over(m, [A, D, C, B], c, SHEET, 22, .9, [1, 3], BLOCK, OAK)
    awning(m, front, a, grade)
    loggia(m, long, b, -3.4 + 5.2, 1.7)
    loggia(m, side, b, -.4, 2.2)
    porch(m, side, y, a, grade)
    pipe(m, front, front.length / 2 - .1, grade(*front.b), b, RED)
    dish = long.p(-.6, a + 1.4, .55)
    m.beam(IRON, long.p(-.6, a + 1.4, 0), dish, .06)
    long.block(m, WHITE, -1.0, -.2, a + 1.05, a + 1.85, .5, .58)
    for f, s, o in ((front, 2.7, -1.2), (front, -1.8, -7)):
        m.box('brick_old__8d4a38', f.at(s, o), f.d, .35, .35, c, c + 2.6)


def awning(m, f, y, grade):
    """Dark sheet tiles over the tables of the cafe, thin posts, lamps like bird cages."""
    h = f.length / 2 + .1
    slab(m, SHEET, [f.p(-h, y + .3, .02), f.p(h, y + .3, .02), f.p(h, y - .75, 3.2), f.p(-h, y - .75, 3.2)], OAK)
    m.beam(OAK, f.p(-h, y - .85, 3.1), f.p(h, y - .85, 3.1), .14)
    for s in (-h + .15, 0, h - .15):
        x, z = f.at(s, 3.05)
        m.beam(OAK, (x, grade(x, z) - .2, z), (x, y - .85, z), .12)
        m.solid(f.at(s - .1, 3.05), f.at(s + .1, 3.05), .1, grade(x, z) - .2, y - .85)
    for s in (-2.4, -.6, 1.4) if m.full else ():
        m.box(LAMP, f.at(s, 2.4), f.d, .1, .1, y - 1.25, y - .95)


def loggia(m, f, y, s, half):
    """A timber balcony on the block storey under its own little roof."""
    deep = 1.35
    f.block(m, PINE, s - half, s + half, y - .16, y, -.02, deep)
    g = Frame(f.at(s - half, deep), f.at(s + half, deep))
    crossed(m, g, y, 2, half - .06, .06, .95, PINE)
    for a in (s - half + .08, s + half - .08):
        f.block(m, PINE, a - .08, a + .08, y, y + 2.35, deep - .16, deep)
        m.beam(PINE, f.p(a, y + .95, 0), f.p(a, y + .95, deep), .08)
        m.beam(PINE, f.p(a, y + .15, 0), f.p(a, y + .85, deep), .06)
    f.block(m, 'wood_planks__2e2019', s - .8, s + .8, y, y + 2.1, -.02, .04)
    slab(m, SHEET, [f.p(s - half - .2, y + 2.75, .02), f.p(s + half + .2, y + 2.75, .02), f.p(s + half + .2, y + 2.3, deep + .35),
                    f.p(s - half - .2, y + 2.3, deep + .35)], OAK)


def porch(m, f, y, up, grade):
    """The timber terrace towards house 6 under a steep sheet roof, curtains between its posts."""
    l, r, deep = -5.4, 1.2, 2.2
    slab(m, SHEET, [f.p(l, up + 1.9, .02), f.p(r, up + 1.9, .02), f.p(r, up + .4, deep + .3), f.p(l, up + .4, deep + .3)], OAK)
    f.block(m, OAK, l, r, up - 1.1, up - .9, .02, deep)
    for k in range(4):
        s = l + .15 + (r - l - .3) * k / 3
        f.block(m, OAK, s - .08, s + .08, grade(*f.at(s, deep)) - .3, up + .45, deep - .16, deep)
        if k < 3 and m.full:
            f.block(m, WHITE, s + .1, s + .6, up - .3, up + .4, deep - .12, deep - .06)
    m.beam(OAK, f.p(l, up - .1, deep - .08), f.p(r, up - .1, deep - .08), .09)


def pavilion(m, ring, foot, floor, eave, top, grade):
    """Plank walls with wide windows and a crossed rail under a low hipped roof; stone piers towards house 4."""
    fresh(m)
    corners = [(-204.0, 238.1), (-210.8, 230.3), (-222.8, 240.6), (-215.9, 248.4)]
    street, north, back, south = (Frame(corners[3], corners[0]), Frame(corners[0], corners[1]), Frame(corners[1], corners[2]),
                                  Frame(corners[2], corners[3]))
    walls = (street, north, back, south)
    foot = foot_of(walls, grade)
    y = max(grade(*f.at(0, .3)) for f in (street, south)) + .35
    high = y + 2.6
    for f in walls:
        h = f.length / 2
        skirt(m, f, STONE, foot, y, .08)
        n = max(2, round(f.length / 2.4))
        bays = [-h + f.length * (k + .5) / n for k in range(n)] if f in (street, south) else ()
        row(m, f, 'wood_planks__6b4029', -h, h, y, high, bays, y + 1.0, 1.7, 1.25, PINE, .08, trim=WHITE, sill=False)
        for s in bays if m.full else ():
            m.beam(PINE, f.p(s - 1, y + .15, .05), f.p(s + 1, y + .85, .05), .08)
            m.beam(PINE, f.p(s - 1, y + .85, .06), f.p(s + 1, y + .15, .06), .08)
        m.solid(f.a, f.b, .3, foot, high)
    over(m, [corners[0], corners[1], corners[2], corners[3]], high, SHINGLE, 24, .8, (), None, OAK)
    a, b = (-203.2, 238.0), (-200.0, 235.9)                 # the way in between the two houses
    g = Frame(a, b)
    for s in (-g.length / 2 + .2, g.length / 2 - .2):
        low = grade(*g.at(s))
        pillar(m, *g.at(s), low, 2.0, g.d, .36, STONE, SHEET)
        m.solid(g.at(s - .36), g.at(s + .36), .36, low - .3, low + 2)
