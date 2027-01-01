"""Five monuments of the town, each one a model of its own.

town-monuments: the bronze statue of the Pope in the garden behind the cathedral. From photograph monuments/17: a figure
in a mitre and a chasuble, a rosary in the lifted right hand, a staff with a cross in the left one; a bronze plinth, two
blocks of red-brown granite with a flower box between them; broken walls of rubble on both sides with dark tablets, a slim
thuja, the valley behind it (so it looks east). It stands on its map node, on ground levelled by `pads` of site.json.
bird-monument: a granite tree trunk with a bird that brings a twig to a sprouting stump, a wreath of wire round the rim
(peter-paul/05), a half-round pillar with a console before it (peter-paul/11). On its map node.
sorrowful-column: the column with the sorrowful Christ, 1756, south of the cathedral (monuments/18, peter-paul/04, 08):
two steps, a square base, a shaft with a garland wound round it, scrolls, the seated figure; roses and thujas.
shevchenko-bust: a dark bust on a grey shaft on low steps before the House of Culture (memory-square/11). On its map node.
ohiienka-stones: two raw stones with reliefs beside a paved walk, a hedge, a tunnel of vine (monuments/36).
guess: all heights (from the proportions and the usual size of steps and doors, about 10 %); the back sides; the ends
of the walls round the Pope's garden; the column within 3 m; the stones: the photograph
has only the place of the camera (940, 87), they stand 16 m west of it, in the middle of the park.
Left out on purpose: all inscriptions, the arms on the vestment, likenesses, candles.
"""
import math

import town_monuments_parts as parts
import town_monuments_reliefs as reliefs
from sight_kit import UP, Frame, Sight, lathe
from swan_lake_figures import Pose
from swan_lake_parts import noise, tube
from town_monuments_parts import DARK, PATINA, broken_wall, loft
from town_monuments_plants import LEAF, cypress, hedge, pine, rose_bush, tuft, vine_tunnel

POPE = (-227.26, -70.4)                                 # the map node
GRANITE, GRANITE_LIP = 'plain__6a4640', 'plain__7c544c'
TABLET, SOIL = 'plain__2b2b2d', 'floor_plain__5b5038'
RED, PINK, WHITE = 'plain__c2382a', 'plain__c23a63', 'plain__e9e2d2'
BIRD, BARK, BARK_DARK = (-210.67, -36.03), 'plaster_worn__776a60', 'plaster_worn__4b443f'
COLUMN, SOUTH = (-153.6, -10.2), (.42, .9075)           # guess of the place; where its front looks
SAND, SAND_DARK = 'plaster_worn__b9ab96', 'plaster_worn__a0927f'
BUST, STREET = (447.63, -742.83), (.741, .672)          # the map node; outwards from the front of the House of Culture
SHAFT, STEP, TREAD = 'plaster_worn__8c8f90', 'stone_plinth__a7a49c', 'floor_stone_plinth__b9b6ae'
STONES, EAST = (924.0, 87.0), (1.0, 0.0)
RAW, RELIEF = 'plaster_worn__a58673', 'plaster_worn__b1937f'
EARTH, WEEDS = 'floor_plain__665f45', 'floor_plain__5f6b3c'
PAVING, WHITEWASH = 'floor_cobble_setts__a9a39c', 'plaster_worn__e6e3da'


def facing(c, look):
    """A Frame through `c` whose outside is where `look` points."""
    return Frame((c[0] - look[1], c[1] + look[0]), (c[0] + look[1], c[1] - look[0]))


def tablet(m, f, s, y, wide, high, o):
    """A dark plate without words."""
    f.block(m, TABLET, s - wide / 2, s + wide / 2, y, y + high, o - .1, o)


def sheet(m, mat, f, s0, s1, o0, o1, grade, lift=.03):
    """A thin floor that follows the ground."""
    across, along = (max(1, math.ceil((b - a) / 1.3)) for a, b in ((s0, s1), (o0, o1)))
    at = lambda i, j: f.at(s0 + (s1 - s0) * i / across, o0 + (o1 - o0) * j / along)
    for i in range(across):
        for j in range(along):
            four = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            m.face(mat, [(x, grade(x, z) + lift, z) for x, z in four], UP)


