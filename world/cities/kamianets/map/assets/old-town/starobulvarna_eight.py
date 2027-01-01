"""Starobulvarna 8: a low peach house between two torn stone piers, half red sheet tiles, half old clay ones.

Photographs: s_109 (slanting) and, on Commons, house 8 in 2016, 2014 and 2017 from the front. The front is shared out by the
picture of 2016, heights are measured by its door, within about half a metre. Signs, flags, the striped awning of 2017 and the
cart are left out. A guess: the back, the depth (the map), the inside of the gallery.
"""
import math

from bastion_kit import crossed, fresh, ragged
from boulevard_kit import slotted
from front_kit import course
from guest_house import flowers
from market_back_kit import foot_of
from piatnytska_kit import FRAME, pipe, row
from pink_parts import Arch, shifted, wall
from side_kit import skirt, slab
from town_kit import DOWN, GLASS, IRON, LAMP, WHITE, Frame

PEACH, STONE, STEP = 'plaster_worn__e3c3a2', 'stone_rubble__b0a791', 'stone_plinth__a8654a'
CREAM, TIMBER, RED = 'plaster_worn__e8dcc4', 'wood_planks__3a2e2a', 'metal_painted__6e2f2a'
SHEET, CLAY = 'roof_metal_tile__7d3a2d', 'roof_clay_tile__95583f'
S, N, NB, SB = (-241.08, 276.88), (-229.01, 261.45), (-233.07, 258.31), (-245.13, 273.74)
LEFT, RIGHT = -5.3, .3                                      # the niche between the piers
BACK, EAVE, SLOPE = -1.0, 4.75, .82                         # the left end stands back; the eaves; the pitch
RIDGE = -2.6


