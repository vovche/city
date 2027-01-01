"""The yellow corner house of the Polish Market and Zarvanska Street (b_085 of 2015, b_120 of 2019, b_074).

Three storeys, round windows in the lower two, a balcony along the whole of Zarvanska, stepped white fire walls over
the roof, a terrace with curtains on the square. The name board,
the signs and the statue at the door are left out. A guess: which openings of the ground floor behind the canopy are
doors, the places of the fire walls along the roof, the two yard sides.
"""
import math

from front_kit import downpipe
from north_row import railing
from pink_parts import Arch, band, mould, sill, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, WHITE, Frame, lathe, wall_to
from zarvanska_upper import surround

GOLD, PALE, CREAM = 'plaster_worn__e2b64f', 'plaster_worn__eed58d', 'plaster_worn__f0e6c4'
STONE, WOOD, DOOR = 'stone_rubble__a59c88', 'wood_planks__5a3a2a', 'wood_planks__4b3a30'
TILE, BRICK, LIME, GUTTER = 'roof_metal_tile__8f3a2c', 'brick_old__97604a', 'plaster_old__dcdad3', 'metal_painted__33241f'
CANVAS, SLAB, GREEN = 'plaster_smooth__ece4cf', 'plaster_worn__cfc8b6', 'plain__3f5a2c'
SLOPE = math.tan(math.radians(42))            # as `pitch` in rows.py
STOREYS = (3.75, 7.75)                        # string courses over the floor


def archway(s, y, w, h, back=GLASS, deep=.2):
    return Arch(s, y, w, h, w / 2, back, deep)


def panels(m, f, bays, y, half=.42, high=.26):
    for s in bays if m.full else ():
        f.block(m, WHITE, s - half, s + half, y, y + high, -.03, .035)


def imposts(m, f, l, r, holes, y):
    """A thin course that joins the springings of the round heads."""
    s = l
    for x in [*sorted(holes, key=lambda x: x.s), None] if m.full else ():
        e = x.s - x.w / 2 - .17 if x else r
        if e - s > .05:
            f.block(m, CREAM, s, e, y - .12, y, -.03, .06)
        s = x.s + x.w / 2 + .17 if x else r


def front(m, f, foot, floor, eave, low, first, bays, turn, stone):
    """One street front: `low` and `first` are the round openings, `bays` the square windows of the top storey."""
    h, one, two = f.length / 2, floor + STOREYS[0], floor + STOREYS[1]
    second = [Arch(s, two + .72, 1.0, 1.5, 0, GLASS, .18) for s in bays]
    dips = [Arch(x.s, x.y, x.w, stone - x.y, 0, x.back, x.deep) for x in low if x.y < stone]
    above = [x if x.y >= stone else archway(x.s, stone, x.w, x.y + x.h - stone, x.back, x.deep) for x in low]
    wall(m, f, STONE, -h, h, foot, stone, dips)
    wall(m, f, GOLD, -h, h, stone, one, above, WOOD)
    wall(m, f, PALE, -h, h, one, two, first, WOOD)
    wall(m, f, PALE, -h, h, two, eave, second, WOOD)
    for x in (*above, *first):
        band(m, f, x, 0, .16, x.y, .06)
    for x in low:
        if x.back == GLASS:
            f.block(m, CREAM, x.s - .68, x.s + .68, x.y - .1, x.y, -.03, .13)
    imposts(m, f, -h, h, above, floor + 2.45)
    imposts(m, f, -h, h, first, one + 2.5)
    for x in second:
        surround(m, f, x, .15, CREAM, .055)
        f.block(m, CREAM, x.s - .7, x.s + .7, x.y - .23, x.y - .15, -.03, .12)
    f.block(m, CREAM, -h, h, stone - .02, stone + .12, -.03, .1)
    mould(m, f, -h, h, one, [(-.3, -.2, .07), (-.12, .0, .1), (-.01, .1, .18)], turn, CREAM)
    mould(m, f, -h, h, two, [(-.3, -.2, .07), (-.08, .02, .1), (.01, .12, .2)], turn, CREAM)
    mould(m, f, -h, h, eave, [(-.68, -.56, .08), (-.48, -.25, .28)], turn, CREAM)
    if m.full:
        f.block(m, CREAM, -h, h, two + 2.0, two + 2.06, -.03, .03)
    panels(m, f, bays, two + .2, high=.2)
    panels(m, f, [x.s for x in low if x.back == GLASS], stone + .2)
    for s in (-h + .3, h - .3):               # framed strips at the corners
        for y0, y1 in ((stone + .12, one - .3), (one + .1, two - .3), (two + .12, eave - .68)):
            for l, r in ((s - .3, s - .2), (s + .2, s + .3)):
                f.block(m, CREAM, l, r, y0, y1, -.03, .06)
            for y in (y0 + .02, (y0 + y1) / 2 - .05, y1 - .12) if m.full else ():
                f.block(m, CREAM, s - .2, s + .2, y, y + .1, -.03, .055)


