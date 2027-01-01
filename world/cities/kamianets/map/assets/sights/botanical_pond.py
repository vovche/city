"""Botanical garden of the university: the pond, the street gate, the blue basin with its beds, the round rockery.

From photographs (numbers of the files in ref/botanical; its credits.json is numbered otherwise): 21 the pond: brown-green
water, a straight pale concrete wall 0.7 m over the water on the far bank with grass and trees behind it, sedge on the
near bank, a yellow board on posts that forbids bathing (depth 4 m, steep banks). 05 (576, 688): a six-sided planter of
pebble-dash with silver leaves, an empty blue basin whose back wall stands 0.8 m over its floor and is worn in patches, a
bed of low conifers behind white kerbs with a small plate, concrete slabs, a drive, a low glasshouse with a white
roof. 14 (645, 675): the gate, a white frame of concrete with wrought-iron grilles. 15, 16 (602, 758): white low walls on
both sides of the eastern walk, a round bed ringed with stones, a rusty arch, a green bench before a white wall, a low lattice.
Outline of the pond: OpenStreetMap way 337927875 (the inputs of the map leave water out). Glasshouse: way 800123363.
The wall is straight on the photograph, so the outline is drawn straight there too (up to 1 m inside its corner 497.2, 845.9).
guess: photograph 21 looks from the north to the south-west, so the wall stands on the dam, the low side; its length behind
the board; where the drive of 05 leads; the side bays of the gate; the right end of the basin; walls and length of the
glasshouse; the walk of 15 is bent and wider than the mapped one, so the rockery and the arch stand west of it.
INTEGRATION: the 30 m terrain draws the pond as a slope of 3.5 m: `pads` of site.json make its bed, banks and dam.
"""
import math

from botanical_pond_land import FLAME, MOUND, Terrain, beyond, conifer, dense, drape, lay
from botanical_pond_parts import IRON, WHITE, arch, fence_off, gate, glasshouse, rockery, strip, text
from sight_kit import UP, Frame, Sight, bench, bush, leaves, sprout, walls

GARDEN, GLASSHOUSE = 337927773, 800123363
POND = [(488.8, 840.6), (485.1, 832.2), (484.8, 825.7), (486.6, 819.4), (490.5, 814.1), (495.1, 810.1), (500.4, 807.6),
        (504.0, 807.2), (513.0, 811.1), (517.7, 812.0), (521.1, 815.1), (522.4, 821.9), (526.5, 831.6), (527.6, 837.1),
        (527.4, 841.4), (523.9, 845.5), (517.2, 848.1), (506.9, 849.0), (491.5, 842.3)]
LEVEL = 75.8                                             # of the water; the pads belong to it
WATER, LAWN, CONCRETE = 'water__5d6440', 'green_lawn', 'plaster_worn__c3c2c0'
BLUE, COPING, PEBBLE = 'plaster_worn__3d93cc', 'plain__5cb6e4', 'plaster_worn__8f8169'
SOIL, SLAB, DRIVE = 'plain__4b3d30', 'floor_stone_plinth__8f8b80', 'floor_stone_plinth__77797a'
BASIN_EYE = (578.6, 687.6)                               # photograph 05 was taken here, towards the south-west
AXIS, SIDE = (-.766, .643), (-.643, -.766)


def pond(m, grade):
    """Water, grass banks laid over the terrain, the straight concrete wall on the dam, sedge on the northern bank."""
    m.lid(WATER, beyond(POND, .35), LEVEL)
    line = dense(POND, 1.6 if m.full else 6)
    first, last = line.index(POND[-2]), line.index(POND[-1])
    held = lambda k: first <= k <= last                  # the bank behind the wall is higher, and steep under the wall
    rows = [(-.7, -.35, -1.1), (.35, .08, .6), (1.3, .2, .64), (2.6, .3, .6), (4.2, None, None)]
    rings = [[(*p, grade(*p) + .04 if h is None else LEVEL + (behind if held(k) else h)) for k, p in enumerate(beyond(line, d))]
             for d, h, behind in rows]
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(len(line)):
            j = (k + 1) % len(line)
            drape(m, LAWN, [r0[k], r0[j], r1[j]], grade, .04)
            drape(m, LAWN, [r0[k], r1[j], r1[k]], grade, .04)
    fence_off(m, beyond(POND, .5), .15, LEVEL - 1, LEVEL + 1.3, closed=True)
    strip(m, CONCRETE, [(x, z, LEVEL + .72) for x, z in POND[-2:]], .2, lambda x, z: LEVEL - .9)
    if not m.full:
        return
    for row, d in enumerate((-.45, .1, .65)):
        ends = beyond(POND[4:11], d)[1:-1]
        shore = dense(ends, .55)
        shore = shore[:shore.index(ends[-1])]            # without the side that closes the ring
        for k, p in enumerate(shore):
            p = (p[0] + .15 * math.sin(k * 2.1 + row), p[1] + .15 * math.cos(k * 1.7 + row))
            if k % 9 != 4 + row:
                sprout(m, ('plain__6f9440', 'plain__86a84c', 'plain__5d8038')[(k + row) % 3], p,
                       max(LEVEL - .1 + .1 * row, grade(*p)), .2, .6 + .3 * (k * .618 % 1), 5, k * .9)