def pope(m, grade):
    f = facing(POPE, (1, 0))
    y = grade(*POPE)
    west, east, half = -2.5, 4.6, 3.7                     # the garden: metres ahead of the statue and to its sides
    foot = min(grade(*f.at(s, o)) for s in (-half, half) for o in (west - .5, east)) - .8
    sheet(m, SOIL, f, -3.3, 3.3, -2.2, 1.9, grade)
    # photograph 17 looks west: the wall is lower on the left, where s is negative
    broken_wall(m, f.at(-half, west), f.at(half, west), foot, [y + t for t in (1.0, 1.15, .8, .65, 1.6, 1.85, 1.7)])
    for s, tops in ((-half, (.95, .6, .45, .3)), (half, (1.7, 1.0, .5, .3))):
        ends = [f.at(s, west + (east - west) * k / 3) for k in range(4)]
        broken_wall(m, ends[0], ends[-1], foot, [grade(*q) + t for q, t in zip(ends, tops)], .2)
    if m.full:
        tablet(m, f, 2.2, y + .55, .75, .5, west + .3)
        tablet(m, f, -2.3, y + .35, .6, .35, west + .3)
    f.block(m, GRANITE, -.63, .63, foot, y + .8, -.7, .74)
    f.block(m, GRANITE_LIP, -.665, .665, y + .8, y + .87, -.735, .775)
    f.block(m, GRANITE, -.465, .465, y + .87, y + 1.42, -.54, .36)
    f.block(m, GRANITE_LIP, -.5, .5, y + 1.42, y + 1.47, -.575, .395)
    f.block(m, parts.BRONZE, -.375, .375, y + 1.47, y + 1.61, -.43, .3)
    m.solid(f.at(-.66, .02), f.at(.66, .02), .75, foot, y + 4.2)
    parts.pope(m, f.at(0, -.08), y + 1.61, (1, 0))
    if m.full:
        f.block(m, GRANITE_LIP, -.34, .34, y + .2, y + .66, .7, .76)
        f.block(m, 'plain__a8553a', -.45, .45, y + .87, y + 1.07, .42, .64)
        for k in range(5):
            tuft(m, f.at(-.36 + .18 * k, .53), y + 1.05, .1, .16)
        for s in (-1, 1):                                 # flower pots at the foot
            p = f.at(1.0 * s, .75)
            lathe(m, 'plain__6b4034', p, grade(*p), [(.2, -.05), (.27, .24), (.03, .27)], 12)
            for k in range(4):
                q = (p[0] + .13 * math.cos(1.6 * k), p[1] + .13 * math.sin(1.6 * k))
                tuft(m, q, grade(*p) + .22, .3, .42, ('plain__8aa463', 'plain__a3b57e')[k % 2], (None, WHITE, None, RED)[k])
    for k in range(26 if m.full else 0):                  # irises and hostas round the block, off the way to it
        side = 1 if k % 2 else -1
        p = f.at(side * (1.15 + 1.9 * noise(k, 1)), -1.7 + 3.6 * noise(k, 2))
        tuft(m, p, grade(*p), .32, .35 + .35 * noise(k, 3), LEAF, (RED, WHITE, PINK, None)[k % 4])
    for s, o, high, wide in ((-1.95, -1.5, 3.5, .36), (-2.75, -3.7, 2.4, .45)):
        p = f.at(s, o)
        cypress(m, p, grade(*p), high, wide, round(high))
    for s, o, high in ((1.5, -3.9, 3.9), (3.9, -4.3, 4.3)):
        p = f.at(s, o)
        pine(m, p, grade(*p), high, round(s))


