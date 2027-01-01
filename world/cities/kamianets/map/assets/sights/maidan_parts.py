"""Kamianets-Podilskyi City Hall, a five-storey office slab of the Soviet decades (way 103475048, 60.8 x 16.2 m).

From photographs vidrodzhennia/02, 05, 06, 09 (south front) and 19 (east end, roof): a frame of pale
pilasters stands out from blank ends; the door is on the middle of a bay; 4 window storeys and a row of
small lights, 3.33 m apart, grey-blue panels between them; a red granite plinth, wide red steps with
cheeks, a granite screen in front of the doors with stairs on both sides, a canopy on two posts; at the
end three strips: windows, a wall of glass blocks, windows. Bay 2.94 m : storey 3.33 m measured on 02.
Guess: 19 bays (17 at least are visible), the west end like the east one, the north front like the
south one with a service porch, depth of the terrace, the hut and vents counted from one corner of the roof.
"""
import math

from sight_kit import UP, Frame, Hole, flight, lathe, sprout, walls

WALL, PILASTER = 'plaster_worn__cbc6bb', 'plaster_worn__d2ccc0'
PANEL, SEAM = 'metal_painted__5f6a73', 'metal_painted__3d454c'
SASH, GLASS, CURTAIN, BLOCKS = 'metal_painted__5d352b', 'glass__20282e', 'glass__7f8b90', 'glass__5c6260'
GRANITE, STEP, TREAD = 'stone_plinth__85534a', 'stone_plinth__8f5f55', 'floor_stone_plinth__976a5f'
CONCRETE, DARK, ROOF = 'stone_plinth__8d8a83', 'metal_painted__3a3230', 'plain__77777a'
DOOR, PALE, ZINC, POLE = 'wood_planks__6b3a2a', 'metal_painted__c4c8cd', 'metal_painted__c7cbcf', 'metal_painted__c1c5ca'
TURF = 'plain__646d43'
BLUE, YELLOW = 'plain__2f62b0', 'plain__e9bd2f'

WAY, TERRACE, FLOOR = 103475048, 79.2, 80.25           # the way; heights of the terrace and of the plinth
BAYS, BAY = 19, 2.94
LIGHTS = ((.9, 2.55), (4.2, 5.9), (7.55, 9.25), (10.9, 12.5), (13.55, 14.15))
HEAD, TOP = FLOOR + 14.75, FLOOR + 17.2
WIDE, FRONT = 21.0, 5.6                                 # half length of the terrace, its edge from the wall


def strip(m, mat, a, b, half, high, grade):
    """A kerb or concrete strip that follows the ground."""
    f = Frame(a, b)
    n = max(1, math.ceil(f.length / 2.5))
    for k in range(n):
        s0, s1 = (f.length * (q / n - .5) for q in (k, k + 1))
        p = lambda s, o, h: (*f.at(s, o)[:1], grade(*f.at(s, o)) + h, f.at(s, o)[1])
        m.face(mat, [p(s0, -half, high), p(s1, -half, high), p(s1, half, high), p(s0, half, high)], UP)
        for o, k in ((-half, -1), (half, 1)):
            m.face(mat, [p(s0, o, -.15), p(s1, o, -.15), p(s1, o, high), p(s0, o, high)], (f.n[0] * k, 0, f.n[1] * k))
    for s, k in ((-f.length / 2, -1), (f.length / 2, 1)):
        m.face(mat, [p(s, -half, -.15), p(s, half, -.15), p(s, half, high), p(s, -half, high)], (f.d[0] * k, 0, f.d[1] * k))


def tuft(m, mat, x, z, y, r, h, turn=0.0, belly=0.0):
    """A plant with a `belly`: blades out of one root; without it the open flower on top."""
    if belly:
        sprout(m, mat, (x, z), y, r * 1.25, h * 1.1, 4, turn)
        return
    for k in range(4):
        a, b = turn + math.pi * k / 2, .55
        at = lambda t, d, up: (x + d * math.cos(t), y + up, z + d * math.sin(t))
        m.face(mat, [at(a, .01, h * .2), at(a - b, r * .8, h * .5), at(a, r * 1.15, h * .6), at(a + b, r * .8, h * .5)], UP)


