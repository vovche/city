"""The apartment house on Danyla Halytskoho street 2 and the stone gateway beside it. State of May 2015.

Both photographs (a-dan-2/00 and 01) are taken from the street, that is from the north. In 01 the pink house of
three storeys stands left of the arch, so east of it; in 00 its sunlit side, left of the street front, looks east.
The house is therefore the outline 346848761. The outline 346848757, which carries the address in the map, is the
yellow neighbour of two storeys right of the arch: it stays a building of the map. It is only the key of this model
(Sight.way); `replaces` names the pink house.

Two cameras were fitted to the photographs together, scaled by storeys of 3 m: corner strips .7 m, bays 2.23 m
between them, windows 1.15 m, courses .243 m, a gateway 4 m wide with an opening of 2.55 m. The map leaves a gap of
only 2.92 m, so the western wall of the house stands 1.08 m further east than mapped; the other walls stand on the
outline.
guess: the six windows in the middle of the front and its second floor east, the yard sides and their doors, the
southern end, the roof, the back of the gateway. Left out: the animal painted on the eastern wall, signs, plates,
washing, wires.
Outlines © OpenStreetMap contributors, ODbL.
"""
from dovha_17_parts import ivy
from halytskoho_2_balconies import glazed, iron
from halytskoho_2_gate import WIDE, gate
from halytskoho_2_parts import (BARE, BROWN, CORNICE, DAMP, EAVE, EDGE, FOOT, OCHRE, PINK, PLASTIC, PLINTH, STEP,
                                YELLOW, damp, door, hood, opening, patch, pipe, plane, roof, strip, wave, window)
from lesi_38_parts import Wall
from shevchenka_17_kit import floor
from shevchenka_35_parts import course
from sight_kit import Sight, keep_clear, outline, shade

KEY, HOUSE = 346848757, 346848761                           # the neighbour (never drawn here), the pink house
Y = 78.2                                                    # zero of the heights: the sills of the ground floor
STOREYS = (0, 3, 6)
BAY = .72, 2.95, 3.63                                       # from a corner: strip, bay, strip
WINDOWS = ((BROWN,) * 3, (BROWN, PLASTIC, BROWN), (PLASTIC, BROWN, BROWN), (BROWN, BROWN, PLASTIC),
           (BROWN, PLASTIC, PLASTIC), (PLASTIC, YELLOW, PLASTIC))   # of the front from the east; the ends are seen
KEY_YARD = 538.31, -468.4                                   # the wall of the neighbour at the end of the paving
ASPHALT = 'floor_stone_plinth__7c7b79'
BRICKS = 11, (.62, .72, .66, .72, .58, .7, .64, .54, .6, .5, .42, .46, .3, .36, .2)     # photograph 01
# The eastern wall in 00: (metres from the northern corner, height). Paint and plaster that are gone; the grey foot.
LOST = ((OCHRE, 0, .022, [(-.03, 8.0), (-.03, 2.6), (.3, 2.86), (.47, 3.09), (.61, 3.81), (1.1, 3.73), (1.31, 4.42),
                          (1.2, 5.2), (1.3, 8.0)]),
        (BARE, 0, .044, [(.7, 8.0), (.74, 4.76), (1.31, 4.64), (2.23, 4.56), (3.05, 4.63), (3.65, 4.28), (4.11, 4.14),
                         (4.77, 4.45), (5.19, 4.76), (5.24, 5.59), (5.4, 6.6), (5.1, 8.0)]),
        (OCHRE, 0, .022, [(8.1, 3.4), (7.2, 3.2), (7.1, 2.86), (5.9, 2.86), (5.45, 2.77), (4.46, 1.95), (5.04, 1.78),
                          (5.9, 1.84), (7.1, 2.3), (8.1, 2.6)]),
        (BARE, STEP, .022, [(14.79, 5.16), (15.73, 4.95), (16.51, 4.42), (16.69, 3.86), (14.62, 3.69)]),
        (OCHRE, STEP, .022, [(16.87, 2.86), (15.1, 2.72), (12.77, 2.62), (10.9, 2.4), (10.95, 1.95), (12.76, 2.15),
                             (16.45, 2.55)]))
WET = ([(8.21, 2.12), (7.3, 2.0), (7.08, 1.2), (7.08, -.08), (5.84, -.08), (5.84, .75), (5.43, 1.14), (5.04, 1.5),
        (4.09, 1.45), (3.3, 1.1), (2.54, .79), (1.7, 1.1), (1.03, 1.36), (-.04, 1.45)],
       [(20.6, .2), (18.54, .3), (18.54, -.08), (17.26, -.08), (17.26, .75), (16.0, .55), (14.48, .45), (14.48, -.08),
        (13.22, -.08), (13.22, .3), (11.4, .12), (10.04, .5), (10.04, -.08), (8.76, -.08), (8.76, .5), (8.21, .65)])