def bark(m, c, y, foot, height):
    """A trunk of granite: ridges of bark, wider at the root."""
    sides, rows = (44, 13) if m.full else (9, 3)
    loops = []
    for k in range(rows):
        t = k / (rows - 1)
        h, r = foot + (y + height - foot) * t, .57 - .12 * min(1, t * 1.15)
        ring_ = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            ridge = (.028 * (j % 2) + .035 * (noise(j // 2, k // 2) - .5)) if m.full else 0
            ring_.append((c[0] + (r + ridge) * math.cos(a), h, c[1] + (r + ridge) * math.sin(a)))
        loops.append(ring_)
    loft(m, BARK, loops, smooth=False)


def bird_monument(m, grade):
    """The front with the console looks north-west, to the walk that comes up from the street."""
    look = (-.6, -.8)
    c, f = BIRD, facing(BIRD, look)
    y, foot = grade(*c), min(grade(c[0] + x, c[1] + z) for x in (-.8, .8) for z in (-.8, .8)) - .8
    high = 3.6
    bark(m, c, y, foot, high)
    m.round_solid(c, .6, foot, y + 4)
    p = f.at(-.28, .42)
    lathe(m, BARK_DARK, p, y, [(.27, foot - y), (.27, .12), (.23, .14), (.22, 1.35)], 14)
    lathe(m, BARK_DARK, p, y, [(.22, 1.34), (.33, 1.42), (.35, 1.95), (.3, 2.1), (.02, 2.16)], 14)
    top = y + high
    stem = f.at(.06, 0)
    m.beam(PATINA, (stem[0], top - .1, stem[1]), (stem[0], top + .3, stem[1]), .11)
    parts.bird(m, f.at(-.24, .1), top + .5, (-.5, -.86))
    if not m.full:
        m.beam(PATINA, (stem[0], top + .1, stem[1]), (f.at(-.24, .1)[0], top + .46, f.at(-.24, .1)[1]), .06)
        return
    q = Pose(c, top, look)
    for k in range(13):                                   # young shoots over the stump, a broken bough each side
        a = 2.4 * k
        d = (math.cos(a) * .1, math.sin(a) * .11 + .06)
        tip = (d[0] * 1.1, .46 + .1 * noise(k, 8), d[1] * 1.3)
        q.limb(m, PATINA, [(d[0] * .3, .2, d[1] * .5, .025), (d[0] * .8, .38, d[1], .018), (*tip, .006)], 5)
    for s in (-1, 1):
        q.limb(m, PATINA, [(0, .2, .06, .04), (.05, .24 + .04 * s, .06 + .17 * s, .03)], 6)
    q.limb(m, PATINA, [(0, .12, .0, .03), (.04, .2, .08, .025), (.09, .31, .17, .022), (.1, .41, .25, .018)], 6)
    for turn in range(3):                                 # loose wire round the rim
        wire = [(6.283 * k / 18, .43 + .07 * noise(k % 18, turn), .03 + .13 * noise(k % 18, turn, 5)) for k in range(19)]
        q.limb(m, DARK, [(r * math.cos(a), h, r * math.sin(a), .009) for a, r, h in wire], 4)
    for a, h, r in ((2.5, 3.0, .13), (-.6, 3.05, .12), (1.2, 1.9, .1)):   # sawn boughs
        d = (math.cos(a), math.sin(a))
        at = lambda out: (c[0] + d[0] * out, y + h + .1 * out, c[1] + d[1] * out)
        tube(m, BARK, [(at(out), r * k, r * k) for out, k in ((.35, 1.2), (.52, 1), (.6, .85))], 9)
    for k in range(9):
        p = c[0] + 1.05 * math.cos(.7 * k), c[1] + 1.05 * math.sin(.7 * k)
        rose_bush(m, p, grade(*p), .34, .36 + .1 * (k % 3))


def garland(m, c, y, rows, pitch):
    """Leaves in relief that climb round the shaft; `rows`: (radius below, radius above, height)."""
    r0, r1, height = rows
    count = round(height / pitch * 26)
    for k in range(count):
        t = k / count
        a, h, r = -2 * math.pi * height / pitch * t + 1.0, y + height * t, r0 + (r1 - r0) * t
        d, side = (math.cos(a), math.sin(a)), (math.sin(a), -math.cos(a))
        p = (c[0] + d[0] * (r + .012), h, c[1] + d[1] * (r + .012))
        for up in (1, -1):
            tip = (p[0] + side[0] * .07 + d[0] * .02, h + .035 + .05 * up, p[2] + side[1] * .07 + d[1] * .02)
            m.beam(SAND_DARK, p, tip, .02, .032)


def column(m, grade):
    c, f = COLUMN, facing(COLUMN, SOUTH)
    y, foot = grade(*c) + .05, grade(*c) - .9
    f.block(m, SAND_DARK, -.7, .7, foot, y + .2, -.7, .7)
    f.block(m, SAND_DARK, -.55, .55, y + .2, y + .45, -.55, .55)
    f.block(m, SAND, -.38, .38, y + .45, y + 1.5, -.38, .38)
    for h, h1, half in ((1.5, 1.58, .4), (1.58, 1.7, .425), (1.7, 1.78, .445)):
        f.block(m, SAND, -half, half, y + h, y + h1, -half, half)
    if m.full:
        for g in (f, facing(c, (-SOUTH[1], SOUTH[0])), facing(c, (SOUTH[1], -SOUTH[0]))):
            g.block(m, SAND_DARK, -.27, .27, y + .6, y + 1.32, .36, .395)
    low = y + 1.78
    lathe(m, SAND, c, low, [(.25, 0), (.25, .06), (.23, .1), (.225, .8), (.205, 2.05)], 24)
    lathe(m, SAND, c, low, [(.205, 2.04), (.235, 2.07), (.235, 2.12), (.215, 2.14), (.22, 2.28), (.25, 2.4)], 24)
    f.block(m, SAND_DARK, -.285, .285, low + 2.4, low + 2.47, -.285, .285)
    f.block(m, SAND_DARK, -.31, .31, low + 2.47, low + 2.52, -.31, .31)
    if m.full:
        garland(m, c, low + .1, (.232, .206, 1.88), .78)
        for s in (-1, 1):                                 # scrolls at the four corners, a swag between them
            for o in (-1, 1):
                tube(m, SAND, [(f.p(s * .235, low + 2.32, o * q), r, r)
                                for q, r in ((.02, .05), (.17, .06), (.27, .078))], 10)
                tube(m, SAND_DARK, [(f.p(s * .235, low + 2.32, o * q), .038, .038) for q in (.25, .285)], 8)
        for k in range(7):
            s = -.15 + .05 * k
            h = low + 2.35 - .05 * math.cos(s * 8)
            m.beam(SAND_DARK, f.p(s, h, .19), f.p(s, h, .265), .045)
    f.block(m, SAND_DARK, -.27, .27, low + 2.52, low + 2.6, -.29, .27)
    parts.thinker(m, f.at(0, -.02), low + 2.6, SOUTH)
    m.solid(f.at(-.7), f.at(.7), .7, foot, y + 4)
    for x, z, h, r in ((.8, -1.65, 6.7, .8), (-1.45, -1.25, 7.2, .8), (-.35, -2.2, 7.0, .8), (2.1, -1.5, 4.7, .6), (-2.7, .0, 7.3, .75)):
        p = c[0] + x, c[1] + z
        cypress(m, p, grade(*p), h, r, round(h * 10))
    for k in range(9 if m.full else 3):
        s, o = -1.4 + 2.8 * k / (8 if m.full else 2), 1.05 + .28 * (k % 2)
        p = f.at(s, o)
        rose_bush(m, p, grade(*p), .36, .5 + .1 * (k % 3), (PINK, RED, PINK, WHITE)[k % 4])


def shevchenko(m, grade):
    """Four low steps go down from the forecourt towards the garden; the shaft stands on the upper one."""
    c, f = BUST, facing(BUST, STREET)
    edge = lambda k: (-1.9 - .42 * k, 2.9 + .42 * k, 1.3 + .42 * k)      # to the left, to the right, ahead
    s0, s1, ahead = edge(3)
    around = [grade(*f.at(s, o)) for s in (s0, 0, s1) for o in (-1.5, 0, ahead)]
    low, top = min(around), max(around) + .14
    rise = max(.12, (top - low) / 4)
    for k in range(4):
        s0, s1, ahead = edge(k)
        y = top - rise * k
        f.block(m, STEP, s0, s1, low - .8, y - .03, -1.5 + .02 * k, ahead)
        f.block(m, TREAD, s0 - .02, s1 + .02, y - .03, y, -1.5 + .02 * k, ahead + .02)
        m.deck((s1 - s0) / 2, (*f.at((s0 + s1) / 2, -1.5), y), (*f.at((s0 + s1) / 2, ahead), y))
    f.block(m, 'plaster_worn__5f6162', -.36, .36, top, top + .3, -.36, .36)
    f.block(m, SHAFT, -.29, .29, top + .3, top + 3.0, -.29, .29)
    m.solid(f.at(-.36), f.at(.36), .36, low - .8, top + 4)
    f.block(m, 'plaster_worn__9c978c', s0 - 1.5, s0 - .1, low - .8, top + .35, .1, .9)     # the block beside the steps
    m.solid(f.at(s0 - 1.5, .5), f.at(s0 - .1, .5), .4, low - .8, top + .35)
    parts.bust(m, c, top + 3.0, STREET, 1.06)


def stones(m, grade):
    f = facing(STONES, EAST)
    h = lambda s, o: grade(*f.at(s, o))
    for s, ring_, shape in ((-2.3, reliefs.LEFT, reliefs.figure), (2.3, reliefs.RIGHT, reliefs.portrait)):
        y, g = h(s, 0), facing(f.at(s), EAST)
        parts.rough_slab(m, RAW, g, y, y - .7, ring_, .5)
        reliefs.carve(m, RELIEF, g, y, .25, ring_, shape)
        m.solid(f.at(s - .85), f.at(s + .85), .3, y - .7, y + 1.8)
        f.block(m, WHITEWASH, s - .7, s + .95, y - .5, y + .16, .95, 1.1)
        for k in range(8 if m.full else 0):
            q = s - .68 + .2 * k
            tuft(m, f.at(q, .56 + .2 * (k % 2)), h(q, .7), .26, .5 - .16 * abs(k - 3.5) / 3.5, 'plain__6f8f52')
    walk(m, f, h, -1.45, 1.45, -1.6, 3.6)
    walk(m, f, h, -4.6, 4.6, -3.2, -1.66)
    sheet(m, SOIL, f, -4.6, 4.6, -4.8, -3.35, grade)
    hedge(m, f.at(-4.4, -4.1), f.at(4.4, -4.1), h(-4.4, -4.1), h(4.4, -4.1))
    sheet(m, EARTH, f, -.5, .5, 3.8, 13.2, grade)          # the trodden way under the vine, weeds beside it
    for side in (-1, 1):
        sheet(m, WEEDS, f, min(.5 * side, 1.7 * side), max(.5 * side, 1.7 * side), 7.6, 13.2, grade)
    vine_tunnel(m, f, (-5.6,), lambda o: h(0, o), 3)
    vine_tunnel(m, f, (8.6, 10.4, 12.2), lambda o: h(0, o))


def walk(m, f, h, s0, s1, o0, o1):
    """Setts between whitewashed kerbs, laid in strips over the ground."""
    count = max(1, round((o1 - o0) / 1.3))
    for k in range(count):
        a, b = (o0 + (o1 - o0) * q / count for q in (k, k + 1))
        y = max(h(s, o) for s in (s0, 0, s1) for o in (a, b)) + .06
        f.block(m, PAVING, s0 + .07, s1 - .07, y - .5, y, a, b)
        for s in (s0, s1):
            f.block(m, WHITEWASH, s - .07, s + .07, y - .5, y + .05, a, b)
    f.block(m, WHITEWASH, s0 - .07, s1 + .07, y - .5, y + .03, o1, o1 + .13)


SIGHTS = {
    'town-monuments': Sight("Пам'ятник Папі Римському в саду кафедрального костелу", 1298155482, pope, reach=12),
    'bird-monument': Sight("Пам'ятник із птахом на кам'яному стовбурі", 1041745191, bird_monument, reach=15),
    'sorrowful-column': Sight('Колона зі Скорботним Христом', 1493938247, column, reach=15),
    'shevchenko-bust': Sight('Погруддя Тараса Шевченка біля Будинку культури', 1418332332, shevchenko, reach=20),
    'ohiienka-stones': Sight('Камені з рельєфами в парку на вулиці Огієнка', 103475138, stones, reach=10),
}
