"""The orange villa over the canyon south of the bridge (274565491): red tiles, two brick stacks, a covered terrace.

Commons, view from the lookout terrace (20 April 2014) shows its east and north sides; the camera was solved from the town
hall, the Dominican spire and Trinity Church, and put this outline there, with the grey shed (800121837) before it.
t_004 (2015) shows the same house from the bridge.
Heights come from the distance and the lens, within about a metre. A guess: the west and south sides, the foot behind the
trees, the parts of the north front they hide.
"""
from bastion_kit import fresh
from market_back_kit import foot_of
from piatnytska_kit import pipe, row
from side_kit import skirt, slab
from town_kit import GLASS, IRON, WHITE, Frame

ORANGE, SHADE, GREY = 'plaster_worn__cf7f4c', 'plaster_worn__c98a4e', 'plaster_worn__9a9a95'
TILE, STACK, WOOD = 'roof_metal_tile__7c2f30', 'brick_old__8a3a34', 'wood_planks__4a2a22'
SASH, DARK = 'wood_planks__5a3a2c', 'plain__4a2024'
NE, SE, SW, NW = (144.7, 2.9), (144.1, 18.0), (126.4, 17.3), (126.8, 2.2)
SHED = (142.9, -2.0), (136.3, -2.1), (136.4, -7.3), (142.9, -7.3)     # 800121837
LOW = (126.5, 17.1), (121.5, 17.0), (121.8, 9.3), (126.6, 9.5)        # the low part of the outline to the west
UP, RISE, HIP, OVER = 3.9, 7.0, 3.1, .55                            # a storey, the roof, where its cut ends begin


