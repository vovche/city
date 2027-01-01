"""The houses round the stadium gate: the brick one behind the arches, the end of the pink one."""
import math

from sight_kit import DOWN, UP, Frame, Hole
from stadium_gate_parts import GLASS, IRON, TRIM, crown, loft, sash

BRICK, WARM, SOLDIER = 'brick_red__c09c80', 'brick_red__c9a67e', 'brick_red__cdae78'
SIDING, ROOF, TEAL = 'metal_painted__d9dbdd', 'roof_seam__c6c9cb', 'metal_painted__2d6970'
LEDGE = 'plaster_worn__77695a'
AWNING, PIPE, STONE = 'roof_tin__566173', 'metal_painted__c8a53c', 'stone_plinth__a19b90'
PINK, DADO, CANOPY = 'plaster_worn__c7a3a2', 'plaster_worn__6f5352', 'roof_tin__4a4644'

BAND, TOP, EAVE, RIDGE = 3.3, 7.03, 7.7, 8.85                   # heights over the foot of the columns
UPPER, LOWER = (4.45, 6.02), (.98, 2.55)
AXES = ((-7.15, -5.5), (-4.5, -2.9), (-.67, .85), (2.95, 4.52), (5.38, 7.15))   # windows of the front
DOOR = (-.83, 1.03)


def sides(f, rect):
    """The four walls of a rectangle (u0, u1, o0, o1), each seen from outside: front, right, back, left."""
    u0, u1, o0, o1 = rect
    loop = [f.at(u0, o1), f.at(u1, o1), f.at(u1, o0), f.at(u0, o0)]
    return [Frame(a, b) for a, b in zip(loop, loop[1:] + loop[:1])]


def framed(m, f, u0, u1, y0, y1, **more):
    hole = sash(m, f, u0, u1, y0, y1, **more)
    hole.trim, hole.ring = TRIM, .06
    return hole


def brick_wall(m, f, zero, low, axes, door=None):
    """Two storeys of brick with a course of upright bricks between them."""
    h = f.length / 2
    row = lambda y, axes: [framed(m, f, a, b, zero + y[0], zero + y[1]) for a, b in axes]
    ground = row(LOWER, [w for w in axes if not (door and w[0] < 0 < w[1])])
    if door:
        ground.append(Hole(sum(door) / 2, zero + .18, door[1] - door[0], 2.37, back='plain__1d1b1a', deep=.45,
                           trim=TRIM, ring=.07))
    f.wall(m, WARM, -h, h, low, zero + BAND, 0, ground)
    f.wall(m, SOLDIER, -h, h, zero + BAND, zero + BAND + .2, .03)
    f.block(m, LEDGE, -h, h, zero + BAND + .2, zero + BAND + .27, -.05, .07)
    f.wall(m, BRICK, -h, h, zero + BAND + .27, zero + TOP, 0, row(UPPER, axes))
    m.solid(f.at(-h, -.3), f.at(h, -.3), .3, low, zero + EAVE)
    if m.full:
        f.block(m, LEDGE, -h, h, zero + 6.72, zero + 6.79, -.05, .04)


def roof(m, fs, zero):
    """A low roof of pale metal sheets, its ridge along the front; white siding under the eaves and in the gables."""
    west, south, east, north = fs
    h, deep = west.length / 2, south.length
    p = lambda u, o, y: west.p(u, zero + y, o)
    for f in (west, east):
        m.box(SIDING, f.at(0, .14), f.d, h + .46, .24, zero + TOP, zero + EAVE - .04, bottom=True)
    for sign, near, far in ((1, .52, -deep / 2), (-1, -deep - .52, -deep / 2)):
        for lift, out in ((0, DOWN), (.07, UP)):
            m.face(ROOF, [p(-h - .5, near, EAVE - .03 + lift), p(h + .5, near, EAVE - .03 + lift),
                          p(h + .5, far, RIDGE + lift), p(-h - .5, far, RIDGE + lift)], out)
        m.face(ROOF, [p(-h - .5, near, EAVE - .03), p(h + .5, near, EAVE - .03), p(h + .5, near, EAVE + .04),
                      p(-h - .5, near, EAVE + .04)], tuple(sign * k for k in west.out))
        for u, turn in ((-h - .5, -1), (h + .5, 1)):
            m.beam(TEAL, p(u, near, EAVE - .1), p(u, far, RIDGE - .07), .05, .26)
    for f in (south, north):
        d = f.length / 2
        gable = ((-d, TOP), (d, TOP), (d, EAVE), (0, RIDGE - .02), (-d, EAVE))
        f.shape(m, SIDING, [(s, zero + y) for s, y in gable], .02)
    for u, o, w, y in ((-7.5, -8.4, .27, 9.35), (2.5, -8.2, .27, 9.35), (8.0, -8.1, .5, 9.35)):
        m.box(STONE, west.at(u, o), west.d, w, .3, zero + RIDGE - .5, zero + y)
        if m.full:
            m.box(LEDGE, west.at(u, o), west.d, w + .06, .36, zero + y, zero + y + .07, bottom=True)
    if m.full:
        for u, s in ((-h - .1, 1), (h + .1, -1)):
            m.beam(SIDING, p(u, .56, EAVE - .1), p(u, .1, TOP - .5), .1)
            m.beam(SIDING, p(u, .1, TOP - .45), p(u, .1, -.1), .1)
        m.beam(SIDING, p(-h - .5, .58, EAVE - .06), p(h + .5, .58, EAVE - .06), .12)