def front(m, f):
    """The street front, its left end is the eastern corner: a bay between grey strips at both ends."""
    end = f.length
    middle = [5.05 + (end - 10.1) * k / 5 for k in range(6)]
    holes = []
    for k, y in enumerate(STOREYS):
        for j, s in enumerate(middle):
            holes.append(window(m, f, s, y, WINDOWS[j][k]))
        for s in (1.78, end - 1.88):
            west = s > 5
            if k:
                holes.append(opening(m, f, s, y - .7, BROWN))
            else:
                holes.append(window(m, f, s, y, PLASTIC if west else BROWN))
    plane(m, f, PINK, 0, end, FOOT, CORNICE[0][1] + .02, holes)
    for a, b in ((0, BAY[0]), (BAY[1], BAY[2]), (end - BAY[2], end - BAY[1])):
        strip(m, f, a, b)
    strip(m, f, end - BAY[0], end, BRICKS)
    west = end - BAY[0]
    f.shape(m, PLINTH, [(BAY[1] - .02, FOOT), (west - .01, FOOT), (west - .01, -.82), (end - BAY[2], -.82),
                        (BAY[1] - .02, -.55)], .08, .1)
    damp(m, f, [(BAY[0] - .02, -.2), (1.2, -.52), (1.9, -.58), (2.35, -.42), (BAY[1] + .02, -.28)])
    patch(m, f, BARE, [(west + .02, 2.0), (west - .16, 1.5), (west - .5, .54), (west - .42, -.1), (west - .6, -.8),
                       (west + .02, -.8)])
    glazed(m, f, .82, 2.98, 2.2, 'wood_planks__3c6238', 'plain__a9bbc4', battens=True)
    iron(m, f, .82, 2.98, 5.2, 'metal_painted__39443c', 'plain__9c9a90')
    iron(m, f, end - 3.0, end - .92, 2.2, 'metal_painted__4c5a4c', 'plain__aeb4cc', poles=True)
    glazed(m, f, end - 3.0, end - .92, 5.2, 'wood_planks__cfcab6', PLASTIC)


def east(m, f):
    """Seen from outside the northern corner is at the right. The northern part stands a little forward."""
    end = f.length
    at = lambda d: end - d                                  # metres from the northern corner
    near, far = [], []
    for k, y in enumerate(STOREYS):
        near.append(window(m, f, at(6.46), y, BROWN))
        far.append(opening(m, f, at(9.4), y - .7, YELLOW, STEP) if k else window(m, f, at(9.4), y, BROWN, STEP))
        far.append(window(m, f, at(13.85), y, (BROWN, YELLOW, PLASTIC)[k], STEP))
        far.append(window(m, f, at(17.9), y, PLASTIC, STEP))
    split = at(8.21)
    plane(m, f, PINK, split, end, FOOT, CORNICE[0][1] + .02, near)
    plane(m, f, PINK, 0, split, FOOT, CORNICE[0][1] + .02, far, STEP)
    m.face(PINK, [f.p(split, y, o) for y, o in ((FOOT, STEP), (FOOT, 0), (8.1, 0), (8.1, STEP))],
           (-f.f.d[0], 0, -f.f.d[1]))
    for mat, o, rise, points in LOST:
        patch(m, f, mat, [(at(d), y) for d, y in points], o, rise)
    damp(m, f, [(at(d), y) for d, y in WET[0]])
    damp(m, f, [(-.024, WET[1][0][1]), *((at(d), y) for d, y in WET[1][1:])], STEP)
    f.block(m, DAMP, split - .024, split, FOOT, WET[0][0][1], STEP, .024)
    iron(m, f, at(10.75), at(8.32), 2.2, 'metal_painted__b08a3c', 'metal_painted__8fa3a3', STEP, poles=True)
    iron(m, f, at(10.75), at(8.32), 5.2, 'metal_painted__c3beb4', 'metal_painted__8a4a3a', STEP)
    hood(m, f, at(17.9), STEP)