def villa(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    east, north, west, south = walls = Frame(SE, NE), Frame(NE, NW), Frame(NW, SW), Frame(SW, SE)
    foot = foot_of(walls, grade)
    y = max(grade(*f.at(f.length * k / 4, .4)) for f in (east, north) for k in (-2, 0, 2)) + 2.2
    eave = y + UP
    for f in walls:
        skirt(m, f, GREY, foot, y, .05)
        m.solid(f.a, f.b, .3, foot, eave)
    long_sides(m, north, south, y, eave)
    short_side(m, east, y, eave, True)
    short_side(m, west, y, eave, False)
    cover(m, north, eave)
    for s in (7.4, 13.6):
        dormer(m, north, s - north.length / 2, eave)
    oriel(m, north, 13.2 - north.length / 2, y, eave)
    terrace(m, east, y, grade)
    lean_to(m, y, grade)
    pipe(m, east, east.length / 2 - .15, y - 2, eave, DARK)


def long_sides(m, north, south, y, eave):
    h = north.length / 2
    row(m, north, ORANGE, -h, h, y, eave, (3.2 - h, 8.4 - h), y + 1.0, 1.1, 1.7, SASH, 0, sill=False)
    h = south.length / 2
    row(m, south, ORANGE, -h, h, y, eave, (-4.8, 0, 4.8), y + 1.0, 1.1, 1.6, SASH, 0, sill=False)


def short_side(m, f, y, eave, front):
    """Two storeys; the upper one narrows under the roof. The front has a door to a balcony on each."""
    h, k = f.length / 2, RISE / (f.length / 2)
    low, high = (-5.2, -.9) if front else (-3.6, 3.6), (-.6,) if front else (-1.6, 1.6)
    row(m, f, SHADE, -h, h, y, eave, low, y + .95, 1.15, 1.75, SASH, 0, sill=False)
    f.shape(m, SHADE, [(-h, eave), (h, eave), (h - HIP / k, eave + HIP), (HIP / k - h, eave + HIP)], 0)
    for s in high:
        opening(m, f, s, eave + .75, 1.15, 1.6)
    if not front:
        return
    opening(m, f, -3.0, y + .1, .95, 2.6)
    opening(m, f, -2.4, eave + .15, .95, 2.2)
    slab(m, TILE, [f.p(-h - .4, eave - .28, .95), f.p(h + .1, eave - .28, .95), f.p(h + .1, eave + .3, .02),
                   f.p(-h - .4, eave + .3, .02)], WOOD)      # the strip of tiles between the storeys


def opening(m, f, s, y, wide, tall):
    f.block(m, SASH, s - wide / 2, s + wide / 2, y, y + tall, -.02, .06)
    for u in (-1, 1):
        f.block(m, GLASS, *sorted((s + u * .04, s + u * (wide / 2 - .07))), y + .08, y + tall - .08, -.02, .08)


def cover(m, f, eave):
    """`f`: the north wall. A steep roof along it whose ends are cut off by short hips."""
    h, half = f.length / 2, 7.55
    k, back = RISE / half, -2 * half
    a, b, run, away = -h - OVER, h + OVER, 6.6, 5.2
    lift = .06
    for turn in (1, -1):
        o = lambda v: -v if turn > 0 else back + v
        edge, cut, tip = eave - OVER * k + lift, eave + HIP + lift, eave + RISE + lift
        slab(m, TILE, [f.p(a, edge, o(-OVER)), f.p(b, edge, o(-OVER)), f.p(b, cut, o(HIP / k)), f.p(a, cut, o(HIP / k))], WOOD)
        slab(m, TILE, [f.p(a, cut, o(HIP / k)), f.p(b, cut, o(HIP / k)), f.p(b - away, tip, -half), f.p(a + run, tip, -half)],
             WOOD)
        m.beam(DARK, f.p(a, edge - .08, o(-OVER)), f.p(b, edge - .08, o(-OVER)), .12)
        for s in (a, b):                                    # boards along the sloping edges
            m.beam(WOOD, f.p(s, edge - .06, o(-OVER)), f.p(s, cut - .06, o(HIP / k)), .08, .2)
    cut, tip = eave + HIP + lift, eave + RISE + lift
    for s, t in ((a, a + run), (b, b - away)):
        p, q, r = f.p(s, cut, -HIP / k), f.p(s, cut, back + HIP / k), f.p(t, tip, -half)
        slab(m, TILE, [p, q, r, r], WOOD)
        m.beam(DARK, p, q, .1)
        for e in (p, q):
            m.beam(TILE, e, r, .16)
    m.beam(TILE, f.p(a + run, tip, -half), f.p(b - away, tip, -half), .2)
    for s, o, low, high in ((-h + 3.6, -half + .2, HIP, RISE + 1.6), (h - 2.9, -half + 2.6, HIP, RISE + 1.0)):
        m.box(STACK, f.at(s, o), f.d, 1.0, .5, eave + low, eave + high)
        m.box(WHITE, f.at(s, o), f.d, 1.1, .6, eave + high, eave + high + .12)


def dormer(m, f, s, eave):
    """A gable with a cut top over a window, its cheeks tiled like the roof."""
    k, o, half = RISE / 7.55, -1.5, 1.15
    low, high = eave + 1.5 * k, eave + 1.5 * k + 1.7
    f.block(m, ORANGE, s - half, s + half, low - .3, high, o - 2.2, o)
    f.shape(m, ORANGE, [(s - half, high), (s + half, high), (s + .45, high + .75), (s - .45, high + .75)], o)
    opening(m, shift(f, o), s, low + .35, 1.0, 1.2)
    rest = lambda y: -(y - eave) / k - .1                   # where a level meets the slope
    side, tip = high - .3, high + 1.25
    for u in (-1, 1):
        slab(m, TILE, [f.p(s + u * (half + .45), side, o + .4), f.p(s + u * .45, high + .8, o + .4),
                       f.p(s + u * .02, tip, o - .5), f.p(s + u * .02, tip, rest(tip))], WOOD, .08)
        slab(m, TILE, [f.p(s + u * (half + .45), side, o + .4), f.p(s + u * .02, tip, rest(tip)),
                       f.p(s + u * (half + .45), side, rest(side)), f.p(s + u * (half + .45), side, rest(side))], WOOD, .08)
    slab(m, TILE, [f.p(s - .45, high + .8, o + .4), f.p(s + .45, high + .8, o + .4), f.p(s, tip, o - .5), f.p(s, tip, o - .5)],
         WOOD, .08)


def shift(f, o):
    return Frame(f.at(-f.length / 2, o), f.at(f.length / 2, o))


def oriel(m, f, s, y, eave):
    """A bay with two windows under a gable of its own."""
    half, out = 1.6, .8
    f.block(m, ORANGE, s - half, s + half, y - .1, eave + .1, -.05, out)
    f.block(m, GREY, s - half, s + half, y - 2.4, y - .1, -.05, out)
    f.block(m, WHITE, s - half - .08, s + half + .08, eave - .15, eave + .1, -.05, out + .1)
    front = shift(f, out)
    for u in (-.75, .75):
        opening(m, front, s + u, y + 1.0, .95, 1.7)
    f.shape(m, ORANGE, [(s - half, eave + .1), (s + half, eave + .1), (s, eave + 1.75)], out)
    for u in (-1, 1):
        slab(m, TILE, [f.p(s, eave + 1.85, out + .35), f.p(s + u * (half + .35), eave - .2, out + .35),
                       f.p(s + u * (half + .35), eave - .2, -.2), f.p(s, eave + 1.85, -2.2)], WOOD)


def terrace(m, f, y, grade):
    """A tiled lean-to over the terrace at the foot, on posts, with the rail of the balcony over it."""
    h, deep = f.length / 2, 2.9
    slab(m, TILE, [f.p(-h - 1.6, y - .95, deep), f.p(h - .2, y - .95, deep), f.p(h - .2, y + .1, .02),
                   f.p(-h - 1.6, y + .1, .02)], WOOD)
    m.beam(WOOD, f.p(-h - 1.5, y - 1.1, deep - .15), f.p(h - .3, y - 1.1, deep - .15), .18)
    for s in (-h - 1.3, -3.4, .8, h - .5):
        low = grade(*f.at(s, deep - .2))
        f.block(m, GREY, s - .16, s + .16, low - .4, y - 1.1, deep - .35, deep - .03)
        m.solid(f.at(s - .16, deep - .2), f.at(s + .16, deep - .2), .16, low - .4, y - 1.1)
    for v in (.55, .95):
        m.beam(IRON, f.p(-h, y + v, 1.0), f.p(h - .4, y + v, 1.0), .05)
    for k in range(9):
        s = -h + (f.length - .4) * k / 8
        m.beam(IRON, f.p(s, y - .3, 1.0), f.p(s, y + .95, 1.0), .05)


def lean_to(m, y, grade):
    """The low western part, a guess: one storey under a single slope."""
    se, sw, nw, ne = LOW
    walls = north, west, south = Frame(ne, nw), Frame(nw, sw), Frame(sw, se)
    foot = foot_of(walls, grade)
    for f in walls:
        f.wall(m, SHADE, -f.length / 2, f.length / 2, foot, y + 2.3)
        m.solid(f.a, f.b, .3, foot, y + 2.3)
    h, deep = west.length / 2, north.length
    slab(m, TILE, [west.p(-h - .3, y + 2.2, .4), west.p(h + .3, y + 2.2, .4), west.p(h + .3, y + 3.8, -deep),
                   west.p(-h - .3, y + 3.8, -deep)], WOOD)
    for f, u in ((north, 1), (south, -1)):
        k = f.length / 2
        f.shape(m, SHADE, [(-k * u, y + 2.3), (k * u, y + 2.3), (-k * u, y + 3.7)], 0)


def shed(m, ring, foot, floor, eave, top, grade):
    """Bare grey blocks under a red gable that looks north, a small stack."""
    fresh(m)
    se, sw, nw, ne = SHED
    walls = north, west, south, east = Frame(ne, nw), Frame(nw, sw), Frame(sw, se), Frame(se, ne)
    foot, h = foot_of(walls, grade), north.length / 2
    high, rise = max(grade(*f.at(0, .4)) for f in walls) + 1.95, 2.9
    for f in walls:
        f.wall(m, GREY, -f.length / 2, f.length / 2, foot, high)
        m.solid(f.a, f.b, .3, foot, high)
    for f in (north, south):
        f.shape(m, GREY, [(-h, high), (h, high), (0, high + rise)], 0)
    north.block(m, 'plain__1f1c1a', -.4, .6, high - 2.0, high - .6, -.02, .04)
    deep = west.length
    for u in (-1, 1):
        slab(m, TILE, [north.p(0, high + rise + .1, .4), north.p(u * (h + .4), high - .25, .4),
                       north.p(u * (h + .4), high - .25, -deep - .4), north.p(0, high + rise + .1, -deep - .4)], WOOD)
    m.box(STACK, north.at(-1.0, -2.6), north.d, .45, .4, high + 1, high + rise + .9)
    m.box(WHITE, north.at(-1.0, -2.6), north.d, .52, .47, high + rise + .9, high + rise + 1.0)
