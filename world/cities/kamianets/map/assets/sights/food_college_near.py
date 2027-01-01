"""What stands round the college of food industry: the unfinished brick hall, the concrete frame, the boiler house.

From photograph 03 (2016): the southern side of the hall has a storey of grey concrete blocks, a brick storey with
windows, a tall one with wide openings between brick piers 5.6 m apart, white lintels, a low grey roof. Photograph 05
(2015): its western end is blank brick over a white band; south of the college a boiler house (ochre northern gable with
a curved edge, grey roof; behind it a higher range, blue roof, brick gable), a round chimney of rubble in two steps, a
brick shed with a dark-red northern end. Photographs 00 and 07: four pairs of concrete posts with cantilevers and a
beam between the college and the hall (their places cross from both cameras). guess: the northern and eastern sides.
At the hall's western end an unfinished annex of two storeys, which no map shows (05): grey blocks, then brick, square
openings, a flat top under the white band of the hall; its western face and its southern corner follow the camera of 05.
guess: how deep it is and its other sides. On the meadow a stack of rusty steel door frames under a lump of concrete
(00, 01).
"""
import math

import food_college_letters as letters
from food_college_parts import CONCRETE, DARK, Rect, Wall, roofs, sweep
from sight_kit import Hole, keep_clear, lathe, outline, walls

HALL, BOILER, CHIMNEY, SHED = 274499185, 274499195, 800118375, 274499189
BRICK, PALE_BRICK, BLOCKS = 'brick_red__9a5a42', 'brick_red__a8664a', 'stone_plinth__a19d92'
LINTEL, GREY, BLUE = 'plaster_worn__cfcabd', 'roof_slate__8d877d', 'roof_tin__7f98ad'
OCHRE, WHITEWASH, MAROON = 'plaster_worn__c99a62', 'plaster_worn__c9c4b8', 'plaster_worn__54302a'
STACK, RUSTY = 'stone_rubble__7f7061', 'metal_painted__54382f'


def ring_walls(way, y):
    """The sides of a mapped building as walls, and its ring."""
    ring = walls(way)
    return [Wall(a, b, y) for a, b in zip(ring, ring[1:] + ring[:1])], ring


def hall(m, grade, y, grid):
    """A brick shell: heights over the zero line of the college."""
    sides, ring = ring_walls(HALL, y)
    longest = sorted(sides, key=lambda w: -w.length)
    south = max(longest[:2], key=lambda w: w.out[2])
    for w in sides:
        low = min(w.ground(grade, w.length * k / 6) for k in range(7)) - 1
        if w.length > 30:
            long_side(m, w, low, w is south)
        else:
            w.plane(m, BRICK, 0, w.length, low, 14.2)
            for a, b in ((-.02, .5), (w.length - .5, w.length + .02)):
                w.block(m, BRICK, a, b, low, 14.2, -.05, .12)
            w.block(m, LINTEL, .5, w.length - .5, 5.45, 5.85, -.02, .05)
            w.block(m, LINTEL, .5, w.length - .5, 12.9, 13.05, -.02, .04)
        w.solid(m, .3, w.length - .3, low, 14)
    corners = [grid(p) for p in ring]
    u, v = [p[0] for p in corners], [p[1] for p in corners]
    roofs(m, [Rect(min(u), max(u), min(v), max(v), GREY, 14.3, .6)], grid.back, y)
    eaves_of(m, ring, y, 14.3)