def yard_sides(m, sides, grade):
    """The western wall is seen in 01 beside the arch; the others are a guess with the same windows."""
    south, wing, back, west = sides
    for f, places, entry, low, left, right in (
            (south, (1.9, 4.75, 7.6), None, -.55, -.5, WET[1][0][1]), (wing, (2.0, 6.9), 4.45, -.55, -.7, -.5),
            (back, (2.0, 5.1, 11.2, 13.4), 8.15, -.9, -.85, -.7), (west, (2.7, 6.5, 9.4), None, -.9, -.8, -.85)):
        top = f.length - (abs(STEP) if f is south else 0)
        holes = [window(m, f, s, y, PLASTIC if (j + 2 * k) % 4 == 1 else BROWN)
                 for j, s in enumerate(places) for k, y in enumerate(STOREYS)]
        if entry:
            ground = grade(*f.at(entry, .4)) - Y
            holes += [door(m, f, entry, ground)] + [window(m, f, entry, y - 1.5, BROWN) for y in STOREYS[1:]]
        plane(m, f, PINK, 0, top, FOOT, CORNICE[0][1] + .02, holes)
        if entry:
            damp(m, f, wave(-.024, entry - .75, low, left, low))
            damp(m, f, wave(entry + .75, top + .024, low, low, right))
        else:
            damp(m, f, wave(-.024, top + .024, low, left, right))
    ivy(m, west, 1.2, 3.2, -1.9, 2.2, .02, 260 if m.full else 60)


def ring_of_house():
    """The mapped outline with its western wall moved, so that the gateway has the width of the photographs."""
    points = outline(HOUSE)
    nw, ne, se, a, b, sw = points
    gap = outline(KEY)[1]
    x = gap[0] + WIDE
    return [(x, nw[1]), ne, se, a, b, (x + sw[0] - nw[0], sw[1])], gap


def paving(m, grade, walls, gap):
    """One sheet of asphalt before the front and along the eastern side, and in the passage from wall to wall."""
    if not m.full:
        return
    street, side, west = walls
    floor(m, street, grade, ASPHALT, -4.0, street.length + WIDE, -.05, 2.2, .045, 1.6)
    floor(m, side, grade, ASPHALT, 0, side.length, STEP - .05, 3.9, .045, 1.6)
    house, neighbour = [west.at(s, -.05) for s in (-.3, west.length)], [(gap[0] - .05, gap[1] - .74), KEY_YARD]
    rows, high = 9, lambda p: (p[0], grade(*p) + .045, p[1])
    for j in range(rows):
        (a, b), (c, d) = ([tuple(p + (q - p) * t / rows for p, q in zip(*edge)) for t in (j, j + 1)]
                          for edge in (neighbour, house))
        for k in range(3):
            quad = [high(tuple(p + (q - p) * t / 3 for p, q in zip(*row)))
                    for row, t in (((a, c), k), ((a, c), k + 1), ((b, d), k + 1), ((b, d), k))]
            m.face(ASPHALT, quad[:3], (0, 1, 0))
            m.face(ASPHALT, [quad[0], *quad[2:]], (0, 1, 0))


def build(m, grade):
    ring, gap = ring_of_house()
    nw, ne, se, a, b, sw = ring
    street, side = Wall(ne, nw, Y), Wall(se, ne, Y)
    sides = [Wall(p, q, Y) for p, q in ((a, se), (b, a), (sw, b), (nw, sw))]
    front(m, street)
    east(m, side)
    yard_sides(m, sides, grade)
    path = [nw, sw, b, a, se, ne]
    course(m, shade(PINK, .97), path, Y, CORNICE, closed=True)
    course(m, 'roof_tin__4c4a48', path, Y, EDGE, closed=True)
    roof(m, ring, Y + EAVE)
    pipe(m, street, street.length - .12, grade, 'metal_painted__3a2927', .06, -1.1)
    end = street.length
    street.block(m, 'metal_painted__a3abae', end - .19, end - .05, 3.28, 3.6, .09, .23)
    pipe(m, side, side.length - .2, grade, 'metal_painted__7a4034', 0, 2.1)
    pipe(m, sides[3], sides[3].length - .3, grade, 'metal_painted__5a3a33', 0, -1.5, elbow=True)
    arch = Wall(nw, (gap[0] - .03, gap[1]), Y)
    gate(m, arch)
    for f in (street, side, *sides):
        f.solid(m, 0, f.length, FOOT, 9)
    paving(m, grade, (street, side, sides[3]), gap)
    for f, s0, s1, o0, o1 in ((street, -4, street.length + 9, 0, 11), (side, 0, side.length, 0, 4),
                              (arch, 0, WIDE, -16, 0)):
        keep_clear(m, grade, [f.at(s, o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))])


SIGHTS = {'halytskoho-2': Sight('Будинок з кам\'яною аркою на Данила Галицького, 2', KEY, build,
                                 replaces=(HOUSE,), reach=50)}
