"""The fronts of the Nova Poshta branches: a red frame and a canopy at the door, a sign across the pavement with the number.

The red and the parcel are of this game, no logo is copied. Where the door is, says map/post-offices.json: other parts of the
game rely on these points, so a build stops when a door has moved away from its point.
"""
import math

import numpy as np

from sign_walls import Wall

RED, WHITE, GLASS = 'metal_painted__c4231f', 'metal_painted__f2f2ef', 'glass__39454c'
PAINTS = {RED: (0.552, 0.0168, 0.0137, 1.0), WHITE: (0.8879, 0.8879, 0.8632, 1.0), GLASS: (0.0409, 0.0595, 0.0723, 1.0)}
# Boxes of a front: paint, from and to along the wall, from and to above the threshold, how far out.
FRONT = [(RED, -1.1, -0.74, 0.0, 2.62, 0.14), (RED, 0.74, 1.1, 0.0, 2.62, 0.14), (RED, -1.1, 1.1, 2.46, 2.8, 0.14),
         (RED, -1.3, 1.3, 2.62, 2.74, 1.15), (WHITE, -1.32, 1.32, 2.665, 2.695, 1.17),
         (WHITE, -0.74, 0.74, 0.0, 2.46, 0.06), (GLASS, -0.66, -0.04, 0.12, 2.36, 0.08), (GLASS, 0.04, 0.66, 0.12, 2.36, 0.08),
         (WHITE, -0.16, -0.11, 0.85, 1.35, 0.13), (WHITE, 0.11, 0.16, 0.85, 1.35, 0.13), ('landmark_stone', -1.2, 1.2, -0.5, 0.02, 1.0)]
WIDE, TALL = 2.2, 2.55                 # of the wall that a front covers
BEFORE = 1.6                           # from the wall to the point where a visitor stands, m
DRIFT = 0.6                            # a door may differ from its point by so much, m


def across(wall, s, out, foot, width=1.35):
    """Two boards back to back on a bar out of the wall: (wall, middle, foot, width, height, out) of each."""
    a, b = wall.at(s, out + 0.15), wall.at(s, out + 0.15 + width)
    for sign in (1, -1):
        yield Wall(tuple(a), tuple(b), tuple(sign * wall.d)), width / 2, foot


def entrance(wall, s, out=0.0):
    """Where a visitor stands before the door, and the yaw of the one who looks at it."""
    x, z = wall.at(s, out + BEFORE)
    return {'x': round(float(x), 2), 'z': round(float(z), 2), 'yaw': round(math.atan2(wall.n[0], wall.n[1]), 3)}


def moved(office, found):
    """How far the door of a build is from the point other parts of the game know."""
    kept = office.get('entrance')
    return math.hypot(kept['x'] - found['x'], kept['z'] - found['z']) if kept else 0.0


def boxes(wall, middle, foot, out):
    """(paint, four corners, normal) of every face that can be seen."""
    n, d = (wall.n[0], 0.0, wall.n[1]), (wall.d[0], 0.0, wall.d[1])
    for paint, s0, s1, y0, y1, o in FRONT:
        def p(s, y, deep):
            x, z = wall.at(middle + s, deep)
            return (x, foot + y, z)
        front, back = out + o, -0.05
        yield paint, [p(s0, y0, front), p(s1, y0, front), p(s1, y1, front), p(s0, y1, front)], n
        for y, up in ((y1, 1), (y0, -1)):
            yield paint, [p(s0, y, front), p(s1, y, front), p(s1, y, back), p(s0, y, back)], (0, up, 0)
        for s, side in ((s0, -1), (s1, 1)):
            yield paint, [p(s, y0, front), p(s, y0, back), p(s, y1, back), p(s, y1, front)], tuple(float(v) for v in np.multiply(d, side))


def door(wall, along, hidden=None):
    """Where a branch of the post gets its door, seen from the street if it can be: (wall, middle, foot, depth)."""
    spot = wall.places(WIDE, TALL, along, -0.1, 0.4, prefer=0.0, hidden=hidden)
    ground = spot and wall.ground_at(spot[1])
    if ground is None:
        return None
    wall.occupy(spot[1], ground, WIDE, 2.7, margin=0.2)
    return wall, spot[1], ground, spot[3]


def near_door(s, hidden):
    """What a board costs along the wall: it stays with the door at `s`."""
    at, cost = hidden
    return at, cost + 2.5 * np.maximum(0, np.abs(at - s) - 1.5)


def hang(office, board, wall, front, place, placed, doors):
    """The red front, the sign across the pavement; the line of the report. Stops when the door is not at its point.

    `front` without a depth is a door of the model of the house: it stays as it is."""
    _, s, ground, depth = front
    middle, foot, width, height, behind = place
    if depth is not None:
        doors.append((wall, s, ground, depth, boxes))
    edge = middle + width / 2 + 0.25 if middle + width / 2 + 0.6 < wall.length else middle - width / 2 - 0.25
    for side, at, low in across(wall, edge, behind, foot):
        placed.append((board['across'], side, at, low, 1.35, 1.35 * board['across']['box'][3] / board['across']['box'][2], 0.0))
    found = entrance(wall, s, max(0.0, depth or 0.0))
    if (away := moved(office, found)) > DRIFT:
        raise SystemExit(f"signs: the door of post office {office['number']} is {away:.1f} m from its point in post-offices.json: {found}")
    return {'door': depth is not None, 'entrance': found, 'office': office['number']}