def annex(m, grade, y, grid):
    """The unfinished annex: 6.5 m deep, along the hall's end and 10.5 m past its southern corner."""
    ring = [grid(p) for p in outline(HALL)]
    u1 = min(p[0] for p in ring) - .14
    u0, v0, v1 = u1 - 6.5, min(p[1] for p in ring) + .4, max(p[1] for p in ring) + 10.5
    places = [grid.back(*p) for p in ((u0, v0), (u0, v1), (u1, v1), (u1, v0))]
    for k, (a, b) in enumerate(zip(places, places[1:] + places[:1])):
        w = Wall(a, b, y)
        low = min(w.ground(grade, w.length * j / 5) for j in range(6)) - 1
        axes = [w.length - 2.05 - 2.65 * j for j in range(int((w.length - 1.2) / 2.65))] if k == 0 else \
            [w.length / 2 - 1.4, w.length / 2 + 1.4] if k == 1 else [2.4, 5.4, 8.4] if k == 2 else []
        w.plane(m, BLOCKS, 0, w.length, low, 2.2, [Hole(s, .45, 1.75, 1.4, back=DARK, deep=.4) for s in axes])
        w.plane(m, BRICK, 0, w.length, 2.2, 5.4, [Hole(s, 2.95, 1.75, 1.6, back=DARK, deep=.4) for s in axes])
        w.block(m, CONCRETE, 0, w.length, 2.08, 2.26, -.05, .04)
        for s in axes if m.full else ():
            w.block(m, LINTEL, s - 1.1, s + 1.1, 4.57, 4.68, -.05, .03)
            w.block(m, LINTEL, s - 1.1, s + 1.1, 1.87, 1.98, -.05, .03)
        w.solid(m, .3, w.length - .3, low, 5.4)
        if k == 0:                                          # a stub of a wall at the southern corner
            w.block(m, BLOCKS, w.length - .7, w.length + .5, low, 2.2, -.9, .3)
            w.block(m, BRICK, w.length - .68, w.length + .48, 2.2, 3.4, -.88, .28)
            w.block(m, PALE_BRICK, w.length - 6.2, w.length - 5.95, 2.3, 4.9, -.05, .1)
    m.lid(CONCRETE, places, y + 5.4)
    keep_clear(m, grade, [grid.back(*p) for p in ((u0 - 7, v0), (u1, v0), (u1 + 1, v1 + 3), (u0 - 7, v1 + 3))])


def stack(m, grade):
    """Five steel frames laid crosswise, a lump of concrete on their eastern end."""
    c = (-351.6, -1417.4)
    y = grade(*c)
    rows = ((5.6, 2.6, -.4, .24, .0), (4.8, 1.9, .24, .4, -.12), (4.8, 1.9, .4, .57, .2), (3.9, 1.7, .57, .73, .03),
            (3.9, 1.7, .73, .98, .1))
    for long, wide, y0, y1, turn in rows if m.full else ((5.0, 2.2, -.4, .98, 0),):
        d = math.cos(turn), math.sin(turn)
        at = lambda s, o: (c[0] + d[0] * s - d[1] * o, c[1] + d[1] * s + d[0] * o)
        if not m.full:
            m.box(RUSTY, c, d, long / 2, wide / 2, y + y0, y + y1)
            continue
        for sign in (-1, 1):
            m.box(RUSTY, at(0, sign * (wide / 2 - .1)), d, long / 2, .1, y + y0, y + y1, bottom=True)
            m.box(RUSTY, at(sign * (long / 2 - .1), 0), d, .1, wide / 2 - .2, y + y0, y + y1 - .012, bottom=True)
        mid = y + (y0 + y1) / 2
        m.box('metal_painted__3f302b', c, d, long / 2 - .18, wide / 2 - .18, mid - .02, mid + .02, bottom=True)
    lump(m, (c[0] + 1.1, c[1] + .1), y + .985)
    m.solid((c[0] - 2.7, c[1]), (c[0] + 2.7, c[1]), 1.2, y - .4, y + 1.0)
    m.solid((c[0] + 1.1, c[1] - .8), (c[0] + 1.1, c[1] + 1), .5, y + .9, y + 1.8)


def lump(m, c, y):
    """A rough block of 1.0 x 1.9 x 0.85 m with broken edges, its length across the frames."""
    corners = (1, -.7), (1, .7), (.8, 1), (-.8, 1), (-1, .7), (-1, -.7), (-.8, -1), (.8, -1)
    odd, other = ([k * q % 1 for k in range(8)] for q in (.618, .382))
    rings = [[(c[0] + wide * v * (.5 + .04 * other[k]), y + h + (.05 * other[k] if h > .5 else 0),
               c[1] + wide * u * (.95 + .04 * odd[k])) for k, (u, v) in enumerate(corners)]
             for h, wide in ((0, .93), (.12, 1.0), (.66, .97), (.85, .82))]
    stone = 'stone_plinth__8f8d88'
    for low, high in zip(rings, rings[1:]):
        for k in range(8):
            j = (k + 1) % 8
            out = ((low[k][0] + low[j][0]) / 2 - c[0], .1, (low[k][2] + low[j][2]) / 2 - c[1])
            m.face(stone, [low[k], low[j], high[j]], out)
            m.face(stone, [low[k], high[j], high[k]], out)
    centre = (c[0], y + .9, c[1])
    for k in range(8):
        m.face(stone, [rings[-1][k], rings[-1][(k + 1) % 8], centre], (0, 1, 0))
    m.lid(stone, [(p[0], p[2]) for p in rings[0]], y, (0, -1, 0))


