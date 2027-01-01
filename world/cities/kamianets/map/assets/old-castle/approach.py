"""The climb from the street to the east gate and the timber ticket office beside it."""
import math

from shapely import LineString, Point, Polygon, box, constrained_delaunay_triangles

import plan as P
from castle_kit import SLAB, STONE, STONE_DARK, UP, WOOD, lerp, unit
from castle_parts import SWEPT, circle, cone
from castle_walls import offset
from gate import at

SETTS = 'floor_stone_setts__62666f'
SLABS = 'floor_stone_rubble__8a8d8a'
GRASS = 'green_lawn'
KERB = 'stone_plinth__c9c6bb'
LEFT = [(-703.4, 350.6), (-705.8, 351.4), (-709.7, 353.3), (-718, 358.5), (-731, 366),
        (-738.5, 369.4), (-744, 370.6), at(P.GATE_HALF, 1)]
RIGHT = [(-711, 347.6), (-714.8, 350), (-719, 353.4), (-726, 357.5), (-737.5, 363), (-744, 364.4),
         at(-P.GATE_HALF, 1)]
# Far side of the lawn between the climb and the tower: the kerb of the street that passes below.
STREET = [(-711, 347.6), (-719.5, 345.6), (-728, 343.1), (-733.4, 341.4)]
STREET_Y = 32.62
FOOT, CLIMB_M = (-707.5, 349.0), 45.3
WAY = unit((P.GATE_AT[0] - FOOT[0], P.GATE_AT[1] - FOOT[1]))
CELL_M = 1.6


def along(p):
    """Metres from the foot of the climb towards the gate."""
    return (p[0] - FOOT[0]) * WAY[0] + (p[1] - FOOT[1]) * WAY[1]


def climb(p):
    return 32.7 + (P.GATE - 32.7) * min(1.0, max(0.0, along(p) / CLIMB_M))


def lawn(p):
    """From the climb down to the street, along the foot of the New East tower."""
    ramp, street = LineString(RIGHT), LineString(STREET)
    near, low = ramp.distance(Point(p)), street.distance(Point(p))
    beside = ramp.interpolate(ramp.project(Point(p)))
    kerb_y = STREET_Y + (climb(STREET[0]) - STREET_Y) * max(0.0, 1 - street.project(Point(p)) / 9)
    if near + low < 1e-3:
        return kerb_y
    down = (climb((beside.x, beside.y)) * low + kerb_y * near) / (near + low)
    share = min(1.0, max(0.0, (p[0] + 740.5) / 8.0))
    return climb(p) + (down - climb(p)) * share


def pieces(area):
    return [part for part in getattr(area, 'geoms', [area]) if part.geom_type == 'Polygon' and part.area > 1e-4]


def floor(m, mat, area, height=climb, lift=0.0):
    """Paving on the climb is cut at its two breaks of grade, the lawn beside it into small squares."""
    if height is lawn:
        x0, z0, x1, z1 = area.bounds
        cuts = [box(x0 + i * CELL_M, z0 + j * CELL_M, x0 + (i + 1) * CELL_M, z0 + (j + 1) * CELL_M)
                for i in range(int((x1 - x0) / CELL_M) + 1) for j in range(int((z1 - z0) / CELL_M) + 1)]
    else:
        point = lambda s, w: (FOOT[0] + WAY[0] * s - WAY[1] * w, FOOT[1] + WAY[1] * s + WAY[0] * w)
        cuts = [Polygon([point(a, -60), point(b, -60), point(b, 60), point(a, 60)])
                for a, b in ((-60, 0), (0, CLIMB_M), (CLIMB_M, 90))]
    for cut in cuts:
        for part in pieces(area.intersection(cut)):
            for tri in constrained_delaunay_triangles(part).geoms:
                m.face(mat, [(x, height((x, z)) + lift, z) for x, z in list(tri.exterior.coords)[:-1]], UP)