def eight(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    f, north, back, south = Frame(S, N), Frame(N, NB), Frame(NB, SB), Frame(SB, S)
    h = f.length / 2
    foot = foot_of((f, north, south), grade)
    y = grade(*f.at(1.5, .5)) + .2
    left_end(m, f, h, foot, y)
    niche(m, f, foot, y)
    right_end(m, f, h, foot, y, grade)
    skirt(m, north, STONE, foot, y + .5)
    row(m, north, PEACH, -north.length / 2, north.length / 2, y + .5, y + EAVE, (), y, 1, 1, FRAME, 0)
    for k in range(9) if m.full else ():                    # old corner stones left bare
        for g, a in ((f, h - .34), (north, -north.length / 2)):
            wide = .46 if g is north and k % 2 else .34
            g.block(m, STONE, a, a + wide, y + .5 + .42 * k, y + .86 + .42 * k, -.03, .04)
    skirt(m, back, STONE, foot, y + .5)
    row(m, back, PEACH, -h, h, y + .5, y + EAVE, (), y, 1, 1, FRAME, 0)
    side = south.length / 2
    skirt(m, south, STONE, foot, y + .5)
    row(m, south, PEACH, -side, side + BACK, y + .5, y + 3.1, (), y, 1, 1, FRAME, 0,
        more=[Arch(-.6, y + .55, 1.0, 2.2, 0, 'wood_planks__3a2620', .2)])
    peak = y + EAVE + (.45 - RIDGE) * SLOPE
    line = lambda o: peak - abs(o - RIDGE) * SLOPE - .08
    south.shape(m, PEACH, [(-side, y + 3.1), (side + BACK, y + 3.1), (side + BACK, line(BACK)), (side + RIDGE, line(RIDGE)),
                           (-side, line(-south.length))], 0)
    south.block(m, 'wood_planks__3a2620', -.2, .75, y + 3.15, y + 5.2, -.02, .05)
    course(m, CREAM, [f.at(LEFT - .2), N, NB], (y + EAVE - .75, y + EAVE - .55, .07), (y + EAVE - .55, y + EAVE - .32, .16),
           (y + EAVE - .32, y + EAVE - .1, .3))
    cover(m, f, h, y, peak)
    pipe(m, f, RIGHT + 1.35, grade(*f.at(RIGHT + 1.35, .3)), y + EAVE, RED)
    for g in (f, north, back, south):
        m.solid(g.a, g.b, .3, foot, y + EAVE)
    low = grade(*f.at(-h - 1.5))                            # a stepped rubble wall runs on from the south end
    ragged(m, f, [(-h - 3.2, low + .9), (-h - 2.3, low + 1.15), (-h - 1.5, low + 1.5), (-h - .7, low + 1.95),
                  (-h + .3, low + 1.95)],
           low - .8, STONE, -.35, .15)
    m.solid(f.at(-h - 3.2, -.1), f.at(-h, -.1), .3, low - .8, low + 1.8)


def left_end(m, f, h, foot, y):
    """Three brown windows, a timber gallery round the corner, little windows under the roof."""
    g = shifted(f, BACK)
    skirt(m, g, STONE, foot, y + .5)
    row(m, g, PEACH, -h, LEFT + .3, y + .5, y + 3.1, (-8.7, -7.15, -5.75), y + 1.0, .85, 1.7, FRAME, 0, sill=False)
    row(m, g, PEACH, -h, LEFT + .3, y + 3.1, y + 5.45, (), y, 1, 1, FRAME, 0)
    for s in (-7.0, -5.75):
        g.block(m, FRAME, s - .42, s + .42, y + 4.25, y + 4.9, -.02, .05)
        g.block(m, GLASS, s - .34, s + .34, y + 4.33, y + 4.82, -.02, .07)
    for s in (-8.6, -8.15, -7.7) if m.full else ():         # painted plates on the wall
        turns = [k * math.pi / 4 for k in range(8)]
        g.shape(m, 'plain__8a5a4a', [(s + .13 * math.cos(a), y + 4.75 + .13 * math.sin(a)) for a in turns], .04)
    f.wall(m, PEACH, LEFT - .02, LEFT, y, y + EAVE)
    cheek = Frame(f.at(LEFT, BACK), f.at(LEFT, 0))
    cheek.wall(m, PEACH, -.5, .5, foot, y + EAVE)
    out, deck = .1, y + 3.1
    f.block(m, TIMBER, -h - 1.1, LEFT, deck - .14, deck, BACK, out)
    f.block(m, TIMBER, -h - 1.1, -h, deck - .14, deck, -4.4, out)
    for k in range(8) if m.full else ():                    # ends of the joists
        s = -h - .9 + (h + LEFT + .8) * k / 7
        f.block(m, TIMBER, s - .06, s + .06, deck - .3, deck - .14, BACK, out + .12)
    rail = Frame(f.at(-h - 1.1, out), f.at(LEFT, out))
    crossed(m, rail, deck, 5, rail.length / 2 - .06, .06, .95, TIMBER)
    turn = Frame(f.at(-h - 1.1, -4.4), f.at(-h - 1.1, out))
    crossed(m, turn, deck, 3, turn.length / 2 - .06, .06, .95, TIMBER)
    for q, n in ((rail, 5), (turn, 3)):
        for k in range(n + 1):
            s = (-.5 + k / n) * (q.length - .12)
            q.block(m, TIMBER, s - .05, s + .05, deck, deck + 1.0, -.11, -.01)
    flowers(m, turn, deck + .98, ('plain__a8322a', 'plain__b8483a'))
    for o in (out - .15, -4.2):
        x, z = f.at(-h - .95, o)
        m.beam(TIMBER, (x, foot, z), (x, deck - .1, z), .16)
        m.solid(f.at(-h - 1.05, o), f.at(-h - .85, o), .1, foot, deck)


def niche(m, f, foot, y):
    """A wall over a deep recess with three windows, a torn rubble pier at each side."""
    soffit = y + 3.2
    wall(m, f, PEACH, LEFT, RIGHT + .1, soffit, y + EAVE)
    deep = shifted(f, BACK - .1)
    skirt(m, deep, STONE, foot, y + .5)
    row(m, deep, PEACH, LEFT, RIGHT, y + .5, soffit, (-3.6, -2.1, -.6), y + 1.0, .9, 1.75, FRAME, 0, sill=False)
    m.face('plaster_worn__a58c7a', [f.p(s, soffit, o) for s, o in ((LEFT, 0), (RIGHT, 0), (RIGHT, BACK), (LEFT, BACK))], DOWN)
    pier(m, f, LEFT - .15, LEFT + .95, foot, soffit + .3, .3)
    pier(m, f, RIGHT - .6, RIGHT + .4, foot, soffit + .45, .3)


def pier(m, f, a, b, foot, top, out):
    """Rubble masonry with a ragged edge: courses of uneven width and depth over a solid core."""
    f.block(m, STONE, a + .1, b - .1, foot, top - .1, BACK - .1, out - .12)
    n = round((top - foot) / .3)
    for i in range(n) if m.full else ():
        y, w = foot + (top - foot) * i / n, lambda c: .5 + .5 * math.sin(i * c + a)
        f.block(m, STONE, a + .16 * w(2.3), b - .18 * w(3.1), y, y + (top - foot) / n - .015, BACK - .08, out - .14 * w(4.7))


def right_end(m, f, h, foot, y, grade):
    """One white-framed window, the door under a clay canopy, terracotta steps between stone cheeks."""
    skirt(m, f, STONE, foot, y + .5, .03)
    door = Arch(5.85, y + .52, 1.25, 2.35, 0, 'wood_planks__2e211c', .35)
    row(m, f, PEACH, RIGHT, h, y + .5, y + EAVE, (2.25,), y + 1.25, 1.15, 1.75, FRAME, .26, trim=WHITE, more=[door])
    for u in (-1, 1):
        f.block(m, WHITE, *sorted((5.85 + u * .63, 5.85 + u * .87)), y + .5, y + 3.1, -.03, .06)
    f.block(m, WHITE, 4.98, 6.72, y + 2.88, y + 3.1, -.03, .06)
    low, high, half = y + 3.15, y + 4.0, 2.0
    c, out = 5.85, 1.35
    slab(m, CLAY, [f.p(c - half, low, out), f.p(c + half, low, out), f.p(c + 1.1, high, .02), f.p(c - 1.1, high, .02)], TIMBER)
    for u in (-1, 1):
        slab(m, CLAY, [f.p(c + u * half, low, out), f.p(c + u * half, low, .02), f.p(c + u * 1.1, high, .02),
                       f.p(c + u * 1.1, high, .02)], TIMBER)
        m.beam(CLAY, f.p(c + u * half, low + .06, out), f.p(c + u * 1.1, high + .06, .06), .2)
        m.beam(TIMBER, f.p(c + u * 1.5, low - 1.3, .06), f.p(c + u * 1.5, low - .1, .06), .16)
        m.beam(TIMBER, f.p(c + u * 1.5, low - 1.0, .06), f.p(c + u * 1.5, low - .15, out - .2), .13)
    f.block(m, TIMBER, c - half + .1, c + half - .1, low - .16, low - .02, out - .22, out - .06)
    m.box(LAMP, f.at(c, .6), f.d, .08, .08, low - .4, low - .15)
    g = grade(*f.at(c, 1.6))
    f.block(m, STONE, c - 1.4, c + 1.4, foot, y + .48, .02, 1.0)
    n = max(1, round((y + .5 - g) / .17))
    for k in range(n):
        f.block(m, STEP, c - 1.2, c + 1.2, foot, y + .5 - (y + .5 - g) * k / n, .02, 1.05 + .32 * k)
    m.deck(1.2, (*f.at(c, .05), y + .5), (*f.at(c, 1.0), y + .5), (*f.at(c, 1.05 + .32 * n), g + .05))
    for u in (-1, 1):
        a, b = sorted((c + u * 1.2, c + u * 1.62))
        f.block(m, STONE, a, b, foot, y + 1.0, .02, 1.1)
        m.solid(f.at(c + u * 1.41, .02), f.at(c + u * 1.41, 1.1), .2, foot, y + 1.4)
        q = Frame(f.at(c + u * 1.4, .1), f.at(c + u * 1.4, 1.05))
        crossed(m, q, y + .95, 1, .47, 0, .75, TIMBER)
    m.beam(IRON, f.p(RIGHT + .1, y + 3.6, .3), f.p(RIGHT + .1, y + 4.5, .3), .04)


def cover(m, f, h, y, peak):
    """Red sheets with two dormers to the left of a sloping fire wall, old clay tiles with a hip to the right."""
    level = lambda o: peak - abs(o - RIDGE) * SLOPE
    far = 2 * RIDGE - .45
    a, cut, b = -h - 1.5, RIGHT + .3, h + .45
    for s0, s1, o in ((a, LEFT - .3, BACK + .75), (LEFT - .3, cut, .45)):
        slab(m, SHEET, [f.p(s0, level(o), o), f.p(s1, level(o), o), f.p(s1, peak, RIDGE), f.p(s0, peak, RIDGE)], TIMBER)
        m.beam(RED, f.p(s0, level(o) - .04, o + .04), f.p(s1, level(o) - .04, o + .04), .12)
    slab(m, SHEET, [f.p(a, peak, RIDGE), f.p(cut, peak, RIDGE), f.p(cut, level(far), far), f.p(a, level(far), far)], TIMBER)
    for o in (BACK + .75, far):                             # broad boards on the open gable
        m.beam(SHEET, f.p(a, level(o), o), f.p(a, peak, RIDGE), .1, .3)
    hip = b - 2.6
    slab(m, CLAY, [f.p(cut, level(.45), .45), f.p(b, level(.45), .45), f.p(hip, peak, RIDGE), f.p(cut, peak, RIDGE)], TIMBER)
    slab(m, CLAY, [f.p(cut, peak, RIDGE), f.p(hip, peak, RIDGE), f.p(b, level(far), far), f.p(cut, level(far), far)], TIMBER)
    slab(m, CLAY, [f.p(b, level(.45), .45), f.p(b, level(far), far), f.p(hip, peak, RIDGE), f.p(hip, peak, RIDGE)], TIMBER)
    m.beam(RED, f.p(cut, level(.45) - .04, .49), f.p(b, level(.45) - .04, .49), .12)
    m.beam(CLAY, f.p(b, level(.45) + .05, .45), f.p(hip, peak + .05, RIDGE), .22)
    m.beam(CLAY, f.p(cut, peak + .05, RIDGE), f.p(hip, peak + .05, RIDGE), .22)
    for o in (.35, far + .1):                               # the fire wall between the two
        m.beam(PEACH, f.p(cut, level(o) + .1, o), f.p(cut, peak + .1, RIDGE), .45, .4)
    slotted(m, f.at(cut + .1, RIDGE), f.d, .8, .38, peak - .4, peak + 1.35, WHITE, CLAY)
    top = f.at(cut + .1, RIDGE)
    for u in (-1, 1):
        q = [(cut + .1 - 1.0, peak + 1.75, RIDGE), (cut + 1.1, peak + 1.75, RIDGE), (cut + 1.1, peak + 1.42, RIDGE + u * .55),
             (cut - .9, peak + 1.42, RIDGE + u * .55)]
        slab(m, CLAY, [f.p(*p) for p in q], TIMBER, .05)
    m.box(WHITE, top, f.d, .6, .2, peak + 1.4, peak + 1.62)
    for s, mat, side in ((-3.9, SHEET, 'metal_painted__7e3330'), (-2.1, SHEET, 'metal_painted__7e3330'),
                         (3.4, CLAY, 'wood_planks__5f4a3c')):
        o = -.35
        low = level(o)
        f.block(m, side, s - .5, s + .5, low - .1, low + 1.05, o - 1.4, o)
        f.block(m, FRAME, s - .36, s + .36, low + .08, low + .98, o - .05, o + .04)
        f.block(m, 'glass__8fa0a8', s - .27, s + .27, low + .17, low + .9, o - .05, o + .06)
        tip = (s, low + 1.5, o - .6)
        for p, q in (((s - .75, low + .95, o + .3), (s + .75, low + .95, o + .3)),
                     ((s - .75, low + .95, o - 1.6), (s - .75, low + .95, o + .3)),
                     ((s + .75, low + .95, o + .3), (s + .75, low + .95, o - 1.6))):
            m.face(mat, [f.p(*p), f.p(*q), f.p(*tip)], (0, 1, 0))
            m.face(TIMBER, [f.p(v[0], v[1] - .05, v[2]) for v in (p, q, tip)], (0, -1, 0))
        slab(m, mat, [f.p(s - .75, low + .95, o - 1.6), f.p(*tip), f.p(*tip), f.p(s, low + 1.5, o - 1.9)], TIMBER, .05)
        slab(m, mat, [f.p(s + .75, low + .95, o - 1.6), f.p(*tip), f.p(*tip), f.p(s, low + 1.5, o - 1.9)], TIMBER, .05)
