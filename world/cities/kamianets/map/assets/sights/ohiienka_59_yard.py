"""The yard sides of Ohiienka street 59 and the ground round it. No photograph shows the yard: bare brick, the same
storeys, plainer windows, a few balconies are a guess."""
from lesi_38_parts import Wall
from lesi_52_parts import plane
from ohiienka_59_balconies import balcony
from ohiienka_59_bays import leaf
from ohiienka_59_parts import (BRICK, FLOORS, FOOT, HIGH, SILLS, STONE, TOP, shade, slat, window)
from sight_kit import bush, flight, keep_clear, leaves, sprout

WARM = shade(BRICK, .97)
ASPHALT = 'floor_stone_plinth__7b7a76'
STYLES = (('solid', 'brown', 'white'), ('white', 'siding', 'old green'), ('iron', 'flat', 'solid'))


def side(m, f, step, balconies=(), n=0):
    """A plain brick wall: axes of windows about `step` apart, balconies on the axes numbered in `balconies`."""
    count = max(2, round(f.length / step) - (1 if f.length > 30 else 0))
    axes = [f.length * (k + .5) / count for k in range(count)]
    holes = []
    for k, s in enumerate(axes):
        for j, y in enumerate((1.15, *SILLS)):
            if k in balconies and j:
                continue
            holes.append(window(m, f, s, y, y + HIGH, 1.15, 0, (2, 0, 4, 1, 2, 0)[(3 * k + 2 * j + n) % 6], rich=False))
        if k in balconies:
            for floor, name in zip(FLOORS, STYLES[(k + n) % 3]):
                balcony(m, f, s - 1.35, s + 1.35, floor, 0, 1.0, name)
                if name in ('solid', 'iron'):               # an open one shows its door
                    holes.append(leaf(m, f, s, floor + .03, 2.2, .95, 0, k))
    plane(m, f, WARM, 0, f.length, FOOT, TOP + .1, 0, [h for h in holes if h])
    if m.full:
        f.block(m, STONE, 0, f.length, FOOT, .65, -.02, .06)
        slat(m, f, shade(WARM, .85), 0, f.length, 3.2, 3.32, 0, .06)


def yards(m, ring, y):
    """The walls from the south-eastern corner round the yard to the north-eastern one."""
    names = [((), 6.0), ((3, 8), 3.3), ((2, 9), 3.4), ((4, 8), 3.3), ((), 5.0)]
    for n, (a, b, (balconies, step)) in enumerate(zip(ring[5:], [*ring[6:], ring[0]], names)):
        side(m, Wall(a, b, y), step, balconies, n)


def apron(m, f, grade, a, b, wide=1.5):
    """Worn asphalt along the foot of a front."""
    if not m.full:
        return
    count = max(1, round((b - a) / 2.5))
    high = lambda s, o: (f.at(s, o)[0], grade(*f.at(s, o)) + .035, f.at(s, o)[1])
    for k in range(count):
        u, v = (a + (b - a) * q / count for q in (k, k + 1))
        rim = [wide + .25 * ((q * 7) % 5 - 2) / 2 for q in (k, k + 1)]
        ring = [high(u, .02), high(v, .02), high(v, rim[1]), high(u, rim[0])]
        m.face(ASPHALT, ring[:3], (0, 1, 0))
        m.face(ASPHALT, [ring[0], *ring[2:]], (0, 1, 0))
    keep_clear(m, grade, [f.at(s, o) for s, o in ((a, 0), (b, 0), (b, 5.0), (a, 5.0))])


def steps(m, f, s, sill, grade):
    """Concrete steps with two pale rails up to the shop door, a brown canopy on struts (photograph 01, left)."""
    foot, near = f.at(s, 2.6), f.at(s, 1.0)
    low = grade(*foot)
    f.block(m, STONE, s - .85, s + .85, low - f.y - .6, sill, .02, 1.0)
    if f.y + sill - low > .12:
        flight(m, STONE, foot, near, .85, low, f.y + sill, .15, grade)
    m.deck(.8, (*near, f.y + sill), (*f.at(s, .1), f.y + sill))
    for u in (s - .82, s + .82) if m.full else ():
        rail = 'metal_painted__c2b06a'
        a, b = f.p(u, low - f.y, 2.55), f.p(u, sill, .95)
        for p in (a, b):
            m.beam(rail, p, (p[0], p[1] + .95, p[2]), .05)
        for h in (.5, .95):
            m.beam(rail, (a[0], a[1] + h, a[2]), (b[0], b[1] + h, b[2]), .045)
    f.block(m, 'roof_tin__5b4038', s - 1.1, s + 3.4, 2.6, 2.7, .01, 1.15)
    for u in (s - 1.0, s + 1.1, s + 3.3) if m.full else ():
        m.beam('metal_painted__6e3a33', f.p(u, 2.05, .06), f.p(u, 2.58, 1.05), .04)


def green(m, f, grade):
    """The overgrown strip before the southern front (photograph 01, right): bushes and weeds."""
    for s, o, h in ((9.5, 3.6, 1.6), (13.0, 4.2, 1.5), (17.5, 3.4, 1.7), (24.0, 3.9, 1.8),
                    (28.5, 3.5, 1.5), (35.0, 3.8, 1.7)):
        bush(m, f.at(s, o), h)
    if not m.full:
        return
    for k in range(8):
        s, o = 5.5 + 5.1 * k, 1.9 + .35 * (k * 5 % 4)
        c = f.at(s, o)
        if k % 6 == 0:
            leaves(m, c, grade(*c) - .04, .42, .5)
        else:
            sprout(m, 'plain__5d7a3b', c, grade(*c) - .02, .3, .4, 6, k)


