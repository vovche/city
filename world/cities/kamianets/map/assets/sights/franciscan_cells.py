"""The cells on the street (way 82674998): a long half ruined house of rubble and brick, its gate, the low north arm.

Photograph 06: from the south end 37 m of two storeys with eleven narrow windows in brick, a string course,
rags of plaster, a brick eave, a roof of grey slate with tin dormers and a brick fire wall; then a gate house under
its own gable, then a lower blank wall. Photograph 14: the end of the arm in the court with a broken opening.
Guess: the court side of the street wing, the north wall. u runs south, v west (franciscan.GRID).
"""
from franciscan_kit import BRICK, LIFT, PLASTER, SLATE, STONE, WOOD, band, bare, chimney, cover, field, patch, plaster
from franciscan_ruins import broken_arm
from sight_kit import Hole

EAVE, LOW_EAVE, ARM_EAVE = 65.0, 62.4, 59.8
STREET, COURT, ARM = -31.48, -22.68, 9.55                  # v of the long walls, u of the south wall of the arm
GATE, END = (22.4, 28.9), 65.92                           # u of the gate house, of the south end
AXES = (4.6, 7.2, 9.7, 12.0, 16.9, 21.4, 24.1, 26.4, 28.6, 31.4, 34.5)     # windows from the gate, photograph 06
CUT, PITCH = 5.0, .42                                      # length of the ruined end of the arm, slope of its roof
BOARDS = 'wood_planks__9a8f72'
TIN = 'metal_painted__7e868a'


def cells(m, grid, grade):
    foot = lambda f: min(grade(*f.at(f.length * k / 8 - f.length / 2)) for k in range(9)) - 1.0
    street_wall(m, grid, foot)
    gate_house(m, grid, grade, foot)
    court_side(m, grid, foot)
    low_part(m, grid, foot)
    cover(m, grid, (GATE[0], STREET, END, COURT), EAVE, [(0, 0), (1, .62)], SLATE, .38)
    fire_wall(m, grid, 48.0)
    for u, v in ((41.8, -25.6), (52.5, -26.1), (33.6, -25.4)):
        chimney(m, grid, u, v, EAVE + 1.5, EAVE + 3.4)
    for u in (33.6, 42.0):
        tin_dormer(m, grid, u)


def street_wall(m, grid, foot):
    f = grid.frame((END, STREET), (GATE[1], STREET))
    at = lambda a: f.length / 2 - a                       # metres from the gate house
    upper = [(at(a), 60.75, .9, 2.35, 0) + ((None, PLASTER) if k in (1, 2) else ()) for k, a in enumerate(AXES)]
    lower = [(at(a), 57.0 if a < 20 else 57.5, .95, 2.05 if a < 20 else 1.6, 0) + ((BOARDS,) if k % 3 else ())
             for k, a in enumerate(AXES)]
    bare(m, f, STONE, foot(f), EAVE, upper + lower)
    band(m, f, PLASTER, 59.95, 60.12, .1)
    band(m, f, BRICK, EAVE - .95, EAVE - .62, .1)
    band(m, f, BRICK, EAVE - .62, EAVE - .28, .22)
    # from .. to in metres from the gate house, as the plaster hangs in photograph 06
    for k, (a, b) in enumerate(((5.7, 11.3), (13.2, 15.9), (19.6, 25.3), (27.3, 30.6), (32.4, 36.6))):
        field(m, f, at(b), at(a), 60.14, EAVE - .97, upper, 5 + k)
    for k, (a, b) in enumerate(((.5, 3.7), (8.3, 14.6), (18.2, 25.6), (27.2, 32.6), (33.4, 36.8))):
        field(m, f, at(b), at(a), 56.2, 59.93, lower, 25 + k)
    if m.full:                                            # an iron bar over a window, boards in another
        m.beam('metal_painted__6b4030', f.p(at(21.0), 63.3, .1), f.p(at(16.6), 63.3, .1), .14)
        for a in AXES[1:3]:                               # a little hood on the pair in plaster
            f.block(m, PLASTER, at(a) - .72, at(a) + .72, 63.42, 63.56, -.05, .16)
        f.block(m, 'wood_planks__6b6257', at(4.6) - .42, at(4.6) + .42, 61.9, 63.0, -.3, -.24)
    south = grid.frame((END, COURT), (END, STREET))
    holes = [(s, 60.75, .9, 2.2, .12) for s in (-2.2, 1.9)]
    bare(m, south, STONE, foot(south), EAVE, holes)
    band(m, south, BRICK, EAVE - .95, EAVE - .28, .16)
    plaster(m, south, 57.5, EAVE - .9, holes, 3, .9)


