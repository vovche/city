"""The low house against the north end of the gymnasium and the stone stair beside it (photograph gymnasium/04).

A gable with a rhombic hole, five narrow openings, corrugated slate, a lean-to on its west side with a door and a
bricked-up window. OpenStreetMap way 800123177 stands 4 m off the school; on the photograph the house touches it and its
gable is that much nearer, so the mapped rectangle is moved up to the wall. guess: its east side.
"""
from sight_kit import UP, Frame, Hole, flight, walls

WAY, SHIFT = 800123177, 4.2
PLASTER, SLATE = 'plaster_worn__cfc2a2', 'roof_slate__5b5f63'
STONE, STEP = 'stone_rubble__9a9282', 'stone_rubble__a39b8a'
DOOR, SASH, DARK = 'wood_planks__a08a5c', 'wood_raw__5a3a30', 'plain__1b1917'


def stair(m, grade, f, y):
    """Rough stone steps along the wall up to the door of the sixth axis."""
    s = 2 + 2.85 * 5 - f.length / 2
    foot, top = f.at(s + 3.3, .85), y + 1.33
    low = grade(*foot)
    f.block(m, STONE, s - .75, s + .8, low - 1, top, .06, 1.6)
    m.deck(.7, (*f.at(s - .6, .85), top), (*f.at(s + .8, .85), top))
    flight(m, STEP, foot, f.at(s + .8, .85), .75, low, top, .2, grade)


def annex(m, grade, school):
    west, east = sorted(sorted(walls(WAY), key=lambda q: q[1])[:2])
    f = Frame(east, west)                                        # the gable to the north, seen from outside
    f = Frame(f.at(-f.length / 2, -SHIFT), f.at(f.length / 2, -SHIFT))
    h = f.length / 2
    y = grade(*f.at(-h * .5, 1))
    deep = reach(f, school, 0)
    walls_of(m, grade, f, h, y, [reach(f, school, s) for s in (-h, h)])
    top, eave = y + 5.7, y + 3.1
    for k in (-1, 1):
        both_sides(m, [f.p(k * (h + .35), eave - .1, .35), f.p(k * (h + .35), eave - .1, -reach(f, school, k * h) + .02),
                       f.p(0, top, -deep + .02), f.p(0, top, .35)])
        m.face(SASH, [f.p(k * (h + .35), eave - .16, .35), f.p(k * (h + .35), eave - .1, .35), f.p(0, top, .35),
                      f.p(0, top - .16, .35)], f.out)
    lean_to(m, grade, f, h, y, school)


def both_sides(m, slope):
    """A roof slope that is seen from under its eaves too."""
    m.face(SLATE, slope, UP)
    m.face(SLATE, [(x, y - .05, z) for x, y, z in slope], (0, -1, 0))


def reach(f, school, s):
    """Metres from the gable line back to the wall of the school."""
    x, z = f.at(s)
    d = (x - school.a[0]) * school.n[0] + (z - school.a[1]) * school.n[1]
    return d / (f.n[0] * school.n[0] + f.n[1] * school.n[1])


def walls_of(m, grade, f, h, y, depth):
    low = min(grade(*f.at(s, o)) for s in (-h, h) for o in (0, -7)) - 1
    holes = [Hole(s, y + .85, .7, 1.45, back=SASH if s < 1 else 'glass__2b3338', deep=.14) for s in (-4.6, -3.1, -1.4, 1.6, 3.2)]
    f.wall(m, PLASTER, -h, h, low, y + 3.1, 0, holes)
    f.shape(m, PLASTER, [(-h, y + 3.1), (h, y + 3.1), (0, y + 5.62)], 0)
    f.shape(m, DARK, [(0, y + 4.0), (.24, y + 4.35), (0, y + 4.7), (-.24, y + 4.35)], .03)
    for s, k, deep in ((-h, -1, depth[0]), (h, 1, depth[1])):
        side = Frame(f.at(s, -deep + .02), f.at(s)) if k < 0 else Frame(f.at(s), f.at(s, -deep + .02))
        side.wall(m, PLASTER, -side.length / 2, side.length / 2, low, y + 3.08)
        m.solid(side.at(-side.length / 2, -.25), side.at(side.length / 2, -.25), .25, low, y + 3.1)
    m.solid(f.at(-h, -.25), f.at(h, -.25), .25, low, y + 5)


def lean_to(m, grade, f, h, y, school):
    """The shed along the west wall."""
    wide, near, far = 2.1, -.5, -reach(f, school, h + 2.1) + .4
    low = min(grade(*f.at(h + wide, o)) for o in (near, far)) - 1
    side = Frame(f.at(h + wide, near), f.at(h + wide, far))
    half, eave = side.length / 2, y + 2.0
    side.wall(m, PLASTER, -half, half, low, eave, 0,
              [Hole(-half + .9, low + 1, .9, eave - low - 1.1, back=DOOR, deep=.1),
               Hole(half - 2.2, y + .5, 1.2, .8, back='brick_old__97604a', deep=.06)])
    for o, sign in ((near, 1), (far, -1)):
        m.face(PLASTER, [f.p(h, low, o), f.p(h + wide, low, o), f.p(h + wide, eave, o), f.p(h, eave + .72, o)],
               tuple(k * sign for k in f.out))
    both_sides(m, [f.p(h + .02, eave + .82, near + .2), f.p(h + wide + .3, eave, near + .2),
                   f.p(h + wide + .3, eave, far - .15), f.p(h + .02, eave + .82, far - .15)])
    m.solid(side.at(-half, -.25), side.at(half, -.25), .25, low, eave)
    m.solid(f.at(h, near - .2), f.at(h + wide, near - .2), .2, low, eave)
    m.solid(f.at(h, far + .2), f.at(h + wide, far + .2), .2, low, eave)