def entrance(m, f, zero, grade):
    """White double door, one leaf open into the dark; an awning on brackets, four steps between low cheeks."""
    a, b = DOOR
    sill = zero + .18
    if m.full:
        f.block(m, TRIM, a, b, sill + 2.0, sill + 2.08, -.4, -.28)
        f.block(m, GLASS, a, b, sill + 2.08, sill + 2.36, -.4, -.34)
        f.block(m, TRIM, a, a + .93, sill, sill + 2.0, -.4, -.32)
        for y0, y1 in ((.15, .85), (1.0, 1.85)):
            f.block(m, 'plaster_worn__c9ccd0', a + .15, a + .78, sill + y0, sill + y1, -.33, -.3)
        m.beam(TRIM, f.p(b - .04, sill, -.36), f.p(b - .04, sill + 2.0, -.36), .07)
        for u in (a - .55, b + .55):
            m.beam(IRON, f.p(u, zero + 2.6, .04), f.p(u, zero + 2.6, 1.15), .04)
            m.beam(IRON, f.p(u, zero + 1.95, .04), f.p(u, zero + 2.55, .7), .04)
    u0, u1 = a - .8, b + .85
    rise = [(u0, zero + 3.22, .04), (u1, zero + 3.22, .04), (u1, zero + 2.62, 1.25), (u0, zero + 2.62, 1.25)]
    for lift, out in ((0, DOWN), (.05, UP)):
        m.face(AWNING, [f.p(u, y + lift, o) for u, y, o in rise], out)
    for u, turn in ((u0, -1), (u1, 1)):
        m.face(AWNING, [f.p(u, zero + y, o) for y, o in ((3.22, .04), (3.27, .04), (2.67, 1.25), (2.62, 1.25))],
               (turn * f.d[0], 0, turn * f.d[1]))
    f.block(m, AWNING, u0, u1, zero + 2.55, zero + 2.68, 1.23, 1.27)
    foot = grade(*f.at(0, 1.8))
    count = 4 if m.full else 1
    for k in range(count):
        y = sill - .01 - (sill - foot) * k / count
        f.block(m, STONE, a - .1, b + .1, foot - .8, y, .0, .75 + .32 * k)
    for u in (a - .36, b + .11):
        f.block(m, STONE, u, u + .25, foot - .8, sill + .02, .02, 1.9)
        m.solid(f.at(u + .125, .1), f.at(u + .125, 1.85), .13, foot - .5, sill + .02)
    m.deck(.9, (*f.at((a + b) / 2, .05), sill), (*f.at((a + b) / 2, .7), sill), (*f.at((a + b) / 2, 1.95), foot + .03))


def gas_pipe(m, f, zero, grade):
    """The yellow pipe under the band; past the south corner it goes on through the air to a riser in the yard."""
    if not m.full:
        return
    h, y = f.length / 2, zero + 3.14
    m.beam(PIPE, f.p(-h, y, .12), f.p(-1.75, y, .12), .07)
    m.beam(PIPE, f.p(2.0, y, .12), f.p(h + 10.4, y, .12), .07)
    for u in (h + 6.4, h + 10.4):
        x, z = f.at(u, .12)
        m.beam(PIPE, (x, grade(x, z) - .5, z), (x, y + .035, z), .07)