def wedge(m, mat, f, s0, s1, o0, o1, y0, y1, low):
    """A cheek of a stair: its top falls from y0 at o0 to y1 at o1."""
    p = lambda s, o, y: f.p(s, y, o)
    side = (f.d[0], 0.0, f.d[1])
    m.face(mat, [p(s0, o0, y0), p(s1, o0, y0), p(s1, o1, y1), p(s0, o1, y1)], UP)
    m.face(mat, [p(s0, o1, low), p(s1, o1, low), p(s1, o1, y1), p(s0, o1, y1)], f.out)
    m.face(mat, [p(s0, o0, low), p(s1, o0, low), p(s1, o0, y0), p(s0, o0, y0)], tuple(-k for k in f.out))
    for s, k in ((s0, -1), (s1, 1)):
        m.face(mat, [p(s, o0, low), p(s, o1, low), p(s, o1, y1), p(s, o0, y0)], tuple(k * v for v in side))
    m.solid(f.at((s0 + s1) / 2, o0), f.at((s0 + s1) / 2, o1), (s1 - s0) / 2, low, max(y0, y1))


def flag(m, c, top, along, colours, width):
    """A cloth that droops in a light wind from `top` of a pole at c; colours from the upper band down."""
    n, parts = (-along[1], along[0]), 5 if m.full else 1
    band = 1.1 * width / len(colours)

    def at(k, h):
        t = k / parts
        wave = .1 * width * math.sin(t * 8) * t
        return (c[0] + along[0] * width * t + n[0] * wave, top - h * (1 - .35 * t) - 1.05 * width * t ** 1.2,
                c[1] + along[1] * width * t + n[1] * wave)
    for j, mat in enumerate(colours):
        for k in range(parts):
            quad = [at(k, band * j), at(k + 1, band * j), at(k + 1, band * (j + 1)), at(k, band * (j + 1))]
            for sign in (1, -1):
                m.face(mat, quad, (n[0] * sign, 0, n[1] * sign))


def light(m, f, s, y0, y1, o, half, tone):
    """A window: brown sash, a big pane and a narrow casement at its right, a pale sill."""
    if not m.full:
        f.wall(m, tone, s - half, s + half, y0, y1, .07)
        return
    f.block(m, SASH, s - half, s + half, y0, y1, o, o + .09)
    split = s + half * .42
    f.wall(m, tone, s - half + .08, split - .05, y0 + .08, y1 - .08, o + .11)
    f.wall(m, GLASS, split + .05, s + half - .08, y0 + .08, y1 - .08, o + .11)
    f.block(m, PILASTER, s - half, s + half, y0 - .08, y0 + .03, o, o + .15)


