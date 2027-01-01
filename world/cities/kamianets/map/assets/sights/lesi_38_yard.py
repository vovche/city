"""The ground round Lesi Ukrainky 38: the low wall with a mesh fence and a green gate, the steps of the side door, plants."""
from lesi_38_parts import FRAME, IRON, sheet
from sight_kit import bush, shade, sprout

GREEN, CONCRETE, STONE = 'metal_painted__14533d', 'stone_plinth__84857f', 'stone_plinth__8f8c84'
RAIL, PALE = 'metal_painted__1f7a62', 'stone_plinth__bdbcb4'


def yard(m, front, north, grade, door):
    fence(m, front, grade)
    side_door(m, north, grade, door)
    ramp(m, front, grade)
    if m.full:
        plants(m, front, north, grade)


def fence(m, f, grade):
    """In line with the street front: a sheet-iron gate at the corner of the house, then a concrete wall with a mesh."""
    o, top = -.12, .17
    ground = lambda s: grade(*f.at(s, o)) - f.y
    f.block(m, GREEN, -1.36, -.2, ground(-.8) + .08, 1.1, o - .02, o + .02)
    for s in (-1.42, -.15):
        f.block(m, GREEN, s - .035, s + .035, ground(s) - .4, 1.16, o - .035, o + .035)
    f.solid(m, -1.45, -.1, -1, 1.2, o, .06)
    f.block(m, CONCRETE, -7.6, -1.46, ground(-4) - 1.0, top, o - .14, o + .14)
    f.solid(m, -7.6, -1.46, -1, 1.1, o, .14)
    if not m.full:
        return
    for k in range(8):                                      # the ribs of the sheet
        s = -1.3 + .15 * k
        f.block(m, shade(GREEN, .85), s - .015, s + .015, ground(-.8) + .1, 1.08, o - .035, o + .035)
    for s in (-7.5, -4.95, -2.45):
        f.block(m, GREEN, s - .025, s + .025, top - .05, 1.12, o - .025, o + .025)
    for y in (.3, .55, .8, 1.05):
        f.tube(m, GREEN, [(-7.5, y, o), (-1.42, y, o)], .012)
    for k in range(31):
        f.tube(m, GREEN, [(-7.45 + .2 * k, top, o), (-7.45 + .2 * k, 1.08, o)], .008)


def side_door(m, f, grade, c):
    """guess: two panelled leaves under a light, two stone steps."""
    ground = grade(*f.at(c, .6)) - f.y
    f.block(m, STONE, c - .9, c + .9, ground - .6, -1.0, -.1, .7)
    f.block(m, STONE, c - .9, c + .9, ground - .6, (ground - 1.0) / 2, .7, 1.05)
    if not m.full:
        f.block(m, FRAME, c - .6, c + .6, -1.0, 2.35, -.05, .05)
        return
    f.block(m, shade(FRAME, .8), c - .02, c + .02, -1.0, 1.65, -.24, -.17)
    f.block(m, shade(FRAME, .8), c - .6, c + .6, 1.65, 1.75, -.24, -.16)
    f.block(m, 'glass__2c353a', c - .5, c + .5, 1.82, 2.27, -.24, -.215)
    for k in (-1, 1):
        for y0, y1 in ((-.85, -.35), (-.2, .3), (.45, 1.52)):
            f.block(m, shade(FRAME, 1.12), c + k * .31 - .19, c + k * .31 + .19, y0, y1, -.24, -.2)
    f.block(m, IRON, c + .06, c + .09, .15, .4, -.2, -.14)


def plants(m, front, north, grade):
    """Day lilies by the steps of the veranda (photograph 03), a tall hedge along the north side (photograph 01)."""
    for k in range(9):
        c = front.at(-4.35 - .22 * (k % 3), -5.25 - .16 * k * (.5 if k < 5 else .35))
        sprout(m, ('plain__5c8a35', 'plain__4c7a2f')[k % 2], c, grade(*c) - .03, .42, .55, 7, k)
    for k, s in enumerate((1.5, 2.4, 3.3, 4.2, 5.1, 6.0, 6.9, 7.8, 8.7, 9.6, 10.5, 14.2, 15.1, 16.0)):
        bush(m, north.at(s, 2.1 + .12 * (k % 2)), 2.3 + .1 * (k * 2 % 3))


def ramp(m, f, grade):
    """A pale concrete slope behind the mesh with a green handrail falling towards the gate (photograph 00).

    guess: how far behind the fence it lies, its left end."""
    near, far, s0, s1 = -.6, -1.7, -3.1, -1.0
    ground = lambda s, o: grade(*f.at(s, o)) - f.y
    top = lambda s: .1 + (ground(s1, -1.1) + .03 - .1) * max(0, s + 2.4) / (s1 + 2.4)
    for a, b in ((s0, -2.4), (-2.4, s1)):
        q = [f.p(s, top(s), o) for s, o in ((a, near), (b, near), (b, far), (a, far))]
        sheet(m, PALE, q, .6)
    middle = (near + far) / 2
    m.deck(.5, *((*f.at(s, middle), f.y + top(s)) for s in (s0, -2.4, s1)))
    if not m.full:
        return
    rail = lambda s, up: (s, .97 - .45 * (s + 2.35) + up, near - .08)
    for up in (0, -.17):
        f.tube(m, RAIL, [rail(-2.35, up), rail(-1.05, up)], .04)
    for k in range(5):
        s = -2.3 + .3 * k
        f.tube(m, RAIL, [(s, top(s) - .05, near - .08), rail(s, 0)], .03)
    f.solid(m, -2.4, -1.0, -.6, 1.0, near - .08, .05)