def gate_house(m, grid, grade, foot):
    """A round-headed carriage gate between pilasters, a little window over it, a gable of bare stone to the
    street; the front below it is smooth plaster that has come off in places (photograph 06)."""
    u0, u1 = GATE
    f = grid.frame((u1, STREET - .35), (u0, STREET - .35))
    ground, half, eave, peak = grade(*f.at(0)), f.length / 2, 63.6, 65.9
    low = foot(f)
    f.wall(m, PLASTER, -half, half, low, eave, 0, [Hole(0, ground - .05, 3.0, 4.75, 1.4, deep=1.6, trim=PLASTER),
                                                   Hole(0, 61.35, .85, .85, back=WOOD, deep=.25, trim=PLASTER)])
    f.shape(m, STONE, [(-half, eave), (half, eave), (0, peak)], 0, .5)
    for e in (-1, 1):
        s = e * (half - .55)
        f.block(m, PLASTER, s - .5, s + .5, low, 62.6, -.05, .16)
        f.block(m, PLASTER, s - .6, s + .6, 62.6, 62.85, -.05, .28)
        f.block(m, STONE, s - .5, s + .5, 62.85, eave - .25, -.05, .18)
        f.block(m, PLASTER, s - .66, s + .66, eave - .25, eave, -.05, .34)
        f.block(m, STONE, *sorted((e * half, e * (half - .03))), low, eave, -.7, -.01)
        m.beam(WOOD, f.p(e * (half + .35), eave - .12, .12), f.p(0, peak + .12, .12), .5, .1)
        # slopes of the little roof run back into the long one
        for mat, h, up in ((SLATE, 0, 1), (WOOD, -.02, -1)):
            low_edge = [f.p(e * (half + .35), eave - .06 + h, o) for o in (.4, -5)]
            ridge = [f.p(0, peak + .2 + h, o) for o in (-5, .4)]
            m.face(mat, low_edge + ridge, (f.d[0] * e * up, 2 * up, f.d[1] * e * up))
    side = grid.frame((u0, STREET - .35), (u0, COURT))    # over the lower part of the wing
    side.wall(m, STONE, -side.length / 2, side.length / 2, LOW_EAVE - 1, EAVE)
    if m.full:                                            # stone laid bare, then the shut lower half of the gate
        for k, (s, h, w, tall, mat) in enumerate((
                (1.25, 62.2, 1.1, 1.7, STONE), (-1.4, 63.1, 1.3, .7, STONE), (-1.75, 60.2, .7, 1.2, STONE),
                (1.85, 57.6, .5, 1.5, BRICK), (-1.9, 56.6, .45, 1.1, STONE), (.95, 63.2, .8, .5, BRICK))):
            patch(m, f, mat, s, h, w, tall, 90 + k, .02)
        f.block(m, 'wood_planks__8d8576', -1.48, 1.48, ground + .05, ground + 2.3, -.9, -.8)
        for s in (-.75, 0, .75):
            f.block(m, 'wood_planks__7b7467', s - .03, s + .03, ground + .05, ground + 2.3, -.8, -.77)
    m.solid(f.a, f.b, .6, low, eave)


