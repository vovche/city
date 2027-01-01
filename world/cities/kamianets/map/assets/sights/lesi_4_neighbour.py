"""The newer house of two storeys south of the brick house at Lesi Ukrainky street 4 (OpenStreetMap way 350138332).

Seen in c12-lesi-4/02 and 03 is its north-eastern corner, in 00 a piece of its northern side: a grey foot, a white
ground storey in courses .62 m high, a grey strip and a corner block that ends 3 m over the sills of number 4, a grey
pier above, a brown window in a grey border with a hood, a red metal roof with wide grey eaves, a plain pale side
with a black downpipe.
guess: everything south of the first window, the windows of the sides, the back, the ridge.
"""
from lesi_38_parts import Wall
from lesi_4_parts import CONCRETE, IRON, sash, sheet
from sight_kit import shade, walls
from shevchenka_35_parts import course

WAY = 350138332
PALE, GRAVEL, SIDE = 'plaster_worn__d9d6cc', 'plaster_worn__837c73', 'plaster_worn__c9c2b0'
BROWN, GLASS = 'wood_planks__6b4231', 'glass__3d4a50'
ROOF, FOOT, TOP = 'roof_metal_tile__9c3f35', -2.2, 6.15
INSET, FIRST = .4, 3.03                                     # the walls stand behind the corner blocks; their top
EAVES = [(-.02, 6.1), (.62, 6.12), (.66, 6.14), (.66, 6.26)]


def corners():
    """North-east, north-west, south-west, south-east."""
    ring = walls(WAY)
    pick = lambda x, z: max(ring, key=lambda p: p[0] * x + p[1] * z)
    return pick(1, -1), pick(-1, -1), pick(-1, 1), pick(1, 1)


def front(m, f):
    """The street front, the same from both ends; t is counted from the nearer corner."""
    end = f.length
    pane, middle = [(1.9, 3.4), (end - 3.4, end - 1.9)], (end / 2 - .85, end / 2 + .85)
    sheet(m, f, PALE, INSET, end - INSET, FOOT, FIRST, 0, [f.hole(*middle, .4, 2.1, GLASS, .22)])
    sheet(m, f, PALE, INSET, end - INSET, FIRST, TOP, 0, [f.hole(a, b, 3.62, 5.4, GLASS, .22) for a, b in pane])
    sash(m, f, *middle, .4, 2.1, -.21, mat=BROWN, glass=GLASS)
    for a, b in pane:
        sash(m, f, a, b, 3.62, 5.4, -.21, mat=BROWN, glass=GLASS)
        for s0, s1, low, high in ((a - .55, a - .25, 3.16, 5.75), (b + .25, b + .55, 3.16, 5.75),
                                  (a - .25, b + .25, 5.45, 5.75)):
            f.block(m, GRAVEL, s0, s1, low, high, -.05, .05)
        f.block(m, BROWN, a - .05, b + .05, 3.56, 3.642, -.1, .06)
    for s0, s1 in ((.55, .95), (end - .95, end - .55)):
        f.block(m, GRAVEL, s0, s1, -.5, TOP, -.05, .07)
    f.block(m, PALE, .95, end - .95, FIRST + .02, FIRST + .1, -.05, .05)
    for k in range(6) if m.full else ():
        low = -.47 + .585 * k
        split = ((.95, middle[0] - .12), (middle[1] + .12, end - .95))
        for s0, s1 in split if .1 < low + .3 < 2.2 else ((.95, end - .95),):
            f.block(m, PALE, s0, s1, low, low + .555, -.05, .035)


def blocks(m, f, s):
    """A corner block in white courses."""
    if not m.full:
        f.block(m, PALE, s, s + .55, -.5, FIRST, -.6, .08)
        return
    f.block(m, shade(PALE, .85), s + .02, s + .53, -.5, FIRST - .03, -.58, .06)
    for k in range(10):
        f.block(m, PALE, s, s + .55, -.47 + .35 * k, -.145 + .35 * k, -.6, .08)