def grid(m, f, low, entrance):
    """A long front: blank ends, 19 deep bays between pilasters under a common head."""
    half, first = f.length / 2, -(BAYS - 1) / 2 * BAY
    spots = [first + BAY * k for k in range(BAYS)]
    middle = lambda s: entrance and abs(s) < BAY * 1.2
    door = 1.5 * BAY if entrance else 0
    bays = lambda s0, s1, foot: [Hole(s - (s0 + s1) / 2, foot, 1.7, HEAD - foot, back=PANEL, deep=.36)
                                 for s in spots if s0 < s < s1]
    if entrance:
        f.wall(m, WALL, -door, door, FLOOR, FLOOR + 3.2, 0, [Hole(0, FLOOR, 8.0, 2.75, back=DOOR, deep=.6)])
        f.wall(m, WALL, -door, door, FLOOR + 3.2, TOP, 0, bays(-door, door, FLOOR + 3.45))
    for s0, s1 in ((-half, -door), (door, half)) if entrance else ((-half, half),):
        f.wall(m, WALL, s0, s1, FLOOR, TOP, 0, bays(s0, s1, FLOOR))
    f.wall(m, GRANITE, -half, half, low, FLOOR)
    edge = BAYS * BAY / 2
    f.block(m, GRANITE, -edge - .75, edge + .75, low, FLOOR, 0, .68)
    for k in range(BAYS + 1):
        s = -edge + BAY * k
        foot = FLOOR + (3.2 if entrance and abs(s) < BAY else 0)
        f.block(m, PILASTER, s - .36, s + .36, foot, HEAD + .02, -.1, .6)
    f.block(m, PILASTER, -edge - .4, edge + .4, HEAD, HEAD + .55, 0, .62)
    f.block(m, DARK, -edge - .45, edge + .45, HEAD + .55, HEAD + .61, -.1, .68)
    for k, s in enumerate(spots):
        if m.full:
            f.wall(m, SEAM, s - .015, s + .015, FLOOR + (3.45 if middle(s) else 0), HEAD, -.335)
            f.block(m, DARK, s - .16, s + .16, HEAD + .1, HEAD + .22, .6, .78)
        for j, (y0, y1) in enumerate(LIGHTS):
            if not (middle(s) and j == 0):
                light(m, f, s, FLOOR + y0, FLOOR + y1, -.345, .84, CURTAIN if (k * 5 + j * 3) % 7 < 4 else GLASS)


def end_wall(m, f, low):
    """A short side: a wall of glass blocks lights the stairs, windows to its left and right."""
    half = f.length / 2
    holes = [Hole(0, FLOOR + .9, 3.0, 13.25, back=BLOCKS, deep=.2)]
    holes += [Hole(s, FLOOR + y0, 2.1, y1 - y0, back=SASH, deep=.2) for s in (-4.8, 4.8) for y0, y1 in LIGHTS]
    f.wall(m, WALL, -half, half, FLOOR, TOP, 0, holes)
    f.wall(m, GRANITE, -half, half, low, FLOOR)
    for s in (-4.8, 4.8):
        for y0, y1 in LIGHTS:
            light(m, f, s, FLOOR + y0, FLOOR + y1, -.185, 1.02, GLASS)
    if m.full:
        for y in (4.2, 7.55, 10.9):
            f.block(m, CONCRETE, -1.5, 1.5, FLOOR + y - .12, FLOOR + y + .12, -.19, -.08)
        for k in range(1, 12):
            f.wall(m, SEAM, k * .25 - 1.515, k * .25 - 1.485, FLOOR + .9, FLOOR + 14.15, -.17)
        for k in range(1, 52):
            f.wall(m, SEAM, -1.5, 1.5, FLOOR + .9 + k * .255 - .015, FLOOR + .9 + k * .255 + .015, -.165)