def court_side(m, grid, foot):
    f = grid.frame((ARM, COURT), (END, COURT))
    at = lambda u: u - (ARM + END) / 2
    places = [30.5 + 4.2 * k for k in range(9)]
    upper = [(at(u), 60.8, .95, 2.0, .12) for u in places]
    lower = [(at(u), 56.4, 1.0, 1.9, .3) + ((BOARDS,) if k % 2 else ()) for k, u in enumerate(places)]
    low = foot(f)
    part = grid.frame((GATE[0], COURT), (END, COURT))
    move = at((GATE[0] + END) / 2)
    shift = lambda rows: [(h[0] - move, *h[1:]) for h in rows]
    bare(m, part, STONE, low, EAVE, shift(upper + lower))
    band(m, part, BRICK, EAVE - .95, EAVE - .28, .16)
    plaster(m, part, 60.2, EAVE - .8, shift(upper), 21, .5)
    north = grid.frame((ARM, COURT), (GATE[0], COURT))
    holes = [(-3.0, 57.2, 1.0, 1.8, .2), (2.2, 57.2, 1.0, 1.8, .2, BOARDS)]
    bare(m, north, STONE, low, LOW_EAVE, holes)
    band(m, north, BRICK, LOW_EAVE - .6, LOW_EAVE - .22, .14)
    plaster(m, north, 56.0, LOW_EAVE - .6, holes, 13, .6)


def low_part(m, grid, foot):
    """The corner of the wing and the arm that closes the court on the north."""
    street = grid.frame((GATE[0], STREET), (0, STREET))
    blocked = [(s, 58.2, 1.0, 1.7, 0, 'limestone_slab__a29c8f') for s in (-5.2, 1.0, 7.4)]
    bare(m, street, STONE, foot(street), LOW_EAVE, blocked, None)
    band(m, street, STONE, LOW_EAVE - .65, LOW_EAVE - .42, .1)
    band(m, street, STONE, LOW_EAVE - .42, LOW_EAVE - .22, .2)
    plaster(m, street, 55.8, LOW_EAVE - .7, blocked, 31, .95)
    north = grid.frame((0, STREET), (0, COURT))
    bare(m, north, STONE, foot(north), LOW_EAVE)
    plaster(m, north, 56, LOW_EAVE - .6, [(0, 0, .5)], 2, .9)
    cover(m, grid, (0, STREET, GATE[0], COURT), LOW_EAVE, [(0, 0), (1, .5)], SLATE, .3, (2,))
    step = grid.frame((0, COURT), (ARM, COURT))           # rises over the roof of the arm
    step.wall(m, STONE, -step.length / 2, step.length / 2, ARM_EAVE - 1, LOW_EAVE)
    outer = grid.frame((0, COURT), (0, 0))
    holes = [(s, 55.6, .9, 1.5, .2) for s in (-6.5, .5, 7.0)]
    bare(m, outer, STONE, foot(outer), ARM_EAVE, holes)
    plaster(m, outer, 53, ARM_EAVE - .5, holes, 41, .5)
    inner = grid.frame((ARM, 0), (ARM, COURT))
    whole = grid.frame((ARM, -CUT), (ARM, COURT))
    move = CUT / 2
    bare(m, whole, STONE, foot(inner), ARM_EAVE, [(-1.0 - move, 54.6, 1.0, 2.2, .2), (5.8 - move, 55.2, 1.0, 2.2, .2, BOARDS)])
    for f in (outer, whole):
        band(m, f, BRICK, ARM_EAVE - .5, ARM_EAVE - .2, .1)
    cover(m, grid, (0, COURT, ARM, -CUT), ARM_EAVE, [(0, 0), (1, PITCH)], SLATE, .3, (1, 3))
    broken_arm(m, grid, ARM, CUT, ARM_EAVE + LIFT, PITCH, foot(inner))


def fire_wall(m, grid, u):
    """A brick wall across the roof, a hand higher than the slate."""
    mid = (STREET + COURT) / 2
    top = EAVE + .62 * (COURT - STREET) / 2 + .2
    for v in (STREET - .2, COURT + .2):
        a, b = grid.at(u, v), grid.at(u, mid)
        m.beam(BRICK, (a[0], EAVE + .02, a[1]), (b[0], top, b[1]), .45, .5)


def tin_dormer(m, grid, u):
    """A hatch under a flat tin lid; its slope is less steep than the roof."""
    front = STREET + 1.6
    f = grid.frame((u + .75, front), (u - .75, front))
    y0, y1 = EAVE + .8, EAVE + 1.95
    f.block(m, TIN, -.75, .75, y0, y1, -1.7, 0)
    f.block(m, TIN, -.95, .95, y1, y1 + .08, -1.95, .3)
    f.wall(m, 'plain__15130f', -.6, .6, y0 + .35, y1 - .1, .03)
