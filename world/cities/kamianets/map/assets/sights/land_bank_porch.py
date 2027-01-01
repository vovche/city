"""The pillared veranda of the former State bank on the promenade side and the canopy over its street entrance.

Photographs a-kor-1/00, 02, 03, 05, 07: three square pillars in front, balustrades between them, the northern bay open to a
landing with a rail of wrought iron and stairs that go down along the front. guess: the lower end of the stairs, the steps
under the canopy (hidden by shrubs), its door.
"""
from boys_gymnasium_kit import band, tube
from commercial_bank_parts import Side
from land_bank_parts import EDGE, FOOT, IRON, PIPE, WHITE, YELLOW
from sight_kit import DOWN, UP, Frame, balustrade, flight

OUT, SOUTH, NORTH = -3.27, -.67, -7.86                    # its front and its two ends
PILLARS, HALF = (-1.14, -4.19, -7.39), .47
UNDER, SOFFIT, ROOF = 3.8, 4.12, 4.68
STONE, STEP = 'floor_stone_plinth__b5afa3', 'stone_plinth__8f8a80'


def pillar(m, x0, x1, z0, z1):
    """A yellow pillar with white edges, base and capital."""
    c, half = ((x0 + x1) / 2, (z0 + z1) / 2), ((x1 - x0) / 2, (z1 - z0) / 2)
    m.box(YELLOW, c, (1, 0), *half, .0, UNDER)
    rows = ((0, .12, .04), (UNDER - .02, UNDER + .08, .05), (UNDER + .08, UNDER + .2, .1), (UNDER + .2, SOFFIT, .16))
    for y0, y1, o in rows if m.full else rows[-1:]:
        m.box(WHITE, c, (1, 0), half[0] + o, half[1] + o, y0, y1, bottom=True)
    if m.full:                                            # white lines down the edges
        for k in (-1, 1):
            for j in (-1, 1):
                m.box(WHITE, (c[0] + k * half[0], c[1] + j * half[1]), (1, 0), .022, .022, .1, UNDER)


def porch(m, low):
    """Foot, floor, pillars, balustrades, beam, cornice and roof."""
    c, half = (OUT / 2, (SOUTH + NORTH) / 2), (-OUT / 2, (SOUTH - NORTH) / 2)
    m.box(FOOT, c, (1, 0), half[0] + .04, half[1] + .04, low, -.05)
    m.box(WHITE, c, (1, 0), half[0] + .07, half[1] + .07, -.08, .03, top=STONE)
    m.deck(1.5, (OUT / 2, SOUTH - .1, .03), (OUT / 2, NORTH + .1, .03))
    for z in PILLARS:
        pillar(m, OUT, OUT + .77, z - HALF, z + HALF)
        m.solid((OUT + .4, z - HALF), (OUT + .4, z + HALF), .38, low, SOFFIT)
    for z in PILLARS:                                    # flat ones on the wall
        pillar(m, -.24, .1, z - HALF + .05, z + HALF - .05)
    for a, b in (((OUT + .38, PILLARS[1] + HALF), (OUT + .38, PILLARS[0] - HALF)),
                 ((OUT + .77, SOUTH - .25), (-.24, SOUTH - .25)), ((-.24, NORTH + .25), (OUT + .77, NORTH + .25))):
        balustrade(m, WHITE, a, b, .04, .92, post=9, ends=False)
        m.solid(a, b, .15, low, .95)
    ring = [(OUT, NORTH), (OUT, SOUTH), (.1, SOUTH), (.1, NORTH)]
    for a, b in ((0, 1), (1, 2), (3, 0)):
        Frame(ring[a], ring[b]).wall(m, YELLOW, -Frame(ring[a], ring[b]).length / 2, Frame(ring[a], ring[b]).length / 2,
                                     SOFFIT, ROOF - .1)
    m.lid('plaster_worn__d9d6cd', ring, SOFFIT + .015, DOWN)
    profile = [(0, 4.42), (.08, 4.44), (.12, 4.52), (.34, 4.58), (.4, 4.68), (0, 4.72)]
    band(m, WHITE, ring, profile if m.full else [profile[0], profile[-2], profile[-1]], gaps=(2,))
    band(m, EDGE, ring, [(.38, 4.685), (.44, 4.69), (.44, 4.73), (.3, 4.74)], gaps=(2,))
    a, b, c, d = (OUT - .42, NORTH - .42), (OUT - .42, SOUTH + .42), (.02, SOUTH + .42), (.02, NORTH - .42)
    m.face('roof_tin__6f7373', [(a[0], 4.735, a[1]), (b[0], 4.735, b[1]), (c[0], 5.02, c[1]), (d[0], 5.02, d[1])], UP)
    for (x, z), k in ((c, 1), (d, -1)):
        m.face(WHITE, [(OUT - .42, 4.735, z), (x, 4.735, z), (x, 5.02, z)], (0, 0, k))
    tube(m, PIPE, [(OUT - .1, -1.55, SOUTH + .1), (OUT - .1, 4.1, SOUTH + .1), (OUT - .42, 4.5, SOUTH + .42),
                   (OUT - .42, 4.75, SOUTH + .42)])
    stairs(m, low)


