"""The street fronts of Ohiienka street 59, bay by bay: risalits with pilasters, plain bays, staircases, balconies."""
from lesi_52_parts import plane
from ohiienka_59_balconies import balcony
from ohiienka_59_parts import (BELT, BLUE, DOOR, FLOORS, FOOT, GLASS, HIGH, LOW, NARROW, OAK, PLASTER, RISE, RUST, SET,
                               SILLS, TALL, TOP, belt, cheek, door, foot, grooved, pilaster, plinth_at, quad, shade,
                               slat, soffit, tall, window)
from sight_kit import Hole

SHOP = .06                                                  # threshold of the shop
KINDS = (0, 1, 0, 3, 0, 1, 4, 1, 0, 2, 1, 0, 3, 1, 0, 4, 0)  # what the flats have put in, as they come


def front(m, f, bays, grade):
    """All bays of a street front from its left end to the right one, and the cheeks between them."""
    for n, bay in enumerate(bays):
        {'balcony': recess, 'arch': recess, 'stair': stairs}.get(bay.kind, plain)(m, f, bay, grade, n)
    for one, two in zip(bays, bays[1:]):
        if one.out != two.out:
            fore, back, sign = (one, two, 1) if one.out > two.out else (two, one, -1)
            cheek(m, f, one.b, back.out, fore.out, sign, fore.paint, plinth_at(f, one.b, one.b, grade))


def walls_of(m, f, bay, upper, lower, stops, grade):
    """The two wall faces of a bay with their openings, the grooves and the belt."""
    o, paint = bay.out, bay.paint
    foot_of = BELT if paint.base == paint.wall else RISE    # the paint covers both belts (01, 03)
    if foot_of == RISE:
        plane(m, f, paint.base, bay.a, bay.b, BELT, RISE, o)
    plane(m, f, paint.wall, bay.a, bay.b, foot_of, TOP, o, [h for h in upper if h],
          shade(paint.wall, 1.12) if paint.wall == PLASTER else None)
    base = paint.groove if m.full else paint.base
    plane(m, f, base, bay.a, bay.b, FOOT, BELT, o, [h for h in lower if h], shade(paint.base, .95))
    grooved(m, f, bay.a, bay.b, o, paint, stops, plinth_at(f, bay.a, bay.b, grade))


def low_windows(m, f, bay, places, n, grade, wide=NARROW):
    """Windows of the ground storey and what the grooves have to leave free."""
    holes, stops, wide = [], [], min(wide, bay.wide)
    sill = LOW[0] if plinth_at(f, bay.a, bay.b, grade) < .52 else 1.27      # a course higher where the ground is high
    for k, s in enumerate(places):
        old = bay.paint.base not in (PLASTER, bay.paint.wall) and bay.kind != 'risalit'
        kind = 2 if old else (n + k) % 2      # brown wood in the pink part (photograph 03)
        holes.append(window(m, f, s, sill, LOW[1], wide, bay.out, kind, rich=True))
        stops.append((s - wide / 2 - .01, s + wide / 2 + .01, sill - .06, LOW[1]))
        if bay.kind == 'risalit' and bay.paint.base == bay.paint.wall != PLASTER and m.full:     # blue shutters
            side = s + wide / 2 - .14
            slat(m, f, BLUE, side, side + .13, sill + .02, LOW[1] - .02, bay.out - .1, bay.out + .03)
    return holes, stops


def plain(m, f, bay, grade, n):
    """A risalit, a plain bay or a narrow pier: the same axis of windows in every storey."""
    holes = [window(m, f, s, y, y + HIGH, bay.wide, bay.out, KINDS[(5 * n + 3 * j + 7 * k) % 17], bay.paint)
             for j, s in enumerate(bay.axes) for k, y in enumerate(SILLS)]
    lower, stops = low_windows(m, f, bay, bay.axes[bay.door:], n, grade)
    if bay.door:                                            # the shop under the last risalit (photograph 01)
        s = bay.axes[0]
        lower = [door(m, f, s, SHOP, 1.3, LOW[1], bay.out, OAK), *lower]
        stops = [(s - .66, s + .66, FOOT, LOW[1]), *stops]
    walls_of(m, f, bay, holes, lower, stops, grade)
    belt(m, f, bay.a, bay.b, bay.out, bay.paint.base)
    if bay.kind == 'risalit':
        grey, step = bay.paint.wall == PLASTER, (bay.axes[1] - bay.axes[0])
        for k in range(len(bay.axes) + 1):
            s = bay.axes[0] + step * (k - .5)
            wide = .46 if grey else .3
            s = min(max(s, bay.a + wide / 2), bay.b - wide / 2)
            pilaster(m, f, s, wide, BELT + .66, TOP - .02, bay.out - (0 if grey else .05),
                     'plaster_worn__bfbdb5' if grey else shade(bay.paint.wall, 1.05))


