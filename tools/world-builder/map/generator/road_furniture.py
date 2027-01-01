"""Places beside a road measured along its bends: x east, z south, traffic keeps to the right. Pure."""
import math

from shapely.geometry import Point
from shapely.ops import unary_union
from shapely.prepared import prep


def along(pts, index, step, distance):
    """(x, z, dx, dz) `distance` m from the vertex `index` towards index + step, stopping at the end."""
    left = distance
    i = index
    while True:
        (ax, az), (bx, bz) = pts[i], pts[i + step]
        length = math.hypot(bx - ax, bz - az)
        last = not 0 <= i + 2 * step < len(pts)
        if length > 1e-6 and (left <= length or last):
            dx, dz = (bx - ax) / length, (bz - az) / length
            t = min(left, length)
            return ax + dx * t, az + dz * t, dx, dz
        if last:
            return bx, bz, 1.0, 0.0
        left -= length
        i += step


def beside(pts, index, step, distance, aside):
    """(x, z, nx, nz) of a sign for the traffic that drives TO the vertex `index` along this arm."""
    x, z, dx, dz = along(pts, index, step, distance)
    # Traffic comes along (-dx, -dz); its right-hand side is (dz, -dx), and the face looks back at it.
    return x + dz * aside, z - dx * aside, dx, dz


def before(pts, spot, travel, distance, aside):
    """The same for traffic that passes `spot` in the direction `travel`, `distance` m ahead of it.
    None: the road begins later than that."""
    best = None
    for i in range(len(pts) - 1):
        (ax, az), (bx, bz) = pts[i], pts[i + 1]
        ex, ez = bx - ax, bz - az
        length2 = ex * ex + ez * ez
        if length2 < 1e-6:
            continue
        t = max(0.0, min(1.0, ((spot[0] - ax) * ex + (spot[1] - az) * ez) / length2))
        gap = math.hypot(spot[0] - ax - ex * t, spot[1] - az - ez * t)
        if best is None or gap < best[0]:
            best = (gap, i, ex, ez)
    if best is None:
        return None
    _, i, ex, ez = best
    # Backwards against the travel: to the start of the line when the line runs with the traffic.
    line = [tuple(spot)] + (list(reversed(pts[:i + 1])) if ex * travel[0] + ez * travel[1] > 0 else list(pts[i + 1:]))
    room = sum(math.dist(p, q) for p, q in zip(line, line[1:]))
    if len(line) < 2 or room < distance:
        return None
    return beside(line, 0, 1, distance, aside)


def has_room(spot, signs, apart=5.0):
    """A moved sign stands neither on another one nor right before or behind one that faces the same
    way. signs: rows of x, z, nx, nz, ..."""
    x, z, nx, nz = spot
    return not any(abs(row[0] - x) < 2.0 and abs(row[1] - z) < 2.0
                   or math.dist((row[0], row[1]), (x, z)) < apart and row[2] * nx + row[3] * nz > 0.7
                   for row in signs)


def first_clear(spot_at, clear, room, more=(3.0, 6.0, 10.0, 14.0)):
    """The usual spot_at(0.0) when it is off the asphalt; else the first one farther that is off it
    and has room among the signs. With nowhere better to go the usual one stays."""
    usual = spot_at(0.0)
    if usual is None or clear(usual[0], usual[1]):
        return usual
    for extra in more:
        spot = spot_at(extra)
        if spot is not None and clear(spot[0], spot[1]) and room(spot):
            return spot
    return usual


def clear_of_carriageways(carriageways, margin=0.25):
    """(x, z) -> may a priority sign stand here: off every carriageway. A paved square beside the road
    is no carriageway, and the sign of a junction on such a square stands on it."""
    ways = prep(unary_union(carriageways).buffer(margin))
    return lambda x, z: not ways.contains(Point(x, z))