def board(m, grade):
    """The yellow board before the northern bank."""
    c, look = (506.1, 798.3), (.488, -.873)
    along = (look[1], -look[0])
    f = Frame((c[0] - along[0] * .75, c[1] - along[1] * .75), (c[0] + along[0] * .75, c[1] + along[1] * .75))
    y = grade(*c) + .55
    f.block(m, 'metal_painted__8fae72', -.75, .75, y, y + 1.05, -.03, 0)
    f.wall(m, 'metal_painted__c5b72a', -.71, .71, y + .04, y + 1.01, .02)
    if not m.full:
        return
    m.solid(f.at(-.75), f.at(.75), .06, y - .8, y + 1.1)
    for s in (-.72, .72):
        f.block(m, 'metal_painted__6a5a48', s - .025, s + .025, y - 1, y + .9, -.085, -.035)
    for words, size, h, mat in (('НАУКОВО-ДОСЛІДНА ВОДОЙМА', .085, .81, 'plain__26402a'),
                                ('УВАГА !!!', .14, .61, 'plain__a63a24'),
                                ('ГЛИБИНА 4М. КРУТІ БЕРЕГИ.', .085, .47, 'plain__26402a'),
                                ('ХОЛОДНА ДЖЕРЕЛЬНА ВОДА.', .085, .33, 'plain__26402a'),
                                ('КУПАТИСЬ ЗАБОРОНЕНО', .105, .14, 'plain__a63a24')):
        wide = sum(2.75 if q not in '.! ' else 1.9 for q in words) * size / 4
        text(m, mat, f, words, -wide / 2, y + h, size, .026)


def pond_plants(m, grade):
    """Young trees on the northern bank, shrubs behind the wall and round the board (photograph 21)."""
    for x, z, h in ((497.0, 807.0, 4.0), (494.2, 808.4, 3.2), (512.0, 853.4, 1.8), (503.0, 853.8, 2.3), (494.6, 850.2, 1.6),
                    (502.3, 798.4, 1.9), (500.6, 800.4, 1.6)):
        bush(m, (x, z), h)
        if not m.full:
            leaves(m, (x, z), grade(x, z) - .2, h * .42, h, 'plain__587a38')
    if m.full:
        for k in range(90):                              # maple and ash seedlings before the board
            x, z = 502.6 + 8.6 * (k * .618 % 1), 796.4 + 3.2 * (k * .7549 % 1)
            if math.dist((x, z), (508, 795)) > 1.6:
                sprout(m, ('plain__6f9a34', 'plain__86ac3c', 'plain__54802c')[k % 3], (x, z), grade(x, z), .34,
                       .35 + .3 * (k * .73 % 1), 6, k)


def spot(side, ahead):
    """A place of photograph 05: metres to the right of its axis and along it."""
    return tuple(BASIN_EYE[k] + SIDE[k] * side + AXIS[k] * ahead for k in (0, 1))