def slate(m, f, s, depth, eave, half=.42, long=1.15):
    """A roof window lying on the slope, `depth` metres in from the wall."""
    up = lambda o, more: eave + o * SLOPE + .04 + more
    run = long * math.cos(math.atan(SLOPE))
    for grow, more, mat in ((.07, .07, GUTTER), (0, .11, 'glass__3d484e')):
        a, b = depth - grow, depth + run + grow
        m.face(mat, [f.p(s - half - grow, up(a, more), -a), f.p(s + half + grow, up(a, more), -a),
                     f.p(s + half + grow, up(b, more), -b), f.p(s - half - grow, up(b, more), -b)],
               (f.n[0] * SLOPE, 1, f.n[1] * SLOPE))


def attic(m, f, s, eave, half, shoulder, high, window):
    """A lime-white wall with a round-headed light rising from the slope, its middle higher than its sides."""
    o = -.5
    inner = half * .72
    line = [(s - half, eave + .3), (s + half, eave + .3), (s + half, eave + shoulder), (s + inner, eave + shoulder),
            (s + inner, eave + high), (s - inner, eave + high), (s - inner, eave + shoulder), (s - half, eave + shoulder)]
    f.shape(m, LIME, line, o, .22)
    for l, r, y in ((s - half + .02, s + half - .02, shoulder - .05), (s - inner + .02, s + inner - .02, high - .05)):
        f.block(m, LIME, l, r, eave + .35, eave + y, -(y / SLOPE) - .1, o - .1)
    f.block(m, TILE, s - inner - .1, s + inner + .1, eave + high, eave + high + .07, o - .32, o + .1)
    y, w = eave + .95, window
    arc = [(s + w / 2 * math.cos(k * math.pi / 8), y + .8 + w / 2 * math.sin(k * math.pi / 8)) for k in range(9)]
    pane = [(s + w / 2, y), *arc, (s - w / 2, y)]
    f.shape(m, GLASS, pane, o + .035)
    if m.full:
        f.block(m, WOOD, s - .035, s + .035, y, y + .8 + w / 2, o, o + .07)
        for low in (y, y + .78):
            f.block(m, WOOD, s - w / 2, s + w / 2, low, low + .07, o, o + .065)
        for u in (-1, 1):
            f.block(m, WOOD, s + u * w / 2 - .04, s + u * w / 2 + .04, y, y + .82, o, o + .07)


def fire_wall(m, f, s, eave, caps, stacks=()):
    """A white wall across the roof that climbs in steps from the eave to the ridge."""
    n, ridge = 6, 5.7
    for k in range(n):
        o0, o1 = .25 + (ridge - .25) * k / n, .25 + (ridge - .25) * (k + 1) / n
        high = eave + o1 * SLOPE + .75
        f.block(m, LIME, s - .19, s + .19, eave + o0 * SLOPE - .3, high, -o1, -o0)
        if caps:
            f.block(m, TILE, s - .36, s + .36, high, high + .13, -o1 - .06, -o0 + .1)
    for o, wide, high in stacks:
        f.block(m, BRICK, s - .3, s + .3, eave + 4.2, eave + high, -o - wide / 2, -o + wide / 2)
        f.block(m, BRICK, s - .39, s + .39, eave + high - .3, eave + high - .12, -o - wide / 2 - .09, -o + wide / 2 + .09)


def long_balcony(m, f, y, l, r, deep=1.15):
    f.block(m, SLAB, l, r, y - .2, y - .02, -.03, deep)
    f.block(m, GUTTER, l - .03, r + .03, y - .24, y, deep - .02, deep + .05)
    for s in (l, r):
        f.block(m, GUTTER, s - .03, s + .03, y - .24, y, .02, deep)
    e, n = deep - .05, 15
    marks = [l + .05 + (r - l - .1) * k / n for k in range(n + 1)]
    railing(m, f, [(marks[0], .05, 0), *((s, e, 0) for s in marks), (marks[-1], .05, 0)], y, 1.0)
    for a, b in zip(marks, marks[1:]) if m.full else ():     # a lyre of two bent bars in every length
        c = (a + b) / 2
        for u in (-1, 1):
            line = [(c + u * .1, .14), (c + u * .42, .4), (c + u * .3, .68), (c + u * .55, .95)]
            for p, q in zip(line, line[1:]):
                m.beam(IRON, f.p(p[0], y + p[1], e + .03), f.p(q[0], y + q[1], e + .03), .03)


