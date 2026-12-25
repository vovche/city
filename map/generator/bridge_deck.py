"""The cross-section of a bridge a car can use: carriageway, curbs, a raised pavement on both
sides and the place of the railing that keeps people out of the river.

Pure geometry: a piece of one side between two samples of the deck (x, z, height, right x,
right z) → triangles per material and boxes nobody passes.
"""
import math

CURB_W_M = 0.3
CURB_H_M = 0.3
PAVEMENT_W_M = 1.8
PAVEMENT_RISE_M = 0.2
# Carriageway between the curbs: the drawn lanes, and no narrower than the way's class up to this.
CARRIAGE_MAX_M = 11.0


def carriage_half(width, draw_width):
    return max(draw_width, min(width, CARRIAGE_MAX_M)) / 2 + 0.2


def outer_half(carriage):
    return carriage + CURB_W_M + PAVEMENT_W_M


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


def pavement(a, b, side, carriage, flush=False):
    """Top of the pavement; `flush`: level with the road, where a side road crosses it."""
    up = 0.02 if flush else PAVEMENT_RISE_M
    inner, outer = side * (carriage + (0 if flush else CURB_W_M)), side * outer_half(carriage)
    return _quad(_at(a, inner, up), _at(b, inner, up), _at(b, outer, up), _at(a, outer, up))


def curb(a, b, side, carriage):
    """(triangles, box) of the curb between the carriageway and the pavement."""
    inner, outer = side * carriage, side * (carriage + CURB_W_M)
    tris = []
    for off in (inner, outer):
        tris += _quad(_at(a, off), _at(b, off), _at(b, off, CURB_H_M), _at(a, off, CURB_H_M))
    tris += _quad(_at(a, inner, CURB_H_M), _at(b, inner, CURB_H_M),
                  _at(b, outer, CURB_H_M), _at(a, outer, CURB_H_M))
    return tris, _box_row(a, b, inner, outer)


def rail_box(a, b, side, carriage):
    """The collider under a piece of the railing (the game draws the iron itself)."""
    off = side * (outer_half(carriage) - 0.08)
    return _box_row(a, b, off - side * 0.08, off + side * 0.1)


def rail_line(samples, side, carriage):
    """A run of drive.json `railings`: [x, y, z, ...] where the iron stands on the pavement."""
    off = side * (outer_half(carriage) - 0.08)
    return [round(v, 2) for s in samples for v in _at(s, off, PAVEMENT_RISE_M)]


def walk_row(samples, side, carriage):
    """A row of drive.json `bridges` that lifts whoever walks onto the pavement."""
    middle = side * (carriage + CURB_W_M + PAVEMENT_W_M / 2)
    row = [round(PAVEMENT_W_M / 2 + CURB_W_M / 2, 2)]
    for s in samples:
        p = _at(s, middle, PAVEMENT_RISE_M + 0.03)
        row += [round(p[0], 2), round(p[2], 2), round(p[1], 2)]
    return row