def basin(m, grade):
    """The planter and the empty blue basin; heights are counted down from the eye of photograph 05."""
    eye = grade(*BASIN_EYE) + 1.6
    foot = lambda x, z: grade(x, z) - .8
    planter = [spot(*p) for p in ((-5.5, 9.75), (-4.37, 9.4), (-2.1, 9.8), (-.75, 10.6), (-1.5, 11.9), (-4.9, 11.4))]
    strip(m, PEBBLE, [(*p, eye - 1.44) for p in planter], .1, foot, closed=True)
    m.lid(SOIL if m.full else 'plain__a3afa5', planter, eye - (1.58 if m.full else 1.41))
    fence_off(m, planter, .12, eye - 3, eye - 1.4, closed=True)
    wing, near, far, right, front = (spot(*p) for p in ((-.6, 10.55), (.62, 11.9), (2.2, 13.55), (7.4, 12.65), (7.4, 9.39)))
    top, floor, low = eye - 1.38, eye - 2.16, eye - 2.03
    strip(m, BLUE, [(*p, top) for p in (wing, far, right)], .12, lambda x, z: floor - .1, cap=COPING)
    strip(m, PEBBLE, [(*p, floor - .1) for p in (wing, far, right)], .12, foot)
    strip(m, PEBBLE, [(*p, low - .1) for p in (near, front, right)], .14, foot)
    strip(m, COPING, [(*p, low) for p in (near, front, right)], .17, lambda x, z: low - .1)
    m.lid('floor_stone_plinth__8b8980', [near, far, right, front], floor)
    for a, b, h in ((wing, far, top), (far, right, top), (near, front, low), (front, right, low)):
        m.solid(a, b, .15, eye - 3.6, h)
    if not m.full:
        return
    f = Frame(far, right)
    sign = 1 if math.dist(f.at(0, 1), BASIN_EYE) < math.dist(f.at(0), BASIN_EYE) else -1
    for k in range(13):                                  # paint fallen off the back wall
        s, h, w = -2.3 + k * .38, floor + .2 + .25 * (k * .618 % 1), .16 + .14 * (k * .382 % 1)
        pts = [f.p(s + w * a, h + w * b, sign * (.14 if k % 3 else .162)) for a, b in PATCH[k % 3]]
        m.face('plain__8f938f' if k % 3 else 'plain__b9b6ac', pts, tuple(sign * q for q in f.out))
    for k in range(34):
        p = spot(-4.9 + 3.7 * (k + .5) / 34, 10.15 + 1.1 * (k * .618 % 1))
        sprout(m, ('plain__a9b5ab', 'plain__93a295')[k % 2], p, eye - 1.6, .24, .34, 7, k)


def bed(m, grade):
    """Conifers behind white kerbs, the slabs round them and the drive in front. The kerb along the drive is almost flush."""
    outline = [spot(*p) for p in ((-3.8, 7.1), (.25, 5.5), (1.9, 7.7), (2.9, 8.9), (3.9, 7.9), (5.4, 9.4), (2.3, 10.8),
                                  (-.6, 9.8), (-3.4, 8.8))]
    lay(m, SOIL, outline, grade, .06)
    strip(m, WHITE, [(*p, grade(*p) + (.1 if k == 0 else .18)) for k, p in enumerate(outline[1:] + outline[:1])], .07,
          lambda x, z: grade(x, z) - .3)
    front = [along_drive(-2.7 + 10.7 * k / 12, 0) for k in range(13)]
    strip(m, WHITE, [(*p, grade(*p) + .08) for p in front], .06, lambda x, z: grade(x, z) - .3)
    paving(m, grade, outline)
    for a, b, r, h, mat, shape, count, size in PLANTS:
        p = spot(a, b)
        if m.full or h > .5:
            conifer(m, p, grade(*p) + .04, r, h, mat, shape, count, size)
    if not m.full:
        lay(m, 'plain__46603f', [spot(*p) for p in ((-3.5, 7.3), (.1, 5.8), (.4, 6.4), (-.4, 8.6), (-3.2, 8.5))], grade, .2)
        return
    for k in range(230):                                 # a closed carpet of low juniper on the left, bare soil at the right end
        p = spot(-3.55 + 4.6 * (k * .618 % 1), 5.6 + 3.4 * (k * .7549 % 1))
        if inside(p, [spot(*q) for q in ((-3.65, 7.15), (.2, 5.65), (1.0, 6.8), (-.2, 9.3), (-3.3, 8.65))]):
            sprout(m, ('plain__4d6650', 'plain__3b5432', 'plain__5d5a3c')[k % 3], p,
                   grade(*p) + .04, .22, .1 + .08 * (k * .382 % 1), 5, k)
    label(m, grade)


def label(m, grade):
    """The small plate on a rod among the plants."""
    p = spot(1.05, 7.3)
    y, turn = grade(*p), Frame(spot(1.25, 7.3), spot(.85, 7.3))
    m.beam(IRON, (p[0], y - .1, p[1]), (p[0], y + .9, p[1]), .035)
    turn.block(m, 'metal_painted__a87a2c', -.19, .19, y + .85, y + 1.12, -.012, .012)
    for k in range(4):
        for sign in (1, -1):
            line = [turn.p(s, y + .9 + k * .05 + h, sign * .017) for s, h in ((-.14, 0), (.14, 0), (.14, .015), (-.14, .015))]
            m.face('plain__4a3418', line, tuple(sign * q for q in turn.out))