def entrance(m, f, low):
    """The landing at the height of the plinth, stairs on both sides of the screen, canopy, glazed doors."""
    f.block(m, TREAD, -8.1, 8.1, low, FLOOR, .68, 1.9)
    f.block(m, TREAD, -5.1, 5.1, low, FLOOR, 1.9, 6.2)
    m.deck(.95, (*f.at(-8), FLOOR), (*f.at(8), FLOOR))
    m.deck(2.15, (*f.at(-5, 4.05), FLOOR), (*f.at(5, 4.05), FLOOR))
    for k in (-1, 1):
        flight(m, TREAD, f.at(k * 6.35, 4.46), f.at(k * 6.35, 1.9), 1.25, TERRACE, FLOOR, .15)
        s0, s1 = sorted((k * 7.6, k * 8.1))
        wedge(m, GRANITE, f, s0, s1, 1.92, 4.9, FLOOR + .3, TERRACE + .3, TERRACE - .5)
        for (a, b), (o0, o1) in (((4.84, 5.14), (1.95, 6.18)), ((7.85, 8.08), (.7, 1.92))):
            top = FLOOR + (.7 if a < 5 else .3)
            s0, s1 = sorted((k * a, k * b))
            f.block(m, GRANITE, s0, s1, FLOOR - .1, top, o0, o1)
            m.solid(f.at((s0 + s1) / 2, o0), f.at((s0 + s1) / 2, o1), .13, FLOOR - 1.2, FLOOR + 1.0)
        f.block(m, PALE, k * 4.5 - .13, k * 4.5 + .13, FLOOR - .05, FLOOR + 2.77, 3.3, 3.56)
        m.round_solid(f.at(k * 4.5, 3.43), .16, FLOOR - 1, FLOOR + 2.7)
    f.block(m, CONCRETE, -4.95, 4.95, low, TERRACE + .12, 6.1, 6.62)
    f.block(m, GRANITE, -5.17, 5.17, TERRACE + .1, FLOOR + .85, 6.16, 6.72)
    m.solid(f.at(-5.17, 6.42), f.at(5.17, 6.42), .3, low, FLOOR + 1.0)
    f.block(m, 'plaster_worn__a99a8f', -4.95, 4.95, FLOOR + 2.76, FLOOR + 3.25, 0, 4.1)
    f.block(m, DARK, -5.02, 5.02, FLOOR + 3.23, FLOOR + 3.33, 0, 4.17)
    leaf = lambda s: f.wall(m, GLASS, s - .32, s + .32, FLOOR + .35, FLOOR + 2.25, -.54 if m.full else .08)
    for s in (-3.55, -2.8, -1.55, -.38, .38, 1.55, 2.8, 3.55):
        leaf(s)
        if m.full:
            f.block(m, PALE, s + .2, s + .24, FLOOR + .95, FLOOR + 1.35, -.52, -.47)
    if m.full:
        for s in (-3.0, 0, 3.0):
            f.block(m, PALE, s - .3, s + .3, FLOOR + 2.71, FLOOR + 2.8, 1.9, 2.3)
        for s, y in ((-1.47 - BAY, 7.7), (1.47 + BAY, 7.2), (1.47 + BAY, 3.8), (-1.47 - 6 * BAY, 5.1)):
            f.block(m, PALE, s - .38, s + .38, FLOOR + y, FLOOR + y + .55, .58, .9)


def wide_steps(m, f, low, grade):
    """Five rises along the whole terrace: the ground climbs 0.6 m to the east, so they are lower there."""
    treads, parts, run = 4 if m.full else 2, 12, 1.7
    foot = lambda s: grade(*f.at(s, FRONT + run)) + .04
    for i in range(parts):
        s0, s1 = (-WIDE + 2 * WIDE * q / parts for q in (i, i + 1))
        for k in range(treads):
            o0, o1 = (FRONT + run * q / treads for q in (k, k + 1))
            y0, y1 = (TERRACE - (TERRACE - foot(s)) * (k + 1) / (treads + 1) for s in (s0, s1))
            m.face(TREAD, [f.p(s0, y0, o0), f.p(s1, y1, o0), f.p(s1, y1, o1), f.p(s0, y0, o1)], UP)
            m.face(STEP, [f.p(s0, low, o1), f.p(s1, low, o1), f.p(s1, y1, o1), f.p(s0, y0, o1)], f.out)
        m.deck((s1 - s0) / 2, (*f.at((s0 + s1) / 2, FRONT + run), foot((s0 + s1) / 2)), (*f.at((s0 + s1) / 2, FRONT), TERRACE))