def entrance(m, f, doors, sill_y, foot, grade):
    """A landing under a dark canopy on posts, steps down along the wall towards the square."""
    l, r, deep = doors[0].s - .9, doors[-1].s + .9, 1.25
    f.block(m, STONE, l, r, foot, sill_y - .02, .02, deep)
    ground = grade(*f.at(l - 1.5, .8))
    n = max(1, round((sill_y - ground) / .17))
    for k in range(1, n):
        f.block(m, 'stone_plinth__8d857c', l - .29 * k, l - .29 * (k - 1), foot, sill_y - .02 - .17 * k, .02, deep)
    m.solid(f.at(l, deep / 2), f.at(r, deep / 2), deep / 2, foot, sill_y + .8)
    o, down = deep - .06, ground - sill_y + .15
    railing(m, f, [(l - .29 * (n - 1), o, down), (l, o, 0), (r - .05, o, 0), (r - .05, .05, 0)], sill_y)
    top = sill_y + 2.85
    m.face(GUTTER, [f.p(l - .3, top, .05), f.p(r + .3, top, .05), f.p(r + .3, top - .3, 1.6), f.p(l - .3, top - .3, 1.6)],
           (f.n[0] * .2, 1, f.n[1] * .2))
    m.face(GUTTER, [f.p(l - .3, top - .06, .05), f.p(r + .3, top - .06, .05), f.p(r + .3, top - .36, 1.6),
                    f.p(l - .3, top - .36, 1.6)], (0, -1, 0))
    f.block(m, GUTTER, l - .3, r + .3, top - .4, top - .28, 1.56, 1.62)
    for s in (l + .06, (l + r) / 2, r - .06):
        m.beam(IRON, f.p(s, sill_y - .05, deep - .06), f.p(s, top - .28, deep - .06), .07)


def drape(m, f, a, b, o, low, high):
    """A curtain gathered to the post at `a`; its upper hem reaches the middle of the bay at `b`."""
    at = lambda t: a + (b - a) * t
    f.shape(m, CANVAS, [(at(0), high), (at(.98), high), (at(.86), high - .3), (at(.6), high - .75),
                        (at(.3), high - 1.0), (at(.2), high - 1.1), (at(.3), high - 1.3), (at(.38), low), (at(0), low)], o, .03)
    for t in (.12, .24) if m.full else ():      # folds
        m.beam('plaster_smooth__d8cfb8', f.p(at(t * 2.6), high - .02, o + .015), f.p(at(t * .8), high - 1.08, o + .015), .035)