PATCH = (((-1.2, -.5), (.3, -.9), (1.4, -.3), (.6, .8), (-.7, .5)), ((-.6, -1.1), (.5, -.8), (.8, .3), (.2, 1.2), (-.9, .4)),
         ((-1.6, -.2), (-.4, -.6), (1.5, -.4), (1.1, .3), (-.9, .6)))
GREEN, GOLD, RUST, GREY = 'plain__35502c', 'plain__a8912f', 'plain__7d6a30', 'plain__4c6650'
CONES = conifer.__defaults__[0]
PLANTS = [(-1.5, 8.9, .56, 1.5, GREEN, CONES, 600, .1), (3.6, 9.1, .62, 1.62, GREEN, CONES, 700, .1),     # two dwarf spruces
          (.42, 7.0, .56, 1.12, GOLD, FLAME, 420, .15), (.05, 6.95, .42, .86, GOLD, FLAME, 260, .14),
          (.82, 7.15, .42, .82, GOLD, FLAME, 260, .14), (.4, 6.65, .4, .7, GOLD, FLAME, 220, .14),
          (-1.95, 7.6, .55, .62, RUST, MOUND, 420, .11), (-1.4, 7.75, .45, .66, RUST, MOUND, 320, .11),
          (-.6, 7.5, .58, .74, GREEN, MOUND, 460, .1), (1.75, 8.9, .42, .74, GREEN, MOUND, 280, .11),
          (-.3, 9.2, .32, .95, GREY, CONES, 170, .16), (1.0, 9.6, .32, .95, GREY, CONES, 170, .16),
          (-2.9, 7.75, .62, .28, GREEN, MOUND, 280, .13), (-1.55, 6.85, .62, .3, GREY, MOUND, 300, .13),
          (-.75, 6.65, .55, .26, GREY, MOUND, 260, .13)]


def inside(p, r):
    return sum((a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]
               for a, b in zip(r, r[1:] + r[:1])) % 2


def along_drive(s, t):
    """s: along the front kerb of the bed, to the right; t: away from the eye of photograph 05."""
    return spot(-1.8 + .93 * s + .367 * t, 6.3 - .367 * s + .93 * t)


def paving(m, grade, hole):
    """Slabs of concrete between the bed, the planter and the basin; the drive before them, from the house 800122950 southwards,
    where it wears out into the grass."""
    at = along_drive
    step, wide = (1.5, 1.0) if m.full else (3.0, 2.0)
    for i in range(round(12 / step)):
        for j in range(round(5 / wide)):
            s, t = -4 + i * step, .1 + j * wide
            quad = [at(a, b) for a, b in ((s, t), (s + step - .04, t), (s + step - .04, t + wide - .04), (s, t + wide - .04))]
            tries = quad + [at(s + step * a, t + wide * b) for a in (.25, .5, .75) for b in (.25, .5, .75)]
            ahead = max((p[0] - BASIN_EYE[0]) * AXIS[0] + (p[1] - BASIN_EYE[1]) * AXIS[1] for p in quad)
            worn = m.full and (i, j) in ((7, 4), (6, 4), (7, 3), (7, 1))
            if not worn and not all(inside(p, hole) for p in tries) and ahead < 10.6:
                lay(m, SLAB, quad, grade, .035)
    south = [(-8.2, -.35), (-9.0, -.2), (-9.6, -.75), (-10.6, -.9), (-11.3, -1.5), (-10.2, -1.75), (-10.9, -2.3), (-9.4, -2.5),
             (-8.7, -3.05), (-7.4, -2.95)]
    edge = [(-6 + 1.6 * k, -3.2 + .16 * math.sin(k * 2.3)) for k in range(11)]
    house = [(10.5, -3.2), (11.55, -.12)]
    lay(m, DRIVE, [at(*p) for p in [(-7, -.1)] + south + edge + house], grade, .055)
    grown = lambda s, t: (s - .55 - .25 * math.sin(3 * t), t * 1.12 + .1 * math.cos(4 * s))
    lay(m, 'plain__6d6a50', [at(*p) for p in [(-6.8, -.09)] + [grown(*p) for p in south] + [(s, t - .3 - .1 * math.sin(3 * s))
        for s, t in edge] + [(10.35, -3.55), (11.6, -.09)]], grade, .03)