def stairs(m, low):
    """The landing before the open bay, the steps down to the south, the iron rail."""
    x0, x1, z0, z1, foot = OUT - 1.4, OUT - .05, NORTH + .1, -6.0, -2.72
    m.box(FOOT, ((x0 + x1) / 2, (z0 + z1) / 2), (0, 1), (z1 - z0) / 2, (x1 - x0) / 2, low, -.03, top=STONE)
    m.deck(.65, ((x0 + x1) / 2, z0 + .05, -.02), ((x0 + x1) / 2, z1, -.02))
    m.deck(.5, (OUT + .9, (PILLARS[1] + PILLARS[2]) / 2, .0), (x1 - .4, (PILLARS[1] + PILLARS[2]) / 2, -.02))
    flight(m, STEP, ((x0 + x1) / 2, foot), ((x0 + x1) / 2, z1 - .01), (x1 - x0) / 2, -1.72, -.04, .17)
    rail(m, [(x1, z0 + .06, -.03, -.03), (x0 + .06, z0 + .06, -.03, -.03), (x0 + .06, z1, -.03, -.03),
             (x0 + .06, foot + .1, -.03, -1.65)])
    m.solid((x0 + .06, z0), (x0 + .06, foot), .06, low, .9)
    m.solid((x0, z0 + .06), (x1, z0 + .06), .06, low, .9)


def rail(m, points):
    """A wrought rail through (x, z, foot at its start, foot at its end): bars and rings between them."""
    for (x0, z0, _, _), (x1, z1, y0, y1) in zip(points, points[1:]):
        f = Side((x0, z0), (x1, z1))
        n = f.length
        at = lambda s, h: (*f.at(s)[:1], y0 + (y1 - y0) * s / n + h, f.at(s)[1])
        for h in (.92, .74, .08) if m.full else (.92, .4):
            m.beam(IRON, at(0, h), at(n, h), .035)
        count = max(1, round(n / (.16 if m.full else .8)))
        for k in range(count + 1):
            s = n * k / count
            m.beam(IRON, at(s, -.05), at(s, .92), .04 if k % 6 == 0 else .018)


def canopy(m, ground):
    """The gabled canopy over the entrance of the bank in the east wing and the steps to it."""
    f, s, half = Side((0, 0), (37.23, 0)), 34.92, 1.35
    tin, y, top, out = 'roof_tin__4f4e4d', 2.98, 3.78, 1.35
    for k in (-1, 1):
        a, b, c, d = (f.p(s + k * (half + .15), y, 0), f.p(s, top + .06, 0), f.p(s, top + .06, out + .12),
                      f.p(s + k * (half + .15), y, out + .12))
        m.face(tin, [a, b, c, d], (k, 1.4, 0))
        m.face('plaster_worn__d9d6cd', [(p[0], p[1] - .05, p[2]) for p in (a, b, c, d)], (-k, -1.4, 0))
        m.face(tin, [d, c, (c[0], c[1] - .05, c[2]), (d[0], d[1] - .05, d[2])], f.out)
        m.face(tin, [a, d, (d[0], d[1] - .05, d[2]), (a[0], a[1] - .05, a[2])], (k * f.d[0], 0, k * f.d[1]))
        m.beam(IRON, f.p(s + k * (half - .1), y - .9, .04), f.p(s + k * (half - .1), y - .1, out - .15), .06)
    f.shape(m, YELLOW, [(s - half, y + .02), (s + half, y + .02), (s, top - .04)], out, .08)
    f.block(m, WHITE, s - half - .05, s + half + .05, y - .16, y + .02, 0, out + .05)
    low = min(ground(s + u, z) for u in (-1, 1) for z in (.5, 1.6, 3.4))
    m.box(STEP, (s, .85), (1, 0), 1.2, .8, low - .6, -.02, top=STONE)
    m.deck(1.2, (s, .1, -.02), (s, 1.65, -.02))
    run = 1.66 + max(.35, -.02 - low) * 1.9
    flight(m, STEP, (s, run), (s, 1.66), 1.2, low + .02, -.02, .16)
    for k in (-1, 1) if m.full else ():
        x = s + k * 1.12
        m.beam(IRON, (x, .85, .25), (x, .85, 1.6), .04)
        m.beam(IRON, (x, .85, 1.6), (x, low + .87, run), .04)
        for z, y0 in ((.3, -.02), (1.6, -.02), (run - .1, low + .1)):
            m.beam(IRON, (x, y0 - .05, z), (x, y0 + .86, z), .035)