def stairs(m, f, bay, grade, n):
    """A staircase: a door, a small window, the high window of two storeys between paired pilasters."""
    s, o, mat = bay.axes[0], bay.out, bay.paint.trim or shade(bay.paint.wall, 1.06)
    (y0, y1), wide = TALL, 1.4 if bay.paint.trim else 1.15
    upper = [tall(m, f, s, y0, y1, wide, o, 'plain__cfd2cf' if bay.paint.trim else RUST, 2, 3),
             window(m, f, s, 3.85, 5.3, 1.15, o, 4, bay.paint)]
    if bay.door:
        low = grade(*f.at(s, .3)) - f.y + .12
        high = max(LOW[1], low + 2.25)
        lower = [door(m, f, s, low, 1.3, high, o, DOOR if bay.paint.base == PLASTER else BLUE)]
        stops = [(s - .66, s + .66, FOOT, high)]
    else:
        lower, stops = low_windows(m, f, bay, (s,), n, grade, .8)
    walls_of(m, f, bay, upper, lower, stops, grade)
    belt(m, f, bay.a, bay.b, o, bay.paint.base)
    plinth = plinth_at(f, bay.a, bay.b, grade)
    for k in (-1, 1):
        for u in (1.06, 1.42):                              # they stand on a ledge under the high window (02)
            pilaster(m, f, s + k * u, .22, 6.1, 12.0, o, mat)
        if m.full:
            foot(m, f, s + k * 1.17, .5, o, bay.paint, plinth)
        if bay.paint.trim:
            slat(m, f, mat, *sorted((s + k * wide / 2, s + k * (wide / 2 + .17))), 6.1, y1, o, o + .06)
    f.block(m, mat, s - 1.62, s + 1.62, 5.95, 6.1, o - .02, o + .2)
    f.block(m, mat, s - 1.62, s + 1.62, 12.0, 12.14, o - .02, o + .15)
    if bay.paint.trim:
        slat(m, f, mat, s - wide / 2 - .17, s + wide / 2 + .17, y1, y1 + .17, o, o + .06)


def recess(m, f, bay, grade, n):
    """A sunk bay with a balcony on every storey; behind an open one a door and a window are seen."""
    o, (s,) = bay.out, bay.axes
    holes, frame = [], 'plaster_worn__8f8c85' if bay.paint.wall == PLASTER else bay.paint.wall
    near = .12 if bay.kind == 'balcony' else .06
    for k, (floor, name) in enumerate(zip(FLOORS, bay.styles)):
        balcony(m, f, bay.a + near, bay.b - near, floor, o, .62 if bay.kind == 'balcony' else .7, name)
        if name in ('iron', 'grille', 'red iron', 'solid', 'sheet'):
            holes.append(leaf(m, f, s - .42, floor + .03, 2.2, .85, o, k + n))
            holes.append(window(m, f, s + .62, floor + .85, floor + 2.23, .95, o, KINDS[(n + 4 * k) % 17]))
    lower, stops = low_windows(m, f, bay, (s,), n, grade)
    walls_of(m, f, bay, holes, lower, stops, grade)
    belt(m, f, bay.a, bay.b, o, frame if bay.paint.base == bay.paint.wall else bay.paint.base)
    if bay.kind == 'balcony':                               # over the other one the niche runs on into the attic
        soffit(m, f, bay.a, bay.b, o, .02, TOP + .01, shade(bay.paint.wall, .8))
    if bay.paint.trim:                                      # flat grey strips beside the loggia
        side = .3 if bay.kind == 'balcony' else .55
        for u, v in ((bay.a - side, bay.a + .02), (bay.b - .02, bay.b + side)):
            slat(m, f, 'plaster_worn__bfbdb5', u, v, BELT + .7, TOP, SET, .07)


def leaf(m, f, s, y, high, wide, o, kind):
    """A balcony door: a pane over a panel in a white or a brown frame."""
    mat = OAK if kind % 3 == 1 else 'plain__dfe2e2'
    if not m.full:
        quad(m, f, GLASS[0], s - wide / 2, s + wide / 2, y, y + high, o + .05)
        return None
    a, b, back = s - wide / 2, s + wide / 2, o - .15
    quad(m, f, mat, a, b, y, y + .75, back + .03)
    for u, v, p, q in ((a, a + .09, y, y + high), (b - .09, b, y, y + high), (a, b, y + high - .09, y + high),
                       (a, b, y + .72, y + .8)):
        slat(m, f, mat, u, v, p, q, back, back + .06)
    return Hole(s, f.y + y, wide, high, back=GLASS[1], deep=.16)