def walk(side, ahead):
    """A place on the eastern walk: metres west of its axis, and south of the point where photographs 15 and 16 were taken."""
    z = 757.8 + ahead
    return 609.81 - (z - 667.2) * .08374 - side, z


def eastern_walk(m, grade):
    """White walls beside the walk, the round rockery, the arch, the bench before its wall and the lattice."""
    foot = lambda x, z: grade(x, z) - .5
    at = lambda s, t, h: (*walk(s, t), grade(*walk(s, t)) + h)
    steps = [(1.9, 9.45), (1.9, 8.6), (2.6, 8.6), (2.6, 7.4), (3.3, 7.4), (3.3, 6.2), (4.05, 6.2)]
    lines = [([at(-2.9 + .8 * k / 5, k * 1.75, .3) for k in range(6)], .12),
             ([at(-3.4, 9.2, .5), at(-1.95, 9.2, .5), at(-1.95, 9.6, .5)], .09),
             ([at(s, t, .5 - .02 * (k // 2)) for k, (s, t) in enumerate(steps)], .065),
             ([at(-3.7, 15.25, .95), at(-2.15, 15.25, .95)], .1)]
    for line, half in lines:
        strip(m, WHITE, line, half, foot)
        fence_off(m, line, .15, min(p[2] for p in line) - 1, max(p[2] for p in line))
    back = [(4.7, 6.4), (4.9, 7.1), (4.6, 7.8), (4.9, 8.6), (4.4, 9.2), (3.6, 9.5), (2.8, 9.4)]
    lay(m, 'plain__4d5434', [at(s, t, .32) for s, t in steps[:-1]] + [at(4.05, 6.2, 0)]
        + [at(s, t, 0) for s, t in back], grade, .03)
    shrubs = ((2.55, 9.1, .4, .5), (3.15, 8.1, .45, .7), (3.9, 6.9, .5, .8),
              (3.9, 8.0, .55, .9), (3.5, 8.9, .5, .7), (4.4, 7.6, .45, .75))
    for k, (s, t, r, h) in enumerate(shrubs):
        leaves(m, walk(s, t), grade(*walk(s, t)) + .15, r, h, ('plain__5f7d3a', 'plain__6d8a44')[k % 2])
    rockery(m, walk(3.15, 11.5), 1.3, grade)
    bench(m, walk(-2.9, 14.7), grade(*walk(-2.9, 14.7)), (-1.0, 0.0), seat='wood_planks__3f8a4c')
    a, b = walk(2.0, 14.2), walk(5.5, 14.2)
    y = min(grade(*a), grade(*b))
    arch(m, a, b, y, 'metal_painted__7b5641')
    if not m.full:
        return
    for k in range(17):                                  # a climber on the eastern leg
        sprout(m, 'plain__5f7d3a', (a[0], a[1] - .18 + .06 * (k % 7)), y + .12 * k, .2, .24, 4, k)
    left, right = walk(2.1, 9.8), walk(4.0, 9.8)
    for k in range(4):
        p, q = ((left[0] + (right[0] - left[0]) * t / 4, left[1]) for t in (k, k + 1))
        for (u, v), shift in (((p, q), 0), ((q, p), .02)):
            m.beam(IRON, (u[0], grade(*u) + .04, u[1] + shift), (v[0], grade(*v) + .85, v[1] + shift), .018)
        m.beam(IRON, (p[0], grade(*p) - .1, p[1]), (p[0], grade(*p) + .87, p[1]), .022)
    m.beam(IRON, (left[0], grade(*left) + .86, left[1]), (right[0], grade(*right) + .86, right[1]), .022)
    for s, t, h in ((-4.3, 3.5, 1.7), (-4.4, 7.4, 1.9), (3.9, 3.6, 1.5), (4.2, 1.2, 1.7), (5.2, 7.4, 1.4)):
        bush(m, walk(s, t), h)


def build(m, ground):
    grade = Terrain(ground)
    pond(m, grade)
    board(m, grade)
    pond_plants(m, grade)
    basin(m, grade)
    bed(m, grade)
    glasshouse(m, grade, walls(GLASSHOUSE), grade(*BASIN_EYE) + 1.6 - 1.14)
    gate(m, grade)
    eastern_walk(m, grade)


SIGHTS = {'botanical-pond': Sight('Ботанічний сад і його став', GARDEN, build, replaces=(GLASSHOUSE,), reach=10)}