def brick_house(m, ring, zero, grade):
    """`ring`: the mapped outline, drawn round the eaves; the walls stand half a metre inside its short sides."""
    nw, sw, se, ne = ring
    line = Frame(nw, sw)
    h, deep = line.length / 2 - .5, math.dist(sw, se)
    fs = sides(line, (-h, h, -deep, 0))
    low = min(grade(*p) for p in ring) - .9
    even = lambda f, n: [(f.length * ((k + .5) / n - .5) - .8, f.length * ((k + .5) / n - .5) + .8) for k in range(n)]
    brick_wall(m, fs[0], zero, low, AXES, DOOR)
    for f, n in zip(fs[1:], (3, 5, 0)):
        brick_wall(m, f, zero, low, even(f, n) if n else [])
    roof(m, fs, zero)
    entrance(m, fs[0], zero, grade)
    gas_pipe(m, fs[0], zero, grade)
    return fs[0]


def pink_house(m, f, zero, grade, north):
    """The end of the pink house: two high storeys, then a low wing with a terrace under an arched canopy."""
    main, wing = (north, -12.15, -14.5, 0), (-12.32, -10.8, -6.0, -.06)
    low = min(grade(*f.at(u, o)) for u in (north, -11) for o in (0, -14.5)) - .9
    for k, w in enumerate(sides(f, main)):
        h, n = w.length / 2, (3, 0, 3, 0)[k]
        axes = [(w.length * ((j + .5) / n - .5) - .75, w.length * ((j + .5) / n - .5) + .75) for j in range(n)]
        holes = [framed(m, w, a, b, zero + y0, zero + y1, panes=2, frame='metal_painted__d8dade')
                 for a, b in axes for y0, y1 in ((1.0, 2.7), (4.3, 6.0))]
        w.wall(m, PINK, -h, h, low, zero + 8.2, 0, holes)
        m.solid(w.at(-h, -.3), w.at(h, -.3), .3, low, zero + 8.2)
        w.block(m, DADO, -h - .03, h + .03, low, zero + .32, -.1, .03)
    loft(m, f, PINK, main, [(zero + y, g) for y, g in crown(8.0, 8.47, .16)])
    for k, w in enumerate(sides(f, wing)):
        h = w.length / 2
        w.wall(m, PINK, -h, h, low, zero + 4.62)
        m.solid(w.at(-h, -.27), w.at(h, -.27), .27, low, zero + 4.62)
    flat = lambda r: [f.at(u, o) for u, o in ((r[0], r[3]), (r[1], r[3]), (r[1], r[2]), (r[0], r[2]))]
    m.lid(LEDGE, flat(wing), zero + 4.62)
    m.lid('roof_tin__8b8b8a', flat(main), zero + 8.5)
    count = 6 if m.full else 3
    arc = [(-12.6 + 2.1 * math.sin(math.pi / 2 * k / count), zero + 5.15 + 1.1 * math.cos(math.pi / 2 * k / count))
           for k in range(count + 1)]
    for (u0, y0), (u1, y1) in zip(arc, arc[1:]):
        for lift, out in ((0, -1), (.05, 1)):
            m.face(CANOPY, [f.p(u, y + lift, o) for u, y, o in ((u0, y0, -.3), (u1, y1, -.3), (u1, y1, -5.6),
                                                                (u0, y0, -5.6))], (0, out, 0))
        for o, turn in ((-.3, 1), (-5.6, -1)):
            m.face(CANOPY, [f.p(u, y, o) for u, y in ((u0, y0), (u1, y1), (u1, y1 + .05), (u0, y0 + .05))],
                   tuple(turn * k for k in f.out))
        for o in (-.32, -5.6) if m.full else ():
            m.beam(IRON, f.p(u0, y0, o), f.p(u1, y1, o), .07)
    u, y = arc[-1]
    m.face(CANOPY, [f.p(u, y + k, o) for k, o in ((0, -.3), (0, -5.6), (.05, -5.6), (.05, -.3))], (f.d[0], 0, f.d[1]))
    for o in (-.32, -2.9, -5.6) if m.full else ():
        m.beam(IRON, f.p(-11.2, zero + 4.6, o), f.p(-11.2, zero + 5.98, o), .06)
        m.beam(IRON, f.p(-12.58, zero + 5.2, o), f.p(-10.5, zero + 5.2, o), .05)