def terrace(m, f, low, grade):
    """Wide red steps between cheeks; the spruces of the map stand on the two lawns behind them."""
    f.block(m, TREAD, -9.0, 9.0, low, TERRACE, .3, FRONT)
    for k in (-1, 1):
        s0, s1 = sorted((k * 9.0, k * WIDE))
        f.block(m, TREAD, s0, s1, low, TERRACE, 4.1, FRONT)
        m.lid(TURF, [f.at(s, o) for s, o in ((s0, .3), (s1, .3), (s1, 4.12), (s0, 4.12))], TERRACE + .02)
        s0, s1 = sorted((k * WIDE, k * (WIDE + .5)))
        wedge(m, GRANITE, f, s0, s1, 5.0, 7.5, TERRACE + .16, grade(*f.at(s0, 7.5)) + .3, low)
        f.block(m, GRANITE, s0, s1, low, TERRACE + .16, .3, 5.0)
        m.solid(f.at(k * (WIDE + .25), .3), f.at(k * (WIDE + .25), 5), .25, low, TERRACE + .6)
    wide_steps(m, f, low, grade)
    m.deck(2.7, (*f.at(-WIDE, 2.9), TERRACE), (*f.at(WIDE, 2.9), TERRACE))


def roof(m, sides):
    """A flat roof behind a parapet with a dark metal coping, a hut, vents and the flag."""
    m.lid(ROOF, [s.a for s in sides], TOP - .6)
    for f in sides:
        cut = 0 if f.length > 30 else .4
        f.block(m, WALL, -f.length / 2 + cut, f.length / 2 - cut, TOP - .7, TOP, -.4, -.02)
        cut = -.07 if f.length > 30 else .42
        f.block(m, DARK, -f.length / 2 + cut, f.length / 2 - cut, TOP, TOP + .08, -.42, .07)
    f, y = sides[0], TOP - .6
    f.block(m, WALL, 9.0, 13.0, y - .1, y + 2.0, -10.2, -6.6)
    f.block(m, ZINC, 8.7, 13.3, y + 2.0, y + 2.14, -10.5, -6.3)
    if m.full:
        f.wall(m, GLASS, 10.2, 11.8, y + .9, y + 1.6, -6.57)
        for k in range(12):
            c = f.at(-26 + 4.6 * k, -4.2 if k % 2 else -12.4)
            lathe(m, ZINC, c, y, [(.3, -.05), (.3, .8), (.62, .85), (.5, 1.1), (.24, 1.3), (.2, 1.5), (.03, 1.6)], 8)
    pole(m, f.at(0, -8.1), y, 8.7, (BLUE, YELLOW), (-.93, -.36), 1.35)


def pole(m, c, y, height, colours=(), along=(-.93, .36), cloth=1.05):
    lathe(m, POLE, c, y, [(.09, -.4), (.08, height * .4), (.055, height * .41), (.04, height), (.09, height + .04),
                         (.02, height + .12)], 6)
    if colours:
        flag(m, (c[0] + along[0] * .06, c[1] + along[1] * .06), y + height - .15, along, colours, cloth)


def city_hall(m, grade):
    ring = walls(WAY)
    sides = [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]
    south = max(range(4), key=lambda k: sides[k].n[1])
    sides = sides[south:] + sides[:south]
    low = min(grade(*p) for p in ring) - 1.2
    for k, f in enumerate(sides):
        if k % 2:
            end_wall(m, f, low)
        else:
            grid(m, f, low, k == 0)
        m.solid(f.at(-f.length / 2, -.3), f.at(f.length / 2, -.3), 1.0 if k % 2 == 0 else .35, low, TOP)
    terrace(m, sides[0], low, grade)
    entrance(m, sides[0], low)
    roof(m, sides)
    porch, y = sides[2], grade(*sides[2].at(0, 2))
    porch.block(m, WALL, -1.6, 1.6, low, y + 2.9, .5, 2.4)
    porch.block(m, DARK, -1.75, 1.75, y + 2.9, y + 3.0, .5, 2.6)
    porch.wall(m, DOOR, -.75, .75, y + .06, y + 2.3, 2.43)
    m.solid(porch.at(-1.6, 1.45), porch.at(1.6, 1.45), .95, low, y + 3)
