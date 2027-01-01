"""Starobulvarna 2: the hotel on the corner of the Polish Market (170317496), pink over brown rusticated plaster.

Photographs: Commons, Starobulvarna Street 02 and 2 Starobulvarna Street (2018), house 2 (2014, 2016, 2017). The places of the
bays on both street fronts were taken from them by perspective; heights by the ratio of the storeys, within half a metre. The
name of the hotel, the signs and the letters over the roof are left out. A guess: the sides towards the courtyard, the summer
tent on the north side (left out).
"""
import math

from bastion_kit import fresh
from boulevard_kit import arched_canopy, balcony, dormers, over, slotted
from court_front import pipe
from front_kit import course
from market_back_kit import foot_of
from piatnytska_kit import row
from pink_parts import Arch
from side_kit import skirt
from town_kit import GLASS, Frame

PINK, WHITE, BROWN = 'plaster_worn__e3cbc3', 'plaster_worn__efece4', 'plaster_worn__7b665a'
PLINTH, GROOVE, GRANITE = 'stone_plinth__6d4f45', 'plain__3a302c', 'stone_plinth__84695c'
TILE, SASH, PIPE = 'roof_clay_tile__a84a34', 'wood_planks__5a3522', 'metal_painted__e9e6de'
NW, SWN, INN = (-198.72, 143.54), (-203.56, 157.69), (-186.41, 163.47)
SW, SE, MID, NE = (-196.76, 193.77), (-183.54, 198.24), (-175.69, 175.29), (-168.34, 153.79)
LEDGE, LOW, HIGH = 3.8, 8.4, 11.1                          # over the floor: the ledge and the two eaves
PART = 23.9                                                # length of the tall part along the market