def eaves_of(m, ring, y, base):
    sweep(m, LINTEL, ring, [(-.02, base - .22), (.6, base - .2), (.6, base)], y, True)


def long_side(m, w, low, south):
    """Eleven bays of one rhythm."""
    count = 11
    step = w.length / count
    middle = [step * (k + .5) for k in range(count)]
    small = [Hole(s + d, 6.15, 2.0, 1.6, back=DARK, deep=.4) for s in middle for d in (-1.35, 1.35)]
    large = [Hole(s, 8.9, step - 1.0, 3.3, back=DARK, deep=.45) for s in middle]
    doors = [Hole(middle[5] - 1.6, 2.8, 1.1, 2.0, back=DARK, deep=.4)] if south else []
    w.plane(m, BLOCKS, 0, w.length, low, 5.5, doors)
    w.plane(m, PALE_BRICK, 0, w.length, 5.5, 8.4, small)
    w.plane(m, BRICK, 0, w.length, 8.4, 14.2, large)
    for k in range(count + 1):
        s = min(max(step * k, .27), w.length - .27)
        w.block(m, PALE_BRICK, s - .25, s + .25, 8.4, 14.15, -.02, .14)
    for s in middle:
        w.block(m, LINTEL, s - step / 2 + .26, s + step / 2 - .26, 12.17, 12.55, -.05, .05)
        if m.full:
            for d in (-1.35, 1.35):
                w.block(m, LINTEL, s + d - 1.15, s + d + 1.15, 7.72, 7.9, -.05, .03)
    w.block(m, CONCRETE, 0, w.length, 8.32, 8.5, -.05, .05)


def frame(m, grade, y, grid):
    """Precast posts and beams of a passage that was never built."""
    rows = (-7.8, -13.7, -19.5, -25.3)
    along = tuple(a - b for a, b in zip(grid.back(0, 1), grid.back(0, 0)))
    for u in (11.6, 14.6):
        for k, v in enumerate(rows):
            c = grid.back(u, v)
            low = grade(*c)
            m.box(CONCRETE, c, along, .17, .17, low - .8, y + 7.1)
            m.solid(grid.back(u, v - .27), grid.back(u, v + .27), .27, low - .8, y + 7.1)
            if m.full:
                m.box(CONCRETE, c, along, .36, .15, y + 6.3, y + 6.6, bottom=True)
                m.box(CONCRETE, c, along, .36, .15, y + 3.75, y + 3.98, bottom=True)
        if u == 11.6:
            letters.post_letters(m, Wall(grid.back(u - .17, rows[0] - .17), grid.back(u - .17, rows[0] + .17), y))
        a, b = grid.back(u, rows[0] + .3), grid.back(u, rows[-1] - .3)
        m.beam(CONCRETE, (a[0], y + 4.2, a[1]), (b[0], y + 4.2, b[1]), .3, .42)


def boiler_house(m, grade, y, grid):
    """Two ranges at a right angle, each with its own gable roof."""
    points = [grid(p) for p in outline(BOILER)]
    v_step = sorted(p[1] for p in points)
    u0, u1 = min(p[0] for p in points), max(p[0] for p in points)
    inner = sorted(p[0] for p in points)[3]
    base = grade(*grid.back((u0 + inner) / 2, v_step[0])) - y      # the northern gable stands on level ground (05)
    gabled(m, grade, y, grid, (u0, inner, v_step[0], v_step[2] + .5), base + 4.7, base + 7.4, 1,
           (OCHRE, WHITEWASH), GREY)
    gabled(m, grade, y, grid, (u0 - .02, u1, v_step[2] + .3, v_step[-1]), base + 6.4, base + 8.6, 0,
           (WHITEWASH, WHITEWASH), BLUE, 'brick_old__9a6a52')