def road(m):
    floor(m, SETTS, Polygon(LEFT + RIGHT[::-1]))
    # Meet the court exactly at the back of the passage.
    pts = [at(s, o) for s, o in ((P.GATE_HALF, 1), (-P.GATE_HALF, 1), (-P.GATE_HALF, -1.9), (P.GATE_HALF, -1.9))]
    m.face(SETTS, [(x, P.yard(x), z) for x, z in pts], UP)


def skirt(m, path, height, deep):
    """The exposed rim, walked clockwise on the map: rough stone down into the ground."""
    run = 0.0
    for a, b in zip(path, path[1:]):
        length = math.dist(a, b)
        count = max(1, round(length / CELL_M))
        for k in range(count):
            p, q = lerp(a, b, k / count), lerp(a, b, (k + 1) / count)
            u, v = run + length * k / count, run + length * (k + 1) / count
            y, h = height(p), height(q)
            m.face(STONE, [(p[0], y, p[1]), (q[0], h, q[1]), (q[0], h - deep, q[1]), (p[0], y - deep, p[1])],
                   (q[1] - p[1], 0, p[0] - q[0]), [(u, -y), (v, -h), (v, deep - h), (u, deep - y)])
        run += length


def kerb(m, edge, by, height=climb, proud=0.03):
    """A row of stones that were once painted white, a wheel rolls over them."""
    outer = offset(edge, by)
    floor(m, SLABS, Polygon(edge + outer[::-1]), height)
    for a, b, c, d in zip(edge, edge[1:], outer, outer[1:]):
        count = max(1, round(math.dist(a, b) / .42)) if m.full else 1
        for i in range(count):
            start = (i + .025 + .08 * math.sin(i * 3.7)) / count
            end = (i + .975 + .08 * math.sin((i + 1) * 3.7)) / count if i + 1 < count else 1 - .025 / count
            ring = [lerp(a, b, start), lerp(a, b, end), lerp(c, d, end), lerp(c, d, start)]
            rise = proud * (.9 + .1 * math.sin(i * 2.1))
            top = [(p[0], height(p) + rise, p[1]) for p in ring]
            m.face(KERB, top, UP)
            for p, q in zip(top, top[1:] + top[:1]):
                out = ((q[2] - p[2]) * (1 if by < 0 else -1), 0, (p[0] - q[0]) * (1 if by < 0 else -1))
                m.face(KERB, [(p[0], p[1] - rise, p[2]), (q[0], q[1] - rise, q[2]), q, p], out)
    return outer


def ramp(m):
    road(m)
    kerb(m, [RIGHT[0], LEFT[0]], -.3, proud=0.015)          # flush stones where the climb leaves the street
    left = kerb(m, LEFT, .3)
    path = offset(LEFT, 1.4)
    floor(m, SLABS, Polygon(left + path[::-1]))
    wall = offset(P.APPROACH, .5)
    south = Polygon(path + wall)
    forecourt = Polygon([(-739, 367), (-738, 371), (-740.5, 376.9), (-751, 384), (-756, 366)])
    floor(m, SLABS, south.intersection(forecourt))
    floor(m, GRASS, south.difference(forecourt))
    skirt(m, [LEFT[0], left[0], path[0], wall[-1]], climb, 3.2)

    # Between the climb, the wall, the tower and the street. The tower walls stand in its edge.
    right = kerb(m, RIGHT, -.3)
    tower = P.NEW_EAST[2:5]
    north = Polygon(right[1:] + [at(-2.2, .5)] + tower + STREET[:0:-1])
    walk = offset(tower, -1.1)
    footway = Polygon(STREET + offset(STREET, 1.3)[::-1])
    paved = Polygon(tower + walk[::-1]).union(footway).union(box(-752, 355, -739.4, 366))
    patch = Polygon([(-748, 361), (-745.1, 361.15), (-745.2, 363.15), (-748, 362.85)])
    grass = north.difference(paved).union(north.intersection(patch))
    floor(m, GRASS, grass, lawn)
    floor(m, SLABS, north.difference(grass), lawn)
    kerb(m, STREET[:-1], .22, lawn, .05)
    skirt(m, STREET[::-1], lawn, .7)


