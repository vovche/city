"""The cross-section of a bridge a car can use: carriageway, curbs, a raised pavement on both
sides and the place of the railing that keeps people out of the river.

Pure geometry: a piece of one side between two samples of the deck (x, z, height, right x,
right z) → triangles per material and boxes nobody passes.
"""
import math

CURB_W_M = 0.3
CURB_H_M = 0.3
CURB_LOW_M = 0.21             # behind a road barrier: a finger over the pavement
PAVEMENT_W_M = 1.8
PAVEMENT_RISE_M = 0.2
# Carriageway between the curbs: the drawn lanes, and no narrower than the way's class up to this.
CARRIAGE_MAX_M = 11.0


def carriage_half(width, draw_width):
    return max(draw_width, min(width, CARRIAGE_MAX_M)) / 2 + 0.2


def outer_half(carriage, walk=PAVEMENT_W_M):
    """`walk`: width of the pavement, here and below."""
    return carriage + CURB_W_M + walk


def _at(sample, off, up=0.0):
    x, z, h, rx, rz = sample[:5]
    return (x + rx * off, h + up, z + rz * off)


def _lerp(a, b, t):
    return tuple(u + (v - u) * t for u, v in zip(a, b))


def _quad(a, b, c, d):
    return [(a, b, c), (a, c, d)]


def _box_row(a, b, inner, outer):
    """A collider of drive.json: four corners and the heights it spans."""
    corners = [_at(a, inner), _at(b, inner), _at(b, outer), _at(a, outer)]
    return [round(v, 2) for p in corners for v in (p[0], p[2])] + [
        round(min(a[2], b[2]) - 0.2, 2), round(max(a[2], b[2]) + 1.4, 2)]


def pavement(a, b, side, carriage, flush=False, walk=PAVEMENT_W_M):
    """Top of the pavement; `flush`: level with the road, where a side road crosses it."""
    up = 0.02 if flush else PAVEMENT_RISE_M
    inner, outer = side * (carriage + (0 if flush else CURB_W_M)), side * outer_half(carriage, walk)
    return _quad(_at(a, inner, up), _at(b, inner, up), _at(b, outer, up), _at(a, outer, up))


def curb(a, b, side, carriage, high=CURB_H_M):
    """(triangles, box) of the curb between the carriageway and the pavement; `high`: as drawn."""
    inner, outer = side * carriage, side * (carriage + CURB_W_M)
    tris = []
    for off in (inner, outer):
        tris += _quad(_at(a, off), _at(b, off), _at(b, off, high), _at(a, off, high))
    tris += _quad(_at(a, inner, high), _at(b, inner, high),
                  _at(b, outer, high), _at(a, outer, high))
    return tris, _box_row(a, b, inner, outer)


def rail_box(a, b, side, carriage, walk=PAVEMENT_W_M):
    """The collider under a piece of the railing (the game draws the iron itself)."""
    off = side * (outer_half(carriage, walk) - 0.08)
    return _box_row(a, b, off - side * 0.08, off + side * 0.1)


def rail_line(samples, side, carriage, walk=PAVEMENT_W_M):
    """A run of drive.json `railings`: [x, y, z, ...] where the iron stands on the pavement."""
    off = side * (outer_half(carriage, walk) - 0.08)
    return [round(v, 2) for s in samples for v in _at(s, off, PAVEMENT_RISE_M)]


def walk_row(samples, side, carriage, walk=PAVEMENT_W_M):
    """A row of drive.json `bridges` that lifts whoever walks onto the pavement."""
    middle = side * (carriage + CURB_W_M + walk / 2)
    row = [round(walk / 2 + CURB_W_M / 2, 2)]
    for s in samples:
        p = _at(s, middle, PAVEMENT_RISE_M + 0.03)
        row += [round(p[0], 2), round(p[2], 2), round(p[1], 2)]
    return row


def lamp_places(samples, half, stations, walk=PAVEMENT_W_M):
    """(x, z, y, along x, along z, side) of the lanterns: pairs at these distances from the first sample."""
    far = 0.0
    for a, b in zip(samples, samples[1:]):
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        for s in stations:
            if far <= s < far + length:
                at = _lerp(a[:5], b[:5], (s - far) / length)
                for side in (1, -1):
                    x, y, z = _at(at, side * (half - walk / 6), PAVEMENT_RISE_M)
                    yield x, z, y, at[4], -at[3], side
        far += length