def terrace(m, f, floor, grade):
    """The covered terrace on the square: rubble base, turned rails, curtains tied to white posts, a red tiled lid."""
    l, r, deep, deck, head = -5.7, 5.75, 4.5, floor + .1, floor + 2.75
    low = min(grade(*f.at(s, o)) for s in (l, r) for o in (.3, deep)) - .5
    f.block(m, STONE, l, r, low, deck - .08, .02, deep)
    f.block(m, 'stone_plinth__9b968a', l, r + .04, deck - .08, deck, .02, deep + .05)
    left, right, rise = l - 1.3, r + .2, .62
    for down, mat, up in ((0, TILE, 1), (.07, 'wood_planks__cfc6b4', -1)):
        m.face(mat, [f.p(left, head + .1 - down, deep + .45), f.p(right, head + .1 - down, deep + .45),
                     f.p(right, head + .1 + rise - down, .12), f.p(left, head + .1 + rise - down, .12)],
               (f.n[0] * .2 * up, up, f.n[1] * .2 * up))
    f.block(m, TILE, left, right, head - .02, head + .11, deep + .42, deep + .5)
    runs = [(Frame(f.at(l, deep - .1), f.at(r, deep - .1)), 5), (Frame(f.at(r - .1, deep - .05), f.at(r - .1, .06)), 2)]
    for g, n in runs:
        h, step = g.length / 2, g.length / n
        for y0, y1, w in ((head - .16, head - .02, .07), (deck + .84, deck + .93, .06), (deck + .1, deck + .17, .04)):
            g.block(m, WHITE, -h, h, y0, y1, -w, w)
        for k in range(n + 1):
            s = min(max(-h + step * k, -h + .08), h - .08)
            g.block(m, WHITE, s - .08, s + .08, deck, head - .02 + (rise * .5 if n == 2 and k == 1 else 0), -.085, .085)
            for u in (-1, 1):
                if abs(s + u * step / 2) < h:
                    drape(m, g, s + u * .08, s + u * step / 2, .1, deck + .95, head - .16)
                    if m.full:
                        m.beam(WHITE, g.p(s, head - .6, 0), g.p(s + u * .45, head - .15, 0), .07)
        count = round(g.length / .17)
        for k in range(count) if m.full else ():
            s = -h + g.length * (k + .5) / count
            g.block(m, WHITE, s - .035, s + .035, deck + .16, deck + .85, -.025, .025)
    m.face(WHITE, [f.p(r - .02, y, o) for y, o in ((head - .05, deep), (head - .05, .06), (head + rise, .06))],
           (f.d[0], 0, f.d[1]))
    f.block(m, WHITE, left + .15, left + .31, grade(*f.at(left, deep)) - .2, head, deep - .18, deep - .02)
    m.solid(f.at(l, deep / 2), f.at(r, deep / 2), deep / 2, low, deck + .95)
    for k in range(4):                          # white tubs with clipped firs, a bench board between them
        s, o = -3.6 + 2.6 * k, deep + .75
        g, after = grade(*f.at(s, o)), grade(*f.at(s + 2.6, o))
        f.block(m, WHITE, s - .3, s + .3, g - .2, g + .5, o - .3, o + .3)
        lathe(m, GREEN, f.at(s, o), g + .48, [(.3, 0), (.32, .2), (.17, .65), (.02, 1.15)], 8)
        if k < 3:
            f.block(m, WHITE, s + .3, s + 2.3, min(g, after) + .36, min(g, after) + .44, o - .2, o + .2)


def corner(m, ring, foot, floor, eave, top, grade):
    square, street = wall_to(ring, (-.3, 1)), wall_to(ring, (1, .3))
    for f in (square, street):
        clear_wall(m, f, floor, eave)
    foot, one = foot - .08, floor + STOREYS[0]
    pane = lambda s: archway(s, floor + .8, .98, 2.15)
    bays = (-3.65, -1.1, 1.1, 3.5)
    low = [pane(s) for s in (-4.7, -.55, 4.1)] + [archway(s, floor + .12, 1.05, 2.84, DOOR) for s in (-3.15, 1.9)]
    first = [archway(s, one + .95, .95, 2.05) for s in bays]
    front(m, square, foot, floor, eave, low, first, bays, (0, 1), floor + .1)
    terrace(m, square, floor, grade)
    # Zarvanska: fourteen bays in three groups between the downpipes.
    h, step = street.length / 2, 3.03
    places = [-h + 2.1 + step * k + .95 * (k > 5) + .95 * (k > 9) for k in range(14)]
    threshold = floor - .4
    low = [pane(s) if k not in (6, 7, 8) else archway(s, threshold, 1.15, 3.35, DOOR, .25) for k, s in enumerate(places)]
    first = [archway(s, one + (.12 if k % 2 else .95), .95, 2.88 if k % 2 else 2.05) for k, s in enumerate(places)]
    front(m, street, foot, floor, eave, low, first, places, (1, 0), floor + .1)
    long_balcony(m, street, one + .1, -h + .75, h - .1)
    entrance(m, street, [x for x in low if x.back == DOOR], threshold, foot, grade)
    for s in (-h + .45, (places[5] + places[6]) / 2, (places[9] + places[10]) / 2, h - .4):
        downpipe(m, street, s, grade(*street.at(s, .3)), eave - .4, GUTTER)
    downpipe(m, square, -square.length / 2 + .15, grade(*square.at(-5.6, .3)), eave - .4, GUTTER)
    # Over the roof.
    attic(m, square, -1.0, eave, 1.85, 2.2, 2.75, .85)
    slate(m, square, -4.0, 1.2, eave)
    slate(m, square, 2.6, 2.0, eave)
    attic(m, street, places[7] + .5, eave, 1.35, 2.1, 2.7, .8)
    fire_wall(m, street, places[6] - .1, eave, False, ((4.6, 1.7, 6.6), (7.0, .7, 6.4)))
    fire_wall(m, street, places[10] + .4, eave, True)
    for k in (1, 2.4, 3.8, 5, 8.6, 9.6, 11.6, 12.6):
        slate(m, street, -h + 2.1 + step * k, 1.6, eave)
    square.block(m, BRICK, .1, .75, eave + 3.5, eave + 5.9, -5.9, -5.3)