TIMBER = 'wood_planks__563729'
FRAME = 'wood_raw__a8683a'
GLASS = 'plain__354449'
RAIL = 'wood_raw__482c21'


def ticket_office(m):
    centre = P.TICKET_OFFICE
    axis = unit((.893, -.450))
    turn = math.atan2(axis[1], axis[0]) + math.pi / 4
    y = climb(centre) + .12

    def place(u, v):
        return centre[0] + axis[0] * u - axis[1] * v, centre[1] + axis[1] * u + axis[0] * v

    # The stone tread follows the grade. The windows and eaves stay level.
    step = circle(centre, 1.7 * math.sqrt(2), 4, turn)
    m.lid(SLAB, step, lambda x, z: climb((x, z)) + .12)
    for a, b in zip(step, step[1:] + step[:1]):
        m.face(STONE_DARK, [(p[0], climb(p) + h, p[1]) for p, h in ((a, .12), (b, .12), (b, -1.08), (a, -1.08))],
               (a[1] - b[1], 0, b[0] - a[0]))
    walls = circle(centre, 1.4 * math.sqrt(2), 4, turn)
    for a, b in zip(walls, walls[1:] + walls[:1]):
        # The boards of wood_planks run along v.
        m.face(TIMBER, [(p[0], y + h, p[1]) for p, h in ((a, -.3), (b, -.3), (b, 2.5), (a, 2.5))],
               (a[1] - b[1], 0, b[0] - a[0]), [(-.3, 0), (-.3, 2.8), (2.5, 2.8), (2.5, 0)])
    m.solid(place(-1.4, 0), place(1.4, 0), 1.4, y - 1.2, y + 2.5)
    cone(m, 'wood_shingle__3f332c', centre, 2 * math.sqrt(2), y + 2.5, 1.58, 4, SWEPT, turn, 1.9)
    m.lid(RAIL, circle(centre, .04 * math.sqrt(2), 4, turn), y + 4.2)

    for i, a in enumerate(walls):
        b = walls[(i + 1) % 4]
        along = unit((b[0] - a[0], b[1] - a[1]))

        def front(s, depth):
            x, z = lerp(a, b, .5)
            return x + along[0] * s - along[1] * depth, z + along[1] * s + along[0] * depth

        def board(mat, s, depth, h, width, thick, height):
            m.box(mat, front(s, depth), along, width / 2, thick / 2, y + h, y + h + height, bottom=True)

        def brace(s, reach, low, high, width):
            p, q = front(s, 0), front(s, reach)
            m.beam(RAIL, (p[0], y + low, p[1]), (q[0], y + high, q[1]), width)

        if m.full:
            board(RAIL, -1.36, .01, -.28, .12, .12, 2.78)
            board(RAIL, 0, .04, 2.38, 2.94, .16, .12)
            for s in (-1.30, 1.30):
                board(RAIL, s, .26, 2.405, .105, .58, .095)
                brace(s, .49, 2.01, 2.45, .088)
                brace(s, .27, 2.21, 2.44, .12)
        if i not in (1, 2):
            continue
        ramp_side = i == 1
        for s in ([.58] if ramp_side else [-.63, .63]):
            board(FRAME, s, .035, 1.08, .96, .08, .98)
            board(GLASS, s, .082, 1.14, .84, .025, .86)
            if m.full:
                board(FRAME, s, .10, 1.12, .05, .035, .90)
                board('metal_painted__413833', s, .095, 2.055, 1.055, .20, .17)
                board(RAIL, s, .125, 2.04, 1.08, .18, .035)
        if m.full:
            # Wrap the two counters round their common corner.
            board(WOOD, .175 if ramp_side else -.255, .16, 1.035, 2.45 if ramp_side else 2.97, .36, .065)
            for s in (-.88, 0, .88):
                brace(s, .29, .75, 1.045, .066)
            if ramp_side:
                board('plain__eee9db', .58, .04, 2.24, .45, .09, .135)
                board('plain__932f26', .58, .092, 2.257, .414, .02, .101)