def gabled(m, grade, y, grid, box, eave, top, axis, paints, roof, tip=None, bay=4.5):
    """A range with gables at the ends of `axis` (0: along u, 1: along v). paints: gables, long sides."""
    u0, u1, v0, v1 = box
    ring = [grid.back(*p) for p in ((u0, v0), (u0, v1), (u1, v1), (u1, v0))]
    sides = [Wall(a, b, y) for a, b in zip(ring, ring[1:] + ring[:1])]
    for k, w in enumerate(sides):
        low = min(w.ground(grade, s) for s in (0, w.length / 2, w.length)) - 1
        ends = (k % 2 == 1) == (axis == 1)
        count = 0 if ends else round(w.length / bay)
        holes = [Hole(w.length * (j + .5) / count, eave - 2.9, 1.2, 1.7, back='glass__3a4650', deep=.25)
                 for j in range(count)]
        w.plane(m, paints[0 if ends else 1], 0, w.length, low, eave, holes)
        w.block(m, MAROON, -.05, w.length + .05, low, max(low + 1.5, eave - 4.2), -.05, .05)
        if ends:
            w.shape(m, tip or paints[0], [(0, eave), (w.length, eave), (w.length / 2, top)], 0, .3)
        w.solid(m, .2, w.length - .2, low, eave)
    slopes(m, y, grid, box, eave, top, axis, roof)


def slopes(m, y, grid, box, eave, top, axis, roof):
    """Two slopes as sheets 9 cm thick with a small overhang."""
    lo, hi, a, b = (box[2], box[3], box[0], box[1]) if axis == 0 else box
    a, b = a - .25, b + .25
    mid = (lo + hi) / 2
    fall = (top - eave) / (hi - mid)
    put = lambda s, t, h: (lambda p: (p[0], y + h, p[1]))(grid.back(*((t, s) if axis == 0 else (s, t))))
    for edge, sign in ((lo, -1), (hi, 1)):
        outer = edge + sign * .4
        rows = [(outer, eave - .4 * fall), (mid, top)]
        for up in (.12, .03):
            m.face(roof, [put(rows[0][0], a, rows[0][1] + up), put(rows[0][0], b, rows[0][1] + up),
                          put(rows[1][0], b, rows[1][1] + up), put(rows[1][0], a, rows[1][1] + up)],
                   (0, 1 if up > .1 else -1, 0))
        low = rows[0][1]
        m.face(roof, [put(outer, t, low + up) for t, up in ((a, .03), (b, .03), (b, .12), (a, .12))],
               [q - p for p, q in zip(put(mid, a, 0), put(outer, a, 0))])
        for t in (a, b):
            normal = [q - p for p, q in zip(put(mid, (a + b) / 2, 0), put(mid, t, 0))]
            m.face(roof, [put(rows[0][0], t, rows[0][1] + .03), put(rows[1][0], t, rows[1][1] + .03),
                          put(rows[1][0], t, rows[1][1] + .12), put(rows[0][0], t, rows[0][1] + .12)], normal)


def chimney(m, grade):
    """A round stack, 14 m high, narrower above a ledge."""
    ring = outline(CHIMNEY)
    c = tuple(sum(p[k] for p in ring) / len(ring) for k in (0, 1))
    y = grade(*c)
    lathe(m, STACK, c, y, [(1.62, -1), (1.55, 4.2), (1.42, 4.3), (1.36, 9.6), (1.44, 9.7), (1.44, 9.9), (1.14, 9.95),
                           (1.08, 14.0), (1.16, 14.05), (1.16, 14.35), (.7, 14.36)], 14)
    m.lid(DARK, [(c[0] + .8 * math.cos(k * math.pi / 7), c[1] + .8 * math.sin(k * math.pi / 7)) for k in range(14)],
          y + 14.39)
    m.round_solid(c, 1.6, y - 1, y + 14)


def shed(m, grade, y, grid):
    points = [grid(p) for p in outline(SHED)]
    u, v = [p[0] for p in points], [p[1] for p in points]
    base = max(grade(*p) for p in outline(SHED)) - y
    gabled(m, grade, y, grid, (min(u), max(u), min(v), max(v)), base + 2.7, base + 4.3, 1,
           (MAROON, BRICK), GREY, bay=99)


def build(m, grade, y, grid):
    hall(m, grade, y, grid)
    annex(m, grade, y, grid)
    stack(m, grade)
    frame(m, grade, y, grid)
    boiler_house(m, grade, y, grid)
    chimney(m, grade)
    shed(m, grade, y, grid)