def sides(m, f, places):
    """guess: pale plaster, white windows in two storeys, a thin belt."""
    end = f.length
    sheet(m, f, SIDE, 0, end, FOOT, FIRST, 0, [f.hole(s - .6, s + .6, .5, 1.9, GLASS, .2) for s in places])
    sheet(m, f, SIDE, 0, end, FIRST, TOP, 0, [f.hole(s - .6, s + .6, 3.7, 5.2, GLASS, .2) for s in places])
    for s in places:
        for low, high in ((.5, 1.9), (3.7, 5.2)):
            sash(m, f, s - .6, s + .6, low, high, -.19, glass=GLASS)
            f.block(m, PALE, s - .66, s + .66, low - .06, low + .022, -.1, .05)
    f.block(m, SIDE, 0, end, FIRST - .06, FIRST + .02, -.05, .025)


def roof(m, ring, y):
    """Four slopes over wide eaves."""
    ne, nw, sw, se = ring
    f = Wall(nw, sw, y)                                     # the short side to the yard; the ridge runs to the street
    wide, long = f.length, Wall(sw, se, y).length
    at = lambda u, v, h: f.p(v, h, -u)
    e, half = .7, wide / 2 + .7
    low, high = 6.26, 6.26 + half * .72
    a, b = at(half - e, wide / 2, high), at(long + e - half, wide / 2, high)
    p, q, r, s = at(-e, -e, low), at(-e, wide + e, low), at(long + e, wide + e, low), at(long + e, -e, low)
    for face in ([p, q, a], [q, r, b, a], [r, s, b], [s, p, a, b]):
        m.face(ROOF, face, (0, 1, 0))
    m.face(GRAVEL, [p, q, r, s], (0, -1, 0))


def kerb(m, f, grade):
    """The strip of concrete before the front, .08 m over the lawn all along the slope."""
    count = 5
    at = lambda k, o, lift=.08: (lambda c: (c[0], grade(*c) + lift, c[1]))(f.at(.2 + (f.length - .3) * k / count, o))
    for k in range(count):
        for face, out in (([at(k, .1), at(k, .75), at(k + 1, .75)], (0, 1, 0)),
                          ([at(k, .1), at(k + 1, .75), at(k + 1, .1)], (0, 1, 0)),
                          ([at(k, .75), at(k + 1, .75), at(k + 1, .75, -.4), at(k, .75, -.4)], f.f.out)):
            m.face(CONCRETE, face, out)
    for k, sign in ((0, -1), (count, 1)):
        m.face(CONCRETE, [at(k, .1), at(k, .75), at(k, .75, -.4), at(k, .1, -.4)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def neighbour(m, grade, y):
    ne, nw, sw, se = corners()
    east = Wall(se, ne, y)
    move = lambda c, along: (c[0] + east.f.d[0] * along, c[1] + east.f.d[1] * along)
    body = move(ne, -INSET), move(nw, -INSET), move(sw, INSET), move(se, INSET)
    north, west, south = Wall(body[0], body[1], y), Wall(body[1], body[2], y), Wall(body[2], body[3], y)
    front(m, east)
    for s in (0, east.length - .55):
        blocks(m, east, s)
    sides(m, north, (4.2, 8.4, 12.6))
    sides(m, south, (4.2, 8.4, 12.6))
    sides(m, west, (2.2, 5.6))
    for f, a, b in ((east, 0, east.length), (north, .6, north.length), (west, 0, west.length),
                    (south, 0, south.length - .6)):
        f.block(m, GRAVEL, a, b, FOOT, -.5, -.62 if f is east else -.1, .13 if f is east else .06)
    course(m, GRAVEL, list(reversed([body[k] for k in (3, 2, 1, 0)])), y, EAVES, closed=True)
    roof(m, body, y)
    if m.full:
        north.tube(m, IRON, [(2.3, 6.1, .6), (2.3, 5.75, .1), (2.3, grade(*north.at(2.3, .1)) - y, .1)], .09)
        kerb(m, east, grade)
    for f in (east, north, west, south):
        f.solid(m, 0, f.length, FOOT, 6)