def hotel_two(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    north = Frame(NE, NW)
    j = north.at(PART - north.length / 2)
    low, tall, market = Frame(SE, MID), Frame(MID, NE), Frame(NE, j)
    end, west, south = Frame(j, NW), Frame(NW, SWN), Frame(SW, SE)
    yard = [Frame(SWN, INN), Frame(INN, SW)]
    foot = foot_of((low, tall, market, south), grade)
    y = grade(*tall.at(0, .5)) + .55
    boulevard(m, low, foot, y)
    bays = (-9.85, -6.05, -2.0, 2.95, 6.65, 9.65)
    upper(m, tall, y, bays)
    ground(m, tall, foot, y, [s for s in bays if s != 2.95], 2.95)
    shields(m, tall, y + 7.6, [.45], .5)
    h = market.length / 2
    upper(m, market, y, (2.5 - h, 6.9 - h, 10.9 - h, 15.45 - h, 16.75 - h, 20.8 - h), pairs=False)
    ground(m, market, foot, y, (2.5 - h, 6.9 - h, 10.9 - h, 16.1 - h, 20.8 - h), None)
    plain(m, end, foot, y, HIGH - .7, (-2.4, 1.6))
    plain(m, west, foot, y, HIGH - .7, (-4.2, 0, 4.2))
    plain(m, south, foot, y, LOW, ())
    plain(m, yard[0], foot, y, HIGH - .7, (-5.4, -1.8, 1.8, 5.4))
    plain(m, yard[1], foot, y, LOW, (-12, -8, -4, 0, 4, 8, 12))
    mouldings(m, [SE, MID], y, LOW)
    mouldings(m, [MID, NE, j], y, HIGH)
    mouldings(m, [SW, SE], y, LOW)
    roofs(m, low, tall, market, south, end, yard, y)
    doors(m, low, tall, y, grade)
    for f, spots, up in ((low, (-11.8, -4.1, 11.9), LOW), (tall, (-11.0, -3.9, 4.8, 11.0), HIGH),
                         (market, (-11.5, 0, 6.6), HIGH)):
        for s in spots:
            pipe(m, f, s, grade(*f.at(s, .3)), y + up, PIPE, reach=.55)
    for f in (low, tall, market, end, west, south, *yard):
        m.solid(f.a, f.b, .3, foot, y + LOW)


def grooves(m, f, y, gaps, l=None, r=None):
    """Dark joints of the rusticated ground floor between its openings."""
    h = f.length / 2
    marks = sorted(gaps)
    for k in range(5) if m.full else ():
        v, at = y + .55 + .62 * k, -h if l is None else l
        for a, b in [*marks, (h if r is None else r, None)]:
            if a - at > .1:
                f.block(m, GROOVE, at, a, v, v + .05, -.03, .006)
            at = b


def ground(m, f, foot, y, bays, door):
    h = f.length / 2
    skirt(m, f, PLINTH, foot, y, .06)
    more = [] if door is None else [Arch(door, y + .02, 1.2, 2.55, 0, GLASS, .3)]
    row(m, f, BROWN, -h, h, y, y + LEDGE, bays, y + .75, 1.0, 1.85, SASH, .2, trim=WHITE, more=more, deep=.22)
    grooves(m, f, y, [(s - .75, s + .75) for s in (*bays, *(() if door is None else (door,)))])
    for s in bays if m.full else ():
        f.block(m, 'plain__a83a32', s - .42, s + .42, y + .74, y + .98, .02, .2)
        f.block(m, WHITE, s - .45, s + .45, y + .6, y + .76, .02, .22)


def upper(m, f, y, bays, pairs=True):
    """Two storeys of tall windows with iron balconies between flat pilasters."""
    h = f.length / 2
    for low in (LEDGE + .35, LEDGE + 3.55):
        wide = 1.0 if pairs else .95
        a = y + LEDGE if low < 5 else y + LEDGE + 3.3
        b = y + LEDGE + 3.3 if low < 5 else y + HIGH
        row(m, f, PINK, -h, h, a, b, bays, y + low, wide, 2.3, SASH, .22, trim=WHITE, sill=False, deep=.22)
        for s in bays:
            balcony(m, f, s, y + low, .78 if pairs else .62)
    spots = [s + u * 1.35 for s in bays for u in (-1, 1)]
    spots = [s for k, s in enumerate(spots) if abs(s) < h - .2 and all(abs(s - q) > .5 for q in spots[:k])
             and all(abs(s - b) > 1 for b in bays)]
    for s in spots:
        f.block(m, WHITE, s - .24, s + .24, y + LEDGE + .1, y + HIGH - .75, -.03, .1)
        if m.full:
            f.block(m, WHITE, s - .3, s + .3, y + LEDGE + .1, y + LEDGE + .45, -.03, .15)
            f.block(m, WHITE, s - .3, s + .3, y + HIGH - 1.45, y + HIGH - 1.3, -.03, .16)
            f.block(m, WHITE, s - .15, s + .15, y + HIGH - 1.8, y + HIGH - 1.45, -.03, .15)


def boulevard(m, f, foot, y):
    """The low part: six upper windows under hoods, two square ones and three arches below."""
    h = f.length / 2
    split, arches = -4.1, (-1.9, 2.15, 5.75)
    skirt(m, f, PLINTH, foot, y, .06)
    row(m, f, BROWN, -h, split, y, y + LEDGE, (-10.0, -6.5), y + .75, 1.25, 1.95, SASH, .22, trim=WHITE, deep=.22)
    grooves(m, f, y, [(-10.85, -9.15), (-7.35, -5.65)], r=split)
    holes = [Arch(s, y + .02, 2.5, 2.75, 1.25, GLASS, .4) for s in arches] + [Arch(9.6, y + .02, 1.9, 2.75, .95, GLASS, .5)]
    row(m, f, GRANITE, split, h, y, y + LEDGE, (), y, 1, 1, SASH, 0, more=holes)
    for x in holes:                                         # round mouldings on short piers
        top = x.y + x.h - x.arch
        if m.full:
            r, turns = x.arch + .14, [k * math.pi / 8 for k in range(9)]
            arc = [(x.s - r * math.cos(a), top + r * math.sin(a)) for a in turns]
            for a, b in zip(arc, arc[1:]):
                m.beam(GRANITE, f.p(*a, .06), f.p(*b, .06), .26, .2)
        for u in (-1, 1):
            f.block(m, GRANITE, *sorted((x.s + u * x.arch, x.s + u * (x.arch + .32))), y - .3, top, -.03, .16)
            f.block(m, GRANITE, *sorted((x.s + u * (x.arch - .04), x.s + u * (x.arch + .38))), top, top + .16, -.03, .24)
    bays = (-10.0, -6.5, -1.9, 2.15, 5.75, 9.6)
    row(m, f, PINK, -h, h, y + LEDGE, y + LOW, bays, y + 5.1, 1.15, 1.95, SASH, .34, trim=WHITE, deep=.22)
    for s in bays:
        f.block(m, WHITE, s - 1.0, s + 1.0, y + 7.35, y + 7.55, -.03, .2)
        f.block(m, WHITE, s - 1.1, s + 1.1, y + 7.55, y + 7.65, -.03, .3)
        for u in (-1, 1) if m.full else ():                 # the panel under it: a ring between two posts
            f.block(m, WHITE, *sorted((s + u * .95, s + u * .72)), y + LEDGE + .12, y + LEDGE + .84, -.03, .07)
            f.block(m, WHITE, *sorted((s + u * .72, s + u * .24)), y + LEDGE + .4, y + LEDGE + .52, -.03, .05)
        if m.full:
            f.block(m, WHITE, s - .24, s + .24, y + LEDGE + .2, y + LEDGE + .7, -.03, .06)
            f.block(m, PINK, s - .13, s + .13, y + LEDGE + .31, y + LEDGE + .59, -.03, .07)
    for a, b in ((-h, -11.0), (-9.0, -7.5), (-5.5, split)):
        f.block(m, WHITE, a, b, y + 6.1, y + 6.24, -.03, .06)
    shields(m, f, y + 6.25, (.1, 3.95, 7.7), .42)


def shields(m, f, y, spots, r):
    for s in spots:                                         # stone cartouches without letters
        rim = [(-.8, 1.1), (-.45, .95), (0, 1.15), (.45, .95), (.8, 1.1), (.95, .5), (.75, -.4), (0, -1.25), (-.75, -.4),
               (-.95, .5)]
        f.shape(m, WHITE, [(s + a * r, y + b * r) for a, b in reversed(rim)], .1, .1)
        if m.full:
            f.shape(m, 'plaster_worn__d2ccc0', [(s + a * r * .6, y + b * r * .6) for a, b in reversed(rim)], .13, .04)


def plain(m, f, foot, y, eave, bays):
    h = f.length / 2
    skirt(m, f, PLINTH, foot, y, .06)
    row(m, f, BROWN, -h, h, y, y + LEDGE, bays, y + .9, 1.0, 1.6, SASH, .18, trim=WHITE)
    grooves(m, f, y, [(s - .72, s + .72) for s in bays])
    storeys = 1 if eave < 9 else 2
    for k in range(storeys):
        a = y + LEDGE + (eave - LEDGE) * k / storeys
        row(m, f, PINK, -h, h, a, y + LEDGE + (eave - LEDGE) * (k + 1) / storeys, bays, a + .8, 1.0, 1.7, SASH, .18, trim=WHITE)
    f.block(m, WHITE, -h, h, y + LEDGE - .12, y + LEDGE + .1, -.03, .16)
    f.block(m, WHITE, -h, h, y + eave - .45, y + eave - .1, -.03, .3)


def mouldings(m, line, y, eave):
    course(m, WHITE, line, (y + LEDGE - .22, y + LEDGE - .08, .1), (y + LEDGE - .08, y + LEDGE + .08, .3))
    if eave == LOW:
        course(m, WHITE, line, (y + LEDGE + .84, y + LEDGE + .95, .1), (y + LEDGE + .95, y + LEDGE + 1.08, .26))
    course(m, WHITE, line, (y + eave - .75, y + eave - .55, .08), (y + eave - .55, y + eave - .3, .22),
           (y + eave - .3, y + eave - .08, .42))


def roofs(m, low, tall, market, south, end, yard, y):
    deep = 14.1
    r = over(m, [SE, MID, low.at(low.length / 2, -deep), low.at(-low.length / 2, -deep)], y + LOW, TILE, 33, .55,
             [1], PINK, WHITE)
    dormers(m, r, low, (-6.6, -1.9, 2.15, 5.75, 9.6), y + LOW, PINK, TILE)
    dormers(m, r, south, (1.5,), y + LOW, PINK, TILE)
    wing = over(m, [MID, NE, tall.at(tall.length / 2, -deep), tall.at(-tall.length / 2, -deep)], y + HIGH, TILE, 30, .55,
                [3], PINK, WHITE)
    joint = Frame(tall.at(-tall.length / 2, -deep), MID)    # the bare wall over the roof of the low part
    joint.wall(m, PINK, -joint.length / 2, joint.length / 2, y + LOW - .3, y + HIGH)
    dormers(m, wing, tall, (-9.1, -5.5, -1.3, 3.4, 7.4), y + HIGH, PINK, TILE)
    h = market.length / 2
    main = over(m, [NE, market.b, market.at(h, -15), market.at(-h, -15)], y + HIGH, TILE, 30, .55, (), PINK, WHITE)
    dormers(m, main, market, (-5.4, -1.0, 3.6, 8.2), y + HIGH, PINK, TILE)
    over(m, [end.a, NW, SWN, end.at(-end.length / 2, -15)], y + HIGH - .7, TILE, 24, .5, (), PINK, WHITE)
    for f, s, o, top in ((low, -3.6, -4.6, LOW + 4.1), (market, -3.2, -5.4, HIGH + 3.9), (market, 6.0, -8.6, HIGH + 4.6)):
        slotted(m, f.at(s, o), f.d, .7, .4, y + top - 3, y + top, PINK, TILE)


def doors(m, low, tall, y, grade):
    for f, s, half, deep in ((low, 9.6, 1.75, 2.6), (tall, 2.95, 1.35, 1.5)):
        g = grade(*f.at(s, 1.2))
        arched_canopy(m, f, s, half, y + 2.9, deep)
        n = max(1, round((y - g) / .16))
        for k in range(n):
            f.block(m, PLINTH, s - half, s + half, g - .8, y - (y - g) * k / n, .02, deep * .62 + .3 * k)
        for u in (-1, 1) if deep > 2 else ():
            f.block(m, 'metal_painted__34302e', s + u * half - .13, s + u * half + .13, g - .3, y + 2.9, deep - .2, deep + .04)
        m.deck(half, (*f.at(s, .05), y), (*f.at(s, deep * .62), y), (*f.at(s, deep * .62 + .3 * n + .3), g + .05))
